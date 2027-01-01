import { useRef } from 'preact/hooks';
import { pan, stretch, stretchOf, type Frame } from '../core/axes';
import type { Distribution } from '../core/distribution';
import { layout } from './plot';

const MOST = 5; // stretches or squashes up to 2 ** 5 = 32 times
const STEP = 0.5; // for one click of an arrow
const STILL = 3; // pixels: a press that moves less than this is a click

interface Props {
  dist: Distribution;
  frame: Frame;
  /** The view that "Re-centre" chose, which limits how far it can be stretched. */
  fitted: Frame;
  width: number;
  height: number;
  onView(frame: Frame): void;
}

// Laid over a plot, to choose which part of it shows: a sheet to drag, and a grip
// at the end of each axis. These never change the distribution's settings or x.
export default function ViewControls({ dist, frame, fitted, width, height, onView }: Props) {
  const held = useRef<{ x: number; y: number; frame: Frame } | null>(null);
  const dragged = useRef(false);
  const { left, right, top, base, foot } = layout(dist.kind, width, height);
  const both = dist.kind === 'bivariate';
  const perX = (frame.x[1] - frame.x[0]) / (right - left); // for one pixel
  const perY = (frame.y[1] - frame.y[0]) / (base - top);

  const press = (e: PointerEvent) => {
    if (e.button !== 0) return;
    held.current = { x: e.clientX, y: e.clientY, frame };
    dragged.current = false;
  };
  const letGo = () => (held.current = null);

  const stretchBy = (from: Frame, axis: 'x' | 'y', power: number) =>
    onView(stretch(from, fitted, axis, Math.max(-MOST, Math.min(MOST, stretchOf(from, fitted, axis) + power)), dist));

  const grip = (axis: 'x' | 'y', style: string) => {
    const name = axis === 'x' || both ? axis : 'density';
    const perDouble = (axis === 'x' ? right - left : base - top) / 4; // pixels dragged to double the size
    const arrow = (way: 1 | -1) => {
      const does = `${way > 0 ? 'Stretch' : 'Squash'} the ${name} axis`;
      return (
        <button type="button" aria-label={does} title={does} onClick={(e) => {
          if (dragged.current && e.detail > 0) return; // the end of a drag, not a click or a key
          stretchBy(frame, axis, way * STEP);
        }}>
          <svg viewBox="0 0 10 10" aria-hidden="true">
            <path d={axis === 'x' ? (way > 0 ? 'M3 1l4 4-4 4' : 'M7 1L3 5l4 4') : way > 0 ? 'M1 7l4-4 4 4' : 'M1 3l4 4 4-4'} />
          </svg>
        </button>
      );
    };
    return (
      <div
        class={`grip along-${axis}`}
        style={style}
        onPointerDown={(e) => {
          press(e);
          // Held by the arrow itself, so that a press without a drag still clicks it.
          if (held.current) (e.target as Element).closest('button')?.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!held.current) return;
          const by = axis === 'x' ? e.clientX - held.current.x : held.current.y - e.clientY;
          if (!dragged.current && Math.abs(by) < STILL) return;
          dragged.current = true;
          stretchBy(held.current.frame, axis, by / perDouble);
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
      >
        {axis === 'x' ? [arrow(-1), arrow(1)] : [arrow(1), arrow(-1)]}
      </div>
    );
  };

  const keys: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ...(both && { ArrowUp: [0, 1], ArrowDown: [0, -1] }) };

  return (
    <>
      <div
        class={both ? 'sheet both' : 'sheet'}
        style={`left: ${left}px; top: ${top}px; width: ${right - left}px; height: ${foot - top}px`}
        tabindex={0}
        role="application"
        aria-label="Move the plot with the arrow keys"
        onPointerDown={(e) => {
          press(e);
          if (held.current) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (held.current) onView(pan(held.current.frame, dist, (held.current.x - e.clientX) * perX, (e.clientY - held.current.y) * perY));
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        // For anyone who can press but not drag.
        onDblClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          onView(pan(frame, dist, (e.clientX - box.left - box.width / 2) * perX, (box.top + box.height / 2 - e.clientY) * perY));
        }}
        onKeyDown={(e) => {
          const by = keys[e.key];
          if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
          e.preventDefault();
          onView(pan(frame, dist, by[0] * 40 * perX, by[1] * 40 * perY));
        }}
      />
      {grip('y', `left: 6px; top: ${top}px`)}
      {grip('x', `right: ${width - right}px; top: ${foot + 27}px`)}
    </>
  );
}
