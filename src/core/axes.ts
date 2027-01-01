import { curve, type Bivariate, type Distribution, type Univariate } from './distribution';
import type { Values } from './params';

type Interval = [number, number];

/** The part of the plane a plot shows. */
export interface Frame {
  x: Interval;
  /** The other variable, or the density if there is only one. */
  y: Interval;
  /** With two variables, the highest density shown beside them. */
  beside: number;
}

const univariate = (d: Univariate, p: Values): Frame => {
  const x = d.range(p);
  return { x, y: [0, Math.max(...curve(d, p, x).map((q) => q.pdf))], beside: 0 };
};

const bivariate = (d: Bivariate, p: Values): Frame => {
  const r = d.radius(0.995, p);
  const edges = d.mean(p).flatMap((m, i) => [m - r * d.sd(p)[i]!, m + r * d.sd(p)[i]!]);
  const both: Interval = [Math.min(...edges), Math.max(...edges)];
  const [mx, my] = d.mean(p);
  const given = d.given(mx, p);
  return { x: both, y: both, beside: Math.max(d.margin(1, my, p), given.pdf(given.mean)) };
};

/** Axes with room around the curve, or around the curves for several settings. */
export function fitFrame(d: Distribution, ...settings: Values[]): Frame {
  const each = settings.map((p) => (d.kind === 'bivariate' ? bivariate(d, p) : univariate(d, p)));
  const around = (axis: 'x' | 'y', room: number): Interval => {
    const lo = Math.min(...each.map((f) => f[axis][0]));
    const hi = Math.max(...each.map((f) => f[axis][1]));
    return [lo - room * (hi - lo), hi + room * (hi - lo)];
  };
  const beside = 1.25 * Math.max(...each.map((f) => f.beside));
  if (d.kind === 'bivariate') return { x: around('x', 0.1), y: around('y', 0.1), beside };
  const [lo, hi] = around('x', 0.35);
  const [least, most] = limits(d);
  return { x: [Math.max(least, lo), Math.min(most, hi)], y: [0, 1.25 * Math.max(...each.map((f) => f.y[1]))], beside };
}

// Where x can be. The bar of a whole number reaches halfway to the next.
function limits(d: Distribution): Interval {
  const [least, most] = ('support' in d && d.support) || [-Infinity, Infinity];
  return d.kind === 'discrete' ? [least - 0.5, most + 0.5] : [least, most];
}

/** Moves a view by this much, stopping where x becomes impossible. */
export function pan(f: Frame, d: Distribution, dx: number, dy = 0): Frame {
  const [least, most] = limits(d);
  const by = Math.max(least - f.x[0], Math.min(most - f.x[1], dx));
  return {
    ...f,
    x: [f.x[0] + by, f.x[1] + by],
    y: d.kind === 'bivariate' ? [f.y[0] + dy, f.y[1] + dy] : f.y,
  };
}

const length = ([lo, hi]: Interval) => hi - lo;

/** How far an axis is stretched from its fitted size, as a power of two. */
export const stretchOf = (f: Frame, fitted: Frame, axis: 'x' | 'y') => Math.log2(length(fitted[axis]) / length(f[axis]));

/** Stretches one axis about its middle, or about zero for a density. */
export function stretch(f: Frame, fitted: Frame, axis: 'x' | 'y', power: number, d: Distribution): Frame {
  const size = length(fitted[axis]) / 2 ** power;
  if (axis === 'y' && d.kind !== 'bivariate') return { ...f, y: [0, size] };
  const middle = (f[axis][0] + f[axis][1]) / 2;
  return pan({ ...f, [axis]: [middle - size / 2, middle + size / 2] }, d, 0);
}

/** Round numbers across an interval, about as many as asked for. */
export function ticks(lo: number, hi: number, count: number): number[] {
  const rough = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= rough * 0.999)!;
  const found = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) found.push(Number((i * step).toPrecision(12)));
  return found;
}

/** A number as shown in a plot, with a proper minus sign. */
export const show = (v: number, digits = 3) =>
  Number.isFinite(v) ? String(Number(v.toPrecision(digits))).replace('-', '−') : 'undefined';
