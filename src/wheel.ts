/** A pixel delta below this is a trackpad or a free-spinning wheel. A click moves further. */
const SMALL = 40;

/** How long after one delta the next still belongs to the same swipe, in milliseconds. */
const RUN = 40;

/** How long a guess of clicks can still be taken back, in milliseconds. The page has hardly moved by then. */
const SECOND_THOUGHT = 150;

/** Where the size of a click is kept for a reload. index.html reads it before the first paint. */
const CLICK_KEY = 'opengym-site-click';

const remember = (click: string) => {
  try {
    if (click) sessionStorage.setItem(CLICK_KEY, click);
    else sessionStorage.removeItem(CLICK_KEY);
  } catch {
    // Storage is off: then a reload starts over with the usual step.
  }
};

/** Whether two deltas are one click and a whole number of them. A wheel spun fast sends two or three at once. */
const sameClicks = (a: number, b: number) => {
  const times = Math.max(a, b) / Math.min(a, b);
  return Math.abs(times - Math.round(times)) < 0.02;
};

/**
 * Tells a wheel that moves in clicks from everything that scrolls smoothly, and
 * leaves the size of one click on the page for the style sheets: a step of the
 * story is two clicks long (`--step` in site.css).
 *
 * That changes how tall the page is, so it only happens while `atTop` says the
 * story is not on the screen yet. The event comes before the scroll it causes,
 * so the first click is in time. It only listens: the page scrolls by itself.
 */
export function watchWheel(atTop: () => boolean) {
  const root = document.documentElement;
  let smoothUntil = -Infinity;
  /** The last delta taken for a click, and when it came. */
  let last = { delta: 0, at: -Infinity };
  /** When the page was last told it is under a wheel that clicks. */
  let told = -Infinity;
  const onWheel = (event: WheelEvent) => {
    // Asked first: Firefox only answers in lines to a page that looks at this before the delta.
    const lines = event.deltaMode === 1;
    const delta = Math.abs(event.deltaY);
    // Sideways, or zooming in.
    if (!delta || event.ctrlKey) return;
    // A zoomed page gets clicks that are not whole pixels, so the size alone says nothing about the kind.
    let clicks = lines || (delta >= SMALL && event.timeStamp > smoothUntil);
    // A swipe can begin as fast as a click. But its next delta follows at once, and is some other size.
    const mistaken = clicks && !lines && event.timeStamp - last.at < RUN && !sameClicks(delta, last.delta);
    if (mistaken) clicks = false;
    if (clicks) last = { delta, at: event.timeStamp };
    // A fast swipe has large deltas too, but it gets there from small ones.
    else smoothUntil = event.timeStamp + RUN;
    if (!atTop() && !(mistaken && event.timeStamp - told < SECOND_THOUGHT)) return;
    // How tall a line is depends on the browser and the page's type, so 18 is an estimate.
    const click = clicks ? `${lines ? delta * 18 : Math.round(delta * 100) / 100}px` : '';
    if (root.style.getPropertyValue('--click') === click) return;
    remember(click);
    if (clicks) {
      told = event.timeStamp;
      root.dataset.wheel = 'clicks';
      root.style.setProperty('--click', click);
    } else {
      delete root.dataset.wheel;
      root.style.removeProperty('--click');
    }
  };
  window.addEventListener('wheel', onWheel, { passive: true });
  return () => window.removeEventListener('wheel', onWheel);
}
