import { useSyncExternalStore } from 'react';
import { config } from '../../config';
import type { WeightUnit } from './format';

/**
 * Preferences of this browser. The app keeps the same ones on each device
 * (they are not part of the synced account), so the web keeps its own.
 */
export interface Settings {
  unit: WeightUnit;
  /** 1 Monday … 7 Sunday, as in the app. */
  weekStart: number;
  theme: 'system' | 'light' | 'dark';
  /** An accent's name from `config.appAccents`. */
  accent: string;
}

const KEY = 'opengym-web-settings';
const defaults: Settings = { unit: 'kg', weekStart: 1, theme: 'system', accent: 'Teal' };

function read(): Settings {
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return {
      unit: stored.unit === 'lbs' ? 'lbs' : 'kg',
      weekStart: typeof stored.weekStart === 'number' && stored.weekStart >= 1 && stored.weekStart <= 7 ? stored.weekStart : 1,
      theme: stored.theme === 'light' || stored.theme === 'dark' ? stored.theme : 'system',
      accent: config.appAccents.some((accent) => accent.name === stored.accent) ? stored.accent! : defaults.accent,
    };
  } catch {
    return defaults;
  }
}

let current: Settings | null = null;
const listeners = new Set<() => void>();
const snapshot = () => (current ??= read());

export function setSettings(patch: Partial<Settings>) {
  current = { ...snapshot(), ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private windows can refuse storage; the choice still holds for this visit.
  }
  for (const listener of listeners) listener();
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot,
    () => defaults,
  );
}

export const accentSeed = (name: string) =>
  (config.appAccents.find((accent) => accent.name === name) ?? config.appAccents[4]).seed;
