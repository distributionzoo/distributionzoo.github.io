import { describe, expect, test } from 'vitest';
import { fitFrame, pan, stretch, stretchOf, ticks } from '../src/core/axes';
import { curve } from '../src/core/distribution';
import { readLink, writeLink, type Param } from '../src/core/params';
import { COUNTS, MAX_SAMPLES, nearestStop, newDraws, samplesFrom } from '../src/core/samples';
import { codeHtml, colouredTex, plainTex } from '../src/core/template';
import multivariateNormal from '../src/distributions/multivariate-normal';
import negativeBinomial from '../src/distributions/negative-binomial';
import normal from '../src/distributions/normal';

const params: Param[] = [
  { id: 'mu', label: 'Mean', symbol: '\\mu', min: -10, max: 10, step: 0.1, default: 0 },
  { id: 'sigma', label: 'SD', symbol: '\\sigma', min: 0.1, max: 10, step: 0.1, default: 1 },
];

const expectClose = (got: number, want: number) => expect(Math.abs(got / want - 1)).toBeLessThan(1e-9);

describe('normal', () => {
  // mu, sigma, x, density and cumulative probability, worked out to 30 digits with mpmath.
  test.each([
    [0, 1, -6, 6.0758828498232855e-9, 9.8658764503769814e-10],
    [0, 1, -1.5, 0.12951759566589173, 0.066807201268858066],
    [0, 1, 0, 0.39894228040143268, 0.5],
    [0, 1, 3, 0.0044318484119380072, 0.99865010196836991],
    [-3, 4, -27, 1.5189707124558214e-9, 9.8658764503769814e-10],
    [-3, 4, -0.2, 0.078063483341690314, 0.75803634777692699],
    [2.5, 0.1, 2.35, 1.2951759566589173, 0.066807201268858066],
    [2.5, 0.1, 2.8, 0.044318484119380072, 0.99865010196836991],
  ])('mu %d, sigma %d at x = %d', (mu, sigma, x, pdf, cdf) => {
    expectClose(normal.pdf(x, { mu, sigma }), pdf);
    expectClose(normal.cdf(x, { mu, sigma }), cdf);
  });
});

describe('negative binomial', () => {
  // mu, kappa, x, probability and cumulative probability, worked out to 30 digits with mpmath.
  test.each([
    [8, 3, 0, 0.0202854996243426, 0.0202854996243426],
    [8, 3, 3, 0.078032876090634192, 0.20695477039740658],
    [8, 3, 25, 0.0024827064412596278, 0.99132768660636713],
    [0.5, 0.2, 0, 0.77837054155117081, 0.77837054155117081],
    [0.5, 0.2, 25, 2.8598663870160006e-6, 0.99999351644563475],
    [50, 100, 0, 2.4596544265798293e-18, 2.4596544265798293e-18],
    [50, 100, 25, 0.00030203636694566578, 0.00071877636089381996],
    [20.3, 1.7, 3, 0.028623836296239313, 0.086839301513314803],
  ])('mu %d, kappa %d at x = %d', (mu, kappa, x, pmf, cdf) => {
    expectClose(negativeBinomial.pdf(x, { mu, kappa }), pmf);
    expectClose(negativeBinomial.cdf(x, { mu, kappa }), cdf);
  });

  test.each([
    { mu: 0.1, kappa: 0.1 },
    { mu: 50, kappa: 0.1 },
    { mu: 0.1, kappa: 100 },
    { mu: 50, kappa: 100 },
  ])('has the mean and SD shown, at the ends of its sliders: %o', (p) => {
    const points = curve(negativeBinomial, p, [0, 12_000]);
    const mean = points.reduce((sum, q) => sum + q.x * q.pdf, 0);
    const variance = points.reduce((sum, q) => sum + (q.x - mean) ** 2 * q.pdf, 0);
    expect(mean).toBeCloseTo(negativeBinomial.mean(p), 6);
    expect(Math.sqrt(variance)).toBeCloseTo(negativeBinomial.sd(p), 5);
    expect(points.every((q) => q.cdf >= 0 && q.cdf <= 1)).toBe(true);
  });
});

describe('multivariate normal', () => {
  const p = { mux: 1, muy: -2, sigmax: 0.5, sigmay: 3, rho: -0.7 };

  test('the density of x, times that of y given x, is the joint density', () => {
    const joint = (x: number, y: number) => {
      const a = (x - p.mux) / p.sigmax;
      const b = (y - p.muy) / p.sigmay;
      const s = 1 - p.rho ** 2;
      return Math.exp(-(a * a - 2 * p.rho * a * b + b * b) / (2 * s)) / (2 * Math.PI * p.sigmax * p.sigmay * Math.sqrt(s));
    };
    for (const [x, y] of [[1, -2], [0.2, 3], [1.9, -5]] as const) {
      expectClose(multivariateNormal.margin(0, x, p) * multivariateNormal.given(x, p).pdf(y), joint(x, y));
    }
  });

  test('samples have its mean, SDs and correlation, and fall inside its contours as often as they should', () => {
    // An even grid in place of random numbers, so that the test always gives the same answer.
    const u = Array.from({ length: 200 }, (_, i) => (i + 0.5) / 200);
    const samples = u.flatMap((a) => u.map((b) => multivariateNormal.sample([a, b], p)));
    const average = (f: (s: [number, number]) => number) => samples.reduce((sum, s) => sum + f(s), 0) / samples.length;
    expect(average(([x]) => x)).toBeCloseTo(p.mux, 6);
    expect(average(([, y]) => y)).toBeCloseTo(p.muy, 6);
    const correlation = average(([x, y]) => (x - p.mux) * (y - p.muy)) / p.sigmax / p.sigmay;
    expect(Math.abs(correlation - p.rho)).toBeLessThan(0.01);
    const r = multivariateNormal.radius(0.7);
    const inside = average(([x, y]) => {
      const a = (x - p.mux) / p.sigmax;
      const b = (y - p.muy) / p.sigmay;
      return (a * a - 2 * p.rho * a * b + b * b) / (1 - p.rho ** 2) <= r * r ? 1 : 0;
    });
    expect(inside).toBeCloseTo(0.7, 2);
  });
});

describe('links', () => {
  test('hold every setting, and read back the same', () => {
    const values = { mu: -2.5, sigma: 1 };
    expect(writeLink(params, values)).toBe('#mu=-2.5&sigma=1');
    expect(readLink('#mu=-2.5&sigma=1', params)).toEqual({ values, valid: true });
  });

  test('leave ordinary anchors alone', () => {
    expect(readLink('', params)).toBeNull();
    expect(readLink('#content', params)).toBeNull();
  });

  test.each(['#mu=2', '#mu=2&sigma=', '#mu=2&sigma=-1', '#mu=2&sigma=11', '#mu=2&sigma=wide', '#mu=2&sigma=1&nu=3'])(
    'say when something is wrong, and keep the rest: %s',
    (hash) => expect(readLink(hash, params)).toEqual({ values: { mu: 2, sigma: 1 }, valid: false }),
  );
});

describe('axes', () => {
  const start = fitFrame(normal, { mu: 0, sigma: 1 });

  test('have room for the whole curve', () => {
    const points = curve(normal, { mu: 0, sigma: 1 }, start.x);
    expect(points[0]!.cdf).toBeLessThan(0.001);
    expect(points.at(-1)!.cdf).toBeGreaterThan(0.999);
    expect(Math.max(...points.map((q) => q.pdf))).toBeLessThan(start.y[1]);
  });

  test('have room for two curves being compared', () => {
    const { x, y } = fitFrame(normal, { mu: 20, sigma: 1 }, { mu: 0, sigma: 0.5 });
    expect(x[0]).toBeLessThan(-2);
    expect(x[1]).toBeGreaterThan(24);
    expect(y[1]).toBeGreaterThan(normal.pdf(0, { mu: 0, sigma: 0.5 }));
  });

  test('do not hide a peak that is narrow for the view', () => {
    const p = { mu: 0.123, sigma: 0.01 };
    const highest = Math.max(...curve(normal, p, [-100, 100]).map((q) => q.pdf));
    expect(highest / normal.pdf(p.mu, p)).toBeCloseTo(1, 3);
  });

  test('never show impossible values, however they are moved or stretched', () => {
    const fitted = fitFrame(negativeBinomial, { mu: 10, kappa: 3 });
    expect(fitted.x[0]).toBe(-0.5); // half of the bar for zero
    expect(pan(fitted, negativeBinomial, -100)).toEqual(fitted);
    const squashed = stretch(fitted, fitted, 'x', -2, negativeBinomial);
    expect(squashed.x[0]).toBe(-0.5);
    expect(squashed.x[1] + 0.5).toBeCloseTo(4 * (fitted.x[1] + 0.5));
  });

  test('draw no more bars than asked for, always at the same places', () => {
    const at = (lo: number) => curve(negativeBinomial, { mu: 50, kappa: 0.1 }, [lo, lo + 5000], 700).map((q) => q.x);
    expect(at(-0.5).length).toBeLessThanOrEqual(701);
    expect(at(-0.5)).toContain(0);
    expect(at(13).every((x) => x % 8 === 0)).toBe(true);
  });

  test('stretch about the middle, or about zero for a density', () => {
    const moved = pan(start, normal, 3, 99);
    expect(moved.y).toEqual(start.y);
    const wide = stretch(moved, start, 'x', 1, normal);
    expect((wide.x[0] + wide.x[1]) / 2).toBeCloseTo(3);
    expect(stretchOf(wide, start, 'x')).toBeCloseTo(1);
    const tall = stretch(wide, start, 'y', 1, normal);
    expect(tall.x).toEqual(wide.x);
    expect(tall.y).toEqual([0, start.y[1] / 2]);
  });

  test('move and stretch both ways with two variables', () => {
    const fitted = fitFrame(multivariateNormal, { mux: 0, muy: 0, sigmax: 1, sigmay: 1, rho: 0.6 });
    const f = stretch(pan(fitted, multivariateNormal, 1, -2), fitted, 'y', 1, multivariateNormal);
    expect((f.x[0] + f.x[1]) / 2).toBeCloseTo(1);
    expect((f.y[0] + f.y[1]) / 2).toBeCloseTo(-2);
    expect(f.y[1] - f.y[0]).toBeCloseTo((fitted.y[1] - fitted.y[0]) / 2);
    expect(f.x[1] - f.x[0]).toBeCloseTo(fitted.x[1] - fitted.x[0]);
  });

  test('have round numbers', () => {
    expect(ticks(-5.6, 5.6, 6)).toEqual([-4, -2, 0, 2, 4]);
    expect(ticks(0, 0.5, 4)).toEqual([0, 0.2, 0.4]);
  });
});

describe('samples', () => {
  test.each([
    { mu: 10, kappa: 3 },
    { mu: 0.1, kappa: 0.1 },
    { mu: 50, kappa: 0.1 },
  ])('looked up in a table are the same as worked out one by one: %o', (p) => {
    const draws = newDraws().slice(0, 300);
    expect(samplesFrom(negativeBinomial, p, draws)).toEqual(draws.map(([u]) => negativeBinomial.quantile(u, p) + 0)); // + 0 turns -0 into 0
  });

  test('can be counted one by one at first, and up to the most there are', () => {
    expect(COUNTS.slice(0, 20)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(COUNTS.at(-1)).toBe(MAX_SAMPLES);
    expect(COUNTS[nearestStop(500)]).toBe(500);
    expect(COUNTS[nearestStop(123)]).toBe(100);
  });
});

describe('templates', () => {
  test('fill in code, tag its parameters and escape the rest', () => {
    expect(codeHtml('f(x < {{mu}})', params)).toBe('f(x &lt; <span class="c0" data-p="mu">0</span>)');
  });

  test('give LaTeX to copy, and the same in colour to show', () => {
    expect(plainTex('\\frac{{{mu}}}{2}', params)).toBe('\\frac{\\mu}{2}');
    expect(colouredTex('{{sigma}}^2', params)).toBe('\\htmlClass{c1}{\\sigma}^2');
  });

  test('refuse a parameter that does not exist', () => {
    expect(() => codeHtml('{{m}}', params)).toThrow('No parameter called m');
  });
});
