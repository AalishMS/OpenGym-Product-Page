import { Check, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Catalog, ExerciseDefinition } from '../data/catalog';
import { createCustomExercise, exerciseNameError, messageOf } from '../data/mutations';
import { normalizeName } from '../lib/ids';
import { toast } from '../ui/feedback';
import { Button, Dialog, TextInput } from '../ui/kit';

/** How many of the closest movements stand in for a search that found nothing, and how alike they must be. */
const CLOSEST = 5;
const CLOSEST_LIKENESS = 0.3;

const KIND_LABEL = { weighted: null, bodyweight: 'Bodyweight', timed: 'Timed' } as const;

/**
 * Choose movements from the catalog, or name a new one. Movements already
 * on the list are marked rather than hidden, so the catalog stays whole.
 */
export function ExercisePicker({
  open,
  onClose,
  catalog,
  taken,
  onPick,
  title = 'Add exercises',
}: {
  open: boolean;
  onClose: () => void;
  catalog: Catalog;
  /** Canonical IDs already chosen. */
  taken: ReadonlySet<string>;
  onPick: (exercise: { id: string; name: string }) => void;
  title?: string;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const categories = useMemo(() => [...new Set(catalog.active.map((entry) => entry.category))].sort(), [catalog]);
  const { results, closest } = useMemo(() => {
    const inGroup = (entry: ExerciseDefinition) => category === null || entry.category === category;
    const found = catalog.search(query);
    return {
      results: found.filter(inGroup),
      closest: found.length > 0 ? [] : catalog.suggestions(query, CLOSEST_LIKENESS).filter(inGroup).slice(0, CLOSEST),
    };
  }, [catalog, query, category]);
  const name = query.trim().replace(/\s+/g, ' ');
  const known = name !== '' && catalog.findByName(name) !== undefined;
  const canCreate = name !== '' && !known && exerciseNameError(name) === null;

  const create = async () => {
    setBusy(true);
    try {
      onPick(await createCustomExercise(name));
      setQuery('');
    } catch (error) {
      toast(messageOf(error), 'error');
    } finally {
      setBusy(false);
    }
  };
  const row = (entry: ExerciseDefinition) => {
    const added = taken.has(entry.id);
    const kind = KIND_LABEL[catalog.kindOf(entry.id, entry.id)];
    const alias = query && !normalizeName(entry.name).includes(normalizeName(query)) ? entry.aliases.find((value) => normalizeName(value).includes(normalizeName(query))) : undefined;
    return (
      <button type="button" className="og-pick__row" key={entry.id} disabled={added} onClick={() => onPick({ id: entry.id, name: entry.name })}>
        <span className="og-row__main">
          <span className="og-row__title">{entry.name}</span>
          <span className="og-row__detail">
            {entry.category}
            {kind ? `, ${kind.toLowerCase()}` : ''}
            {alias ? `, also ${alias}` : ''}
          </span>
        </span>
        {added ? <Check size={18} aria-label="Added" /> : <Plus size={18} aria-hidden="true" />}
      </button>
    );
  };
  return (
    <Dialog open={open} onClose={onClose} title={title} size="lg" footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="og-pick">
        <div className="og-pick__search">
          <Search size={18} aria-hidden="true" />
          <TextInput
            autoFocus
            placeholder="Search exercises"
            aria-label="Search exercises"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && canCreate && results.length === 0 && closest.length === 0) void create();
            }}
          />
        </div>
        <div className="og-pick__filters" role="group" aria-label="Muscle group">
          {[null, ...categories].map((entry) => (
            <button
              type="button"
              key={entry ?? 'all'}
              className={`og-filter${category === entry ? ' is-selected' : ''}`}
              aria-pressed={category === entry}
              onClick={() => setCategory(entry)}
            >
              {entry ?? 'All'}
            </button>
          ))}
        </div>
        <div className="og-pick__list">
          {closest.length > 0 && <p className="og-pick__closest">No exact match. Closest exercises:</p>}
          {closest.map(row)}
          {canCreate && (
            <button type="button" className="og-pick__row og-pick__row--create" disabled={busy} onClick={() => void create()}>
              <span className="og-row__main">
                <span className="og-row__title">Create “{name}”</span>
                <span className="og-row__detail">A new exercise of your own</span>
              </span>
              <Plus size={18} aria-hidden="true" />
            </button>
          )}
          {results.map(row)}
          {results.length === 0 && closest.length === 0 && !canCreate && <p className="og-pick__none">No exercise matches.</p>}
        </div>
      </div>
    </Dialog>
  );
}
