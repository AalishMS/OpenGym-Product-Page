import { describe, expect, it } from 'vitest';
import { formatEntryWeight, unitToKilograms } from '../lib/format';
import { Catalog } from './catalog';
import { entryModeOf, loadModeOf, shownEntry, storedEntry } from './loadMode';
import type { ExerciseDefinitionRow } from './types';

const custom = { id: 'own', data: { id: 'own', name: 'Assisted Dip', aliases: [], category: 'Chest', builtIn: false, mergedIntoId: null } };
const catalog = new Catalog([custom as unknown as ExerciseDefinitionRow]);
const movement = (name: string, exerciseId: string, loadMode?: string) => ({ name, exerciseId, loadMode });
const pullUps = movement('Pull-ups', 'builtin:pull-ups');
const row = movement('Barbell Row', 'builtin:barbell-row');
const dip = movement('Assisted Dip', 'own');
const of = (...weights: number[]) => weights.map((weight) => ({ weight }));

describe('how an exercise reads its weights', () => {
  it('follows the app: the chosen type, then the sets, the name and the movement', () => {
    expect(loadModeOf(catalog, row, of(60))).toBe('weight');
    expect(loadModeOf(catalog, pullUps, of(0, 10))).toBe('added');
    expect(loadModeOf(catalog, pullUps, of(-20, 0))).toBe('assisted');
    expect(loadModeOf(catalog, dip, of(0))).toBe('assisted');
    expect(loadModeOf(catalog, { ...row, loadMode: 'assisted' }, of(0))).toBe('assisted');
    expect(loadModeOf(catalog, { ...pullUps, loadMode: 'weight' }, of(0))).toBe('weight');
    expect(loadModeOf(catalog, { ...dip, loadMode: 'added' }, of(0))).toBe('added');
  });

  it('shows help as a plain figure and stores it as help', () => {
    for (const exercise of [dip, { ...row, loadMode: 'assisted' }]) {
      const mode = entryModeOf(catalog, exercise, of(-20));
      expect(shownEntry(mode, -20, 'kg')).toBe(20);
      expect(storedEntry(mode, 15, 'kg', -20)).toBe(-15);
      expect(storedEntry(mode, 15, 'kg', 0)).toBe(-15);
      expect(Object.is(storedEntry(mode, 0, 'kg', -20), 0)).toBe(true);
    }
    // Help in pounds that still shows the same keeps its stored kilograms.
    const help = -unitToKilograms(44.1, 'lbs');
    expect(storedEntry('assisted', Number(formatEntryWeight(-help, 'lbs')), 'lbs', help)).toBe(help);
  });

  it('takes a sign when one column of help or load would misread a set', () => {
    // Weighted pull-ups finished with help.
    expect(entryModeOf(catalog, pullUps, of(10, 0, -20))).toBe('added');
    expect(entryModeOf(catalog, { ...row, loadMode: 'weight' }, of(-20))).toBe('added');
    expect(entryModeOf(catalog, dip, of(20))).toBe('added');
    expect(shownEntry('added', -20, 'kg')).toBe(-20);
    expect(storedEntry('added', -15, 'kg', 0)).toBe(-15);
  });
});
