import { describe, expect, it } from 'vitest';
import { Catalog } from './catalog';
import { EXERCISE_SEARCH_NAMES } from './exerciseSearchNames';
import { LIBRARY } from './library';
import type { ExerciseDefinitionRow } from './types';

/** The same cases as the Android app's `test/exercise_identity_test.dart`. */
const catalog = new Catalog([]);
const pressId = 'builtin:dumbbell-press';
const found = (query: string, from = catalog) => from.search(query).map((definition) => definition.name);
const row = (id: string, data: object) =>
  ({ id, data: { id, aliases: [], category: 'Custom', builtIn: false, mergedIntoId: null, ...data } }) as unknown as ExerciseDefinitionRow;

describe('exercise search', () => {
  it('finds a movement by its aliases, once', () => {
    expect(catalog.search('DB Bench').filter((definition) => definition.id === pressId)).toHaveLength(1);
  });

  it.each([
    ['ohp', 'Overhead Press'],
    ['military press', 'Overhead Press'],
    ['skullcrusher', 'Skull Crusher'],
    ['lat pull down', 'Lat Pulldown'],
    ['benchpress', 'Bench Press'],
    ['press bench', 'Bench Press'],
    ['calf raises', 'Calf Raise'],
    ['bicep curls', 'Bicep Curl'],
    ['hamstring curl', 'Leg Curl'],
    ['rows', 'Barbell Row'],
    ['pull up', 'Pull-ups'],
  ])('finds "%s" as %s', (query, name) => {
    expect(found(query)).toContain(name);
  });

  it('counts only the start of a short word', () => {
    // These all have "flat" in them.
    expect(found('lat')).not.toContain('Bench Press');
    expect(found('zzz')).toEqual([]);
  });

  it('finds a renamed movement by its everyday names, and one of the person\'s own by its words', () => {
    const own = new Catalog([
      row('builtin:overhead-press', { name: 'Standing Press', category: 'Shoulders', builtIn: true }),
      row('own', { name: 'Zercher Good Morning' }),
    ]);
    expect(found('ohp', own)).toEqual(['Standing Press']);
    expect(found('good-mornings zercher', own)).toEqual(['Zercher Good Morning']);
  });

  it('lists everything for an empty search', () => {
    expect(catalog.search('  ')).toHaveLength(LIBRARY.length);
    expect(catalog.suggestions('  ')).toEqual([]);
  });

  it('suggests the closest movement first for a misspelt name', () => {
    expect(catalog.search('dumbell pres')).toEqual([]);
    expect(catalog.suggestions('dumbell pres')[0].id).toBe(pressId);
    expect(catalog.suggestions('skullcrsher')[0].name).toBe('Skull Crusher');
    expect(catalog.suggestions('zzz', 0.3)).toEqual([]);
  });
});

describe('a name only search knows', () => {
  it('never decides which movement it is', () => {
    for (const [name, searchNames] of Object.entries(EXERCISE_SEARCH_NAMES)) {
      const id = LIBRARY.find((entry) => entry.name === name)?.id;
      expect(id, name).toBeDefined();
      for (const searchName of searchNames) {
        expect(catalog.findByName(searchName), searchName).toBeUndefined();
        expect(catalog.identity(searchName), searchName).not.toBe(id);
      }
    }
  });
});
