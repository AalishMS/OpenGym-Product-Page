import type { Camera } from './barbell';
import { CAP_RADIUS } from './mesh';

export interface Shot extends Camera {
  /** Where in the hero's dive this shot is reached, from 0 to 1. */
  at: number;
  /** Looks at the middle of the bar's end, however far the load has pulled it down. */
  cap?: boolean;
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

/** Round to the end of the bar, then into its cap, which opens onto the next section. */
const HERO_WIDE: readonly Shot[] = [
  OPENING,
  { at: 0.34, yaw: 72, pitch: 7.5, distance: 1.95, x: 0.8, y: 0, fov: 31, left: 0.42, up: -0.06 },
  { at: 0.58, yaw: 83, pitch: 5, distance: 1.5, x: 0.97, y: 0, fov: 31, left: 0.42, up: 0 },
  { at: 0.74, yaw: 90, pitch: 0, distance: 0.72, x: 1.1, y: 0, fov: 31, left: 0.1, up: 0, cap: true },
  { at: 1, yaw: 90, pitch: 0, distance: 0.03, x: 1.1, y: 0, fov: 31, left: 0, up: 0, cap: true },
];

export const HERO: Record<Frame, readonly Shot[]> = {
  wide: HERO_WIDE,
  low: [{ ...OPENING, distance: 2.3, left: 0.52, up: 0.02 }, ...HERO_WIDE.slice(1)],
  tall: [
    { at: 0, yaw: 60, pitch: 11, distance: 2.5, x: 0.62, y: 0, fov: 34, left: 0.16, up: -0.33 },
    { at: 0.34, yaw: 74, pitch: 8, distance: 2.35, x: 0.85, y: 0, fov: 34, left: 0.12, up: 0.24 },
    { at: 0.58, yaw: 84, pitch: 5, distance: 2, x: 0.97, y: 0, fov: 34, left: 0.04, up: 0.3 },
    { at: 0.74, yaw: 90, pitch: 0, distance: 1.05, x: 1.1, y: 0, fov: 34, left: 0, up: 0.12, cap: true },
    { at: 1, yaw: 90, pitch: 0, distance: 0.06, x: 1.1, y: 0, fov: 34, left: 0, up: 0, cap: true },
  ],
};

/** On an upright screen at least this wide the bar goes by at the side. On a narrower one it goes up the screen. */
const BESIDE = 660;
const HERO_BESIDE: readonly Shot[] = [
  HERO.tall[0],
  { ...HERO.tall[1], yaw: 80, left: 0.55, up: -0.1 },
  { ...HERO.tall[2], yaw: 84, left: 0.5, up: -0.06 },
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

/** About where in the hero's dive the cap begins to open. What comes up behind it starts here too. */
export const OPENS = 0.85;

/** How large the bar's end is drawn from `distance` metres straight in front of it: its radius, in shares of the screen's height. */
export const capRadius = (fov: number, distance: number) => CAP_RADIUS / Math.tan((fov * Math.PI) / 360) / distance / 2;

/** How far the mark on the cap has made way for what lies behind it, from 0 to 1, once the cap is drawn this large. */
export const capOpen = (radius: number) => Math.min(1, Math.max(0, (radius - 0.16) / 0.2));

const KEYS = ['yaw', 'pitch', 'distance', 'x', 'y', 'fov', 'left', 'up'] as const;

/**
 * The camera partway through a list of shots. One curve runs through all of
 * them, so it slows down for none, and each value stays between its two
 * neighbours. Distance is judged by proportion, the way closing in looks steady.
 *
 * `aspect` is the screen's width over its height: the last shot stands just
 * close enough for the cap to fill it, corners and all. `cap` is how high the
 * middle of the bar's end hangs.
 */
export function cameraAt(shots: readonly Shot[], progress: number, aspect: number, cap: number): Camera {
  const last = shots.length - 1;
  let i = 0;
  while (i < last - 1 && progress > shots[i + 1].at) i++;
  const read = (shot: Shot, key: keyof Camera) => {
    if (key === 'y' && shot.cap) return cap;
    if (key !== 'distance') return shot[key];
    if (shot !== shots[last]) return Math.log(shot.distance);
    return Math.log(CAP_RADIUS / Math.tan((shot.fov * Math.PI) / 360) / (1.06 * Math.hypot(1, aspect)));
  };
  const width = (k: number) => shots[k + 1].at - shots[k].at;
  const t = Math.min(1, Math.max(0, (progress - shots[i].at) / width(i)));
  const camera = {} as Camera;
  for (const key of KEYS) {
    const slope = (k: number) => (read(shots[k + 1], key) - read(shots[k], key)) / width(k);
    /** How steeply the curve passes a shot: not at all where it turns round. */
    const through = (k: number) => {
      if (k === 0) return slope(0);
      if (k === last) return slope(last - 1);
      const [a, b] = [slope(k - 1), slope(k)];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const [a, b, h] = [read(shots[i], key), read(shots[i + 1], key), width(i)];
    const value = a * (1 + 2 * t) * (1 - t) ** 2 + b * t * t * (3 - 2 * t)
      + h * through(i) * t * (1 - t) ** 2 + h * through(i + 1) * t * t * (t - 1);
    camera[key] = key === 'distance' ? Math.exp(value) : value;
  }
  return camera;
}

const FINALE_WIDE: Camera = { yaw: 32, pitch: 4.5, distance: 3.8, x: 0.04, y: 0.43, fov: 26, left: 0, up: 0 };

/** Far enough round to see the faces of the plates, with the bar near the bottom of the screen before it is pulled and across the middle after. */
export const FINALE: Record<Frame, Camera> = {
  wide: FINALE_WIDE,
  low: FINALE_WIDE,
  tall: { yaw: 56, pitch: 7, distance: 4.4, x: 0.1, y: 0.22, fov: 34, left: 0, up: 0 },
};

/** Where the finale's shaft lies before the lift. The floor is put under whatever the plates reach down to. */
export const FINALE_SHAFT = -0.195;
