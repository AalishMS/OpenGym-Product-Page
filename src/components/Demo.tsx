import { useEffect, useRef, useState } from 'react';
import { config } from '../config';
import { oneRepMax, recordAt, type LoggedSet } from '../records';
import { LOAD_STEP, BAR_KG, MAX_LOAD, formatKg, typeAxes } from '../stage/plates';
import { useReducedMotion } from '../useReducedMotion';
import { updateVisit } from '../visit';
import { AnimatedNumber } from './AnimatedNumber';
import { PlateBar, type PlateBarHandle } from './PlateBar';
import { RollingFigure } from './RollingFigure';
import { StepButton } from './StepButton';
import './Demo.css';

const demo = config.loggingDemo;

const bestPrevious = Math.max(...demo.previous.map(oneRepMax));

interface DemoSet extends LoggedSet { done: boolean }
const freshSets = (): DemoSet[] => demo.previous.map((set) => ({ ...set, done: false }));

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const SETTLE = 'cubic-bezier(0.3, 0, 0.1, 1)';

export function Demo() {
  const [sets, setSets] = useState(freshSets);
  const [rest, setRest] = useState(0);
  const reduced = useReducedMotion();
  const bar = useRef<PlateBarHandle>(null);
  const standing = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLParagraphElement>(null);
  const slots = useRef<(HTMLElement | null)[]>([]);
  const flying = useRef<HTMLSpanElement>(null);

  const active = sets.findIndex((set) => !set.done);
  const finished = active === -1;
  // The bar keeps the last set's plates once the workout is over.
  const current = sets[finished ? sets.length - 1 : active];
  const done = sets.filter((set) => set.done);
  const volume = done.reduce((total, set) => total + set.weight * set.reps, 0);
  const topE1rm = Math.max(0, ...done.map(oneRepMax));
  // Sets are logged in order, so a set has the same place in `done` as in `sets`.
  const record = recordAt(done, demo.previous);

  useEffect(() => {
    if (rest <= 0) return;
    const timer = window.setTimeout(() => setRest((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [rest]);

  // The closing section reads these back as a workout summary.
  useEffect(() => {
    updateVisit({ sets: done, record: done[record] ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `done` is derived from `sets`
  }, [sets]);

  const change = (field: 'weight' | 'reps', by: number) =>
    setSets((all) => all.map((set, i) => {
      if (i !== all.findIndex((each) => !each.done)) return set;
      const [least, most] = field === 'weight' ? [BAR_KG, MAX_LOAD] : [1, demo.maxReps];
      return { ...set, [field]: Math.min(most, Math.max(least, set[field] + by)) };
    }));

  /** Carries the logged set from the bar down into its place in the table. */
  const carry = (index: number) => {
    const slot = slots.current[index];
    const from = figure.current?.getBoundingClientRect();
    const to = slot?.getBoundingClientRect();
    const ghost = flying.current;
    if (reduced || !from || !slot || !to || !ghost) return;
    ghost.textContent = `${formatKg(current.weight)} × ${current.reps}`;
    ghost.style.fontVariationSettings = typeAxes(current.weight);
    const box = ghost.getBoundingClientRect();
    const size = from.height / box.height;
    const start = `translate(${from.left - box.left}px, ${from.top - box.top}px) scale(${size})`;
    // Values hang from the right edge of a row on a phone, and from the left of a column.
    const across = getComputedStyle(slot).justifySelf === 'end' ? to.right - box.right : to.left - box.left;
    const end = `translate(${across}px, ${to.top - box.top}px)`;
    ghost.animate(
      [
        { transform: start, opacity: 0 },
        { transform: start, opacity: 1, offset: 0.1 },
        { transform: end, opacity: 1, offset: 0.97 },
        { transform: end, opacity: 0 },
      ],
      { duration: 620, easing: SETTLE },
    );
  };

  const complete = () => {
    if (finished) return;
    carry(active);
    bar.current?.rep();
    navigator.vibrate?.(12);
    setSets((all) => all.map((set, i) => (i === active ? { ...set, done: true } : set)));
    setRest(active < sets.length - 1 ? demo.restSeconds : 0);
  };

  const reset = () => {
    setSets(freshSets());
    setRest(0);
  };

  return (
    <section id="demo" className="demo" data-ground="paper" aria-labelledby="demo-title">
      <div className="demo-head wrap">
        <h2 id="demo-title" className="title title--loads">
          {demo.headline.map((line) => <span key={line}>{line}</span>)}
        </h2>
        <p className="lede">{demo.hint}</p>
      </div>

      <div className="demo-bar">
        <PlateBar ref={bar} rider={standing} kg={current.weight} progress={rest / demo.restSeconds} />
        <div className="demo-set" ref={standing} role="group" aria-label={finished ? demo.finishedLabel : `${demo.exercise}, ${demo.setLabel.toLowerCase()} ${active + 1}`}>
          {finished ? (
            <>
              <p className="demo-finished figure">{demo.finishedLabel}</p>
              <p className="demo-sum figure">{volume.toLocaleString('en-US')} kg <span>{demo.finishedNote}</span></p>
            </>
          ) : (
            <>
              <div className="demo-weight">
                <StepButton kind="minus" label={`Take off ${LOAD_STEP} kilograms`} disabled={current.weight <= BAR_KG} onStep={() => change('weight', -demo.weightStep)} />
                <p ref={figure}>
                  <RollingFigure value={formatKg(current.weight)} kg={current.weight} />
                  <span aria-hidden="true">kg</span>
                </p>
                <StepButton kind="plus" label={`Add ${LOAD_STEP} kilograms`} disabled={current.weight >= MAX_LOAD} onStep={() => change('weight', demo.weightStep)} />
              </div>
              <div className="demo-reps">
                <StepButton kind="minus" label="One rep fewer" disabled={current.reps <= 1} onStep={() => change('reps', -1)} />
                <p>
                  <RollingFigure value={String(current.reps)} />
                  <span aria-hidden="true">{demo.repsLabel}</span>
                </p>
                <StepButton kind="plus" label="One rep more" disabled={current.reps >= demo.maxReps} onStep={() => change('reps', 1)} />
              </div>
              <span className="sr-only" aria-live="polite">{formatKg(current.weight)} kg, {current.reps} {demo.repsLabel}</span>
            </>
          )}
        </div>
      </div>

      <div className="demo-actions wrap">
        {finished ? (
          <button type="button" className="btn btn-quiet" onClick={reset}>{demo.resetLabel}</button>
        ) : (
          <button type="button" className="btn btn-solid" onClick={complete}>{demo.completeLabel} {active + 1}</button>
        )}
        <div className="demo-rest" data-on={rest > 0 || undefined}>
          {rest > 0 && (
            <>
              <span>{demo.restLabel} <b className="figure" role="timer">{formatTime(rest)}</b></span>
              <button type="button" className="link" onClick={() => setRest(0)}>{demo.skipLabel}</button>
            </>
          )}
        </div>
      </div>

      <div className="demo-log wrap">
        <ol className="demo-sets" role="list">
          {sets.map((set, i) => (
            <li key={i} className={`demo-slot ${set.done ? 'is-done' : ''}`} aria-current={i === active ? 'step' : undefined}>
              <span className="demo-slot-name">{demo.setLabel} {i + 1}</span>
              <span className="demo-slot-value figure" ref={(element) => { slots.current[i] = element; }}>
                {set.done ? (
                  <b style={{ fontVariationSettings: typeAxes(set.weight) }}>{formatKg(set.weight)} × {set.reps}</b>
                ) : <i aria-hidden="true">–</i>}
                {i === record && <strong className="stamp">{demo.prLabel}</strong>}
              </span>
              <span className="demo-slot-previous">{demo.previousLabel} {demo.previous[i].weight} × {demo.previous[i].reps}</span>
            </li>
          ))}
        </ol>
        <dl className="demo-totals">
          <div>
            <dt>{demo.volumeLabel}</dt>
            <dd className="figure"><AnimatedNumber value={volume} /> kg</dd>
          </div>
          <div>
            <dt>{demo.e1rmLabel}</dt>
            <dd className="figure"><AnimatedNumber value={topE1rm || bestPrevious} decimals={1} /> kg</dd>
          </div>
        </dl>
        <p className="demo-note">{demo.note}</p>
        <p className="sr-only" aria-live="polite">
          {done.length > 0 && `${done.length} of ${sets.length} sets complete. ${demo.volumeLabel} ${volume} kg.${record >= 0 ? ` ${demo.prLabel}, ${formatKg(done[record].weight)} kg.` : ''}${finished ? ` ${demo.finishedLabel}` : ''}`}
        </p>
      </div>
      <span className="demo-ghost figure" ref={flying} aria-hidden="true" />
    </section>
  );
}
