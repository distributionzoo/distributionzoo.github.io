import type { Frame } from '../core/axes';
import type { Values } from '../core/params';
import type { Draw } from '../core/samples';

// What both kinds of plot take. They are only pictures: the controls do all the setting.
export interface PlotProps<D> {
  dist: D;
  values: Values;
  frame: Frame;
  /** The point of interest along x. */
  x: number;
  /** Earlier settings, drawn dotted to compare. */
  kept?: Values | null;
  /** Random numbers to make samples from, if they are to be shown, and how many of them to show. */
  draws?: Draw[] | null;
  count?: number;
  width: number;
  height: number;
  description: string;
}

/** Where the axes go, in pixels, with room outside them for the grips that stretch them. */
export function layout(kind: 'continuous' | 'discrete' | 'bivariate', width: number, height: number) {
  const end = width - 20;
  if (kind === 'bivariate') {
    const left = 86;
    const [above, below] = [36, 60];
    const size = Math.min(height - above - below, (end - left) * 0.62);
    const top = above + (height - above - below - size) / 2;
    return { left, right: left + size, top, base: top + size, foot: top + size, end };
  }
  // The density's axis is at base, and the cumulative probability's at foot.
  const left = 80;
  const top = 40;
  const foot = height - 56;
  const base = Math.round(top + (foot - BETWEEN - top) * 0.68);
  return { left, right: end, top, base, foot, end };
}

/** From the density's axis to the top of the cumulative probability. */
export const BETWEEN = 48;

export type Scale =(v: number) => number;

export const scale = (from: [number, number], to: [number, number]): Scale => {
  const k = (to[1] - to[0]) / (from[1] - from[0]);
  return (v) => to[0] + (v - from[0]) * k;
};

export const path = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
