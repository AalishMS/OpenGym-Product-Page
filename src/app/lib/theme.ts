import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { inkFor, inkOn, onColor, planSlotOf, planTone, previewPalette } from '../../components/previewTone';
import { accentSeed, useSettings } from './settings';

/**
 * The web app is dressed by the same solver as the Android app: every colour
 * is derived from the accent and the mode against the ground it sits on.
 */
const query = '(prefers-color-scheme: dark)';
const subscribeScheme = (listener: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
};

export function useDark(): boolean {
  const { theme } = useSettings();
  const system = useSyncExternalStore(subscribeScheme, () => window.matchMedia(query).matches, () => true);
  return theme === 'system' ? system : theme === 'dark';
}

export function paletteVars(seed: string, dark: boolean): Record<string, string> {
  const palette = previewPalette(seed, dark) as Record<string, string>;
  return {
    '--og-bg': palette.background,
    '--og-surface': palette.surface,
    '--og-control': palette.control,
    '--og-hairline': palette.hairline,
    '--og-border': palette.border,
    '--og-text': palette.text,
    '--og-text-2': palette.secondary,
    '--og-accent': palette.ink,
    '--og-fill': palette.fill,
    '--og-on-fill': palette.onFill,
    '--og-muted': palette.muted,
    '--og-dim': palette.dim,
    '--og-on-muted': inkOn(seed, palette.muted, dark),
    '--og-success': palette.success,
    '--og-error': palette.error,
    '--og-on-error': onColor(palette.error),
    '--og-rpe0': palette.rpe0,
    '--og-rpe1': palette.rpe1,
    '--og-rpe2': palette.rpe2,
    '--og-rpe3': palette.rpe3,
    '--og-rpe4': palette.rpe4,
    '--og-rpe5': palette.rpe5,
    '--og-shadow': dark ? 'none' : '0 1px 2px rgba(0, 0, 0, 0.05), 0 8px 24px -12px rgba(0, 0, 0, 0.12)',
    '--og-shadow-raised': dark
      ? '0 24px 60px -20px rgba(0, 0, 0, 0.8)'
      : '0 2px 6px rgba(0, 0, 0, 0.06), 0 24px 60px -20px rgba(0, 0, 0, 0.25)',
    '--og-scrim': dark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(20, 20, 20, 0.32)',
  };
}

/** Paints the page in the chosen accent and mode for as long as the app is mounted. */
export function useAppTheme() {
  const { accent } = useSettings();
  const dark = useDark();
  const vars = useMemo(() => paletteVars(accentSeed(accent), dark), [accent, dark]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.ogApp = dark ? 'dark' : 'light';
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', vars['--og-bg']);
    return () => {
      delete root.dataset.ogApp;
      for (const name of Object.keys(vars)) root.style.removeProperty(name);
    };
  }, [vars, dark]);
  return dark;
}

/** The colour a plan is drawn in: its own, solved for the mode, or the accent. */
export function planColor(stored: number | null | undefined, dark: boolean): string {
  return stored == null ? 'var(--og-accent)' : planTone(planSlotOf(stored), dark);
}

/**
 * A plan's colour as a ground (`--og-plan`) and the ink to set on it
 * (`--og-on-plan`). With no colour of its own, a plan wears the accent fill.
 */
export function planVars(stored: number | null | undefined, dark: boolean): React.CSSProperties {
  if (stored == null) return { '--og-plan': 'var(--og-fill)', '--og-on-plan': 'var(--og-on-fill)' } as React.CSSProperties;
  const ground = planTone(planSlotOf(stored), dark);
  return { '--og-plan': ground, '--og-on-plan': onColor(ground) } as React.CSSProperties;
}

/** The RPE ramp step for a logged value, as in the app. */
export const rpeColor = (rpe: number) =>
  `var(--og-rpe${rpe <= 2 ? 0 : rpe <= 4 ? 1 : rpe <= 6 ? 2 : rpe <= 8 ? 3 : rpe === 9 ? 4 : 5})`;

export { inkFor };
