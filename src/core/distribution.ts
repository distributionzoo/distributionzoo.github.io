import type { Values } from './params';

// What every src/distributions/*.ts provides: one of these two.

export interface Univariate {
  kind: 'continuous' | 'discrete';
  /** The density, or the probability of x if discrete. */
  pdf(x: number, p: Values): number;
  cdf(x: number, p: Values): number;
  quantile(q: number, p: Values): number;
  mean(p: Values): number;
  sd(p: Values): number;
  /** Where almost all of the probability lies. */
  range(p: Values): [number, number];
  /** The possible values, if not every number. */
  support?: [number, number];
}

/** Two variables, whose contours are ellipses. */
export interface Bivariate {
  kind: 'bivariate';
  mean(p: Values): [number, number];
  sd(p: Values): [number, number];
  correlation(p: Values): number;
  /** How many standard deviations out the contour holding this much of the probability lies. */
  radius(probability: number, p: Values): number;
  /** The density of x alone (0) or y alone (1). */
  margin(axis: 0 | 1, v: number, p: Values): number;
  /** The distribution of y, once x is known. */
  given(x: number, p: Values): { mean: number; sd: number; pdf(y: number): number };
  /** Turns two uniform random numbers into one sample. */
  sample(u: [number, number], p: Values): [number, number];
}

export type Distribution = Univariate | Bivariate;

export interface Point {
  x: number;
  pdf: number;
  cdf: number;
}

const POINTS = 401;

const evenly = (lo: number, hi: number, count: number) => Array.from({ length: count }, (_, i) => lo + ((hi - lo) * i) / (count - 1));

/** Places to draw a curve at across an interval, with more where it is narrow, so that no peak is missed. */
export function places([lo, hi]: [number, number], [from, to]: [number, number]): number[] {
  const even = evenly(lo, hi, POINTS);
  if (to - from > (hi - lo) / 4) return even;
  return [...even, ...evenly(from, to, POINTS).filter((v) => v > lo && v < hi)].sort((a, b) => a - b);
}

/**
 * The density and cumulative probability across an interval: at each whole number
 * if discrete, or evenly spaced ones if there would be more than `most`.
 */
export function curve(d: Univariate, p: Values, [lo, hi]: [number, number], most = Infinity): Point[] {
  const step = Math.max(1, Math.ceil((hi - lo) / most));
  const first = Math.ceil(lo / step - 0.5); // including a bar that is only partly inside
  const xs =
    d.kind === 'discrete'
      ? Array.from({ length: Math.floor(hi / step + 0.5) - first + 1 }, (_, i) => (first + i) * step)
      : places([lo, hi], d.range(p));
  return xs.map((x) => ({ x, pdf: d.pdf(x, p), cdf: d.cdf(x, p) }));
}

/** The contour of a bivariate distribution, r standard deviations out. */
export function contour(d: Bivariate, p: Values, r: number): [number, number][] {
  const [mx, my] = d.mean(p);
  const [sx, sy] = d.sd(p);
  const rho = d.correlation(p);
  return Array.from({ length: 72 }, (_, i) => {
    const t = (i / 72) * 2 * Math.PI;
    return [mx + r * sx * Math.cos(t), my + r * sy * (rho * Math.cos(t) + Math.sqrt(1 - rho * rho) * Math.sin(t))];
  });
}
