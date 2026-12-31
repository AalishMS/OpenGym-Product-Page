import { ArrowLeft, Check, Pencil, Plus, Trash2, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useRecords, useTraining } from '../data/hooks';
import { ChangedElsewhere, deleteSession, editedSession, messageOf, updateSession } from '../data/mutations';
import { entryModeOf, shownEntry, storedEntry } from '../data/loadMode';
import { canonical } from '../data/planDraft';
import { sessionDate, sessionPlace } from '../data/selectors';
import {
  firstMissingWeight,
  loggedExercises,
  needsWeight,
  previousSets,
  savedDuration,
  shownMinutes,
  withAddedSet,
  type DraftExercise,
  type DraftSet,
} from '../data/sessionDraft';
import { recordTitle, sessionStatistics, type RecordAchievement } from '../data/stats';
import type { SessionRow } from '../data/types';
import { countOf, formatFullDay, formatLoad, formatMinutes, formatTime } from '../lib/format';
import { navigate, setLeaveGuard } from '../lib/router';
import { planColor, rpeColor, useDark } from '../lib/theme';
import { NEWER_VERSION, saveAsking } from '../ui/conflict';
import { confirm, toast } from '../ui/feedback';
import { Button, EmptyState, Field, IconButton, NumberField, PageHeader, TextInput } from '../ui/kit';
import { Link } from '../ui/Link';
import { describePrevious, durationOf, formatHold, formatVolume } from './describe';
import { ExercisePicker } from './ExercisePicker';

const pad = (value: number) => String(value).padStart(2, '0');
const dateValue = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

interface Draft {
  /** The workout as it was when Edit was pressed: what the corrections were made to. */
  opened: SessionRow;
  exercises: DraftExercise[];
  date: string;
  time: string;
  minutes: number | null;
}

const weightFieldId = (exercise: number, set: number) => `og-weight-${exercise}-${set}`;

/** One logged workout: what was done, the records it set, and a way to correct it. */
export function WorkoutDetail({ sessionId, embedded = false }: { sessionId: string; embedded?: boolean }) {
  const { data, catalog, unit } = useTraining();
  const records = useRecords();
  const dark = useDark();
  const session = data.sessions[sessionId];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);

  const marks = useMemo(() => {
    const bySet = new Map<string, RecordAchievement[]>();
    for (const event of records) {
      if (event.session.id !== sessionId) continue;
      for (const record of event.achievements) {
        const key = `${record.exerciseIndex}-${record.setIndex}`;
        bySet.set(key, [...(bySet.get(key) ?? []), record]);
      }
    }
    return bySet;
  }, [records, sessionId]);

  const editing = draft !== null;
  const opened = draft?.opened;
  const changedElsewhere = useMemo(
    () => opened !== undefined && session !== undefined && session !== opened && canonical(editedSession(session)) !== canonical(editedSession(opened)),
    [session, opened],
  );
  useEffect(() => {
    if (!editing) return;
    setLeaveGuard(() => confirm({ title: 'Discard changes?', body: 'Your corrections to this workout have not been saved.', confirm: 'Discard', destructive: true }));
    return () => setLeaveGuard(null);
  }, [editing]);

  const deleted = !session || session.deleted_at !== null;
  // Corrections stay on screen when the workout is deleted elsewhere: they cannot be saved, but they can be read.
  if (!session || (deleted && !editing)) {
    return (
      <div className="og-page og-page--narrow">
        <EmptyState
          title="This workout no longer exists"
          body="It was deleted, here or on another device."
          action={
            <Button variant="primary" onClick={() => void navigate('/history', { force: true })}>
              Back to history
            </Button>
          }
        />
      </div>
    );
  }

  const date = sessionDate(session);
  const place = sessionPlace(data, session);
  const duration = durationOf(session);
  const stats = sessionStatistics(catalog, session);
  const recordTotal = [...marks.values()].reduce((total, list) => total + list.length, 0);
  const inProgress = session.data.isCompleted === false;
  const color = planColor(session.plan_id ? data.plans[session.plan_id]?.plan_color : null, dark);

  const begin = () => {
    // The newest workout opens without being chosen. Editing chooses it, so another one that syncs in does not take its place.
    if (embedded) void navigate(`/history/${session.id}`, { replace: true });
    setDraft({
      opened: session,
      exercises: (session.data.exercises ?? []).map((exercise) => ({ ...exercise, sets: exercise.sets.map((set) => ({ ...set })) })),
      date: dateValue(date),
      time: formatTime(date),
      minutes: shownMinutes(duration),
    });
  };

  /** Whether a set of [exercise] with no weight is asked for one, rather than saved at 0. */
  const asksWeight = (exercise: DraftExercise) =>
    needsWeight(catalog, exercise, previousSets(catalog, Object.values(data.sessions), draft?.opened ?? session, exercise));

  const patchExercise = (index: number, change: (exercise: DraftExercise) => DraftExercise) =>
    setDraft((current) => current && { ...current, exercises: current.exercises.map((exercise, at) => (at === index ? change(exercise) : exercise)) });
  const patchSet = (index: number, setIndex: number, patch: Partial<DraftSet>) =>
    patchExercise(index, (exercise) => ({ ...exercise, sets: exercise.sets.map((set, at) => (at === setIndex ? { ...set, ...patch } : set)) }));

  const save = async () => {
    if (!draft) return;
    const [year, month, day] = draft.date.split('-').map(Number);
    const [hour, minute] = draft.time.split(':').map(Number);
    if (![year, month, day, hour, minute].every(Number.isFinite)) {
      toast('Enter the date and time of the workout.', 'error');
      return;
    }
    if (draft.exercises.length === 0) {
      toast('A workout needs at least one exercise. Delete the workout instead.', 'error');
      return;
    }
    const missing = firstMissingWeight(draft.exercises, asksWeight);
    if (missing) {
      const { name, exerciseId } = draft.exercises[missing.exercise];
      toast(`Enter a weight for ${catalog.label(name, exerciseId)} first. It can be 0.`, 'error');
      document.getElementById(weightFieldId(missing.exercise, missing.set))?.focus();
      return;
    }
    // Untouched fields keep their exact stored values, seconds included.
    const openedDate = sessionDate(draft.opened);
    const sameMoment = draft.date === dateValue(openedDate) && draft.time === formatTime(openedDate);
    const edit = {
      exercises: loggedExercises(draft.exercises),
      date: sameMoment ? openedDate : new Date(year, month - 1, day, hour, minute, 0),
      durationSeconds: savedDuration(draft.minutes, durationOf(draft.opened)),
    };
    setBusy(true);
    try {
      const result = await saveAsking(
        draft.opened,
        (over) => updateSession(session.id, edit, over),
        () => ({ title: 'Workout changed on another device', body: NEWER_VERSION }),
      );
      if (!result) return;
      setLeaveGuard(null);
      setDraft(null);
      toast('Workout saved');
    } catch (error) {
      // The notice above the sets says a deletion for as long as they are shown.
      if (!(error instanceof ChangedElsewhere)) toast(messageOf(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const agreed = await confirm({
      title: 'Delete this workout?',
      body: `${session.plan_name} on ${formatFullDay(date)} is removed from History, Stats and your records on every device. This cannot be undone.`,
      confirm: 'Delete',
      destructive: true,
    });
    if (!agreed) return;
    setBusy(true);
    try {
      await deleteSession(session.id);
      setLeaveGuard(null);
      toast('Workout deleted');
      void navigate('/history', { force: true });
    } catch (error) {
      toast(messageOf(error), 'error');
      setBusy(false);
    }
  };

  const exercises: DraftExercise[] = draft?.exercises ?? session.data.exercises ?? [];
  const taken = new Set(exercises.map((exercise) => catalog.identity(exercise.name, exercise.exerciseId)));

  return (
    <div className="og-page og-page--narrow" style={{ '--og-plan': color } as React.CSSProperties}>
      <PageHeader
        split={!embedded}
        back={
          <IconButton label="Back to history" className="og-back" onClick={() => void navigate('/history')}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        title={session.plan_name}
        detail={`${formatFullDay(date)} at ${formatTime(date)}, ${place.block ? `${place.block.name} ` : ''}week ${place.week}`}
        actions={
          editing ? (
            <>
              <Button
                onClick={() => {
                  setLeaveGuard(null);
                  setDraft(null);
                }}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button variant="primary" icon={<Check size={18} />} onClick={() => void save()} busy={busy} disabled={deleted}>
                Save
              </Button>
            </>
          ) : (
            !inProgress && (
              <>
                <IconButton label="Delete workout" tone="danger" onClick={() => void remove()} disabled={busy}>
                  <Trash2 size={18} />
                </IconButton>
                <Button icon={<Pencil size={16} />} onClick={begin}>
                  Edit
                </Button>
              </>
            )
          )
        }
      />

      {editing && deleted && (
        <div className="og-banner" role="alert">
          This workout was deleted on another device, so your corrections cannot be saved. They stay here until you leave.
        </div>
      )}
      {changedElsewhere && !deleted && (
        <div className="og-banner" role="status">
          This workout was changed on another device while you were editing. Save asks before it replaces that version.
        </div>
      )}
      {inProgress && !editing && (
        <div className="og-banner" role="status">
          This workout is still being logged on your phone. It can be corrected here once it is finished.
        </div>
      )}

      {editing ? (
        <section className="og-card og-card__body og-workout__when">
          <Field label="Date">
            <TextInput type="date" value={draft.date} max={dateValue(new Date())} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
          </Field>
          <Field label="Started at">
            <TextInput type="time" value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} />
          </Field>
          <Field label="Duration (minutes)">
            <NumberField label="Duration in minutes" optional min={0} max={1440} placeholder="–" value={draft.minutes} onCommit={(minutes) => setDraft({ ...draft, minutes })} />
          </Field>
        </section>
      ) : (
        <section className="og-tiles" aria-label="Summary">
          <div className="og-card og-tile">
            <span className="og-tile__label">Sets</span>
            <span className="og-tile__value">
              {stats.sets}
              {stats.reps > 0 && <small>{countOf(stats.reps, 'rep')}</small>}
            </span>
          </div>
          <div className="og-card og-tile">
            <span className="og-tile__label">Volume</span>
            <span className="og-tile__value">
              {formatVolume(stats.volume, unit).replace(` ${unit}`, '')}
              <small>{unit}</small>
            </span>
          </div>
          <div className="og-card og-tile">
            <span className="og-tile__label">Duration</span>
            <span className="og-tile__value">{duration === null ? '–' : formatMinutes(duration)}</span>
          </div>
          <div className="og-card og-tile">
            <span className="og-tile__label">Records</span>
            <span className="og-tile__value">{recordTotal}</span>
          </div>
        </section>
      )}

      {exercises.map((exercise, index) => {
        const timed = catalog.isTimed(exercise.name, exercise.exerciseId);
        const mode = entryModeOf(catalog, exercise, exercise.sets);
        const label = catalog.label(exercise.name, exercise.exerciseId);
        const id = catalog.identity(exercise.name, exercise.exerciseId);
        const unweighed = exercise.sets.some((set) => set.weight === null) && asksWeight(exercise) ? null : 0;
        return (
          <section className="og-card og-exercise" key={`${index}-${id}`}>
            <header className="og-exercise__header">
              <span className="og-exercise__index">{index + 1}</span>
              <h2>{editing ? label : <Link to={`/stats/${encodeURIComponent(id)}`}>{label}</Link>}</h2>
              {editing && (
                <IconButton
                  label={`Remove ${label}`}
                  tone="danger"
                  onClick={() => setDraft({ ...draft, exercises: draft.exercises.filter((_, at) => at !== index) })}
                >
                  <Trash2 size={16} />
                </IconButton>
              )}
            </header>
            {editing ? (
              <>
                <div className="og-sets og-sets--logged" role="table" aria-label={`Sets of ${label}`}>
                  <div className="og-sets__row og-sets__row--head" role="row">
                    <span role="columnheader">Set</span>
                    <span role="columnheader">{mode === 'assisted' ? `Assist (${unit})` : mode === 'added' ? `Added ${unit}` : `Weight (${unit})`}</span>
                    <span role="columnheader">{timed ? 'Seconds' : 'Reps'}</span>
                    <span role="columnheader">RPE</span>
                    <span role="columnheader">Note</span>
                    <span />
                  </div>
                  {exercise.sets.map((set, at) => (
                    <div className="og-sets__row" role="row" key={at}>
                      <span className="og-sets__index" role="cell">
                        {at + 1}
                      </span>
                      <NumberField
                        label={`Set ${at + 1} ${mode === 'assisted' ? 'assistance' : 'weight'} in ${unit}`}
                        decimals
                        negative={mode === 'added'}
                        value={set.weight === null ? unweighed : shownEntry(mode, set.weight, unit)}
                        placeholder="–"
                        inputProps={{ id: weightFieldId(index, at) }}
                        onCommit={(value) => patchSet(index, at, { weight: storedEntry(mode, value ?? 0, unit, set.weight) })}
                      />
                      <NumberField
                        label={`Set ${at + 1} ${timed ? 'seconds' : 'reps'}`}
                        value={set.reps}
                        min={0}
                        max={timed ? 7200 : 999}
                        onCommit={(value) => patchSet(index, at, { reps: value ?? 0 })}
                      />
                      <NumberField label={`Set ${at + 1} RPE`} optional min={1} max={10} placeholder="–" value={set.rpe} onCommit={(rpe) => patchSet(index, at, { rpe })} />
                      <TextInput
                        aria-label={`Set ${at + 1} note`}
                        placeholder="Note"
                        value={set.note ?? ''}
                        maxLength={300}
                        onChange={(event) => patchSet(index, at, { note: event.target.value })}
                      />
                      <IconButton
                        label={`Remove set ${at + 1}`}
                        disabled={exercise.sets.length === 1}
                        onClick={() => patchExercise(index, (entry) => ({ ...entry, sets: entry.sets.filter((_, position) => position !== at) }))}
                      >
                        <X size={16} />
                      </IconButton>
                    </div>
                  ))}
                </div>
                <div className="og-exercise__actions">
                  <Button
                    size="sm"
                    icon={<Plus size={16} />}
                    onClick={() => patchExercise(index, (entry) => withAddedSet(entry, timed ? 30 : 8, asksWeight(entry)))}
                  >
                    Add set
                  </Button>
                  {mode === 'added' && <span className="og-secondary og-exercise__hint">A negative weight is assistance.</span>}
                </div>
                <TextInput
                  className="og-exercise__note"
                  placeholder="Note for this exercise (optional)"
                  aria-label={`Note for ${label}`}
                  value={exercise.note ?? ''}
                  maxLength={500}
                  onChange={(event) => patchExercise(index, (entry) => ({ ...entry, note: event.target.value }))}
                />
              </>
            ) : (
              <>
                {exercise.note && <p className="og-exercise__read-note">{exercise.note}</p>}
                <table className="og-log">
                  <thead>
                    <tr>
                      <th scope="col">Set</th>
                      <th scope="col">{timed ? 'Load' : 'Weight'}</th>
                      <th scope="col">{timed ? 'Time' : 'Reps'}</th>
                      <th scope="col">RPE</th>
                      <th scope="col" className="og-log__wide">
                        <span className="og-visually-hidden">Notes and records</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {exercise.sets.map((set, at) => {
                      const earned = marks.get(`${index}-${at}`) ?? [];
                      const skipped = set.reps <= 0;
                      return (
                        <tr key={at} className={skipped ? 'is-skipped' : undefined}>
                          <td>{at + 1}</td>
                          <td>{formatLoad(set.weight ?? 0, unit)}</td>
                          <td>{skipped ? 'Skipped' : timed ? formatHold(set.reps) : set.reps}</td>
                          <td>
                            {set.rpe == null ? (
                              <span className="og-secondary">–</span>
                            ) : (
                              <span className="og-rpe">
                                <span className="og-rpe__dot" style={{ background: rpeColor(set.rpe) }} />
                                {set.rpe}
                              </span>
                            )}
                          </td>
                          <td className="og-log__wide">
                            {earned.map((record) => (
                              <span className="og-pr" key={record.type + (record.reps ?? '')} title={`Was ${describePrevious(record, unit)}`}>
                                <Trophy size={14} aria-hidden="true" />
                                {recordTitle(record.type, record.reps)}
                              </span>
                            ))}
                            {set.note && <span className="og-log__note">{set.note}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </section>
        );
      })}

      {editing && (
        <div className="og-editor__foot">
          <Button variant="tonal" icon={<Plus size={18} />} onClick={() => setPicking(true)}>
            Add exercise
          </Button>
          <span className="og-secondary">{countOf(exercises.length, 'exercise')}</span>
        </div>
      )}

      {editing && (
        <ExercisePicker
          open={picking}
          onClose={() => setPicking(false)}
          catalog={catalog}
          taken={taken}
          title="Add an exercise"
          onPick={(picked) => {
            const added: DraftExercise = { name: picked.name, exerciseId: picked.id, note: null, sets: [] };
            const reps = catalog.isTimed(picked.name, picked.id) ? 30 : 8;
            setDraft({ ...draft, exercises: [...draft.exercises, withAddedSet(added, reps, asksWeight(added))] });
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}
