import type { Univariate } from './distribution';
import type { Values } from './params';

// Samples are made from uniform random numbers, drawn all at once. Showing more
// of them adds to those already there, and changing the distribution moves them.

export const MAX_SAMPLES = 5000;

export type Draw = [number, number];

export const newDraws = (): Draw[] => Array.from({ length: MAX_SAMPLES }, () => [Math.random(), Math.random()]);

const upTo = (from: number, to: number, step: number) => Array.from({ length: (to - from) / step }, (_, i) => from + step * (i + 1));

/** The numbers of samples that the slider stops at: every one at first, then further apart. */
export const COUNTS = [...upTo(0, 20, 1), ...upTo(20, 100, 5), ...upTo(100, 1000, 50), ...upTo(1000, MAX_SAMPLES, 250)];

/** The stop nearest to a number that may have been typed. */
export const nearestStop = (n: number) => COUNTS.reduce((best, c, i) => (Math.abs(c - n) < Math.abs(COUNTS[best]! - n) ? i : best), 0);

export function samplesFrom(d: Univariate, p: Values, draws: Draw[]): number[] {
  const us = draws.map(([u]) => u);
  if (d.kind === 'continuous') return us.map((u) => d.quantile(u, p));
  // Discrete quantiles are slow to work out one by one, so look them up in a table.
  const first = d.quantile(Math.min(...us), p);
  const last = d.quantile(Math.max(...us), p);
  const table = Array.from({ length: last - first + 1 }, (_, i) => d.cdf(first + i, p));
  return us.map((u) => {
    let [lo, hi] = [0, table.length - 1];
    while (lo < hi) {
      const middle = (lo + hi) >> 1;
      if (table[middle]! >= u) hi = middle;
      else lo = middle + 1;
    }
    return first + lo;
  });
}
