import { useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { AccentContext, LOOK_KEY, defaultLook, type Look } from './accentContext';
import { previewPalette } from './components/previewTone';
import { config } from './config';

let look: Look | undefined;
const listeners = new Set<() => void>();

const read = (): Look => {
  if (look) return look;
  look = defaultLook;
  try {
    const saved = JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') as { accent?: string; appearance?: string };
    look = {
      accent: config.appAccents.find((accent) => accent.name === saved.accent) ?? defaultLook.accent,
      appearance: saved.appearance === 'dark' ? 'dark' : 'light',
    };
  } catch { /* A blocked or damaged store falls back to the default look. */ }
  return look;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The accent as the page's custom properties, solved the way the app solves it. */
const tones = (seed: string) => {
  const light = previewPalette(seed, false);
  const dark = previewPalette(seed, true);
  return {
    '--accent': seed.toLowerCase(),
    '--accent-on-paper': light.ink,
    '--accent-on-ink': dark.ink,
    '--accent-wash': light.muted,
  };
};

const paint = ({ accent, appearance }: Look) => {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(tones(accent.seed))) root.style.setProperty(name, value);
  root.dataset.appearance = appearance;
};

/**
 * Holds the accent and appearance picked in "Make it yours" and writes them
 * onto <html>, so the whole page follows the same choice as the app previews.
 * index.html repeats the saved values before the first paint.
 */
export function AccentProvider({ children }: { children: ReactNode }) {
  const current = useSyncExternalStore(subscribe, read, () => defaultLook);

  useEffect(() => paint(current), [current]);

  const setLook = useCallback((change: Partial<Look>) => {
    look = { ...read(), ...change };
    // At once, so a view transition finds the page already repainted.
    paint(look);
    try {
      localStorage.setItem(LOOK_KEY, JSON.stringify({
        accent: look.accent.name, appearance: look.appearance, tones: tones(look.accent.seed),
      }));
    } catch { /* The choice still holds for this page. */ }
    listeners.forEach((listener) => listener());
  }, []);

  const value = useMemo(() => ({ ...current, setLook }), [current, setLook]);
  return <AccentContext.Provider value={value}>{children}</AccentContext.Provider>;
}
