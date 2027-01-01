import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fitFrame, show, type Frame } from '../core/axes';
import type { Distribution } from '../core/distribution';
import { defaults, isValid, readLink, writeLink, type Param, type Values } from '../core/params';
import { COUNTS, MAX_SAMPLES, nearestStop, newDraws } from '../core/samples';
import Picture, { startingX } from './Picture';
import ViewControls from './ViewControls';

// One small file per distribution, loaded only by its own page.
const maths = import.meta.glob<Distribution>('../distributions/*.ts', { import: 'default' });

interface Props {
  slug: string;
  name: string;
  params: Param[];
  /** Each parameter's symbol, as HTML. */
  symbols: string[];
  /** The plot at the default settings, to show until the maths has loaded. */
  children?: ComponentChildren;
}

export default function Explorer({ slug, name, params, symbols, children }: Props) {
  const [values, setValues] = useState(() => defaults(params));
  const [dist, setDist] = useState<Distribution>();
  // x and the view start at places that suit the settings the page opened with.
  // After that, only their own controls change them, so that the effect of every
  // other setting can be seen.
  const [opened, setOpened] = useState(values);
  const [x, setX] = useState<number>();
  const [fitTo, setFitTo] = useState([values]); // the settings that the view was last fitted to
  const [view, setView] = useState<Frame>(); // once it has been moved or stretched from there
  const [kept, setKept] = useState<Values | null>(null);
  const [draws, setDraws] = useState(newDraws);
  const [count, setCount] = useState(500);
  const [showSamples, setShowSamples] = useState(false);
  const [badLink, setBadLink] = useState(false);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const picture = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const open = () => {
      const link = readLink(location.hash, params);
      if (!link) return;
      setValues(link.values);
      setOpened(link.values);
      setX(undefined);
      setFitTo([link.values]);
      setView(undefined);
      setBadLink(!link.valid);
    };
    open();
    addEventListener('hashchange', open);
    maths[`../distributions/${slug}.ts`]!().then((d) => setDist(() => d));
    return () => removeEventListener('hashchange', open);
  }, []);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width, height });
    });
    observer.observe(picture.current!);
    return () => observer.disconnect();
  }, []);

  // The code is part of the page, not of this component: swap its numbers.
  useEffect(() => {
    for (const el of document.querySelectorAll<HTMLElement>('[data-p]')) el.textContent = String(values[el.dataset.p!]);
  }, [values]);

  const fitted = useMemo(() => dist && fitFrame(dist, ...fitTo), [dist, fitTo]);
  const frame = view ?? fitted;
  const at = dist && frame ? (x ?? startingX(dist, opened, frame)) : 0;
  const discrete = dist?.kind === 'discrete';

  const chooseX = (v: number) => Number.isFinite(v) && setX(discrete ? Math.round(v) : Number(v.toPrecision(4)));
  const move = (changed: Values) => setValues((v) => ({ ...v, ...changed }));
  const finish = (changed: Values) => {
    const next = { ...values, ...changed };
    setValues(next);
    setBadLink(false);
    // Written when a slider is let go, not while it moves: Safari refuses very
    // frequent writes. Replaced, not added, so that Back still leaves the page.
    history.replaceState(null, '', location.pathname + writeLink(params, next));
  };

  const recentre = () => {
    setFitTo(kept ? [values, kept] : [values]);
    setView(undefined);
  };

  return (
    <section class="explorer" aria-label="Plot and settings">
      <p role="status" class="problem">
        {badLink && "Some settings in this link aren't valid, so their defaults are shown."}
      </p>
      <div class={params.length > 3 ? 'work many' : 'work'}>
        <div class="picture" ref={picture}>
          {dist && frame && fitted && size ? (
            <>
              <Picture {...{ name, params, dist, values, frame, kept, count }} {...size} x={at} draws={showSamples ? draws : null} />
              <ViewControls {...{ dist, frame, fitted }} {...size} onView={setView} />
            </>
          ) : (
            children
          )}
        </div>
        <div class="controls">
          {params.map((q, i) => (
            <div key={q.id} class={`setting c${i}`}>
              <label for={q.id}>
                {q.label} <span class="symbol" dangerouslySetInnerHTML={{ __html: symbols[i]! }} />
              </label>
              <input
                type="number"
                id={q.id}
                min={q.min}
                max={q.max}
                step="any"
                value={values[q.id]}
                onChange={(e) => {
                  const v = e.currentTarget.valueAsNumber;
                  if (isValid(q, v)) finish({ [q.id]: v });
                  else e.currentTarget.value = String(values[q.id]);
                }}
              />
              <input
                type="range"
                aria-label={`${q.label} slider`}
                min={q.min}
                max={q.max}
                step={q.step}
                value={values[q.id]}
                onInput={(e) => move({ [q.id]: e.currentTarget.valueAsNumber })}
                onChange={(e) => finish({ [q.id]: e.currentTarget.valueAsNumber })}
              />
            </div>
          ))}
          <div class="setting reading">
            <label for="x">{dist?.kind === 'bivariate' ? 'Suppose x is' : 'Probability up to x'}</label>
            <input type="number" id="x" step={discrete ? 1 : 'any'} value={at} onChange={(e) => chooseX(e.currentTarget.valueAsNumber)} />
            <input
              type="range"
              aria-label="x slider"
              min={frame ? (discrete ? Math.ceil(frame.x[0]) : frame.x[0]) : 0}
              max={frame ? (discrete ? Math.floor(frame.x[1]) : frame.x[1]) : 1}
              step={discrete ? 1 : 'any'}
              value={at}
              onInput={(e) => chooseX(e.currentTarget.valueAsNumber)}
            />
            <output for="x">{dist && <Reading dist={dist} values={values} x={at} />}</output>
          </div>
          <div class="setting sampling">
            <label>
              <input type="checkbox" checked={showSamples} onChange={(e) => setShowSamples(e.currentTarget.checked)} /> Show samples
            </label>
            <input
              type="number"
              aria-label="Number of samples"
              min={1}
              max={MAX_SAMPLES}
              disabled={!showSamples}
              value={count}
              onChange={(e) => {
                const n = Math.round(e.currentTarget.valueAsNumber);
                if (n >= 1 && n <= MAX_SAMPLES) setCount(n);
                e.currentTarget.value = String(n >= 1 && n <= MAX_SAMPLES ? n : count);
              }}
            />
            <input
              type="range"
              aria-label="Number of samples slider"
              aria-valuetext={`${count} samples`}
              min={0}
              max={COUNTS.length - 1}
              disabled={!showSamples}
              value={nearestStop(count)}
              onInput={(e) => setCount(COUNTS[e.currentTarget.valueAsNumber]!)}
            />
            <button type="button" aria-label="Redraw samples" disabled={!showSamples} onClick={() => setDraws(newDraws())}>
              Redraw
            </button>
          </div>
          <div class="actions">
            <button type="button" aria-pressed={!!kept} onClick={() => setKept(kept ? null : values)}>
              {kept ? 'Stop comparing' : 'Keep to compare'}
            </button>
            <button type="button" onClick={recentre}>
              Re-centre
            </button>
            <p class="small">Drag the plot to move it, or an axis's arrows to stretch it.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Reading({ dist, values, x }: { dist: Distribution; values: Values; x: number }) {
  if (dist.kind !== 'bivariate') return <strong>{dist.cdf(x, values).toFixed(3)}</strong>;
  const { mean, sd } = dist.given(x, values);
  return (
    <>
      Then y has mean <strong>{show(mean)}</strong>, sd <strong>{show(sd)}</strong>
    </>
  );
}
