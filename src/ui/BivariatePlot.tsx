import { show, ticks } from '../core/axes';
import { contour, places, type Bivariate } from '../core/distribution';
import { layout, path, scale, type PlotProps } from './plot';

/** How much of the probability each contour holds. */
export const LEVELS = [0.99, 0.9, 0.7, 0.5, 0.3, 0.1];

// Contours of x and y, beside the density of y on the same y axis: for every x
// (pale), and for the chosen x (dark). The two differ when x and y are related.
export default function BivariatePlot({ dist, values, frame, x, kept, draws, count = 0, width,height, description }: PlotProps<Bivariate>) {
  const { left, right, top, foot, end } = layout(dist.kind, width, height);
  const size = right - left;
  const sx = scale(frame.x, [left, right]);
  const sy = scale(frame.y, [foot, top]);
  const ellipse = (p: typeof values, level: number) => path(contour(dist, p, dist.radius(level, p)).map(([a, b]) => [sx(a), sy(b)])) + 'Z';

  const given = dist.given(x, values);
  const [mx, my] = dist.mean(values);
  const side = right + Math.max(14, Math.min(44, width * 0.05)); // where the second panel starts
  const sd = scale([0, frame.beside], [side, end]);
  const outline = (pdf: (y: number) => number, mean: number, spread: number) =>
    path(places(frame.y, [mean - 4 * spread, mean + 4 * spread]).map((y) => [sd(pdf(y)), sy(y)]));
  const close = (line: string) => `${line}L${side} ${top}L${side} ${foot}Z`;
  const all = outline((y) => dist.margin(1, y, values), my, dist.sd(values)[1]);
  const some = outline(given.pdf, given.mean, given.sd);

  const marks = (view: [number, number]) => ticks(...view, Math.max(5, Math.min(8, size / 50)));
  const inX = (v: number) => v >= frame.x[0] && v <= frame.x[1];
  const inY = (v: number) => v >= frame.y[0] && v <= frame.y[1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={description}>
      <clipPath id="contours">
        <rect x={left} y={top} width={size} height={size} />
      </clipPath>
      {marks(frame.y).map((t) => (
        <g key={`y${t}`}>
          <line class="grid" x1={left} x2={right} y1={sy(t)} y2={sy(t)} />
          <text x={left - 8} y={sy(t) + 5} text-anchor="end">
            {show(t)}
          </text>
        </g>
      ))}
      {marks(frame.x).map((t) => (
        <g key={`x${t}`}>
          <line class="grid" x1={sx(t)} x2={sx(t)} y1={top} y2={foot} />
          <text x={sx(t)} y={foot + 20} text-anchor="middle">
            {show(t)}
          </text>
        </g>
      ))}
      <g clip-path="url(#contours)">
        {LEVELS.map((level) => (
          <path key={level} class="level" d={ellipse(values, level)} />
        ))}
        {/* Each dot is a line of no length with round ends: one path is far quicker to draw than
            thousands of circles. The more there are, the smaller. */}
        {draws && <path class="sample" stroke-width={Math.max(2, 5 - Math.log10(count))} d={draws.slice(0, count).map((u) => dist.sample(u, values)).map(([a, b]) => `M${sx(a).toFixed(1)} ${sy(b).toFixed(1)}h0`).join('')} />}
        {kept && LEVELS.filter((_, i) => i % 2 === 1).map((level) => <path key={level} class="kept" d={ellipse(kept, level)} />)}
        <line class="cursor" x1={sx(x)} x2={sx(x)} y1={top} y2={foot} />
      </g>
      <line class="axis" x1={left} x2={right} y1={foot} y2={foot} />
      <line class="axis" x1={left} x2={left} y1={top} y2={foot} />
      <text class="name" x={left + size / 2} y={foot + 38} text-anchor="middle">
        x
      </text>
      <text class="name" x={34} y={top + size / 2 + 5}>
        y
      </text>

      <clipPath id="density">
        <rect x={side - 2} y={top} width={end - side + 2} height={size} />
      </clipPath>
      <g clip-path="url(#density)">
        <path class="above" d={close(all)} />
        <path class="upto" d={close(some)} />
        <path class="curve" d={some} />
      </g>
      <line class="axis" x1={side} x2={side} y1={top} y2={foot} />
      <text class="name" x={side} y={top - 14}>
        {width < 520 ? 'y given x' : `Density of y, given x = ${show(x)}`}
      </text>
      {width >= 520 && (
        <text x={side} y={foot + 20}>
          Pale: y for every x
        </text>
      )}

      {inX(x) && inY(given.mean) && <circle class="dot" cx={sx(x)} cy={sy(given.mean)} r={7} />}
      {inX(mx) && inY(my) && <circle class="dot centre" cx={sx(mx)} cy={sy(my)} r={7} />}
      <text class="meantext" x={left} y={top - 14}>
        mean ({show(mx)}, {show(my)})
      </text>
    </svg>
  );
}
