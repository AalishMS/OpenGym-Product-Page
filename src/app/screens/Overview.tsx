import { Plus, Smartphone, Trophy } from 'lucide-react';
import { useMemo } from 'react';
import { useRecords, useTraining } from '../data/hooks';
import { openDrafts, sessionDate } from '../data/selectors';
import { recordTitle, sessionStatistics, weekStreak } from '../data/stats';
import { countOf, formatDay, formatDaysAgo, formatMinutes, monthName, weekdayLetter, weekdaysFrom } from '../lib/format';
import { navigate } from '../lib/router';
import { planColor, useDark } from '../lib/theme';
import { addDays, sameDay, startOfDay, startOfWeek } from '../lib/time';
import { Heatmap, type HeatCell } from '../ui/charts';
import { Button, EmptyState, PageHeader } from '../ui/kit';
import { Link } from '../ui/Link';
import { describeRecord, durationOf, exerciseLine, formatVolume, planPosition } from './describe';

const HEATMAP_WEEKS = 20;

/** The training at a glance: this week, each plan's place, the latest workouts and records. */
export function Overview() {
  const { data, split, splitId, plans, sessions, catalog, unit, settings } = useTraining();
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
            ? `${formatDay(date, now)} · ${countOf(entry.workouts, 'workout')}, ${countOf(entry.sets, 'set')}`
            : `${formatDay(date, now)} · Rest`,
        });
      }
      weeks.push(cells);
    }
    const lastByPlan = new Map<string, Date>();
    for (const session of sessions) {
      if (session.plan_id && !lastByPlan.has(session.plan_id)) lastByPlan.set(session.plan_id, sessionDate(session));
    }
    return {
      now,
      stats,
      workouts: inWeek.length,
      sets: sum(inWeek, 'sets'),
      volume: sum(inWeek, 'volume'),
      lastVolume: sum(lastWeek, 'volume'),
      streak: weekStreak(sessions, settings.weekStart, now),
      recentRecords: records.filter((event) => sessionDate(event.session) >= monthAgo).reduce((total, event) => total + event.achievements.length, 0),
      allRecords: records.reduce((total, event) => total + event.achievements.length, 0),
      weeks,
      months,
      lastByPlan,
      trainedToday: sessions.some((session) => sameDay(sessionDate(session), now)),
    };
  }, [sessions, catalog, settings.weekStart, records]);

  const recordsBySession = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of records) counts.set(event.session.id, (counts.get(event.session.id) ?? 0) + event.achievements.length);
    return counts;
  }, [records]);

  const change = view.lastVolume > 0 ? Math.round(((view.volume - view.lastVolume) / view.lastVolume) * 100) : null;

  return (
    <div className="og-page">
      <PageHeader
        title="Overview"
        detail={split ? `${split.name} · ${countOf(plans.length, 'plan')}, ${countOf(sessions.length, 'workout')} logged` : undefined}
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

      <section className="og-tiles" aria-label="This week">
        <div className="og-card og-tile">
          <span className="og-tile__label">Workouts this week</span>
          <span className="og-tile__value">{view.workouts}</span>
          <span className="og-tile__detail">{view.workouts === 0 ? 'None logged yet' : countOf(view.sets, 'set')}</span>
        </div>
        <div className="og-card og-tile">
          <span className="og-tile__label">Volume this week</span>
          <span className="og-tile__value">
            {formatVolume(view.volume, unit).replace(` ${unit}`, '')}
            <small>{unit}</small>
          </span>
          <span className={`og-tile__detail${change !== null && change > 0 ? ' is-up' : ''}`}>
            {change === null ? 'No workouts last week' : `${change > 0 ? '+' : ''}${change}% on last week`}
          </span>
        </div>
        <div className="og-card og-tile">
          <span className="og-tile__label">Week streak</span>
          <span className="og-tile__value">
            {view.streak}
            <small>{view.streak === 1 ? 'week' : 'weeks'}</small>
          </span>
          <span className="og-tile__detail">Weeks in a row with a workout</span>
        </div>
        <div className="og-card og-tile">
          <span className="og-tile__label">Records, last 4 weeks</span>
          <span className="og-tile__value">{view.recentRecords}</span>
          <span className="og-tile__detail">{view.allRecords === 0 ? 'None yet' : `${view.allRecords} in all`}</span>
        </div>
      </section>

      <div className="og-columns">
        <div className="og-stack">
          <section className="og-stack" style={{ gap: 12 }}>
            <h2 className="og-section-title">
              Plans
              <Link to="/plans">Manage plans</Link>
            </h2>
            <div className="og-card og-list">
              {plans.length === 0 && (
                <EmptyState
                  title="No plans yet"
                  body="A plan is one workout: its exercises and the sets you aim for. Build it here and it is on your phone the next time the app syncs."
                  action={
                    <Button variant="primary" onClick={() => void navigate('/plans/new')}>
                      Create a plan
                    </Button>
                  }
                />
              )}
              {plans.map((plan) => {
                const position = planPosition(data, plan.id);
                const last = view.lastByPlan.get(plan.id);
                return (
                  <Link className="og-row" key={plan.id} to={`/plans/${plan.id}`}>
                    <span className="og-row__marker" style={{ background: planColor(plan.plan_color, dark) }} />
                    <span className="og-row__main">
                      <span className="og-row__title">{plan.name}</span>
                      <span className="og-row__detail">{exerciseLine(catalog, plan.data.exercises ?? [], 4)}</span>
                    </span>
                    <span className="og-row__figures og-hide-narrow">
                      <span>{last ? formatDaysAgo(last, view.now) : 'Not done yet'}</span>
                    </span>
                    {position && <span className={`og-chip${position.complete ? ' og-chip--accent' : ''}`}>{position.complete ? 'Block complete' : position.text}</span>}
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="og-stack" style={{ gap: 12 }}>
            <h2 className="og-section-title">
              Recent workouts
              <Link to="/history">All history</Link>
            </h2>
            <div className="og-card og-list">
              {sessions.length === 0 && (
                <EmptyState title="Nothing logged yet" body="Workouts are logged in the app, in the gym. Each one appears here once it is finished and synced." />
              )}
              {sessions.slice(0, 6).map((session) => {
                const stats = view.stats.get(session.id)!;
                const duration = durationOf(session);
                const prs = recordsBySession.get(session.id) ?? 0;
                const plan = session.plan_id ? data.plans[session.plan_id] : undefined;
                return (
                  <Link className="og-row" key={session.id} to={`/history/${session.id}`}>
                    <span className="og-row__marker" style={{ background: planColor(plan?.plan_color, dark) }} />
                    <span className="og-row__main">
                      <span className="og-row__title">{session.plan_name}</span>
                      <span className="og-row__detail">
                        {formatDay(sessionDate(session), view.now)} · {formatDaysAgo(sessionDate(session), view.now)}
                        {duration ? ` · ${formatMinutes(duration)}` : ''}
                      </span>
                    </span>
                    {prs > 0 && (
                      <span className="og-pr">
                        <Trophy size={14} aria-hidden="true" />
                        {countOf(prs, 'PR')}
                      </span>
                    )}
                    <span className="og-row__figures">
                      <span>
                        <strong>{stats.sets}</strong> sets
                      </span>
                      <span className="og-hide-narrow">
                        <strong>{formatVolume(stats.volume, unit)}</strong>
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <div className="og-stack">
          <section className="og-card">
            <div className="og-card__header">
              <h2>Training days</h2>
              <span className="og-secondary">Last {HEATMAP_WEEKS} weeks</span>
            </div>
            <div className="og-card__body">
              <Heatmap
                weeks={view.weeks}
                weekdayLabels={weekdaysFrom(settings.weekStart).map(weekdayLetter)}
                monthLabels={view.months}
                label={`Training days over the last ${HEATMAP_WEEKS} weeks`}
              />
            </div>
          </section>

          <section className="og-stack" style={{ gap: 12 }}>
            <h2 className="og-section-title">
              Latest records
              <Link to="/stats">Stats</Link>
            </h2>
            <div className="og-card og-list">
              {records.length === 0 && (
                <EmptyState title="No records yet" body="A lift's first workout sets its baseline. Beat it and the record shows here." />
              )}
              {records.slice(0, 6).map((event) => (
                <Link className="og-row" key={`${event.session.id}-${event.exerciseId}`} to={`/stats/${encodeURIComponent(event.exerciseId)}`}>
                  <span className="og-row__main">
                    <span className="og-row__title">{event.exerciseName}</span>
                    <span className="og-row__detail">
                      {event.achievements.map((record) => `${recordTitle(record.type, record.reps)} ${describeRecord(record, unit)}`).join(' · ')}
                    </span>
                  </span>
                  <span className="og-row__figures">{formatDay(sessionDate(event.session), view.now)}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
