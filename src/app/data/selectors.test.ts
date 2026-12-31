import { describe, expect, it } from 'vitest';
import { openDrafts } from './selectors';
import type { AccountData } from './store';
import type { SessionRow } from './types';

describe('a workout being logged on the phone', () => {
  const draft = (id: string, startedAt: string | null, sets: { reps: number; done?: boolean }[], more: object = {}) =>
    ({
      id,
      split_id: 'split',
      deleted_at: null,
      data: { isCompleted: false, startedAt, exercises: [{ name: 'Squat', sets: sets.map((set) => ({ weight: 60, ...set })) }], ...more },
    }) as unknown as SessionRow;
  const open = (...sessions: SessionRow[]) =>
    openDrafts({ sessions: Object.fromEntries(sessions.map((session) => [session.id, session])) } as unknown as AccountData, 'split').map(
      (session) => session.id,
    );

  it('is one whose timer ran or with a set marked done', () => {
    expect(
      open(
        draft('timed', '2026-12-01T18:30:00.000', [{ reps: 5, done: false }]),
        draft('ticked', null, [{ reps: 5, done: true }, { reps: 5, done: false }]),
        draft('opened', null, [{ reps: 5, done: false }]),
        // An empty row marked done is no set.
        draft('empty', null, [{ reps: 0, done: true }]),
        draft('logged', null, [{ reps: 5, done: true }], { isCompleted: true }),
      ),
    ).toEqual(['timed', 'ticked']);
  });
});
