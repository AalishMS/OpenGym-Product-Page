import { useSyncExternalStore } from 'react';

/** Path routing under `/app`. The host serves the same page for every path below it. */
export const BASE = '/app';

/** The route inside the app: `/`, `/plans`, `/plans/<id>` … without a trailing slash. */
function current(): string {
  const path = window.location.pathname;
  const inside = path.startsWith(BASE) ? path.slice(BASE.length) : '/';
  const trimmed = inside.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

/** Asked before leaving a screen with unsaved changes. Resolves true to leave. */
let guard: (() => Promise<boolean>) | null = null;
export function setLeaveGuard(next: (() => Promise<boolean>) | null) {
  guard = next;
}

export const hrefOf = (to: string) => (to === '/' ? `${BASE}/` : `${BASE}${to}`);
let shown = typeof window === 'undefined' ? '/' : current();

/** Goes to [to]. False when unsaved work kept the person where they were. */
export async function navigate(to: string, options: { replace?: boolean; force?: boolean } = {}): Promise<boolean> {
  if (to === current()) return true;
  if (guard && !options.force && !(await guard())) return false;
  guard = null;
  if (options.replace) window.history.replaceState(null, '', hrefOf(to));
  else window.history.pushState(null, '', hrefOf(to));
  shown = current();
  window.scrollTo(0, 0);
  emit();
  return true;
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const target = current();
    if (!guard || target === shown) {
      shown = target;
      emit();
      return;
    }
    // Back was pressed over unsaved changes: stay put until the person decides.
    const ask = guard;
    window.history.pushState(null, '', hrefOf(shown));
    void ask().then((leave) => {
      if (!leave) return;
      guard = null;
      window.history.replaceState(null, '', hrefOf(target));
      shown = target;
      emit();
    });
  });
  window.addEventListener('beforeunload', (event) => {
    if (guard) event.preventDefault();
  });
}

export function usePath(): string {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    current,
    () => '/',
  );
}
