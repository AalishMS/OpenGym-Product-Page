import { isUuid, legacyExerciseId, normalizeName } from '../lib/ids';
import { likeness, matchesWords, searchWords } from './exerciseSearch';
import { EXERCISE_SEARCH_NAMES } from './exerciseSearchNames';
import { LIBRARY, type ExerciseKind } from './library';
import type { ExerciseDefinitionRow } from './types';

export interface ExerciseDefinition {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  builtIn: boolean;
  mergedIntoId: string | null;
  /** Whether the account has its own row for it (a custom, renamed or merged movement). */
  stored: boolean;
}

const KIND_BY_ID = new Map<string, ExerciseKind>(LIBRARY.map((entry) => [entry.id, entry.kind]));
const SEARCH_NAMES_BY_ID = new Map(LIBRARY.map((entry) => [entry.id, EXERCISE_SEARCH_NAMES[entry.name] ?? []]));

/** Every name a movement is found by: its own, its aliases, and the everyday names that only search knows. */
const searchLabels = (definition: ExerciseDefinition) => [
  definition.name,
  ...definition.aliases,
  ...(SEARCH_NAMES_BY_ID.get(definition.id) ?? []),
];

/**
 * A movement is its catalog ID, never the name an occurrence carries. This
 * is the app's `ExerciseCatalog` over one snapshot of the account's
 * definitions: bundled movements plus the account's custom, renamed and
 * merged ones.
 */
export class Catalog {
  private readonly byId = new Map<string, ExerciseDefinition>();
  private readonly canonical = new Map<string, string>();
  private names: Map<string, Set<string>> | null = null;
  private activeList: ExerciseDefinition[] | null = null;

  constructor(stored: Iterable<ExerciseDefinitionRow>) {
    const library = new Map<string, ExerciseDefinition>();
    for (const entry of LIBRARY) {
      library.set(entry.id, {
        id: entry.id,
        name: entry.name,
        aliases: [...entry.aliases],
        category: entry.category,
        builtIn: true,
        mergedIntoId: null,
        stored: false,
      });
    }
    for (const [id, definition] of library) this.byId.set(id, definition);
    for (const row of stored) {
      const data = row.data;
      if (!data || typeof data.name !== 'string' || !data.name.trim()) continue;
      const definition: ExerciseDefinition = {
        id: row.id,
        name: data.name,
        aliases: Array.isArray(data.aliases) ? data.aliases.filter((alias) => typeof alias === 'string') : [],
        category: typeof data.category === 'string' ? data.category : 'Custom',
        builtIn: data.builtIn === true,
        mergedIntoId: typeof data.mergedIntoId === 'string' && data.mergedIntoId ? data.mergedIntoId : null,
        stored: true,
      };
      // A renamed bundled movement is still found by every name the library knows it by.
      const bundled = library.get(row.id);
      if (bundled && definition.builtIn) {
        const own = normalizeName(definition.name);
        const merged = new Set(definition.aliases);
        for (const alias of [bundled.name, ...bundled.aliases]) {
          if (normalizeName(alias) !== own) merged.add(alias);
        }
        definition.aliases = [...merged];
      }
      this.byId.set(row.id, definition);
    }
  }

  get all(): ExerciseDefinition[] {
    return [...this.byId.values()];
  }

  get(id: string): ExerciseDefinition | undefined {
    return this.byId.get(id);
  }

  /** Follows merges to the movement an ID stands for now. */
  canonicalId(id: string): string {
    const known = this.canonical.get(id);
    if (known !== undefined) return known;
    const path: string[] = [];
    let current = id;
    for (;;) {
      const cycle = path.indexOf(current);
      if (cycle >= 0) {
        // Opposing merges made offline: every device keeps the smallest ID of the cycle.
        const representative = path.slice(cycle).sort()[0];
        for (const entry of path) this.canonical.set(entry, representative);
        return representative;
      }
      path.push(current);
      const next = this.byId.get(current)?.mergedIntoId;
      if (!next || !this.byId.has(next)) {
        for (const entry of path) this.canonical.set(entry, current);
        return current;
      }
      current = next;
    }
  }

  findByName(name: string): ExerciseDefinition | undefined {
    if (!this.names) {
      this.names = new Map();
      for (const definition of this.byId.values()) {
        for (const label of [definition.name, ...definition.aliases]) {
          const key = normalizeName(label);
          let ids = this.names.get(key);
          if (!ids) this.names.set(key, (ids = new Set()));
          ids.add(definition.id);
        }
      }
    }
    const ids = new Set([...(this.names.get(normalizeName(name)) ?? [])].map((id) => this.canonicalId(id)));
    return ids.size === 1 ? this.byId.get([...ids][0]) : undefined;
  }

  /** The stable identity of an occurrence, from its ID when it has one and its name otherwise. */
  identity(name: string, exerciseId?: string | null): string {
    if (exerciseId) return this.canonicalId(exerciseId);
    if (this.byId.has(name) || name.startsWith('builtin:') || isUuid(name)) return this.canonicalId(name);
    return this.canonicalId(this.findByName(name)?.id ?? legacyExerciseId(name));
  }

  /** The name to show for an occurrence: the movement's catalog name, or its own snapshot. */
  label(name: string, exerciseId?: string | null): string {
    return this.byId.get(this.identity(name, exerciseId))?.name ?? name;
  }

  kindOf(name: string, exerciseId?: string | null): ExerciseKind {
    return KIND_BY_ID.get(this.identity(name, exerciseId)) ?? 'weighted';
  }

  isTimed(name: string, exerciseId?: string | null): boolean {
    return this.kindOf(name, exerciseId) === 'timed';
  }

  categoryOf(id: string): string {
    return this.byId.get(this.canonicalId(id))?.category ?? 'Custom';
  }

  /** Movements that have not been merged into another, by name. */
  get active(): ExerciseDefinition[] {
    if (!this.activeList) {
      this.activeList = this.all
        .filter((definition) => this.canonicalId(definition.id) === definition.id)
        .sort((a, b) => {
          const left = a.name.toLowerCase();
          const right = b.name.toLowerCase();
          return left < right ? -1 : left > right ? 1 : 0;
        });
    }
    return this.activeList;
  }

  /**
   * The movements with [query] in their name or an alias, or with every word
   * of it in any name they are found by, however it is spaced, hyphenated,
   * ordered or put in the plural (`exerciseSearch.ts`).
   */
  search(query: string): ExerciseDefinition[] {
    const key = normalizeName(query);
    if (!key) return this.active;
    const words = searchWords(query);
    const ids = new Set(
      this.all
        .filter(
          (definition) =>
            normalizeName(definition.name).includes(key) ||
            definition.aliases.some((alias) => normalizeName(alias).includes(key)) ||
            searchLabels(definition).some((label) => matchesWords(words, label)),
        )
        .map((definition) => this.canonicalId(definition.id)),
    );
    return this.active.filter((definition) => ids.has(definition.id));
  }

  /**
   * The movements closest to [query], each at least [least] like it, closest
   * first. They never establish identity: the person chooses one, or creates
   * their own.
   */
  suggestions(query: string, least = 0.45): ExerciseDefinition[] {
    const words = searchWords(query);
    if (words.length === 0) return [];
    return this.active
      .map((definition) => ({ definition, score: Math.max(...searchLabels(definition).map((label) => likeness(words, label))) }))
      .filter(({ score }) => score >= least)
      .sort((a, b) => b.score - a.score || (a.definition.name < b.definition.name ? -1 : 1))
      .map(({ definition }) => definition);
  }

  /** Another movement that already goes by [name], if any: the two would be merged, not renamed. */
  nameOwner(id: string, name: string): ExerciseDefinition | undefined {
    const key = normalizeName(name);
    const self = this.canonicalId(id);
    for (const definition of this.all) {
      const owner = this.canonicalId(definition.id);
      if (owner === self) continue;
      if ([definition.name, ...definition.aliases].some((alias) => normalizeName(alias) === key)) {
        return this.byId.get(owner);
      }
    }
    return undefined;
  }

  /** Whether merging would change how the source is measured (a hold stores seconds as reps). */
  mergeChangesMeasurement(sourceId: string, targetId: string): boolean {
    const timed = (id: string) => KIND_BY_ID.get(this.canonicalId(id)) === 'timed';
    return timed(sourceId) !== timed(targetId);
  }

  /** A bundled hold and a bundled lift are never merged; a custom movement may join either. */
  canMerge(sourceId: string, targetId: string): boolean {
    const source = this.byId.get(this.canonicalId(sourceId));
    const target = this.byId.get(this.canonicalId(targetId));
    if (!source || !target || source.id === target.id) return false;
    return !this.mergeChangesMeasurement(source.id, target.id) || !source.builtIn;
  }
}
