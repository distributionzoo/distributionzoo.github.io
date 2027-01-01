import { show, type Frame } from '../core/axes';
import type { Distribution } from '../core/distribution';
import type { Param, Values } from '../core/params';
import BivariatePlot, { LEVELS } from './BivariatePlot';
import type { PlotProps } from './plot';
import UnivariatePlot from './UnivariatePlot';

/** Where x starts: one standard deviation above the mean, where there is one. */
export function startingX(dist: Distribution, p: Values, frame: Frame) {
  const [mean, sd] = dist.kind === 'bivariate' ? [dist.mean(p)[0], dist.sd(p)[0]] : [dist.mean(p), dist.sd(p)];
  const x = Number.isFinite(mean + sd) ? mean + sd : (frame.x[0] + frame.x[1]) / 2;
  return dist.kind === 'discrete' ? Math.round(x) : Number(x.toFixed(2));
}

interface Props extends Omit<PlotProps<Distribution>, 'description'> {
  name: string;
  params: Param[];
}

/** The plot for either kind of distribution, described in words for screen readers. */
export default function Picture({ name, params, dist, ...rest }: Props) {
  const { values, x } = rest;
  const settings = params.map((q) => `${q.label.toLowerCase()} ${values[q.id]}`).join(', ');
  if (dist.kind === 'bivariate') {
    const levels = LEVELS.map((v) => `${v * 100}%`).reverse().join(', ');
    const { mean, sd } = dist.given(x, values);
    const description = `${name} distribution with ${settings}. Contours holding ${levels} of the probability, and the density of y. When x is ${show(x)}, y has mean ${show(mean)} and standard deviation ${show(sd)}.`;
    return <BivariatePlot {...rest} dist={dist} description={description} />;
  }
  const kind = dist.kind === 'discrete' ? 'Probability' : 'Density';
  const description = `${kind} and cumulative probability of the ${name} distribution with ${settings}. The mean is ${show(dist.mean(values))} and the standard deviation is ${show(dist.sd(values))}.`;
  return <UnivariatePlot {...rest} dist={dist} description={description} />;
}
