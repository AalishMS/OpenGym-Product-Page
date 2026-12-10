import { ArrowDown, ArrowLeft, ArrowUp, Check, Copy, GripVertical, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { planColorNames, planColors, planSlotOf } from '../../components/previewTone';
import { useTraining } from '../data/hooks';
import { createPlan, defaultStartingWeek, deletePlan, messageOf, planError, updatePlan, type PlanDraft } from '../data/mutations';
import { plannedWeeks } from '../data/selectors';
import type { ExerciseTemplate, PlanRow } from '../data/types';
import { countOf, formatEntryWeight, kilogramsFromEntry } from '../lib/format';
import { navigate, setLeaveGuard } from '../lib/router';
import { planColor, useDark } from '../lib/theme';
import { confirm, toast } from '../ui/feedback';
import { Button, EmptyState, Field, IconButton, NumberField, PageHeader, Select, TextInput } from '../ui/kit';
import { moveBy, useDragReorder } from '../ui/reorder';
import { ExercisePicker } from './ExercisePicker';

interface DraftSet {
  reps: number;
  weight: number;
  rpe: number | null;
}
interface DraftExercise {
  key: string;
  name: string;
  exerciseId: string | null;
  note: string;
  sets: DraftSet[];
}
interface Draft {
  name: string;
  color: number | null;
  exercises: DraftExercise[];
}

let nextKey = 1;
const newKey = () => `exercise-${nextKey++}`;

function draftOf(plan: PlanRow | undefined): Draft {
  if (!plan) return { name: '', color: null, exercises: [] };
  return {
    name: plan.name,
    color: plan.plan_color,
    exercises: (plan.data.exercises ?? []).map((exercise) => {
      const targets = exercise.setTargets ?? [];
      const count = Math.max(exercise.sets ?? 0, targets.length);
      const fallback = targets[targets.length - 1] ?? { reps: 8, weight: 0, rpe: null };
      return {
        key: newKey(),
        name: exercise.name,
        exerciseId: exercise.exerciseId,
        note: exercise.note ?? '',
        sets: Array.from({ length: count }, (_, index) => ({ ...(targets[index] ?? fallback) })),
      };
    }),
  };
}

const templatesOf = (draft: Draft): ExerciseTemplate[] =>
  draft.exercises.map((exercise) => ({
    name: exercise.name,
    exerciseId: exercise.exerciseId,
    sets: exercise.sets.length,
    setTargets: exercise.sets.map((set) => ({ ...set })),
    note: exercise.note.trim() || null,
  }));

const signature = (draft: Draft, start: string) =>
  JSON.stringify([draft.name.trim(), draft.color, draft.exercises.map((exercise) => [exercise.exerciseId, exercise.name, exercise.note.trim(), exercise.sets]), start]);

/** Build or change a plan: its name, colour, exercises and the sets to aim for. */
export function PlanEditor({ planId }: { planId: string | null }) {
  const { data, splitId, blocks, catalog, unit } = useTraining();
  const dark = useDark();
  const plan = planId ? data.plans[planId] : undefined;
  const isNew = planId === null;
  const [draft, setDraft] = useState<Draft>(() => draftOf(plan));
  const [loadedAt, setLoadedAt] = useState(plan?.updated_at ?? null);
  const firstStart = useMemo(() => defaultStartingWeek(data, splitId), [data, splitId]);
  const [start, setStart] = useState(firstStart);
  const [saved, setSaved] = useState(() => signature(draftOf(plan), JSON.stringify(firstStart)));
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const dirty = signature(draft, JSON.stringify(start)) !== saved;

  // A plan changed on another device while this one is open and untouched simply shows the new version.
  const changedElsewhere = !isNew && plan !== undefined && plan.updated_at !== loadedAt;
  if (changedElsewhere && !dirty && !busy) {
    const fresh = draftOf(plan);
    setDraft(fresh);
    setSaved(signature(fresh, JSON.stringify(start)));
    setLoadedAt(plan.updated_at);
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

  if (!isNew && (!plan || plan.deleted_at !== null)) {
    return (
      <div className="og-page og-page--narrow">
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

  const save = async () => {
    const value: PlanDraft = { name: draft.name, color: draft.color, exercises: templatesOf(draft) };
    const invalid = planError(value);
    setProblem(invalid);
    if (invalid) {
      if (!draft.name.trim()) nameField.current?.focus();
      return;
    }
    setBusy(true);
    try {
      if (isNew) await createPlan(splitId, value, start);
      else await updatePlan(planId, value);
      setLeaveGuard(null);
      toast('Plan saved');
      void navigate('/plans', { force: true });
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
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
  const tint = planColor(draft.color, dark);

  return (
    <div className="og-page og-page--narrow" style={{ '--og-plan': tint } as React.CSSProperties}>
      <PageHeader
        back={
          <IconButton label="Back" className="og-back" onClick={() => void navigate('/plans')}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        title={isNew ? 'New plan' : 'Edit plan'}
        detail={`${countOf(draft.exercises.length, 'exercise')}, ${countOf(totalSets, 'set')}`}
        actions={
          <>
            {!isNew && (
              <IconButton label="Delete plan" tone="danger" onClick={() => void remove()} disabled={busy}>
                <Trash2 size={18} />
              </IconButton>
            )}
            <Button variant="primary" icon={<Check size={18} />} onClick={() => void save()} busy={busy} disabled={!dirty && !isNew}>
              Save
            </Button>
          </>
        }
      />

      {changedElsewhere && dirty && (
        <div className="og-banner" role="status">
          This plan was changed on another device while you were editing. Saving replaces that version with yours.
        </div>
      )}
      {problem && (
        <p className="og-auth__error" role="alert">
          {problem}
        </p>
      )}

      <section className="og-card og-card__body og-editor__meta">
        <Field label="Plan name">
          <TextInput
            ref={nameField}
            value={draft.name}
            maxLength={60}
            placeholder="Push day"
            autoFocus={isNew}
            onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
          />
        </Field>
        <div className="og-field">
          <span className="og-field__label">Colour</span>
          <div className="og-swatches" role="radiogroup" aria-label="Plan colour">
            <button
              type="button"
              role="radio"
              aria-checked={draft.color === null}
              className={`og-swatch og-swatch--accent${draft.color === null ? ' is-selected' : ''}`}
              title="Accent"
              aria-label="Accent"
              onClick={() => setDraft((current) => ({ ...current, color: null }))}
            />
            {planColors.map((stored, slot) => {
              const selected = draft.color !== null && planSlotOf(draft.color) === slot;
              return (
                <button
                  type="button"
                  role="radio"
                  key={stored}
                  aria-checked={selected}
                  className={`og-swatch${selected ? ' is-selected' : ''}`}
                  style={{ background: planColor(stored, dark) }}
                  title={planColorNames[slot]}
                  aria-label={planColorNames[slot]}
                  onClick={() => setDraft((current) => ({ ...current, color: stored }))}
                />
              );
            })}
          </div>
        </div>
        {showStart && start && (
          <div className="og-editor__start">
            <Field label="Starts in" hint="Where this plan's first workout is filed. It moves on by itself as you log.">
              <Select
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
            </Field>
            <Field label="Week">
              <Select value={start.number} onChange={(event) => setStart({ blockId: start.blockId, number: Number(event.target.value) })}>
                {startWeeks.map((week) => (
                  <option key={week.number} value={week.number}>
                    Week {week.number}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </section>

      {draft.exercises.length === 0 && (
        <div className="og-card">
          <EmptyState
            title="No exercises yet"
            body="Add the exercises of this workout. Each starts with three sets you can change."
            action={
              <Button variant="primary" icon={<Plus size={18} />} onClick={() => setPicking(true)}>
                Add exercises
              </Button>
            }
          />
        </div>
      )}

      {draft.exercises.map((exercise, index) => {
        const timed = catalog.isTimed(exercise.name, exercise.exerciseId);
        const bodyweight = catalog.kindOf(exercise.name, exercise.exerciseId) === 'bodyweight';
        const label = catalog.label(exercise.name, exercise.exerciseId);
        return (
          <section className="og-card og-exercise" key={exercise.key} {...drag.itemProps(exercise.key)}>
            <header className="og-exercise__header">
              <span className="og-grip" aria-hidden="true" {...drag.handleProps(exercise.key)}>
                <GripVertical size={18} />
              </span>
              <span className="og-exercise__index">{index + 1}</span>
              <h2>{label}</h2>
              <IconButton label={`Move ${label} up`} disabled={index === 0} onClick={() => reorder(moveBy(exerciseIds, index, -1))}>
                <ArrowUp size={16} />
              </IconButton>
              <IconButton
                label={`Move ${label} down`}
                disabled={index === draft.exercises.length - 1}
                onClick={() => reorder(moveBy(exerciseIds, index, 1))}
              >
                <ArrowDown size={16} />
              </IconButton>
              <IconButton
                label={`Remove ${label}`}
                tone="danger"
                onClick={() => setDraft((current) => ({ ...current, exercises: current.exercises.filter((entry) => entry.key !== exercise.key) }))}
              >
                <Trash2 size={16} />
              </IconButton>
            </header>
            <div className="og-sets" role="table" aria-label={`Sets of ${label}`}>
              <div className="og-sets__row og-sets__row--head" role="row">
                <span role="columnheader">Set</span>
                <span role="columnheader">{bodyweight ? `Added ${unit}` : `Weight (${unit})`}</span>
                <span role="columnheader">{timed ? 'Seconds' : 'Reps'}</span>
                <span role="columnheader">RPE</span>
                <span />
              </div>
              {exercise.sets.map((set, at) => (
                <div className="og-sets__row" role="row" key={at}>
                  <span className="og-sets__index" role="cell">
                    {at + 1}
                  </span>
                  <NumberField
                    label={`Set ${at + 1} weight in ${unit}`}
                    decimals
                    negative={bodyweight}
                    value={Number(formatEntryWeight(set.weight, unit))}
                    placeholder="0"
                    onCommit={(value) => patchSet(exercise.key, at, { weight: kilogramsFromEntry(value ?? 0, unit, set.weight) })}
                  />
                  <NumberField
                    label={`Set ${at + 1} ${timed ? 'seconds' : 'reps'}`}
                    value={set.reps}
                    min={0}
                    max={timed ? 3600 : 999}
                    onCommit={(value) => patchSet(exercise.key, at, { reps: value ?? 0 })}
                  />
                  <NumberField
                    label={`Set ${at + 1} RPE`}
                    optional
                    min={1}
                    max={10}
                    placeholder="–"
                    value={set.rpe}
                    onCommit={(value) => patchSet(exercise.key, at, { rpe: value })}
                  />
                  <IconButton
                    label={`Remove set ${at + 1}`}
                    disabled={exercise.sets.length === 1}
                    onClick={() => patchExercise(exercise.key, (entry) => ({ ...entry, sets: entry.sets.filter((_, position) => position !== at) }))}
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
                onClick={() => patchExercise(exercise.key, (entry) => ({ ...entry, sets: [...entry.sets, { ...entry.sets[entry.sets.length - 1] }] }))}
              >
                Add set
              </Button>
              {exercise.sets.length > 1 && (
                <Button
                  size="sm"
                  variant="text"
                  icon={<Copy size={16} />}
                  onClick={() => patchExercise(exercise.key, (entry) => ({ ...entry, sets: entry.sets.map(() => ({ ...entry.sets[0] })) }))}
                >
                  Copy set 1 to all
                </Button>
              )}
              {bodyweight && <span className="og-secondary og-exercise__hint">A negative weight is assistance.</span>}
            </div>
            <TextInput
              className="og-exercise__note"
              placeholder="Note for this exercise (optional)"
              aria-label={`Note for ${label}`}
              value={exercise.note}
              maxLength={500}
              onChange={(event) => patchExercise(exercise.key, (entry) => ({ ...entry, note: event.target.value }))}
            />
          </section>
        );
      })}

      {draft.exercises.length > 0 && (
        <div className="og-editor__foot">
          <Button variant="tonal" icon={<Plus size={18} />} onClick={() => setPicking(true)}>
            Add exercises
          </Button>
          <Button variant="primary" icon={<Check size={18} />} onClick={() => void save()} busy={busy} disabled={!dirty && !isNew}>
            Save
          </Button>
        </div>
      )}

      <ExercisePicker open={picking} onClose={() => setPicking(false)} catalog={catalog} taken={taken} onPick={add} />
    </div>
  );
}
