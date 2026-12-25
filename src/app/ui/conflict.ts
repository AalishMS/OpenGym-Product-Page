import { ChangedElsewhere } from '../data/mutations';
import { confirm } from './feedback';

/**
 * Saves an editor's version of a row over the one it was opened from. When
 * another device changed the row meanwhile, the person decides: keep editing
 * (null, nothing is saved), or save theirs over it. A version that arrives
 * after the question is asked about again.
 */
export async function saveAsking<R, T>(
  opened: R,
  save: (over: R) => Promise<T>,
  question: (stored: R) => { title: string; body: string },
): Promise<{ saved: T } | null> {
  let over = opened;
  for (;;) {
    try {
      return { saved: await save(over) };
    } catch (error) {
      if (!(error instanceof ChangedElsewhere) || !error.stored) throw error;
      const stored = error.stored as R;
      const mine = await confirm({ ...question(stored), cancel: 'Keep editing', confirm: 'Save mine', destructive: true });
      if (!mine) return null;
      over = stored;
    }
  }
}

export const NEWER_VERSION = 'A newer version arrived while you were editing. Saving yours replaces it. To keep it, leave without saving.';
