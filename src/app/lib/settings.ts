import { useSyncExternalStore } from 'react';
import { config } from '../../config';
import type { WeightUnit } from './format';
import { regionDefaults, regionOf } from './region';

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
/**
 * An account made before this day may have been used here while everyone
 * started on kilograms and Monday. Signing out leaves no trace of that in the
 * browser, so the account's age decides. It must not be earlier than the day
 * this went live.
 */
export const REGION_DEFAULTS_SINCE = Date.parse('2027-01-15T00:00:00Z');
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

let settled = false;

/**
 * Settles the unit and the first weekday the first time someone is seen here,
 * and stores them, so a later change of language or place changes nothing:
 * a new person's from their browser's region, and for anyone who may have used
 * the site before ([returning]) the kilograms and Monday they have always seen.
 */
export function settleSettings(returning: boolean) {
  if (settled) return;
  settled = true;
  try {
    if (window.localStorage.getItem(KEY) !== null) return;
  } catch {
    // Storage refused: this holds for the visit, as a choice does.
  }
  const { unit, weekStart } = returning ? defaults : regionDefaults(regionOf(navigator.languages));
  setSettings({ unit, weekStart });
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
