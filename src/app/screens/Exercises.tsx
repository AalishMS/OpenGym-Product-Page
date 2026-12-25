import { ChartLine, Ellipsis, Merge, Pencil, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExerciseDefinition } from '../data/catalog';
import type { ExerciseDefinitionRow } from '../data/types';
import { createCustomExercise, exerciseNameError, mergeExercise, messageOf, renameExercise } from '../data/mutations';
import { useTraining } from '../data/hooks';
import { countOf } from '../lib/format';
import { navigate } from '../lib/router';
import { saveAsking } from '../ui/conflict';
import { toast } from '../ui/feedback';
import { Button, Dialog, EmptyState, Field, Menu, PageHeader, Select, TextInput } from '../ui/kit';

const KIND_LABEL = { weighted: null, bodyweight: 'Bodyweight', timed: 'Timed' } as const;

/** The movements the account knows: the bundled library and the person's own, with rename and merge. */
export function Exercises() {
  const { data, catalog } = useTraining();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [onlyUsed, setOnlyUsed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<(ExerciseDefinition & { row: ExerciseDefinitionRow | null }) | null>(null);
  const [merging, setMerging] = useState<ExerciseDefinition | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // How much of the account's training uses each movement, across every split.
  const usage = useMemo(() => {
    const plans = new Map<string, number>();
    const workouts = new Map<string, number>();
    const count = (into: Map<string, number>, exercises: readonly { name: string; exerciseId: string | null }[]) => {
      for (const id of new Set(exercises.map((exercise) => catalog.identity(exercise.name, exercise.exerciseId)))) {
        into.set(id, (into.get(id) ?? 0) + 1);
      }
    };
    for (const plan of Object.values(data.plans)) if (plan.deleted_at === null) count(plans, plan.data.exercises ?? []);
    for (const session of Object.values(data.sessions)) if (session.deleted_at === null) count(workouts, session.data.exercises ?? []);
    return { plans, workouts };
  }, [data.plans, data.sessions, catalog]);

  const categories = useMemo(() => [...new Set(catalog.active.map((entry) => entry.category))].sort(), [catalog]);
  const results = catalog
    .search(query)
    .filter((entry) => (category === '' || entry.category === category) && (!onlyUsed || usage.plans.has(entry.id) || usage.workouts.has(entry.id)));

  const close = () => {
    setCreating(false);
    setRenaming(null);
    setMerging(null);
    setProblem(null);
    setName('');
    setTarget('');
  };
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      // Null: the person was asked about another device's version, and kept editing.
      if ((await work()) === null) return;
      close();
      toast(done);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  const submitName = () => {
    const invalid = exerciseNameError(name);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    if (renaming) {
      if (catalog.nameOwner(renaming.id, name)) {
        setProblem('Another exercise already goes by that name. Use Merge to combine them.');
        return;
      }
      const rename = () =>
        saveAsking(
          renaming.row,
          (over) => renameExercise(renaming.id, name, over),
          (stored) => ({
            title: 'Exercise renamed on another device',
            body: `It is now called ${stored?.data.name}. Saving yours replaces that name.`,
          }),
        );
      void run(rename, 'Exercise renamed');
    } else {
      if (catalog.findByName(name)) {
        setProblem('An exercise already goes by that name.');
        return;
      }
      void run(() => createCustomExercise(name), 'Exercise added');
    }
  };
  const mergeTargets = merging ? catalog.active.filter((entry) => entry.id !== merging.id && catalog.canMerge(merging.id, entry.id)) : [];

  const renderEntry = (entry: (typeof results)[number]) => {
          const kind = KIND_LABEL[catalog.kindOf(entry.id, entry.id)];
          const plans = usage.plans.get(entry.id) ?? 0;
          const workouts = usage.workouts.get(entry.id) ?? 0;
          return (
            <div className="og-row og-library__item" key={entry.id}>
              <span className="og-row__main">
                <span className="og-row__title">{entry.name}</span>
                <span className="og-row__detail">
                  {entry.category}
                  {kind ? `, ${kind.toLowerCase()}` : ''}
                  {entry.aliases.length > 0 ? `, also ${entry.aliases.slice(0, 2).join(', ')}` : ''}
                </span>
              </span>
              {!entry.builtIn && <span className="og-chip">Yours</span>}
              {entry.builtIn && entry.stored && <span className="og-chip">Renamed</span>}
              {(plans > 0 || workouts > 0) && (
                <span className="og-row__figures og-hide-narrow">
                  <span>{`${countOf(plans, 'plan')}, ${countOf(workouts, 'workout')}`}</span>
                </span>
              )}
              <Menu
                label={`Actions for ${entry.name}`}
                trigger={<Ellipsis size={18} />}
                items={[
                  {
                    label: 'Rename',
                    icon: <Pencil size={16} />,
                    onSelect: () => {
                      setRenaming({ ...entry, row: data.exercises[entry.id] ?? null });
                      setName(entry.name);
                    },
                  },
                  { label: 'Merge into another', icon: <Merge size={16} />, onSelect: () => setMerging(entry) },
                  {
                    label: 'View progress',
                    icon: <ChartLine size={16} />,
                    disabled: workouts === 0,
                    divided: true,
                    onSelect: () => void navigate(`/stats/${encodeURIComponent(entry.id)}`),
                  },
                ]}
              />
            </div>
          );
  };
  const byGroup = new Map<string, (typeof results)[number][]>();
  for (const entry of results) byGroup.set(entry.category, [...(byGroup.get(entry.category) ?? []), entry]);
  const groups = [...byGroup].sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="og-page">
      <PageHeader
        title="Exercises"
        detail={`${countOf(catalog.active.length, 'exercise')}: the built-in library and your own`}
        actions={
          <Button variant="primary" icon={<Plus size={18} />} onClick={() => setCreating(true)}>
            New exercise
          </Button>
        }
      />
      <div className="og-toolbar">
        <div className="og-pick__search">
          <Search size={18} aria-hidden="true" />
          <TextInput placeholder="Search exercises" aria-label="Search exercises" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <Select aria-label="Muscle group" value={category} onChange={(event) => setCategory(event.target.value)} style={{ width: 'auto' }}>
          <option value="">All groups</option>
          {categories.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </Select>
        <label className="og-check">
          <input type="checkbox" checked={onlyUsed} onChange={(event) => setOnlyUsed(event.target.checked)} />
          In use
        </label>
      </div>

      {results.length === 0 ? (
        <div className="og-card">
          <EmptyState title="No exercise matches" body="Check the spelling, or add it as an exercise of your own." />
        </div>
      ) : (
        <div className="og-library">
          {groups.map(([group, entries]) => (
            <section className="og-library__group" key={group}>
              <h2 className="og-section-title">
                <span>
                  {group} <span className="og-secondary">{entries.length}</span>
                </span>
              </h2>
              <div className="og-library__grid">{entries.map(renderEntry)}</div>
            </section>
          ))}
        </div>
      )}

      <Dialog
        open={creating || renaming !== null}
        onClose={close}
        locked={busy}
        size="sm"
        title={renaming ? 'Rename exercise' : 'New exercise'}
        footer={
          <>
            <Button variant="text" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submitName} busy={busy}>
              {renaming ? 'Rename' : 'Add'}
            </Button>
          </>
        }
      >
        <Field
          label="Name"
          error={problem}
          hint={renaming ? 'Every plan and workout that uses it shows the new name. The old one still finds it in search.' : 'It appears in the exercise list of the app and of this site.'}
        >
          <TextInput
            autoFocus
            value={name}
            maxLength={100}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitName();
            }}
          />
        </Field>
      </Dialog>

      <Dialog
        open={merging !== null}
        onClose={close}
        locked={busy}
        size="sm"
        title={`Merge ${merging?.name ?? ''}`}
        footer={
          <>
            <Button variant="text" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              busy={busy}
              disabled={target === ''}
              onClick={() => merging && void run(() => mergeExercise(merging.id, target), 'Exercises merged')}
            >
              Merge
            </Button>
          </>
        }
      >
        <p className="og-dialog__text">
          Every plan and workout that uses {merging?.name} then counts as the exercise you choose: one name, one history,
          shared records. <strong>A merge cannot be undone.</strong>
        </p>
        <Field label="Merge into" error={problem}>
          <Select value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="">Choose an exercise</option>
            {mergeTargets.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </Field>
        {merging && target !== '' && catalog.mergeChangesMeasurement(merging.id, target) && (
          <p className="og-dialog__text">
            {catalog.get(target)?.name} is timed, so the reps logged for {merging.name} will be read as seconds.
          </p>
        )}
      </Dialog>
    </div>
  );
}
