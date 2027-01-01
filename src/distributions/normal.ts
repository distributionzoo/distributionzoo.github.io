import cdf from '@stdlib/stats-base-dists-normal-cdf';
import pdf from '@stdlib/stats-base-dists-normal-pdf';
import quantile from '@stdlib/stats-base-dists-normal-quantile';
import type { Univariate } from '../core/distribution';

export default {
  kind: 'continuous',
  pdf: (x, { mu, sigma }) => pdf(x, mu, sigma),
  cdf: (x, { mu, sigma }) => cdf(x, mu, sigma),
  quantile: (q, { mu, sigma }) => quantile(q, mu, sigma),
  mean: ({ mu }) => mu!,
  sd: ({ sigma }) => sigma!,
  range: ({ mu, sigma }) => [mu! - 4 * sigma!, mu! + 4 * sigma!],
} satisfies Univariate;
