/** No hold lasts longer than this, in milliseconds, whatever becomes of its move. */
const LONGEST = 3000;

/** How long a jump may take to get where it goes, in milliseconds. The browser animates it. */
const PASSES = 1500;

/** The keys that scroll a page on from where it is. Home and End are jumps instead. */
const KEYS = new Set([' ', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown']);

/** What has a use of its own for the keys that scroll. */
const USES_KEYS = 'a, button, input, select, textarea, summary, audio, video, [contenteditable]';

let holds = 0;
/** Where the page is kept meanwhile. */
let place = 0;
let passesUntil = -Infinity;
const waiting = new Set<() => void>();

/** What has a use of its own for Home and End. A link or a button has none. */
const USES_ENDS = 'input, select, textarea, audio, video, [contenteditable]';

const isTaken = (event: KeyboardEvent, by: string) =>
  event.defaultPrevented || Boolean((event.target as Element | null)?.closest?.(by));

/** Home and End, and what a Mac has in their place. */
const isJump = (event: KeyboardEvent) =>
  event.key === 'Home' || event.key === 'End' || (event.metaKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown'));

/** Only the first event of a swipe or of a run of clicks can be stopped, and browsers warn about trying with the others. */
const prevent = (event: Event) => {
  if (event.cancelable) event.preventDefault();
};

const onWheel = (event: WheelEvent) => {
  // This one zooms.
  if (!event.ctrlKey) prevent(event);
};

const onTouch = (event: TouchEvent) => {
  // And so do two fingers.
  if (event.touches.length < 2) prevent(event);
};

const onKey = (event: KeyboardEvent) => {
  if (KEYS.has(event.key) && !isJump(event) && !isTaken(event, USES_KEYS)) prevent(event);
};

/**
 * What could not be stopped moves the page after all, so it is put back. This
 * hears of it before follow.ts does, so nothing that follows the page ever knows.
 * A long way in one frame is not a hand but a jump, and stays.
 */
const onScroll = () => {
  const { scrollY, innerHeight } = window;
  const off = Math.abs(scrollY - place);
  if (isPassing()) place = scrollY;
  else if (off >= 1 && off < innerHeight / 2) holdAt(place);
};

/** Whether a move is playing that the page waits for. */
export const isHeld = () => holds > 0;

/** Lets the page go where a key or a link sends it, whatever it passes on the way. */
export const letPass = () => {
  passesUntil = performance.now() + PASSES;
};

/** Whether the page is on its way to where a key or a link sent it. */
export const isPassing = () => performance.now() < passesUntil;

/** Lets Home and End pass. It has to hear of them before anything is held, and it blocks nothing. */
export function watchJumps() {
  const onJump = (event: KeyboardEvent) => {
    if (isJump(event) && !isTaken(event, USES_ENDS)) letPass();
  };
  window.addEventListener('keydown', onJump);
  return () => window.removeEventListener('keydown', onJump);
}

/**
 * Keeps the page where it is while a timed move plays, until the function it
 * returns is called. Only for where everything on the screen is pinned: there the
 * scroll position is a place in the story that nobody can see, and moving it
 * moves nothing. Listeners that can block scrolling slow all of it down, so they
 * are only there meanwhile. A page that cannot scroll is broken, so every hold
 * also ends by itself.
 */
export function holdPage() {
  if (!holds++) {
    place = window.scrollY;
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchmove', onTouch, { passive: false });
    window.addEventListener('keydown', onKey);
  }
  let held = true;
  const release = () => {
    if (!held) return;
    held = false;
    window.clearTimeout(timer);
    if (--holds) return;
    window.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchmove', onTouch);
    window.removeEventListener('keydown', onKey);
    waiting.forEach((then) => then());
  };
  const timer = window.setTimeout(release, LONGEST);
  return release;
}

/** Puts a page that is held somewhere else, at once, and keeps it there. */
export function holdAt(top: number) {
  place = top;
  window.scrollTo({ top, behavior: 'instant' });
}

/** Calls back every time the page is let go. */
export function onRelease(then: () => void) {
  waiting.add(then);
  return () => {
    waiting.delete(then);
  };
}
