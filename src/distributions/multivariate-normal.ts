import pdf from '@stdlib/stats-base-dists-normal-pdf';
import type { Bivariate } from '../core/distribution';

export default {
  kind: 'bivariate',
  mean: ({ mux, muy }) => [mux!, muy!],
  sd: ({ sigmax, sigmay }) => [sigmax!, sigmay!],
  correlation: ({ rho }) => rho!,
  radius: (probability) => Math.sqrt(-2 * Math.log(1 - probability)),
  margin: (axis, v, p) => (axis === 0 ? pdf(v, p.mux!, p.sigmax!) : pdf(v, p.muy!, p.sigmay!)),
  given: (x, { mux, muy, sigmax, sigmay, rho }) => {
    const mean = muy! + ((rho! * sigmay!) / sigmax!) * (x - mux!);
    const sd = sigmay! * Math.sqrt(1 - rho! ** 2);
    return { mean, sd, pdf: (y) => pdf(y, mean, sd) };
  },
  sample: ([u1, u2], { mux, muy, sigmax, sigmay, rho }) => {
    const r = Math.sqrt(-2 * Math.log(1 - u1)); // Box-Muller, giving two independent normals
    const a = r * Math.cos(2 * Math.PI * u2);
    const b = r * Math.sin(2 * Math.PI * u2);
    return [mux! + sigmax! * a, muy! + sigmay! * (rho! * a + Math.sqrt(1 - rho! ** 2) * b)];
  },
} satisfies Bivariate;
