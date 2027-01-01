import cdf from '@stdlib/stats-base-dists-negative-binomial-cdf';
import pmf from '@stdlib/stats-base-dists-negative-binomial-pmf';
import quantile from '@stdlib/stats-base-dists-negative-binomial-quantile';
import type { Univariate } from '../core/distribution';
import type { Values } from '../core/params';

// stdlib counts failures before success number kappa, where each try succeeds with this probability.
const success = ({ mu, kappa }: Values) => kappa! / (kappa! + mu!);

export default {
  kind: 'discrete',
  pdf: (x, p) => pmf(x, p.kappa!, success(p)),
  cdf: (x, p) => cdf(x, p.kappa!, success(p)),
  quantile: (q, p) => quantile(q, p.kappa!, success(p)),
  mean: ({ mu }) => mu!,
  sd: ({ mu, kappa }) => Math.sqrt(mu! + mu! ** 2 / kappa!),
  range: (p) => [0, Math.max(3, quantile(0.995, p.kappa!, success(p)))],
  support: [0, Infinity],
} satisfies Univariate;
