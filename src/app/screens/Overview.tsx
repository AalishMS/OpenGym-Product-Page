import { Plus, Smartphone, Trophy } from 'lucide-react';
import { useMemo } from 'react';
import { useRecords, useTraining } from '../data/hooks';
import { openDrafts, sessionDate } from '../data/selectors';
import { recordTitle, sessionStatistics, weekStreak } from '../data/stats';
import { countOf, formatDay, formatDaysAgo, monthName, weekdayLetter, weekdayName, weekdaysFrom } from '../lib/format';
import { navigate } from '../lib/router';
import { planVars, useDark } from '../lib/theme';
import { addDays, sameDay, startOfDay, startOfWeek } from '../lib/time';
import { Heatmap, type HeatCell } from '../ui/charts';
import { Button, EmptyState, PageHeader } from '../ui/kit';
import { Link } from '../ui/Link';
import { describeRecord, exerciseLine, formatVolume, planPosition } from './describe';

const HEATMAP_WEEKS = 52;

/** The training at a glance: this week, each plan's place, the latest workouts and records. */
export function Overview() {
  const { data, splitId, plans, sessions, catalog, unit, settings } = useTraining();
  const records = useRecords();
  const dark = useDark();
  const drafts = openDrafts(data, splitId);

  const view = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeek(now, settings.weekStart);
    const previous = addDays(weekStart, -7);
    const stats = new Map(sessions.map((session) => [session.id, sessionStatistics(catalog, session)]));
    const inWeek = sessions.filter((session) => sessionDate(session) >= weekStart);
    const lastWeek = sessions.filter((session) => sessionDate(session) >= previous && sessionDate(session) < weekStart);
    const sum = (list: typeof sessions, pick: 'volume' | 'sets') => list.reduce((total, session) => total + stats.get(session.id)![pick], 0);
    const monthAgo = addDays(startOfDay(now), -28);

    const byDay = new Map<number, { workouts: number; sets: number }>();
    for (const session of sessions) {
      const day = startOfDay(sessionDate(session)).getTime();
      const entry = byDay.get(day) ?? { workouts: 0, sets: 0 };
      entry.workouts++;
      entry.sets += stats.get(session.id)!.sets;
      byDay.set(day, entry);
    }
    const first = addDays(weekStart, -(HEATMAP_WEEKS - 1) * 7);
    const months = new Map<number, string>();
    const weeks: (HeatCell | null)[][] = [];
    for (let week = 0; week < HEATMAP_WEEKS; week++) {
      const cells: (HeatCell | null)[] = [];
      for (let day = 0; day < 7; day++) {
        const date = addDays(first, week * 7 + day);
        if (date > now) {
          cells.push(null);
          continue;
        }
        if (date.getDate() <= 7 && day === 0) months.set(week, monthName(date));
        const entry = byDay.get(date.getTime());
        cells.push({
          date,
          value: entry?.sets ?? 0,
          title: entry
            ? `${formatDay(date, now)}: ${countOf(entry.workouts, 'workout')}, ${countOf(entry.sets, 'set')}`
            : `${formatDay(date, now)}: rest`,
        });
      }
      weeks.push(cells);
    }
    const lastByPlan = new Map<string, Date>();
    for (const session of sessions) {
      if (session.plan_id && !lastByPlan.has(session.plan_id)) lastByPlan.set(session.plan_id, sessionDate(session));
    }
    const days = Array.from({ length: 7 }, (_, offset) => {
      const date = addDays(weekStart, offset);
      return { date, sessions: inWeek.filter((session) => sameDay(sessionDate(session), date)).reverse() };
    });
    return {
      now,
      days,
      stats,
      workouts: inWeek.length,
      sets: sum(inWeek, 'sets'),
      volume: sum(inWeek, 'volume'),
      lastVolume: sum(lastWeek, 'volume'),
      streak: weekStreak(sessions, settings.weekStart, now),
      recentRecords: records.filter((event) => sessionDate(event.session) >= monthAgo).length,
      weeks,
      months,
      lastByPlan,
      trainedToday: sessions.some((session) => sameDay(sessionDate(session), now)),
    };
  }, [sessions, catalog, settings.weekStart, records]);


  const change = view.lastVolume > 0 ? Math.round(((view.volume - view.lastVolume) / view.lastVolume) * 100) : null;

  return (
    <div className="og-page">
      <PageHeader
        title="Overview"
        detail={`${countOf(plans.length, 'plan')}, ${countOf(sessions.length, 'workout')} logged`}
        actions={
          <Button variant="primary" icon={<Plus size={18} />} onClick={() => void navigate('/plans/new')}>
            New plan
          </Button>
        }
      />

      {drafts.map((draft) => (
        <div className="og-banner" key={draft.id} role="status">
          <Smartphone size={18} aria-hidden="true" />
          <span>{draft.plan_name} is being logged on your phone. It appears here when you finish it.</span>
        </div>
      ))}

      <section className="og-tiles" aria-label="This week in figures">
        <div className="og-tile">
          <span className="og-tile__label">Workouts this week</span>
          <span className="og-tile__value">{view.workouts}</span>
          <span className="og-tile__detail">{view.workouts === 0 ? 'None logged yet' : countOf(view.sets, 'set')}</span>
        </div>
        <div className="og-tile">
          <span className="og-tile__label">Volume this week</span>
          <span className="og-tile__value">
            {formatVolume(view.volume, unit).replace(` ${unit}`, '')}
            <small>{unit}</small>
          </span>
          <span className={`og-tile__detail${change !== null && change > 0 ? ' is-up' : ''}`}>
            {change === null ? 'No workouts last week' : `${change > 0 ? '+' : ''}${change}% on last week`}
          </span>
        </div>
        <div className="og-tile">
          <span className="og-tile__label">Week streak</span>
          <span className="og-tile__value">
            {view.streak}
            <small>{view.streak === 1 ? 'week' : 'weeks'}</small>
          </span>
          <span className="og-tile__detail">Weeks in a row with a workout</span>
        </div>
        <div className="og-tile">
          <span className="og-tile__label">Records, last 4 weeks</span>
          <span className="og-tile__value">{view.recentRecords}</span>
          <span className="og-tile__detail">{records.length === 0 ? 'None yet' : `${records.length} in all`}</span>
        </div>
      </section>

      <section className="og-stack" style={{ gap: 14 }} aria-labelledby="og-this-week">
        <h2 className="og-section-title" id="og-this-week">
          This week
          <Link to="/history">History</Link>
        </h2>
        <div className="og-week">
          {view.days.map(({ date, sessions: done }) => {
            const today = sameDay(date, view.now);
            const future = !today && date > view.now;
            return (
              <div className={`og-week__day${today ? ' is-today' : ''}${future ? ' is-future' : ''}`} key={date.getTime()}>
                <span className="og-week__date">
                  <strong>{date.getDate()}</strong>
                  {today ? 'Today' : weekdayName(date).slice(0, 3)}
                </span>
                {done.map((session) => {
                  const stats = view.stats.get(session.id)!;
                  const plan = session.plan_id ? data.plans[session.plan_id] : undefined;
                  return (
                    <Link className="og-week__session" key={session.id} to={`/history/${session.id}`} style={planVars(plan?.plan_color, dark)}>
                      <strong>{session.plan_name}</strong>
                      <span>
                        {stats.sets} sets, {formatVolume(stats.volume, unit)}
                      </span>
                    </Link>
                  );
                })}
                {done.length === 0 && !future && <span className="og-week__rest">{today ? 'Nothing logged yet' : 'Rest'}</span>}
              </div>
            );
          })}
        </div>
      </section>

      <div className="og-columns">
        <div className="og-stack">
          <section className="og-stack" style={{ gap: 14 }}>
            <h2 className="og-section-title">
              Up next
              <Link to="/plans">All plans</Link>
            </h2>
            {plans.length === 0 ? (
              <div className="og-card">
                <EmptyState
                  title="No plans yet"
                  body="A plan is one workout: its exercises and the sets you aim for. Build it here and it is on your phone the next time the app syncs."
                  action={
                    <Button variant="primary" onClick={() => void navigate('/plans/new')}>
                      Create a plan
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="og-up-next">
                {plans.map((plan) => {
                  const position = planPosition(data, plan.id);
                  const last = view.lastByPlan.get(plan.id);
                  return (
                    <Link className="og-up-next__plan" key={plan.id} to={`/plans/${plan.id}`} style={planVars(plan.plan_color, dark)}>
                      <h3>{plan.name}</h3>
                      <p>{exerciseLine(catalog, plan.data.exercises ?? [], 3) || 'No exercises yet'}</p>
                      <span className="og-up-next__foot">
                        <span>{last ? `Done ${formatDaysAgo(last, view.now).toLowerCase()}` : 'Not done yet'}</span>
                        {position && <span className={`og-chip${position.complete ? ' og-chip--accent' : ''}`}>{position.complete ? 'Block complete' : position.text}</span>}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section className="og-stack" style={{ gap: 14 }}>
            <h2 className="og-section-title">
              Training days
              <span className="og-secondary">The last year</span>
            </h2>
            <Heatmap
              weeks={view.weeks}
              weekdayLabels={weekdaysFrom(settings.weekStart).map(weekdayLetter)}
              monthLabels={view.months}
              label={`Training days over the last ${HEATMAP_WEEKS} weeks`}
            />
          </section>
        </div>

        <section className="og-stack" style={{ gap: 14 }}>
          <h2 className="og-section-title">
            Latest records
            <Link to="/stats">Stats</Link>
          </h2>
          <div className="og-card og-list">
            {records.length === 0 && <EmptyState title="No records yet" body="A lift's first workout sets its baseline. Beat it and the record shows here." />}
            {records.slice(0, 8).map((event) => {
              const [first, ...others] = event.achievements;
              return (
                <Link className="og-row" key={`${event.session.id}-${event.exerciseId}`} to={`/stats/${encodeURIComponent(event.exerciseId)}`}>
                  <Trophy size={16} className="og-row__icon" aria-hidden="true" />
                  <span className="og-row__main">
                    <span className="og-row__title">{event.exerciseName}</span>
                    <span className="og-row__detail">
                      {recordTitle(first.type, first.reps)} {describeRecord(first, unit)}
                      {others.length > 0 && `, ${countOf(others.length, 'more best')}`}
                    </span>
                  </span>
                  <span className="og-row__figures">{formatDay(sessionDate(event.session), view.now)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
