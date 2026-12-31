import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { animate } from 'framer-motion';
import { config, mockupData } from '../config';
import { planSeedHex, planTone, previewPalette, rpeVar } from './previewTone';
import { MockIcon } from './MockIcon';
import { useAccent } from '../accentContext';
import './AppMockup.css';

export type MockScreen = 'plan' | 'log' | 'keypad' | 'progress';
const copy = mockupData.labels;

/**
 * A replica can play the moment its screen is about: `false` holds it at the
 * start, `true` plays it, and left out it simply stands finished.
 */
type Play = boolean | undefined;
const order = (i: number) => ({ '--i': i }) as CSSProperties;

/** The app's colors take real work to solve, and every render of a screen asks for the same few. */
function solved<T>(solve: (of: string, dark: boolean) => T) {
  const known = new Map<string, T>();
  return (of: string, dark: boolean) => {
    const key = `${of}${dark}`;
    if (!known.has(key)) known.set(key, solve(of, dark));
    return known.get(key)!;
  };
}
const paletteOf = solved((seed, dark) => Object.fromEntries(
  Object.entries(previewPalette(seed, dark)).map(([key, value]) => [`--replica-${key}`, value]),
) as CSSProperties);
const markerOf = solved((slot, dark) => planTone(Number(slot), dark));

const activePlan = mockupData.plans.find((plan) => plan.name === mockupData.workout.planName)!;

function StatusBar({ signal }: { signal?: boolean }) {
  return (
    <div className="replica-status">
      <span>{copy.time}</span>
      {signal !== undefined && <MockIcon name={signal ? 'wifi' : 'wifiOff'} />}
      <i />
    </div>
  );
}

function BottomNav({ stats = false }: { stats?: boolean }) {
  return (
    <div className="replica-nav">
      {(['home', 'history', 'trend', 'settings'] as const).map((icon, i) => (
        <div key={icon} className={(stats ? i === 2 : i === 0) ? 'selected' : ''}>
          <MockIcon name={icon} />
          <span>{[copy.home, copy.history, copy.stats, copy.settings][i]}</span>
        </div>
      ))}
    </div>
  );
}

function ActiveWorkout({ dark }: { dark: boolean }) {
  const workout = mockupData.activeWorkout;
  return (
    <div className="replica-active-workout" style={{ '--active-marker': markerOf(String(activePlan.slot), dark) } as CSSProperties}>
      <i />
      <MockIcon name="timer" />
      <div><small>{workout.status}</small><b>{workout.name}</b></div>
      <strong>{workout.elapsed}</strong>
      <MockIcon name="chevronRight" />
    </div>
  );
}

function Home({ dark }: { dark: boolean }) {
  const next = mockupData.nextWorkout;
  const trained: readonly number[] = next.trained;
  return (
    <>
      <header className="replica-home-header">
        <b>{config.brand.wordmark}</b>
        <span className="replica-split-name"><i>/</i>{copy.split}<MockIcon name="chevron" /></span>
      </header>
      <div className="replica-home-body">
        <div className="replica-next-card">
          <p className="replica-next-heading">
            <span>{copy.next}</span>
            <span>{copy.workout} {next.planIndex + 1} {copy.of} {mockupData.plans.length}</span>
          </p>
          <h2>{next.name}</h2>
          <p className="replica-next-groups">{next.groups}</p>
          <div className="replica-start-workout"><MockIcon name="play" />{copy.startWorkout}</div>
        </div>
        <div className="replica-activity">
          <div className="replica-activity-heading">
            <span>{copy.thisWeek}</span>
            <span>{copy.weeklySummary}<MockIcon name="chevronRight" /></span>
          </div>
          <div className="replica-activity-days">
            {mockupData.activity.map((day, i) => (
              <span key={i} className={`${'trained' in day ? 'trained' : ''} ${'today' in day ? 'today' : ''}`} style={order(i)}>{day.day}</span>
            ))}
          </div>
        </div>
        <div className="replica-plans-heading"><b>{copy.yourPlans}<small>{mockupData.plans.length}</small></b><span>{copy.manage}</span></div>
        <div className="replica-plan-list">
          {mockupData.plans.map((plan, i) => (
            <div className="replica-plan-row" key={plan.name} style={order(i)}>
              {/* A plan's place in the rotation, in its own colour. */}
              <span className="replica-plan-marker" style={{ color: markerOf(String(plan.slot), dark) }}>{i + 1}</span>
              <div>
                <b>{plan.name}</b>
                <p>{plan.summary}</p>
              </div>
              {i === next.planIndex
                ? <em className="replica-plan-status">{copy.next}</em>
                : trained.includes(i) && <MockIcon name="check" />}
              <MockIcon name="more" />
            </div>
          ))}
        </div>
        <div className="replica-new-plan"><MockIcon name="plus" />{copy.newPlan}</div>
      </div>
      <ActiveWorkout dark={dark} />
      <BottomNav />
    </>
  );
}

interface SetEntry { set: number; weight: number; reps: number; previous: string; rpe: number }
/** The set being typed on the keypad, when a table has one. */
interface Editing { index: number; value: string; record: boolean }

/**
 * An exercise's sets. Every row stands filled in from last time; a set that is
 * done trades its number for a check, and the workout's next one is in accent ink.
 */
function SetTable({ sets, done, current, editing }: { sets: readonly SetEntry[]; done: number; current: boolean; editing?: Editing }) {
  return (
    <div className="replica-set-table">
      <div className="replica-set-head">
        {[copy.set, copy.previous, copy.kg, copy.reps, copy.rpe].map(label => <span key={label}>{label}</span>)}
      </div>
      {sets.map((set, i) => (
        <div className="replica-set-line" key={set.set}>
          <span className={`replica-set-number ${i < done ? 'is-done' : current && i === done ? 'is-next' : ''}`}>
            <span><i>{set.set}</i><MockIcon name="check" /></span>
            {i === editing?.index && editing.record && <em><MockIcon name="trophy" /></em>}
          </span>
          <span className="replica-prev">{set.previous}</span>
          <b className={i === editing?.index ? 'editing' : ''}>{i === editing?.index ? editing.value : set.weight}</b><b>{set.reps}</b>
          <span className="replica-rpe" style={{ color: rpeVar(set.rpe) }}>@{set.rpe}</span>
        </div>
      ))}
      <div className="replica-set-actions">
        <span className="replica-add-set"><MockIcon name="plus" />{copy.addSet}</span>
        {/* Filled only where the workout is up to. */}
        {done < sets.length && (
          <span className={`replica-set-done ${current ? 'is-current' : ''}`}><MockIcon name="check" />{copy.set} {done + 1} {copy.done}</span>
        )}
      </div>
    </div>
  );
}

const KEYS = ['+2.5', '1', '2', '3', 'RPE', '−2.5', '4', '5', '6', 'NEXT', '+1', '7', '8', '9', '−1', '.', '0', 'Delete', 'PLATES'];
const KEY_KINDS: Partial<Record<string, string>> = {
  '+2.5': 'accent', '−2.5': 'accent', '+1': 'step', '−1': 'step', RPE: 'label', PLATES: 'label', NEXT: 'next',
};

/**
 * What logging feels like in the app: last session's weight is already filled
 * in, one tap adds a plate, and closing the keys ticks the set off as a record.
 */
const RECORD_SET: readonly [at: number, step: number][] = [[1000, 1], [1170, 2], [1560, 3]];
function useRecordSet(play: Play) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!play) return;
    const timers = RECORD_SET.map(([at, next]) => window.setTimeout(() => setStep(next), at));
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      setStep(0);
    };
  }, [play]);
  const { value, heavier, key } = mockupData.keypad;
  return { value: step < 2 ? value : heavier, pressed: step === 1 ? key : '', record: step > 2 };
}

function Keypad({ value, pressed, record }: { value: string; pressed: string; record: boolean }) {
  const entry = mockupData.keypad;
  return (
    <div className="replica-keypad">
      <p className="replica-keypad-context"><b>{copy.set} {entry.set}</b> · {entry.field}</p>
      <div className="replica-keypad-row">
        <p className="replica-keypad-value">{value}</p>
        <span className="replica-keypad-copy"><MockIcon name="copy" />{entry.copyTo}</span>
        <span className={`replica-keypad-close ${record ? 'is-pressed' : ''}`}><MockIcon name="check" /></span>
      </div>
      <div className="replica-key-grid">
        {KEYS.map(key => {
          const kind = KEY_KINDS[key];
          return (
            <span key={key} className={`replica-key ${kind ? `replica-key--${kind}` : ''} ${key === pressed ? 'is-pressed' : ''}`}>
              {key === 'Delete' ? <MockIcon name="delete" /> : key === 'NEXT' ? copy.nextKey : key === 'PLATES' ? entry.plates : key}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Workout({ keypad, play, logged }: { keypad: boolean; play: Play; logged?: number }) {
  const entry = useRecordSet(keypad ? play : undefined);
  const editing = mockupData.keypad.set - 1;
  const { exercises } = mockupData.workout;
  const done = keypad ? editing + (entry.record ? 1 : 0) : logged ?? mockupData.workout.done;
  return (
    <>
      <header className="replica-workout-header">
        <MockIcon name="back" />
        <div className="replica-workout-title"><b>{mockupData.workout.planName}</b><p>{copy.block} · {copy.week} {mockupData.workoutWeek}<span className="replica-workout-time">{mockupData.workoutTime[keypad ? 'keypad' : 'log']}</span></p></div>
        <span className="replica-workout-pause" aria-label={copy.pause}><MockIcon name="pause" /></span><span className="replica-workout-finish"><MockIcon name="check" />{copy.finish}</span><MockIcon name="menu" />
      </header>
      <div className="replica-plan-tabs">
        {mockupData.plans.map((plan) => <span key={plan.name} className={plan === activePlan ? 'selected' : ''}>{plan.name}</span>)}
      </div>
      <div className="replica-workout-list">
        {exercises.map((exercise, i) => {
          const before = exercises.slice(0, i).reduce((sum, { sets }) => sum + sets.length, 0);
          const own = Math.min(exercise.sets.length, Math.max(0, done - before));
          return (
            <div className="replica-exercise" key={exercise.name}>
              <div className="replica-exercise-heading"><b>{exercise.name}</b><MockIcon name="more" /></div>
              <SetTable
                sets={exercise.sets}
                done={own}
                current={done >= before && own < exercise.sets.length}
                editing={keypad && i === 0 ? { index: editing, ...entry } : undefined}
              />
            </div>
          );
        })}
      </div>
      <div className="replica-block-strip">
        <span className="replica-block-chip"><MockIcon name="layers" /><b>{copy.block}</b><MockIcon name="chevronUp" /></span>
        {mockupData.visibleWeeks.map(week => <span key={week} className={`replica-week-tab ${week === mockupData.workoutWeek ? 'selected' : ''}`}>{copy.week} {week}</span>)}
        <MockIcon name="plus" />
      </div>
      {keypad && <Keypad {...entry} />}
    </>
  );
}

const total = (volume: number) => `${Math.round(volume).toLocaleString('en-US')} ${mockupData.statistics.unit}`;

/** The week's total, counted up from nothing as the bars grow. */
function WeekTotal({ play }: { play: Play }) {
  const { selectedVolume } = mockupData.statistics;
  const figure = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = figure.current!;
    if (!play) {
      element.textContent = total(play === undefined ? selectedVolume : 0);
      return;
    }
    const count = animate(0, selectedVolume, {
      duration: 1.1,
      delay: 0.25,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (value) => { element.textContent = total(value); },
    });
    return () => count.stop();
  }, [play, selectedVolume]);
  return <strong className="replica-week-value" ref={figure}>{total(selectedVolume)}</strong>;
}

const trainingDays: readonly number[] = mockupData.statistics.trainingDays;
/** An empty square for every day before today; the workouts go on top. */
const EVERY_DAY = Array.from({ length: mockupData.statistics.today }, (_, i) => i);

/** Days of the calendar as one shape: 23 weeks of 7, each a rounded square of 12 by 11 with 4 between. */
function Squares({ days, className }: { days: readonly number[]; className: string }) {
  const squares = days.map((i) => `M${Math.floor(i / 7) * 16 + 2} ${(i % 7) * 15}h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z`);
  return <svg className={`replica-calendar-${className}`} viewBox="0 0 364 101" preserveAspectRatio="none"><path d={squares.join('')} /></svg>;
}

function Statistics({ play, dark }: { play: Play; dark: boolean }) {
  const stats = mockupData.statistics;
  return (
    <>
      <header className="replica-page-header">{copy.statistics}</header>
      <div className="replica-stats-tabs">
        {stats.tabs.map((tab, i) => <span key={tab} className={i === 0 ? 'selected' : ''}>{tab}</span>)}
      </div>
      <div className="replica-stats-viewport">
        <div className="replica-stats-body">
          <div className="replica-stats-heading">
            <h3>{stats.weeklyTitle}</h3>
            <span>{stats.allExercises}<MockIcon name="chevron" /></span>
          </div>
          <div className="replica-weekly-training">
            <p className="replica-week-range">{stats.selectedLabel} / {stats.selectedRange}</p>
            <WeekTotal play={play} />
            <p className="replica-week-compare">{stats.volumeTitle}<b>{stats.comparison}</b></p>
            <p className="replica-volume-unit"><span>{stats.chartLabel}</span><span>{stats.chartMax}</span></p>
            <div className="replica-volume-chart">
              <div className="replica-volume-axis">
                {[0, 1, 2].map(line => <div key={line}><i /></div>)}
              </div>
              <div className="replica-volume-bars">
                {stats.weeks.map((week, i) => (
                  <div key={week.label} className={'selected' in week ? 'selected' : 'current' in week ? 'current' : ''} style={order(i)}>
                    <i style={{ height: `${(week.volume / stats.axisMax) * 100}%` }} />
                    <small>{week.label}</small>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="replica-workout-totals">
            {stats.workoutStats.map(stat => <div key={stat.label}><strong>{stat.value}</strong><span>{stat.label}</span></div>)}
          </div>
          <div className="replica-calendar">
            <h3>{stats.calendarTitle}</h3>
            <div className="replica-calendar-months">{stats.months.map(month => <span key={month.label} style={{ gridColumnStart: month.week }}>{month.label}</span>)}</div>
            <div className="replica-calendar-chart">
              <div className="replica-calendar-days">{stats.days.map((day, i) => <span key={i}>{day}</span>)}</div>
              <div className="replica-calendar-cells">
                <Squares className="empty" days={EVERY_DAY} />
                <Squares className="done" days={trainingDays} />
                <Squares className="now" days={[stats.today]} />
              </div>
            </div>
            <p><i className="trained" />{stats.calendarCaption}<i className="today" />{stats.todayLabel}</p>
          </div>
        </div>
      </div>
      <ActiveWorkout dark={dark} />
      <BottomNav stats />
    </>
  );
}

/**
 * 432 × 960 logical pixels, matching the 1080 × 2400 app captures, in the
 * accent and appearance picked for the page. A workout takes its plan's colour
 * in place of the accent, as it does in the app.
 */
export function AppMockup({ screen = 'plan', play, logged, signal }: {
  screen?: MockScreen;
  play?: boolean;
  /** How many of the workout's sets are in; all of them if left out. */
  logged?: number;
  /** Shows a connection, or its absence, in the status bar. */
  signal?: boolean;
}) {
  const { accent, appearance: theme } = useAccent();
  const dark = theme === 'dark';
  const workout = screen === 'log' || screen === 'keypad';
  const style = paletteOf(workout ? planSeedHex(activePlan.slot) : accent.seed, dark);
  return (
    <div className={`mock-app mock-app--${theme} ${play === undefined ? '' : play ? 'is-playing' : 'is-waiting'}`} style={style} role="img" aria-label={`${theme} ${mockupData.screenLabels[screen]} OpenGym preview with sample data`}>
      <div className={`replica-canvas replica-canvas--${screen}`}>
        <StatusBar signal={signal} />
        {screen === 'plan' ? <Home dark={dark} /> : screen === 'progress' ? <Statistics play={play} dark={dark} /> : <Workout keypad={screen === 'keypad'} play={play} logged={logged} />}
        <i className="replica-gesture" />
      </div>
    </div>
  );
}
