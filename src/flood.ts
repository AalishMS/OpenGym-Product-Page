import { flushSync } from 'react-dom';

/**
 * Changes how the page looks, or where on it someone is, and lets the new
 * picture spread out from an element. Browsers without view transitions, and
 * people who asked for less motion, simply get the change.
 */
export function flood(from: Element, change: () => void) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = document.startViewTransition(() => flushSync(change));
  transition.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(${Math.min(box.width, box.height) / 2}px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
      { duration: 780, easing: 'cubic-bezier(0.6, 0, 0.12, 1)', pseudoElement: '::view-transition-new(root)' },
    );
  }).catch(() => { /* Skipped, because another change came first. */ });
}
