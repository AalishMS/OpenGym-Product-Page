import type { Camera } from './barbell';

export interface Shot extends Camera {
  /** Where in the hero's scroll this shot is reached, from 0 to 1. */
  at: number;
}

/**
 * Wide for landscape screens, low for a phone on its side, and tall where the
 * words are stacked above and below the bar. The style sheets draw the same lines.
 */
type Frame = 'wide' | 'tall' | 'low';
export const frame = (width: number, height: number): Frame => {
  if (width <= height) return 'tall';
  if (height < 500) return 'low';
  return width < 860 ? 'tall' : 'wide';
};

const OPENING: Shot = { at: 0, yaw: 50, pitch: 6.5, distance: 2.5, x: 0.3, y: 0, fov: 31, left: 0.2, up: -0.21 };

/** Round to the end of the bar, then into its cap, which fills even a very wide screen before the hero ends. */
const HERO_WIDE: readonly Shot[] = [
  OPENING,
  { at: 0.26, yaw: 76, pitch: 7, distance: 1.75, x: 0.84, y: 0, fov: 31, left: 0.5, up: -0.02 },
  { at: 0.5, yaw: 82, pitch: 5, distance: 1.45, x: 0.95, y: 0, fov: 31, left: 0.5, up: 0 },
  { at: 0.7, yaw: 90, pitch: 0, distance: 1.5, x: 1.1, y: -0.03, fov: 31, left: 0, up: 0 },
  { at: 1, yaw: 90, pitch: 0, distance: 0.018, x: 1.1, y: -0.03, fov: 31, left: 0, up: 0 },
];

export const HERO: Record<Frame, readonly Shot[]> = {
  wide: HERO_WIDE,
  low: [{ ...OPENING, distance: 2.3, left: 0.52, up: 0.02 }, ...HERO_WIDE.slice(1)],
  tall: [
    { at: 0, yaw: 60, pitch: 11, distance: 2.5, x: 0.62, y: 0, fov: 34, left: 0.16, up: -0.33 },
    { at: 0.26, yaw: 74, pitch: 9, distance: 2.7, x: 0.85, y: 0, fov: 34, left: 0.2, up: -0.52 },
    { at: 0.5, yaw: 82, pitch: 7, distance: 2.6, x: 0.95, y: 0, fov: 34, left: 0.1, up: -0.46 },
    { at: 0.7, yaw: 90, pitch: 0, distance: 2.4, x: 1.1, y: -0.03, fov: 34, left: 0, up: 0 },
    { at: 1, yaw: 90, pitch: 0, distance: 0.033, x: 1.1, y: -0.03, fov: 34, left: 0, up: 0 },
  ],
};

/** An upright screen at least this wide has room for the bar beside the facts, so they need not pass behind it. */
const BESIDE = 660;
const HERO_BESIDE: readonly Shot[] = [
  HERO.tall[0],
  { ...HERO.tall[1], yaw: 81, left: 0.6, up: -0.06 },
  { ...HERO.tall[2], yaw: 84, left: 0.6, up: -0.06 },
  ...HERO.tall.slice(3),
];

/** Where the tall opening shot hangs a bar with the largest plates on, in shares of the screen's height. */
const TALL_BAR = { top: 0.474, bottom: 0.836 };

/**
 * The hero's shots on an upright screen, where the words above the bar and the
 * control below it decide how much room it gets. The opening shot moves the bar
 * into that gap, and steps back when the gap is smaller than the bar.
 */
export function tallShots(width: number, from: number, to: number): readonly Shot[] {
  const [shot, ...rest] = width < BESIDE ? HERO.tall : HERO_BESIDE;
  const tall = TALL_BAR.bottom - TALL_BAR.top;
  const size = Math.min(1, Math.max(0.5, (to - from) / tall));
  const half = (tall * size) / 2;
  const usual = (TALL_BAR.top + TALL_BAR.bottom) / 2;
  const middle = Math.min(to - half, Math.max(from + half, usual));
  // The camera looks at a point a little below the middle of the picture.
  const below = ((1 - shot.up) / 2 - usual) * size;
  return [{ ...shot, distance: shot.distance / size, up: 1 - 2 * (middle + below) }, ...rest];
}

const FINALE_WIDE: Camera = { yaw: 15, pitch: 3, distance: 3.7, x: 0, y: 0.41, fov: 26, left: 0, up: 0 };

/** Face on, with the bar near the bottom of the screen before it is pulled and across the middle after. */
export const FINALE: Record<Frame, Camera> = {
  wide: FINALE_WIDE,
  low: FINALE_WIDE,
  tall: { yaw: 56, pitch: 7, distance: 4.3, x: 0.06, y: 0.27, fov: 34, left: 0, up: 0 },
};

/** Where the finale's shaft lies before the lift. The floor is put under whatever the plates reach down to. */
export const FINALE_SHAFT = -0.195;
