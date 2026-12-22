import { useSyncExternalStore } from 'react';
import type { LoggedSet } from './records';

/**
 * What someone did on this page, kept in memory only: the bar they loaded and
 * the sets they logged in the demo. The closing section reads it back as a
 * workout summary. Nothing here is stored or sent.
 */
interface Visit {
  /** The weight on the hero's bar. */
  load: number;
  /** Whether they touched the bar at all. */
  loaded: boolean;
  sets: readonly LoggedSet[];
  /** The set that got the PR mark, if one did. */
  record: LoggedSet | null;
}

export const OPENING_LOAD = 115;

const opening: Visit = { load: OPENING_LOAD, loaded: false, sets: [], record: null };
let visit = opening;
const listeners = new Set<() => void>();

export function updateVisit(change: Partial<Visit>) {
  visit = { ...visit, ...change };
  listeners.forEach((listener) => listener());
}

export const getVisit = () => visit;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useVisit = () => useSyncExternalStore(subscribe, getVisit, () => opening);

/** A CSS pixel is a 96th of an inch, whatever the screen makes of it. */
const METRES_PER_PIXEL = 0.0254 / 96;
let travelled = 0;

/** Counts how far the page has been scrolled, in metres, until the returned function is called. */
export function trackScrolling() {
  let last = window.scrollY;
  const onScroll = () => {
    travelled += Math.abs(window.scrollY - last) * METRES_PER_PIXEL;
    last = window.scrollY;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => window.removeEventListener('scroll', onScroll);
}

export const metresScrolled = () => travelled;
