import { ArrowDown, ArrowLeft, ArrowUp, Check, ChartLine, GripVertical, History, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { planColorNames, planColors, planSlotOf } from '../../components/previewTone';
import type { Catalog } from '../data/catalog';
import { useTraining } from '../data/hooks';
import {
  ChangedElsewhere,
  createPlan,
  defaultStartingWeek,
  deletePlan,
  editedPlan,
  messageOf,
  planError,
  updatePlan,
  type PlanDraft,
} from '../data/mutations';
import { entryModeOf, loadModeOf, shownEntry, storedEntry, type LoadMode } from '../data/loadMode';
import { canonical, draftOf, movementOf, newKey, signature, templatesOf, withTargets, type Draft, type DraftExercise, type DraftSet } from '../data/planDraft';
import { plannedWeeks, sessionDate } from '../data/selectors';
import { estimatedOneRepMax } from '../data/stats';
import type { SessionRow } from '../data/types';
import { formatDay, formatEntryWeight, formatEstimate, type WeightUnit } from '../lib/format';
import { newId } from '../lib/ids';
import { navigate, setLeaveGuard } from '../lib/router';
import { planColor, planVars, useDark } from '../lib/theme';
import { NEWER_VERSION, saveAsking } from '../ui/conflict';
import { confirm, toast } from '../ui/feedback';
import { Button, EmptyState, IconButton, NumberField, PageHeader, Select } from '../ui/kit';
import { Link } from '../ui/Link';
import { moveBy, useDragReorder } from '../ui/reorder';
import { formatHold } from './describe';
import { ExercisePicker } from './ExercisePicker';
import { PlanList } from './Plans';

type Field = 'weight' | 'reps' | 'rpe';

const entryHint = (mode: LoadMode, unit: WeightUnit) =>
  mode === 'assisted'
    ? `${unit} of assistance × reps`
    : mode === 'added'
      ? `Reps, plus added ${unit} (minus for assistance)`
      : `${unit} × reps`;

/**
 * Moves through the grid as a spreadsheet does: up and down to the same field
 * of the next exercise, Enter down a row.
 */
function moveInGrid(event: KeyboardEvent<HTMLInputElement>, grid: HTMLElement | null) {
  const input = event.currentTarget;
  const row = Number(input.dataset.row);
  const set = input.dataset.set;
  const field = input.dataset.field;
  const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' || event.key === 'Enter' ? 1 : 0;
  if (step === 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  const target = grid?.querySelector<HTMLInputElement>(`input[data-row="${row + step}"][data-set="${set}"][data-field="${field}"]`);
  if (target) target.focus();
  else if (event.key === 'Enter') input.blur();
}

/** What was actually lifted, newest first, for the exercise in focus. */
function ContextPane({
  exercise,
  sessions,
  catalog,
  unit,
  onUseSets,
}: {
  exercise: DraftExercise | undefined;
  sessions: readonly SessionRow[];
  catalog: Catalog;
  unit: WeightUnit;
  onUseSets: (sets: DraftSet[], mode: LoadMode) => void;
}) {
  const id = exercise ? catalog.identity(exercise.name, exercise.exerciseId) : null;
  const logged = useMemo(() => {
    if (!id) return [];
    const found: { session: SessionRow; sets: DraftSet[]; mode: LoadMode }[] = [];
    for (const session of sessions) {
      const match = session.data.exercises.find((entry) => catalog.identity(entry.name, entry.exerciseId) === id);
      const sets = match?.sets.filter((set) => set.reps > 0) ?? [];
      if (match && sets.length > 0) {
        found.push({
          session,
          sets: sets.map((set) => ({ reps: set.reps, weight: set.weight, rpe: null })),
          mode: loadModeOf(catalog, match, match.sets),
        });
      }
    }
    return found;
  }, [id, sessions, catalog]);

  if (!exercise || !id) {
    return (
      <aside className="og-pane og-pane--scroll og-context" aria-label="Last logged">
        <div className="og-pane__head">
          <h2>Last logged</h2>
        </div>
        <p className="og-context__empty">Select an exercise to see what you lifted the last times you did it.</p>
      </aside>
    );
  }
  const timed = catalog.isTimed(exercise.name, exercise.exerciseId);
  const all = logged.flatMap((entry) => entry.sets);
  const bestEstimate = Math.max(0, ...all.map((set) => estimatedOneRepMax(set)));
  const heaviest = all.reduce<DraftSet | null>((best, set) => (!best || set.weight > best.weight ? set : best), null);
  const longest = Math.max(0, ...all.map((set) => set.reps));
  const weight = (kg: number) => (kg === 0 ? 'BW' : kg < 0 ? `${formatEntryWeight(-kg, unit)} assist` : formatEntryWeight(kg, unit));
  const describe = (set: DraftSet) => (timed ? formatHold(set.reps) : `${weight(set.weight)} × ${set.reps}`);
  const label = catalog.label(exercise.name, exercise.exerciseId);

  return (
    <aside className="og-pane og-pane--scroll og-context" aria-label={`Last logged ${label}`}>
      <div className="og-pane__head">
        <h2>Last logged</h2>
        <Link className="og-link" to={`/stats/${encodeURIComponent(id)}`}>
          <ChartLine size={14} aria-hidden="true" /> Progress
        </Link>
      </div>
      <div className="og-context__body">
        <h3 className="og-context__title">{label}</h3>
        {logged.length === 0 ? (
          <p className="og-secondary">Not logged in this split yet. The first workout with it sets its baseline.</p>
        ) : (
          <>
            <div className="og-context__best">
              {timed ? (
                <div>
                  Longest hold
                  <strong>{formatHold(longest)}</strong>
                </div>
              ) : (
                <div>
                  Best estimated 1RM
                  <strong>{bestEstimate > 0 ? `${formatEstimate(bestEstimate, unit)} ${unit}` : '–'}</strong>
                </div>
              )}
              <div>
                {timed ? 'Workouts' : 'Heaviest set'}
                <strong>{timed ? logged.length : heaviest ? describe(heaviest) : '–'}</strong>
              </div>
            </div>
            {logged.slice(0, 4).map(({ session, sets, mode }, index) => (
              <section className="og-context__session" key={session.id}>
                <header>
                  {formatDay(sessionDate(session))}
                  <span>{session.plan_name}</span>
                </header>
                <div className="og-context__sets">
                  {sets.map((set, at) => (
                    <span key={at}>{describe(set)}</span>
                  ))}
                </div>
                {index === 0 && (
                  <Button size="sm" variant="tonal" icon={<History size={15} />} onClick={() => onUseSets(sets, mode)}>
                    Use these as targets
                  </Button>
                )}
              </section>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}

/** Build or change a plan as one grid: an exercise per row, a set per column. */
export function PlanEditor({ planId }: { planId: string | null }) {
  const { data, splitId, blocks, catalog, unit, sessions } = useTraining();
  const dark = useDark();
  const plan = planId ? data.plans[planId] : undefined;
  const isNew = planId === null;
  const [draft, setDraft] = useState<Draft>(() => draftOf(plan));
  // The version this editor shows and edits. A save is refused when another one is stored by then.
  const [opened, setOpened] = useState(plan);
  // The ID of the plan a save creates, kept so that a second try cannot make a second plan.
  const [createdId] = useState(newId);
  const firstStart = useMemo(() => defaultStartingWeek(data, splitId), [data, splitId]);
  const [start, setStart] = useState(firstStart);
  const [saved, setSaved] = useState(() => signature(draftOf(plan), JSON.stringify(firstStart)));
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const dirty = signature(draft, JSON.stringify(start)) !== saved;

  // A plan changed on another device while this one is open and untouched simply shows the new version.
  const deletedElsewhere = !isNew && (!plan || plan.deleted_at !== null);
  const changedElsewhere = useMemo(
    () => plan !== undefined && opened !== undefined && plan !== opened && canonical(editedPlan(plan)) !== canonical(editedPlan(opened)),
    [plan, opened],
  );
  if (plan && plan !== opened && !deletedElsewhere && !dirty && !busy) {
    const fresh = draftOf(plan);
    const freshSignature = signature(fresh, JSON.stringify(start));
    // Our own save comes back as the same plan: keep the rows as they are.
    if (freshSignature !== saved) {
      setDraft(fresh);
      setSaved(freshSignature);
    }
    setOpened(plan);
  }
  // Another split became the active one: a new plan goes there, so it starts there.
  if (isNew && start && !blocks.some((block) => block.id === start.blockId)) {
    setStart(firstStart);
    if (!dirty) setSaved(signature(draft, JSON.stringify(firstStart)));
  }

  useEffect(() => {
    if (!dirty) return;
    setLeaveGuard(() => confirm({ title: 'Discard changes?', body: 'Your changes to this plan have not been saved.', confirm: 'Discard', destructive: true }));
    return () => setLeaveGuard(null);
  }, [dirty]);

  const exerciseIds = draft.exercises.map((exercise) => exercise.key);
  const reorder = (keys: string[]) =>
    setDraft((current) => ({ ...current, exercises: keys.flatMap((key) => current.exercises.find((exercise) => exercise.key === key) ?? []) }));
  const drag = useDragReorder(exerciseIds, reorder);
  const taken = useMemo(() => new Set(draft.exercises.map((exercise) => catalog.identity(exercise.name, exercise.exerciseId))), [draft.exercises, catalog]);

  const saving = useRef(false);
  const save = async () => {
    // The question about another device's version is part of the save.
    if (saving.current) return;
    saving.current = true;
    try {
      await saveOnce();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const saveOnce = async () => {
    const value: PlanDraft = { name: draft.name, color: draft.color, exercises: templatesOf(draft) };
    const invalid = planError(value);
    setProblem(invalid);
    if (invalid) {
      if (!draft.name.trim()) nameField.current?.focus();
      return;
    }
    setBusy(true);
    try {
      if (isNew) {
        await create(splitId, value, start);
        return;
      }
      const result = await saveAsking(
        opened!,
        (over) => {
          setBusy(true);
          return updatePlan(planId, value, over).finally(() => setBusy(false));
        },
        () => ({ title: 'Plan changed on another device', body: NEWER_VERSION }),
      );
      if (!result) return;
      setOpened(result.saved);
      setSaved(signature(draft, JSON.stringify(start)));
      toast('Plan saved');
    } catch (error) {
      if (!(error instanceof ChangedElsewhere)) {
        setProblem(messageOf(error));
        return;
      }
      // A deletion stands on every device, so what is saved now is another plan.
      setBusy(false);
      const again = await confirm({
        title: 'Plan deleted on another device',
        body: 'You can still save your version as a new plan.',
        cancel: 'Keep editing',
        confirm: 'Save as new plan',
      });
      if (!again) return;
      setBusy(true);
      try {
        const home = opened && data.splits[opened.split_id]?.deleted_at === null ? opened.split_id : splitId;
        await create(home, value, null, opened?.data.blockPrograms ?? null);
      } catch (failed) {
        setProblem(messageOf(failed));
      }
    }
  };
  const create = async (home: string, value: PlanDraft, at: typeof start, programs: unknown = null) => {
    await createPlan(home, value, at, programs, createdId);
    setLeaveGuard(null);
    toast('Plan saved');
    void navigate(`/plans/${createdId}`, { replace: true, force: true });
  };

  // Save from anywhere in the editor with the shortcut people already know.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        // The blur commits a half-typed figure first.
        window.setTimeout(() => void saveRef.current(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // What was typed stays, and can be saved as a new plan.
  if (deletedElsewhere && !dirty) {
    return (
      <div className="og-page">
        <PageHeader title="Plans" />
        <div className="og-card">
          <EmptyState
            title="This plan no longer exists"
            body="It was deleted, here or on another device."
            action={
              <Button variant="primary" onClick={() => void navigate('/plans', { force: true })}>
                Back to plans
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const patchExercise = (key: string, change: (exercise: DraftExercise) => DraftExercise) =>
    setDraft((current) => ({ ...current, exercises: current.exercises.map((exercise) => (exercise.key === key ? change(exercise) : exercise)) }));
  const patchSet = (key: string, index: number, patch: Partial<DraftSet>) =>
    patchExercise(key, (exercise) => ({ ...exercise, sets: exercise.sets.map((set, at) => (at === index ? { ...set, ...patch } : set)) }));

  const add = (picked: { id: string; name: string }) => {
    setProblem(null);
    setDraft((current) => {
      const id = catalog.canonicalId(picked.id);
      if (current.exercises.some((exercise) => catalog.identity(exercise.name, exercise.exerciseId) === id)) return current;
      // Three working sets, the most common prescription, as the app starts an exercise.
      const reps = catalog.isTimed(picked.name, picked.id) ? 30 : 8;
      return {
        ...current,
        exercises: [
          ...current.exercises,
          { key: newKey(), name: picked.name, exerciseId: picked.id, note: '', sets: Array.from({ length: 3 }, () => ({ reps, weight: 0, rpe: null })) },
        ],
      };
    });
  };

  const remove = async () => {
    if (!plan) return;
    const agreed = await confirm({
      title: `Delete ${plan.name}?`,
      body: 'The plan is removed from this split on every device. Workouts already logged with it stay in History.',
      confirm: 'Delete',
      destructive: true,
    });
    if (!agreed) return;
    setBusy(true);
    try {
      await deletePlan(plan.id);
      setLeaveGuard(null);
      toast('Plan deleted');
      void navigate('/plans', { force: true });
    } catch (error) {
      toast(messageOf(error), 'error');
      setBusy(false);
    }
  };

  const startBlock = start ? data.blocks[start.blockId] : undefined;
  const startWeeks = startBlock ? plannedWeeks(data, startBlock) : [];
  const showStart = isNew && (blocks.length > 1 || startWeeks.length > 1);
  const totalSets = draft.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
  const columns = Math.max(1, ...draft.exercises.map((exercise) => exercise.sets.length));
  const focused = draft.exercises.find((exercise) => exercise.key === focusedKey) ?? draft.exercises[0];
  const swatch = (stored: number | null, slot: number | null) => {
    const selected = stored === null ? draft.color === null : draft.color !== null && planSlotOf(draft.color) === slot;
    const name = slot === null ? 'Accent' : planColorNames[slot];
    return (
      <button
        type="button"
        role="radio"
        key={name}
        aria-checked={selected}
        className={`og-swatch${stored === null ? ' og-swatch--accent' : ''}${selected ? ' is-selected' : ''}`}
        style={stored === null ? undefined : { background: planColor(stored, dark) }}
        title={name}
        aria-label={name}
        onClick={() => setDraft((current) => ({ ...current, color: stored }))}
      />
    );
  };

  return (
    <div className="og-page">
      <PageHeader
        back={
          <IconButton label="All plans" className="og-back" onClick={() => void navigate('/plans')}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        title={isNew ? 'New plan' : 'Edit plan'}
        detail={dirty ? 'Unsaved changes' : isNew ? undefined : 'Saved. Your phone gets it the next time the app syncs.'}
        actions={
          <>
            {!isNew && !deletedElsewhere && (
              <IconButton label="Delete plan" tone="danger" onClick={() => void remove()} disabled={busy}>
                <Trash2 size={18} />
              </IconButton>
            )}
            <Button icon={<Plus size={18} />} onClick={() => setPicking(true)}>
              Add exercises
            </Button>
            <Button variant="primary" icon={<Check size={18} />} onClick={() => void save()} busy={busy} disabled={!dirty && !isNew}>
              Save
            </Button>
          </>
        }
      />

      <div className="og-panes og-panes--editor" style={planVars(draft.color, dark)}>
        <PlanList current={planId} />

        <section className="og-pane og-editor" aria-label="Plan">
          <div className="og-editor__band">
            <input
              ref={nameField}
              className="og-editor__name"
              value={draft.name}
              maxLength={60}
              placeholder="Name this plan"
              aria-label="Plan name"
              autoFocus={isNew}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
            />
            <div className="og-editor__settings">
              <div className="og-swatches" role="radiogroup" aria-label="Plan colour">
                {swatch(null, null)}
                {planColors.map((stored, slot) => swatch(stored, slot))}
              </div>
              {showStart && start && (
                <label className="og-editor__start">
                  Starts in
                  <Select
                    aria-label="Starting block"
                    value={start.blockId}
                    onChange={(event) => {
                      const block = data.blocks[event.target.value];
                      setStart({ blockId: block.id, number: plannedWeeks(data, block)[0]?.number ?? 1 });
                    }}
                  >
                    {blocks.map((block) => (
                      <option key={block.id} value={block.id}>
                        {block.name}
                      </option>
                    ))}
                  </Select>
                  <Select aria-label="Starting week" value={start.number} onChange={(event) => setStart({ blockId: start.blockId, number: Number(event.target.value) })}>
                    {startWeeks.map((week) => (
                      <option key={week.number} value={week.number}>
                        Week {week.number}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <div className="og-editor__summary" aria-label="Plan size">
                <span>
                  <strong>{draft.exercises.length}</strong>
                  {draft.exercises.length === 1 ? 'exercise' : 'exercises'}
                </span>
                <span>
                  <strong>{totalSets}</strong>
                  {totalSets === 1 ? 'set' : 'sets'}
                </span>
              </div>
            </div>
          </div>

          {dirty && (deletedElsewhere || changedElsewhere) && (
            <div className="og-banner og-editor__notice" role="status">
              {deletedElsewhere
                ? 'This plan was deleted on another device. You can still save your version as a new plan.'
                : 'This plan was changed on another device while you were editing. Save asks before it replaces that version.'}
            </div>
          )}
          {problem && (
            <p className="og-auth__error og-editor__notice" role="alert">
              {problem}
            </p>
          )}

          {draft.exercises.length === 0 ? (
            <EmptyState
              title="No exercises yet"
              body="Add the exercises of this workout. Each starts with three sets of eight, ready to change."
              action={
                <Button variant="primary" icon={<Plus size={18} />} onClick={() => setPicking(true)}>
                  Add exercises
                </Button>
              }
            />
          ) : (
            <>
              <div className="og-grid" ref={grid}>
                <div className="og-grid__table" role="table" aria-label="Exercises and set targets" style={{ '--og-sets': columns } as React.CSSProperties}>
                  <div className="og-grid__head" role="row">
                    <span role="columnheader" aria-label="Order" />
                    <span role="columnheader">Exercise</span>
                    {Array.from({ length: columns }, (_, at) => (
                      <span role="columnheader" className="is-set" key={at}>
                        Set {at + 1}
                      </span>
                    ))}
                    <span role="columnheader" aria-label="Add a set" />
                    <span role="columnheader" aria-label="Actions" />
                  </div>
                  {draft.exercises.map((exercise, row) => {
                    const timed = catalog.isTimed(exercise.name, exercise.exerciseId);
                    const mode = entryModeOf(catalog, movementOf(exercise), exercise.sets);
                    const label = catalog.label(exercise.name, exercise.exerciseId);
                    const cellInput = (at: number, field: Field) => ({
                      'data-row': row,
                      'data-set': at,
                      'data-field': field,
                      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => moveInGrid(event, grid.current),
                    });
                    return (
                      <div
                        className={`og-grid__row${focused?.key === exercise.key ? ' is-focused' : ''}`}
                        role="row"
                        key={exercise.key}
                        onFocusCapture={() => setFocusedKey(exercise.key)}
                        onClick={() => setFocusedKey(exercise.key)}
                        {...drag.itemProps(exercise.key)}
                      >
                        <span className="og-grid__grip" role="cell">
                          <span className="og-grip" aria-hidden="true" {...drag.handleProps(exercise.key)}>
                            <GripVertical size={16} />
                          </span>
                        </span>
                        <div className="og-grid__exercise" role="rowheader">
                          <span className="og-grid__name">
                            <span className="og-grid__index">{row + 1}</span>
                            <span title={label}>{label}</span>
                          </span>
                          <span className="og-grid__kind">
                            {timed ? 'Seconds per set' : entryHint(mode, unit)}
                          </span>
                          <input
                            className="og-grid__note"
                            placeholder="Add a note"
                            aria-label={`Note for ${label}`}
                            value={exercise.note}
                            maxLength={500}
                            onChange={(event) => patchExercise(exercise.key, (entry) => ({ ...entry, note: event.target.value }))}
                          />
                        </div>
                        {Array.from({ length: columns }, (_, at) => {
                          const set = exercise.sets[at];
                          if (!set) return <span className="og-cell og-cell--empty" role="cell" key={at} />;
                          return (
                            <div className="og-cell" role="cell" key={at}>
                              <NumberField
                                label={`${label} set ${at + 1} ${mode === 'assisted' ? 'assistance' : mode === 'added' ? 'added weight' : 'weight'} in ${unit}`}
                                decimals
                                negative={mode === 'added'}
                                value={shownEntry(mode, set.weight, unit)}
                                placeholder="0"
                                onCommit={(value) => patchSet(exercise.key, at, { weight: storedEntry(mode, value ?? 0, unit, set.weight) })}
                                inputProps={cellInput(at, 'weight')}
                              />
                              <span className="og-cell__times" aria-hidden="true">
                                ×
                              </span>
                              <NumberField
                                label={`${label} set ${at + 1} ${timed ? 'seconds' : 'reps'}`}
                                value={set.reps}
                                min={0}
                                max={timed ? 3600 : 999}
                                onCommit={(value) => patchSet(exercise.key, at, { reps: value ?? 0 })}
                                inputProps={cellInput(at, 'reps')}
                              />
                              <span className="og-cell__rpe">
                                RPE
                                <NumberField
                                  label={`${label} set ${at + 1} RPE`}
                                  optional
                                  min={1}
                                  max={10}
                                  placeholder="–"
                                  value={set.rpe}
                                  onCommit={(value) => patchSet(exercise.key, at, { rpe: value })}
                                  inputProps={cellInput(at, 'rpe')}
                                />
                              </span>
                              {exercise.sets.length > 1 && (
                                <button
                                  type="button"
                                  className="og-cell__remove"
                                  aria-label={`Remove set ${at + 1} of ${label}`}
                                  title="Remove set"
                                  onClick={() => patchExercise(exercise.key, (entry) => ({ ...entry, sets: entry.sets.filter((_, position) => position !== at) }))}
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          );
                        })}
                        <span className="og-grid__add-set" role="cell">
                          <button
                            type="button"
                            aria-label={`Add a set to ${label}`}
                            title="Add a set like the last one"
                            onClick={() => patchExercise(exercise.key, (entry) => ({ ...entry, sets: [...entry.sets, { ...entry.sets[entry.sets.length - 1] }] }))}
                          >
                            <Plus size={16} />
                          </button>
                        </span>
                        <span className="og-grid__actions" role="cell">
                          <IconButton label={`Move ${label} up`} disabled={row === 0} onClick={() => reorder(moveBy(exerciseIds, row, -1))}>
                            <ArrowUp size={16} />
                          </IconButton>
                          <IconButton label={`Move ${label} down`} disabled={row === draft.exercises.length - 1} onClick={() => reorder(moveBy(exerciseIds, row, 1))}>
                            <ArrowDown size={16} />
                          </IconButton>
                          <IconButton
                            label={`Remove ${label}`}
                            tone="danger"
                            onClick={() => setDraft((current) => ({ ...current, exercises: current.exercises.filter((entry) => entry.key !== exercise.key) }))}
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="og-grid__foot">
                <Button variant="tonal" icon={<Plus size={18} />} onClick={() => setPicking(true)}>
                  Add exercises
                </Button>
                <span className="og-secondary og-hide-narrow">
                  <kbd>↑</kbd> <kbd>↓</kbd> or <kbd>Enter</kbd> move between exercises, <kbd>Tab</kbd> along a set,{' '}
                  <kbd>Ctrl</kbd> <kbd>S</kbd> saves.
                </span>
              </div>
            </>
          )}
        </section>

        <ContextPane
          exercise={focused}
          sessions={sessions}
          catalog={catalog}
          unit={unit}
          onUseSets={(sets, mode) => focused && patchExercise(focused.key, (entry) => withTargets(catalog, entry, sets, mode))}
        />
      </div>

      <ExercisePicker open={picking} onClose={() => setPicking(false)} catalog={catalog} taken={taken} onPick={add} />
    </div>
  );
}
