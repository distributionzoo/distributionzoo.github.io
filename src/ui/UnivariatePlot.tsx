import { useMemo } from 'preact/hooks';
import { show, ticks } from '../core/axes';
import { curve, type Point, type Univariate } from '../core/distribution';
import { samplesFrom } from '../core/samples';
import { BETWEEN, layout, path, scale, type PlotProps, type Scale } from './plot';

const HISTOGRAM_BARS = 40;

// The density above the cumulative probability, on one x axis: the shaded area
// up to x in the first is the height of the curve at x in the second.
export default function UnivariatePlot({ dist, values, frame, x, kept, draws, count, width,height, description }: PlotProps<Univariate>) {
  const discrete = dist.kind === 'discrete';
  const [lo, hi] = frame.x;
  const { left, right, top, base, foot } = layout(dist.kind, width, height);
  const most = right - left; // no more bars than pixels
  const points = curve(dist, values, frame.x, most);
  const keptPoints = kept && curve(dist, kept, frame.x, most);
  // Slow to work out, and the same however many are shown and wherever the view is.
  const samples = useMemo(() => draws && samplesFrom(dist, values, draws), [draws, dist, values]);
  const sx = scale(frame.x, [left, right]);
  const sp = scale(frame.y, [base, top]);
  const sc = scale([0, 1], [foot, base + BETWEEN]);
  const bar = points.length > 1 ? sx(points[1]!.x) - sx(points[0]!.x) : sx(1) - sx(0);

  const line = (q: Point[], key: 'pdf' | 'cdf', y: Scale) =>
    discrete
      ? q.map((p, i) => `${i ? 'L' : 'M'}${(sx(p.x) - bar / 2).toFixed(1)} ${y(p[key]).toFixed(1)}h${bar.toFixed(1)}`).join('')
      : path(q.map((p) => [sx(p.x), y(p[key])]));
  const area = (q: Point[], key: 'pdf' | 'cdf', y: Scale) => {
    if (q.length === 0) return '';
    if (discrete) {
      const gap = bar > 4 ? bar * 0.08 : 0;
      return q.map((p) => `M${(sx(p.x) - bar / 2 + gap).toFixed(2)} ${y(0)}V${y(p[key]).toFixed(1)}h${(bar - 2 * gap).toFixed(2)}V${y(0)}Z`).join('');
    }
    return `${line(q, key, y)}L${sx(q.at(-1)!.x)} ${y(0)}L${sx(q[0]!.x)} ${y(0)}Z`;
  };

  const here: Point = { x, pdf: dist.pdf(x, values), cdf: dist.cdf(x, values) };
  const inView = x >= lo && x <= hi;
  const before = points.filter((q) => q.x <= x);
  const after = points.filter((q) => q.x > x);
  if (!discrete && inView) {
    before.push(here);
    after.unshift(here);
  }

  const mean = dist.mean(values);
  const meanInView = mean >= lo && mean <= hi;
  const label = `mean ${show(mean)}, sd ${show(dist.sd(values))}`;
  // On a narrow plot, smaller words and names in the corner keep the two apart.
  const narrow = width < 520;
  const labelSize = narrow ? 14 : 16;
  const nameX = narrow ? 8 : left;
  const labelLeft = meanInView && sx(mean) + 10 + label.length * labelSize * 0.52 > width;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={description}>
      {ticks(0, frame.y[1], 4).map((t) => (
        <g key={`p${t}`}>
          <line class="grid" x1={left} x2={right} y1={sp(t)} y2={sp(t)} />
          <text x={left - 8} y={sp(t) + 5} text-anchor="end">
            {show(t)}
          </text>
        </g>
      ))}
      {[0, 0.5, 1].map((t) => (
        <g key={`c${t}`}>
          <line class="grid" x1={left} x2={right} y1={sc(t)} y2={sc(t)} />
          <text x={left - 8} y={sc(t) + 5} text-anchor="end">
            {t}
          </text>
        </g>
      ))}

      {/* What does not fit the view is cut off at its edge. */}
      <clipPath id="density">
        <rect x={left} y={top} width={right - left} height={base - top + 2} />
      </clipPath>
      <clipPath id="cumulative">
        <rect x={left} y={sc(1) - 3} width={right - left} height={foot - sc(1) + 5} />
      </clipPath>
      <g clip-path="url(#density)">
        <path class="above" d={area(after, 'pdf', sp)} />
        <path class="upto" d={area(before, 'pdf', sp)} />
        {!discrete && <path class="curve" d={line(points, 'pdf', sp)} />}
        {samples && <path class="samples" d={histogram(samples.slice(0, count),discrete ? 1 : (hi - lo) / HISTOGRAM_BARS, discrete ? -0.5 : 0, sx, sp)} />}
        {keptPoints && <path class="kept" d={line(keptPoints, 'pdf', sp)} />}
      </g>
      <g clip-path="url(#cumulative)">
        {!discrete && <path class="upto faint" d={area(before, 'cdf', sc)} />}
        <path class="curve" d={line(points, 'cdf', sc)} />
        {keptPoints && <path class="kept" d={line(keptPoints, 'cdf', sc)} />}
      </g>

      {[base, foot].map((y) => (
        <g key={y}>
          <line class="axis" x1={left} x2={right} y1={y} y2={y} />
          {ticks(lo, hi, Math.min(9, width / 70))
            .filter((t) => !discrete || Number.isInteger(t))
            .map((t) => (
              <text key={t} x={sx(t)} y={y + 20} text-anchor="middle">
                {show(t)}
              </text>
            ))}
        </g>
      ))}
      <text class="name" x={nameX} y={22}>
        {discrete ? 'PMF' : 'PDF'}
      </text>
      <text class="name" x={nameX} y={sc(1) - 9}>
        CDF
      </text>

      {inView && (
        <>
          <line class="cursor" x1={sx(x)} x2={sx(x)} y1={base} y2={foot} />
          <circle class="dot" cx={sx(x)} cy={sc(here.cdf)} r={7} />
        </>
      )}

      {meanInView && <line class="mean" x1={sx(mean)} x2={sx(mean)} y1={10} y2={base} />}
      <text class="meantext" style={{ fontSize: `${labelSize}px` }} x={meanInView ? sx(mean) + (labelLeft ? -10 : 10) : left + 50} y={22} text-anchor={labelLeft ? 'end' : 'start'}>
        {label}
      </text>
    </svg>
  );
}

// Outlines of bars, on the same scale as the density. They are counted from a
// fixed place, not the edge of the view, so they keep their shape as it moves.
function histogram(samples: number[], size: number, from: number, sx: Scale, sy: Scale) {
  const counts = new Map<number, number>();
  for (const s of samples) {
    const i = Math.floor((s - from) / size);
    counts.set(i, (counts.get(i) ?? 0) + 1);
  }
  return [...counts]
    .map(([i, n]) => `M${sx(from + i * size).toFixed(1)} ${sy(0)}V${sy(n / samples.length / size).toFixed(1)}H${sx(from + (i + 1) * size).toFixed(1)}V${sy(0)}`)
    .join('');
}
