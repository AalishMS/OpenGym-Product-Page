import { useEffect, useRef, type RefObject } from 'react';
import { useMotionValue } from 'framer-motion';

/** Where an element stands: its top below the top of the screen, its height, and the height of the screen. */
export interface Place {
  top: number;
  height: number;
  view: number;
}

interface Followed {
  element: HTMLElement;
  read: (place: Place) => void;
  /** Measured from the top of the page. */
  top: number;
  height: number;
  /** Whether it was close enough last time to be told where it stands. */
  near: boolean;
}

/**
 * Everything that moves with the page hears about it from here. Positions are
 * measured when the page changes size and never while it scrolls, so following
 * is plain arithmetic and costs no layout. An element well out of view is told
 * once, where it ends up, and then left alone.
 */
const all = new Set<Followed>();
let view = 0;
let stale = true;
let frame = 0;
let sizes: ResizeObserver | null = null;

function measure() {
  stale = false;
  // The height without a phone browser's bars, which is what 100svh means too.
  view = document.documentElement.clientHeight;
  const { scrollY } = window;
  for (const each of all) {
    const box = each.element.getBoundingClientRect();
    each.top = box.top + scrollY;
    each.height = box.height;
  }
}

function tell(everyone: boolean) {
  const { scrollY } = window;
  for (const each of all) {
    const top = each.top - scrollY;
    const near = top < view * 1.4 && top + each.height > view * -0.4;
    if (near || each.near || everyone) each.read({ top, height: each.height, view });
    each.near = near;
  }
}

const onScroll = () => {
  if (stale) measure();
  tell(false);
};

const remeasure = () => {
  stale = true;
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    measure();
    tell(true);
  });
};

/** Tells `read` where an element stands, now and whenever that changes. */
export function follow(element: HTMLElement, read: (place: Place) => void) {
  const each: Followed = { element, read, top: 0, height: 0, near: true };
  if (!sizes) {
    sizes = new ResizeObserver(remeasure);
    sizes.observe(document.body);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', remeasure, { passive: true });
  }
  all.add(each);
  sizes.observe(element);
  remeasure();
  return () => {
    all.delete(each);
    sizes!.unobserve(element);
  };
}

/** Follows an element for as long as a component is on the page. */
export function useFollow(target: RefObject<HTMLElement | null>, read: (place: Place) => void) {
  const latest = useRef(read);
  useEffect(() => {
    latest.current = read;
  });
  useEffect(() => follow(target.current!, (place) => latest.current(place)), [target]);
}

/** Turns where an element stands into a value to animate from. */
export function useFollowed(target: RefObject<HTMLElement | null>, read: (place: Place) => number) {
  const value = useMotionValue(0);
  useFollow(target, (place) => value.set(read(place)));
  return value;
}

/**
 * Calls back once the page moves slower than half a screen a second. For work
 * that is only worth its frames to someone who has stopped to look.
 */
export function whenCalm(then: () => void) {
  const { innerHeight } = window;
  let last = window.scrollY;
  const timer = window.setInterval(() => {
    const moved = Math.abs(window.scrollY - last);
    last = window.scrollY;
    if (moved > innerHeight * 0.06) return;
    window.clearInterval(timer);
    then();
  }, 120);
  return () => window.clearInterval(timer);
}

/** Closes on what it follows in under a fifth of a second and never swings past it. Rounds off a wheel's steps. */
export const CLOSE = { stiffness: 900, damping: 60, mass: 1, restDelta: 0.0002, restSpeed: 0.002 } as const;

export const clamp = (value: number, from = 0, to = 1) => Math.min(to, Math.max(from, value));

/** 0 before `from`, 1 after `to`, eased in between. */
export const ease = (from: number, to: number, at: number) => {
  const t = clamp((at - from) / (to - from));
  return t * t * (3 - 2 * t);
};
