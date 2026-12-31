import { ArrowDown, ArrowLeft, ArrowUp, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRecords, useTraining } from '../data/hooks';
import { sessionDate, weeksOf } from '../data/selectors';
import {
  blockStatistics,
  exerciseProgress,
  liftSummaries,
  METRICS,
  PERIODS,
  recordTitle,
  sessionStatistics,
  sessionsInPeriod,
  weeklyTraining,
  type Metric,
  type Period,
} from '../data/stats';
import { countOf, formatDay, formatMinutes, formatNumber, kilogramsToUnit, monthName } from '../lib/format';
import { navigate } from '../lib/router';
import { ColumnChart, Sparkline, TrendChart } from '../ui/charts';
import { EmptyState, IconButton, PageHeader, Segmented, Select } from '../ui/kit';
import { Link } from '../ui/Link';
import { describeOtherBests, describePrevious, describeRecord, describeSet, durationOf, fallbackLabel, formatMetric, formatVolume } from './describe';

const periodOptions = PERIODS.map((period) => ({ value: period.id, label: period.short }));
const MEASURES = [
  { value: 'volume', label: 'Volume' },
  { value: 'sets', label: 'Sets' },
  { value: 'workouts', label: 'Workouts' },
] as const;
type Measure = (typeof MEASURES)[number]['value'];
type SortKey = 'name' | 'group' | 'workouts' | 'change';

/** The split's training in numbers: totals, the weekly trend, each lift, each block and the records. */
export function Stats() {
  const { data, split, sessions, blocks, catalog, unit, settings } = useTraining();
  const records = useRecords();
  const [period, setPeriod] = useState<Period>('twelveWeeks');
  const [measure, setMeasure] = useState<Measure>('volume');
  const [metric, setMetric] = useState<Metric>('estimatedOneRepMax');
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'change', descending: true });
  const weeks = PERIODS.find((entry) => entry.id === period)!.weeks;

  const inPeriod = useMemo(() => sessionsInPeriod(sessions, period, settings.weekStart), [sessions, period, settings.weekStart]);
  const totals = useMemo(() => {
    let sets = 0;
    let volume = 0;
    let seconds = 0;
    for (const session of inPeriod) {
      const stats = sessionStatistics(catalog, session);
      sets += stats.sets;
      volume += stats.volume;
      seconds += durationOf(session) ?? 0;
    }
    const ids = new Set(inPeriod.map((session) => session.id));
    const periodRecords = records.filter((event) => ids.has(event.session.id));
    return { sets, volume, seconds, periodRecords };
  }, [inPeriod, catalog, records]);
  const weekly = useMemo(() => weeklyTraining(catalog, sessions, settings.weekStart, { weeks }), [catalog, sessions, settings.weekStart, weeks]);
  const lifts = useMemo(() => liftSummaries(catalog, inPeriod, metric), [catalog, inPeriod, metric]);
  const blockStats = useMemo(
    () => blockStatistics(catalog, data, sessions, blocks, (id) => weeksOf(data, id), records),
    [catalog, data, sessions, blocks, records],
  );

  const now = new Date();
  const columns = weekly.map((week, index) => {
    const value = measure === 'volume' ? kilogramsToUnit(week.volume, unit) : measure === 'sets' ? week.sets : week.workouts;
    // Label the first week of each month, sparsely enough to stay apart.
    const startsMonth = week.weekStart.getDate() <= 7;
    const every = weekly.length > 60 ? 3 : 1;
    return {
      key: String(week.weekStart.getTime()),
      title: `Week of ${formatDay(week.weekStart, now)}`,
      value,
      tick: startsMonth && week.weekStart.getMonth() % every === 0 ? monthName(week.weekStart) : undefined,
      current: index === weekly.length - 1,
    };
  });
  const formatMeasure = (value: number) =>
    measure === 'volume' ? `${formatNumber(value)} ${unit}` : measure === 'sets' ? countOf(Math.round(value), 'set') : countOf(Math.round(value), 'workout');

  if (sessions.length === 0) {
    return (
      <div className="og-page">
        <PageHeader title="Stats" detail={split?.name} />
        <div className="og-card">
          <EmptyState title="No workouts to chart yet" body="Log a workout in the app and its numbers show up here: volume, each lift's progress and your records." />
        </div>
      </div>
    );
  }

  const periodLabel = PERIODS.find((entry) => entry.id === period)!.label;
  const rows = lifts.map((lift) => {
    const { progress } = lift;
    const current = progress.currentValue ?? 0;
    const change = progress.change;
    const first = change === null ? null : current - change;
    const percent = change === null || !first ? null : (change / Math.abs(first)) * 100;
    const better = change !== null && change !== 0 && (progress.lowerIsBetter ? change < 0 : change > 0);
    return { lift, current, change, percent, better, group: catalog.get(lift.exerciseId)?.category ?? '' };
  });
  const direction = sort.descending ? -1 : 1;
  rows.sort((a, b) => {
    switch (sort.key) {
      case 'name':
        return direction * a.lift.exerciseName.localeCompare(b.lift.exerciseName);
      case 'group':
        return direction * (a.group.localeCompare(b.group) || a.lift.exerciseName.localeCompare(b.lift.exerciseName));
      case 'workouts':
        return direction * (a.lift.progress.points.length - b.lift.progress.points.length);
      case 'change':
        return direction * ((a.percent ?? -Infinity) - (b.percent ?? -Infinity));
    }
  });
  const header = (key: SortKey, label: string, numeric = false) => (
    <th className={numeric ? 'is-number' : undefined} aria-sort={sort.key === key ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
      <button
        type="button"
        className="og-table__sort"
        onClick={() => setSort((current) => ({ key, descending: current.key === key ? !current.descending : key !== 'name' && key !== 'group' }))}
      >
        {label}
        {sort.key === key && (sort.descending ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />)}
      </button>
    </th>
  );

  return (
    <div className="og-page">
      <PageHeader title="Stats" detail={periodLabel} actions={<Segmented label="Period" value={period} options={periodOptions} onChange={setPeriod} />} />

      <section className="og-tiles" aria-label="Totals">
        <div className="og-tile">
          <span className="og-tile__label">Workouts</span>
          <span className="og-tile__value">{inPeriod.length}</span>
        </div>
        <div className="og-tile">
          <span className="og-tile__label">Sets</span>
          <span className="og-tile__value">{formatNumber(totals.sets)}</span>
        </div>
        <div className="og-tile">
          <span className="og-tile__label">Volume</span>
          <span className="og-tile__value">
            {formatNumber(kilogramsToUnit(totals.volume, unit))}
            <small>{unit}</small>
          </span>
        </div>
        <div className="og-tile">
          <span className="og-tile__label">Time trained</span>
          <span className="og-tile__value">{totals.seconds > 0 ? formatMinutes(totals.seconds) : '–'}</span>
        </div>
        <div className="og-tile">
          <span className="og-tile__label">Records</span>
          <span className="og-tile__value">{totals.periodRecords.length}</span>
        </div>
      </section>

      <div className="og-stats-top">
        <section className="og-card">
          <div className="og-card__header">
            <h2>Each week</h2>
            <Segmented label="Measure" value={measure} options={MEASURES} onChange={setMeasure} />
          </div>
          <div className="og-card__body">
            <ColumnChart columns={columns} height={280} format={formatMeasure} label={`${MEASURES.find((entry) => entry.value === measure)!.label} per week`} />
          </div>
        </section>

        <section className="og-stack" style={{ gap: 14 }}>
          <h2 className="og-section-title">
            Blocks
            <Link to="/splits">Manage blocks</Link>
          </h2>
          {blockStats.map((stats) => (
            <div className="og-card og-block" key={stats.block.id}>
              <div className="og-block__head">
                <h3>{stats.block.name}</h3>
                <span className="og-secondary">
                  {stats.firstDate && stats.lastDate
                    ? `${formatDay(stats.firstDate, now)} to ${formatDay(stats.lastDate, now)}`
                    : `${countOf(stats.weeks.length, 'week')}, not started`}
                </span>
              </div>
              <div className="og-block__weeks" aria-hidden="true">
                {stats.weeks.map((week) => (
                  <span
                    key={week.number}
                    className={`og-block__week${week.workouts > 0 ? ' is-done' : ''}${week.weekId !== null && week.weekId === stats.latestWeekId ? ' is-latest' : ''}`}
                    title={`Week ${week.number}: ${countOf(week.workouts, 'workout')}, ${countOf(week.sets, 'set')}`}
                  >
                    {week.number}
                  </span>
                ))}
              </div>
              <div className="og-block__figures og-figures">
                <span>
                  <strong>{stats.workouts}</strong> workouts
                </span>
                <span>
                  <strong>{formatNumber(stats.sets)}</strong> sets
                </span>
                <span>
                  <strong>{formatVolume(stats.volume, unit)}</strong>
                </span>
                <span>
                  <strong>{stats.records}</strong> records
                </span>
              </div>
              {stats.gains.length > 0 && (
                <p className="og-block__gains">
                  {stats.gains.slice(0, 3).map((gain) => (
                    <span key={gain.exerciseId}>
                      {gain.exerciseName} <strong className="og-up">+{gain.percent.toFixed(gain.percent < 10 ? 1 : 0)}%</strong>
                    </span>
                  ))}
                </p>
              )}
            </div>
          ))}
        </section>
      </div>

      <section className="og-stack" style={{ gap: 14 }}>
        <div className="og-section-title">
          <span>
            Lifts
            <span className="og-section-title__note">{METRICS.find((entry) => entry.id === metric)!.description}</span>
          </span>
          <Select aria-label="Measure for lifts" value={metric} onChange={(event) => setMetric(event.target.value as Metric)} style={{ width: 'auto' }}>
            {METRICS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </Select>
        </div>
        {rows.length === 0 ? (
          <div className="og-card">
            <EmptyState title="No lifts in this period" body="Choose a longer period to see them." />
          </div>
        ) : (
          <div className="og-card og-table-wrap">
            <table className="og-table">
              <thead>
                <tr>
                  {header('name', 'Lift')}
                  {header('group', 'Group')}
                  {header('workouts', 'Workouts', true)}
                  <th className="og-hide-narrow">Over {periodLabel.toLowerCase()}</th>
                  <th className="is-number">Now</th>
                  {header('change', 'Change', true)}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ lift, current, change, percent, better, group }) => {
                  const { progress } = lift;
                  const to = `/stats/${encodeURIComponent(lift.exerciseId)}`;
                  return (
                    <tr key={lift.exerciseId} onClick={() => void navigate(to)}>
                      <th scope="row">
                        <Link to={to} onClick={(event) => event.stopPropagation()}>
                          {lift.exerciseName}
                        </Link>
                        {fallbackLabel(progress.fallback) && <span className="og-secondary"> {fallbackLabel(progress.fallback)}</span>}
                      </th>
                      <td className="og-secondary">{group}</td>
                      <td className="is-number og-num">{progress.points.length}</td>
                      <td className="og-hide-narrow og-table__trend">
                        <Sparkline width={220} height={30} values={progress.points.map((point) => (progress.lowerIsBetter ? -point.value : point.value))} />
                      </td>
                      <td className="is-number og-num og-table__now">{formatMetric(current, metric, progress.fallback, unit)}</td>
                      <td className={`is-number og-num${better ? ' og-up' : ''}`}>
                        {change === null || change === 0 ? (
                          <span className="og-secondary">No change</span>
                        ) : (
                          <>
                            {change > 0 ? '+' : '−'}
                            {formatMetric(Math.abs(change), metric, progress.fallback, unit)}
                            {percent !== null && <small> {`${percent > 0 ? '+' : '−'}${Math.abs(percent).toFixed(Math.abs(percent) < 10 ? 1 : 0)}%`}</small>}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="og-stack" style={{ gap: 14 }}>
        <h2 className="og-section-title">Records in {periodLabel.toLowerCase()}</h2>
        {totals.periodRecords.length === 0 ? (
          <div className="og-card">
            <EmptyState title="No records in this period" />
          </div>
        ) : (
          <div className="og-records">
            {totals.periodRecords.slice(0, 18).map((event) => (
              <Link className="og-record" key={`${event.session.id}-${event.exerciseId}`} to={`/history/${event.session.id}`}>
                <span className="og-record__head">
                  <strong>{event.exerciseName}</strong>
                  <span>{formatDay(sessionDate(event.session), now)}</span>
                </span>
                {event.achievements.map((record, index) => (
                  <span className="og-record__line" key={index}>
                    <span>{recordTitle(record.type, record.reps)}</span>
                    <span className="og-num">{describeRecord(record, unit)}</span>
                  </span>
                ))}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** One lift over time: its line for a chosen measure, its best set and every record it earned. */
export function LiftDetail({ exerciseId }: { exerciseId: string }) {
  const { sessions, catalog, unit } = useTraining();
  const records = useRecords();
  const [metric, setMetric] = useState<Metric>('estimatedOneRepMax');
  const id = catalog.canonicalId(exerciseId);
  const definition = catalog.get(id);
  const progress = useMemo(() => exerciseProgress(catalog, sessions, id, metric), [catalog, sessions, id, metric]);
  const own = useMemo(() => records.filter((event) => event.exerciseId === id), [records, id]);
  const timed = catalog.isTimed(id, id);
  const now = new Date();
  const name = definition?.name ?? progress.points[0]?.session.data.exercises.find((exercise) => catalog.identity(exercise.name, exercise.exerciseId) === id)?.name ?? 'Exercise';
  const format = (value: number) => formatMetric(value, metric, progress.fallback, unit);
  const change = progress.change;
  const better = change !== null && change !== 0 && (progress.lowerIsBetter ? change < 0 : change > 0);
  const label = fallbackLabel(progress.fallback) ?? METRICS.find((entry) => entry.id === metric)!.label;
  // Reps, sets and holds are plotted as they are; everything else is a weight in kilograms.
  const weighed =
    progress.fallback === 'assistance' ||
    (progress.fallback !== 'bestReps' && progress.fallback !== 'bestTime' && metric !== 'totalReps' && metric !== 'totalSets');

  return (
    <div className="og-page">
      <PageHeader
        back={
          <IconButton label="Back" className="og-back" onClick={() => void navigate('/stats')}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        title={name}
        detail={definition ? `${definition.category}${timed ? ', timed' : ''}` : undefined}
        actions={
          <Select aria-label="Measure" value={metric} onChange={(event) => setMetric(event.target.value as Metric)}>
            {METRICS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </Select>
        }
      />
      {progress.points.length === 0 ? (
        <div className="og-card">
          <EmptyState
            title="Nothing to chart for this measure"
            body={metric === 'estimatedOneRepMax' ? 'An estimated 1RM needs a set with added weight of 20 reps or fewer.' : 'This lift has no logged sets in this split.'}
          />
        </div>
      ) : (
        <>
          <section className="og-tiles" aria-label="Summary">
            <div className="og-card og-tile">
              <span className="og-tile__label">Latest</span>
              <span className="og-tile__value og-tile__value--text">{format(progress.currentValue ?? 0)}</span>
            </div>
            <div className="og-card og-tile">
              <span className="og-tile__label">Change since first</span>
              <span className={`og-tile__value og-tile__value--text${better ? ' og-up' : ''}`}>
                {change === null || change === 0 ? '–' : `${change > 0 ? '+' : '−'}${format(Math.abs(change))}`}
              </span>
            </div>
            <div className="og-card og-tile">
              <span className="og-tile__label">Best set</span>
              <span className="og-tile__value og-tile__value--text">
                {progress.bestSetReps === null ? '–' : describeSet({ weight: progress.bestSetWeight ?? 0, reps: progress.bestSetReps }, unit, timed)}
              </span>
            </div>
            <div className="og-card og-tile">
              <span className="og-tile__label">Workouts</span>
              <span className="og-tile__value">{progress.points.length}</span>
            </div>
          </section>

          <section className="og-card">
            <div className="og-card__header">
              <h2>{label}</h2>
              <span className="og-secondary">{progress.lowerIsBetter ? 'Lower is better' : 'Each workout'}</span>
            </div>
            <div className="og-card__body">
              <TrendChart
                label={`${label} of ${name} per workout`}
                format={format}
                scale={weighed ? kilogramsToUnit(1, unit) : 1}
                points={progress.points.map((point) => ({
                  key: point.session.id,
                  date: sessionDate(point.session),
                  value: point.value,
                  title: formatDay(sessionDate(point.session), now),
                  detail: describeSet({ weight: point.bestSetWeight, reps: point.bestSetReps }, unit, timed),
                }))}
              />
            </div>
          </section>

          <div className="og-columns">
            <section className="og-stack" style={{ gap: 12 }}>
              <h2 className="og-section-title">Workouts</h2>
              <div className="og-card og-list">
                {[...progress.points].reverse().slice(0, 20).map((point) => (
                  <Link className="og-row" key={point.session.id} to={`/history/${point.session.id}`}>
                    <span className="og-row__main">
                      <span className="og-row__title">{formatDay(sessionDate(point.session), now)}</span>
                      <span className="og-row__detail">
                        {point.session.plan_name}, best set {describeSet({ weight: point.bestSetWeight, reps: point.bestSetReps }, unit, timed)}
                      </span>
                    </span>
                    <span className="og-row__figures">
                      <strong>{format(point.value)}</strong>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
            <section className="og-stack" style={{ gap: 12 }}>
              <h2 className="og-section-title">Records</h2>
              <div className="og-card og-list">
                {own.length === 0 && <EmptyState title="No records yet" body="The first workout of a lift sets its baseline." />}
                {own.slice(0, 20).map((event) => {
                  const [first, ...others] = event.achievements;
                  return (
                    <Link className="og-row" key={event.session.id} to={`/history/${event.session.id}`}>
                      <Trophy size={16} className="og-pr" aria-hidden="true" />
                      <span className="og-row__main">
                        <span className="og-row__title">
                          {recordTitle(first.type, first.reps)}: {describeRecord(first, unit)}
                        </span>
                        <span className="og-row__detail">
                          {describeSet({ weight: first.setWeight, reps: first.setReps }, unit, timed)}, was {describePrevious(first, unit)}
                        </span>
                        {others.length > 0 && <span className="og-row__detail og-row__detail--whole">{describeOtherBests(others, unit)}</span>}
                      </span>
                      <span className="og-row__figures">{formatDay(sessionDate(event.session), now)}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
