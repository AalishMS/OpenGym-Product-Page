import { describe, expect, it } from 'vitest';
import { draftOf, signature, templatesOf, withTargets } from './planDraft';
import type { ExerciseTemplate, PlanRow } from './types';

const range = { repsMin: 8, repsMax: 12 };
const bench: ExerciseTemplate = {
  name: 'Bench Press',
  exerciseId: 'builtin:bench-press',
  sets: 3,
  setTargets: [
    { reps: 8, weight: 60, rpe: 8, ...range },
    { reps: 8, weight: 60, rpe: 8, ...range },
    { reps: 15, weight: 40, rpe: 9, repsMin: 12, repsMax: 15 },
  ],
  note: 'pause',
  prescription: '3 x 8-12',
  effort: 'RIR 2',
  rest: '2-3 min',
  supersetGroup: 'A',
  progression: { model: 'total', increment: 2.5, targetTotal: 30, backoffPercent: 10 },
  loadMode: 'added',
  somethingNewer: { kept: true },
};
const planWith = (...exercises: ExerciseTemplate[]) =>
  ({ name: 'Push', plan_color: null, data: { exercises } }) as unknown as PlanRow;

describe('a plan opened in the editor', () => {
  it('saves back everything the editor does not show', () => {
    expect(templatesOf(draftOf(planWith(bench)))).toEqual([bench]);
  });

  it('keeps an older plan free of settings it never had', () => {
    const old = { name: 'Row', exerciseId: null, sets: 1, setTargets: [{ reps: 8, weight: 50, rpe: null }], note: null };
    expect(templatesOf(draftOf(planWith(old)))).toEqual([old]);
  });

  it('keeps each set its own rep range, and drops what a new set count makes false', () => {
    const draft = draftOf(planWith(bench));
    draft.exercises[0].sets.splice(0, 1);
    const [saved] = templatesOf(draft);
    expect(saved.setTargets).toEqual(bench.setTargets!.slice(1));
    expect(saved).not.toHaveProperty('prescription');
    expect(saved.progression).toEqual({ model: 'total', increment: 2.5, backoffPercent: 10 });
    expect(saved).toMatchObject({ effort: 'RIR 2', rest: '2-3 min', supersetGroup: 'A', loadMode: 'added' });
    // The row the plan was opened from is the store's: never changed in place.
    expect(bench.prescription).toBe('3 x 8-12');
    expect(bench.progression).toHaveProperty('targetTotal');
  });

  it('takes logged sets as targets without losing ranges or effort', () => {
    const logged = [10, 9, 8, 7].map((reps) => ({ reps, weight: 62.5 }));
    expect(withTargets(bench.setTargets!, logged)).toEqual([
      { reps: 10, weight: 62.5, rpe: 8, ...range },
      { reps: 9, weight: 62.5, rpe: 8, ...range },
      { reps: 8, weight: 62.5, rpe: 9, repsMin: 12, repsMax: 15 },
      { reps: 7, weight: 62.5, rpe: null, repsMin: 12, repsMax: 15 },
    ]);
  });

  it('notices a setting changed on the phone, but not the order of its keys', () => {
    const opened = signature(draftOf(planWith(bench)), 'null');
    const reordered = Object.fromEntries(Object.entries(bench).reverse()) as unknown as ExerciseTemplate;
    expect(signature(draftOf(planWith(reordered)), 'null')).toBe(opened);
    expect(signature(draftOf(planWith({ ...bench, supersetGroup: 'B' })), 'null')).not.toBe(opened);
    expect(signature(draftOf(planWith({ ...bench, setTargets: bench.setTargets!.map((set) => ({ ...set, repsMax: 20 })) })), 'null')).not.toBe(opened);
  });
});
