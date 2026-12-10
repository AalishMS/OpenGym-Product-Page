import { Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRecords, useTraining } from '../data/hooks';
import { sessionDate, sessionPlace } from '../data/selectors';
import { sessionStatistics } from '../data/stats';
import { countOf, formatMinutes, weekdayName } from '../lib/format';
import { planColor, useDark } from '../lib/theme';
import { Button, EmptyState, PageHeader, Select } from '../ui/kit';
import { Link } from '../ui/Link';
import { durationOf, exerciseLine, formatVolume } from './describe';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PAGE = 60;

/** Every logged workout of the active split, newest first, by month. */
export function History() {
  const { data, split, sessions, catalog, unit } = useTraining();
  const records = useRecords();
  const dark = useDark();
  const [plan, setPlan] = useState('');
  const [shown, setShown] = useState(PAGE);

  const planNames = useMemo(() => [...new Set(sessions.map((session) => session.plan_name))].sort((a, b) => a.localeCompare(b)), [sessions]);
  const recordCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of records) counts.set(event.session.id, (counts.get(event.session.id) ?? 0) + event.achievements.length);
    return counts;
  }, [records]);
  const filtered = plan ? sessions.filter((session) => session.plan_name === plan) : sessions;
  const months = useMemo(() => {
    const groups: { key: string; title: string; sessions: typeof filtered }[] = [];
    for (const session of filtered.slice(0, shown)) {
      const date = sessionDate(session);
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      let group = groups[groups.length - 1];
      if (!group || group.key !== key) {
        group = { key, title: `${MONTHS[date.getMonth()]} ${date.getFullYear()}`, sessions: [] };
        groups.push(group);
      }
      group.sessions.push(session);
    }
    return groups;
  }, [filtered, shown]);

  return (
    <div className="og-page">
      <PageHeader
        title="History"
        detail={split ? `${split.name} · ${countOf(sessions.length, 'workout')}` : undefined}
        actions={
          planNames.length > 1 && (
            <Select
              aria-label="Filter by plan"
              value={plan}
              onChange={(event) => {
                setPlan(event.target.value);
                setShown(PAGE);
              }}
            >
              <option value="">All plans</option>
              {planNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          )
        }
      />
      {sessions.length === 0 && (
        <div className="og-card">
          <EmptyState
            title="Nothing logged yet"
            body="Workouts are logged in the app, in the gym. Each one appears here once it is finished and synced, and you can open it to correct a set or a time."
          />
        </div>
      )}
      {months.map((month) => (
        <section className="og-stack" style={{ gap: 12 }} key={month.key}>
          <h2 className="og-section-title">
            {month.title}
            <span className="og-secondary og-figures">{countOf(month.sessions.length, 'workout')}</span>
          </h2>
          <div className="og-card og-list">
            {month.sessions.map((session) => {
              const date = sessionDate(session);
              const stats = sessionStatistics(catalog, session);
              const duration = durationOf(session);
              const place = sessionPlace(data, session);
              const prs = recordCount.get(session.id) ?? 0;
              const color = session.plan_id ? data.plans[session.plan_id]?.plan_color : null;
              return (
                <Link className="og-row" key={session.id} to={`/history/${session.id}`}>
                  <span className="og-date" aria-hidden="true">
                    <strong>{date.getDate()}</strong>
                    <span>{weekdayName(date).slice(0, 3)}</span>
                  </span>
                  <span className="og-row__marker" style={{ background: planColor(color, dark) }} />
                  <span className="og-row__main">
                    <span className="og-row__title">{session.plan_name}</span>
                    <span className="og-row__detail">
                      {place.block ? `${place.block.name} · ` : ''}Week {place.week} · {exerciseLine(catalog, session.data.exercises ?? [], 3)}
                    </span>
                  </span>
                  {prs > 0 && (
                    <span className="og-pr">
                      <Trophy size={14} aria-hidden="true" />
                      {countOf(prs, 'PR')}
                    </span>
                  )}
                  <span className="og-row__figures">
                    {duration && <span className="og-hide-narrow">{formatMinutes(duration)}</span>}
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
      ))}
      {filtered.length > shown && (
        <Button onClick={() => setShown((count) => count + PAGE)} style={{ justifySelf: 'center' }}>
          Show older workouts
        </Button>
      )}
    </div>
  );
}
