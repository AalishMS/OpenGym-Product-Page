import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { config, mockupData } from '../config';
import { previewPalette, rpeVar } from './previewTone';
import { MockIcon } from './MockIcon';
import { useAccent } from '../accentContext';
import './AppMockup.css';

export type MockScreen = 'plan' | 'log' | 'keypad' | 'progress';
const copy = mockupData.labels;

function StatusBar() {
  return (
    <div className="replica-status">
      <span>{copy.time}</span><i />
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

function ActiveWorkout() {
  const workout = mockupData.activeWorkout;
  const plan = mockupData.plans.find(plan => plan.name === workout.name)!;
  return (
    <div className="replica-active-workout" style={{ '--plan-light': plan.color[0], '--plan-dark': plan.color[1] } as CSSProperties}>
      <i />
      <MockIcon name="timer" />
      <div><small>{workout.status}</small><b>{workout.name}</b></div>
      <strong>{workout.elapsed}</strong>
      <MockIcon name="chevronRight" />
    </div>
  );
}

/** A plan's place in the rotation: its number, in its colour, on the control fill. */
function PlanMarker({ color, number }: { color: string; number: number }) {
  return <span className="replica-plan-marker" style={{ color }}>{number}</span>;
}

function Home({ theme }: { theme: 'light' | 'dark' }) {
  const next = mockupData.nextWorkout;
  const trained: readonly number[] = next.trained;
  const planColor = (index: number) => mockupData.plans[index].color[theme === 'dark' ? 1 : 0];
  return (
    <>
      <header className="replica-home-header">
        <b>{config.brand.wordmark}</b>
        <span className="replica-split-name"><i>/</i>{copy.split}<MockIcon name="chevron" /></span>
      </header>
      <div className="replica-home-body">
        <div className="replica-next-card">
          <div className="replica-next-heading">
            <PlanMarker color={planColor(next.planIndex)} number={next.planIndex + 1} />
            <div>
              <b>{copy.next}</b>
              {/* One segment per plan in its own colour; the plan on offer stands taller. */}
              <div className="replica-split-rail">
                {mockupData.plans.map((plan, i) => (
                  <i key={plan.name} className={i === next.planIndex ? 'current' : ''} style={{ background: planColor(i) }} />
                ))}
              </div>
            </div>
          </div>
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
              <div key={i} className={'today' in day ? 'is-today' : ''}>
                <div className="replica-day-track">
                  <i className={`${'trained' in day ? 'trained' : ''} ${'today' in day ? 'today' : ''}`} />
                </div>
                <span>{day.day}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="replica-plans-heading"><b>{copy.yourPlans}<small>{mockupData.plans.length}</small></b><span>{copy.manage}</span></div>
        <div className="replica-plan-list">
          {mockupData.plans.map((plan, i) => (
            <div className="replica-plan-row" key={plan.name}>
              <PlanMarker color={planColor(i)} number={i + 1} />
              <div>
                <b>{plan.name}</b>
                <p>
                  {i === next.planIndex
                    ? <><em className="replica-plan-status">{copy.next}</em> · </>
                    : trained.includes(i) && <><em className="replica-plan-status replica-plan-status--done"><MockIcon name="check" />{copy.done}</em> · </>}
                  {plan.summary}
                </p>
              </div>
              <MockIcon name="play" />
              <MockIcon name="more" />
            </div>
          ))}
        </div>
      </div>
      <ActiveWorkout />
      <BottomNav />
    </>
  );
}

interface SetEntry { set: number; weight: number; reps: number; previous: string; rpe: number }
function SetTable({ sets, editing = -1 }: { sets: readonly SetEntry[]; editing?: number }) {
  return (
    <div className="replica-set-table">
      <div className="replica-set-head">
        {[copy.set, copy.previous, copy.kg, copy.reps, copy.rpe].map(label => <span key={label}>{label}</span>)}
      </div>
      {sets.map((set, i) => (
        <div className="replica-set-line" key={set.set}>
          <span>{set.set}</span><span className="replica-prev">{set.previous}</span>
          <b className={i === editing ? 'editing' : ''}>{set.weight}</b><b>{set.reps}</b>
          <span className="replica-rpe" style={{ color: rpeVar(set.rpe) }}>@{set.rpe}</span>
        </div>
      ))}
    </div>
  );
}

const KEYS = ['+2.5', '1', '2', '3', 'RPE', '−2.5', '4', '5', '6', 'NEXT', '+1', '7', '8', '9', '−1', '.', '0', 'Delete', 'Hide'];
const KEY_KINDS: Partial<Record<string, string>> = {
  '+2.5': 'accent', '−2.5': 'accent', '+1': 'step', '−1': 'step', RPE: 'label', NEXT: 'next',
};

function Keypad() {
  const entry = mockupData.keypad;
  return (
    <div className="replica-keypad">
      <p className="replica-keypad-context"><b>{copy.set} {entry.set}</b> · {entry.field}</p>
      <div className="replica-keypad-row">
        <p className="replica-keypad-value">{entry.value}</p>
        <span className="replica-keypad-copy"><MockIcon name="copy" />{entry.copyTo}</span>
        <MockIcon name="check" />
      </div>
      <div className="replica-key-grid">
        {KEYS.map(value => {
          const kind = KEY_KINDS[value];
          return (
            <span key={value} className={`replica-key ${kind ? `replica-key--${kind}` : ''}`}>
              {value === 'Delete' ? <MockIcon name="delete" /> : value === 'Hide' ? <MockIcon name="keyboard" /> : value === 'NEXT' ? copy.nextKey : value}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Workout({ keypad }: { keypad: boolean }) {
  const planIndex = mockupData.plans.findIndex(plan => plan.name === mockupData.workout.planName);
  const planColor = mockupData.plans[planIndex].color;
  const editing = mockupData.keypad.set - 1;
  return (
    <>
      <header className="replica-workout-header" style={{ '--plan-light': planColor[0], '--plan-dark': planColor[1] } as CSSProperties}>
        <MockIcon name="back" />
        <div className="replica-workout-title"><b>{mockupData.workout.planName}</b><p>{copy.block} · {copy.week} {mockupData.workoutWeek}<span className="replica-workout-time">{mockupData.workoutTime[keypad ? 'keypad' : 'log']}</span></p></div>
        <span className="replica-workout-pause" aria-label={copy.pause}><MockIcon name="pause" /></span><span className="replica-workout-finish"><MockIcon name="check" />{copy.finish}</span><MockIcon name="menu" />
      </header>
      <div className="replica-plan-tabs">
        {mockupData.plans.map((plan, i) => <span key={plan.name} className={i === planIndex ? 'selected' : ''}>{plan.name}</span>)}
      </div>
      <div className="replica-workout-list">
        {mockupData.workout.exercises.map((exercise, i) => (
          <div className="replica-exercise" key={exercise.name}>
            <div className="replica-exercise-heading"><b>{exercise.name}</b><MockIcon name="more" /></div>
            <SetTable sets={exercise.sets} editing={keypad && i === 0 ? editing : -1} />
            <div className="replica-add-set"><MockIcon name="plus" />{copy.addSet}</div>
          </div>
        ))}
      </div>
      <div className="replica-block-strip">
        <span className="replica-block-chip"><MockIcon name="layers" /><b>{copy.block}</b><MockIcon name="chevronUp" /></span>
        {mockupData.visibleWeeks.map(week => <span key={week} className={`replica-week-tab ${week === mockupData.workoutWeek ? 'selected' : ''}`}>{copy.week} {week}</span>)}
        <MockIcon name="plus" />
      </div>
      {keypad && <Keypad />}
    </>
  );
}

function Statistics() {
  const stats = mockupData.statistics;
  const trainingDays: readonly number[] = stats.trainingDays;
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
            <strong className="replica-week-value">{stats.selectedValue}</strong>
            <p className="replica-week-compare">{stats.weightTitle}<b>{stats.comparison}</b></p>
            <p className="replica-volume-unit"><span>{stats.chartLabel}</span><span>{stats.chartMax}</span></p>
            <div className="replica-volume-chart">
              <div className="replica-volume-axis">
                {[0, 1, 2].map(line => <div key={line}><i /></div>)}
              </div>
              <div className="replica-volume-bars">
                {stats.weeks.map(week => (
                  <div key={week.label} className={'selected' in week ? 'selected' : ''}>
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
            <div className="replica-calendar-months">{stats.months.map(month => <span key={month}>{month}</span>)}</div>
            <div className="replica-calendar-chart">
              <div className="replica-calendar-days">{stats.days.map((day, i) => <span key={i}>{day}</span>)}</div>
              <div className="replica-calendar-cells">
                {Array.from({ length: 161 }, (_, i) => <i key={i} className={`${trainingDays.includes(i) ? 'trained' : ''} ${i === 157 ? 'today' : ''}`} />)}
              </div>
            </div>
            <p><i className="trained" />{stats.calendarCaption}<i className="today" />{stats.todayLabel}</p>
          </div>
        </div>
      </div>
      <ActiveWorkout />
      <BottomNav stats />
    </>
  );
}

/** 432 × 960 logical pixels, matching the 1080 × 2400 app captures. */
export function AppMockup({ screen = 'plan', theme = 'light', accent: accentProp }: {
  screen?: MockScreen; theme?: 'light' | 'dark'; accent?: string;
}) {
  const { accent: siteAccent } = useAccent();
  const accent = accentProp ?? siteAccent.seed;
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const element = host.current!;
    const update = () => setScale(element.clientWidth / 432);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const palette = previewPalette(accent, theme === 'dark');
  const style = Object.fromEntries(Object.entries(palette).map(([key, value]) => [`--replica-${key}`, value])) as CSSProperties;
  return (
    <div ref={host} className={`mock-app mock-app--${theme}`} style={style} role="img" aria-label={`${theme} ${mockupData.screenLabels[screen]} OpenGym preview with sample data`}>
      <div className={`replica-canvas replica-canvas--${screen}`} style={{ transform: `scale(${scale})` }}>
        <StatusBar />
        {screen === 'plan' ? <Home theme={theme} /> : screen === 'progress' ? <Statistics /> : <Workout keypad={screen === 'keypad'} />}
        <i className="replica-gesture" />
      </div>
    </div>
  );
}
