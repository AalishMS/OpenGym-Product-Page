/** Beats 16–24, and 32–34. Sets go by, one tap each, close enough to touch. */
import { hand } from './hand.js';
import { spot } from '../parts.js';
import { ease, keys, look } from '../moves.js';

const shot = (options, view, { samples = 56, aperture = 7 } = {}) => (set) => {
  const made = hand(set, options);
  const { scene, camera } = made;
  return {
    ...made,
    stage(now) {
      made.press(now);
      const { at, sharp, ...rest } = view(now, set);
      const target = spot(at[0], at[1], 0);
      // An upright picture sees less from side to side, so it stands back.
      const far = rest.far * (set.wide ? 1 : 1.5);
      look(camera, { near: 5, end: 9000, ...rest, far, at: target.toArray() });
      camera.updateMatrixWorld();
      const point = sharp ? spot(sharp[0], sharp[1], 0) : target;
      const focus = -point.clone().applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert()).z;
      return { scene, camera, look: { samples, shutter: 0.55, aperture, focus, vignette: 0.4, bloom: 0.04 } };
    },
  };
};

const BUTTON = [0.79, 0.4925];

export const setOne = shot(
  { clip: 'set1', length: 40, tap: [16, ...BUTTON], close: ['table'] },
  (now) => ({ at: [0.56, 0.4], sharp: [0.6, 0.44], yaw: keys(now, [[15.7, -38], [16.75, -30, ease.out2]]), pitch: keys(now, [[15.7, -24], [16.75, -20, ease.out2]]), far: keys(now, [[15.7, 640], [16.75, 590, ease.out2]]), fov: 30, roll: 9 }),
);
export const setTwo = shot(
  { clip: 'set2', length: 40, tap: [17, ...BUTTON], close: ['table'] },
  (now, { wide }) => ({ at: [wide ? 0.45 : 0.68, 0.405], sharp: [0.3, 0.4], yaw: keys(now, [[16.7, 46], [17.75, 38, ease.out2]]), pitch: keys(now, [[16.7, -14], [17.75, -12, ease.out2]]), far: keys(now, [[16.7, 600], [17.75, 560, ease.out2]]), fov: 30, roll: -8 }),
);
export const setThree = shot(
  { clip: 'set3', length: 40, tap: [18, ...BUTTON], close: ['table'] },
  (now, { wide }) => ({ at: [keys(now, wide ? [[17.7, 0.5], [19, 0.36, ease.inOut2]] : [[17.7, 0.7], [18.3, 0.66, ease.inOut2], [19, 0.36, ease.inOut2]]), 0.41], sharp: [0.12, 0.385], yaw: keys(now, [[17.7, -22], [19, -34, ease.inOut2]]), pitch: 18, far: keys(now, [[17.7, 560], [19, 430, ease.inOut2]]), fov: 30, roll: keys(now, [[17.7, -5], [19, -10, ease.inOut2]]) }),
);
export const weigh = shot(
  { clip: 'keypad', length: 40, tap: [20, 0.5, 0.436], close: ['keypad'] },
  (now) => ({ at: [0.52, keys(now, [[19.6, 0.47], [21.7, 0.66, ease.inOut3]])], yaw: keys(now, [[19.6, 30], [21.7, 16, ease.inOut2]]), pitch: keys(now, [[19.6, -26], [21.7, -20, ease.inOut2]]), far: keys(now, [[19.6, 1060], [21.7, 800, ease.inOut3]]), fov: 30, roll: -6 }),
  { samples: 40, aperture: 9 },
);
export const heavier = shot(
  { clip: 'plus', length: 40, tap: [22, 0.107, 0.7366], close: ['keypad'] },
  (now) => ({ at: [keys(now, [[21.7, 0.24], [23, 0.2, ease.out2]]), 0.712], sharp: [0.12, 0.7], yaw: keys(now, [[21.7, 34], [23, 26, ease.out2]]), pitch: keys(now, [[21.7, -26], [23, -20, ease.out2]]), far: keys(now, [[21.7, 330], [23, 300, ease.out2]]), fov: 30, roll: -9 }),
  { samples: 64, aperture: 6 },
);
export const record = shot(
  { clip: 'record', length: 60, tap: [23, 0.89, 0.671], close: ['table'] },
  (now) => ({ at: [keys(now, [[22.7, 0.4], [24, 0.2, ease.inOut3]]), keys(now, [[22.7, 0.45], [24, 0.438, ease.inOut3]])], sharp: [0.1, 0.435], yaw: keys(now, [[22.7, -30], [24, -20, ease.inOut2]]), pitch: keys(now, [[22.7, -16], [24, -10, ease.inOut2]]), far: keys(now, [[22.7, 560], [24, 270, ease.inOut3]]), fov: 30, roll: keys(now, [[22.7, 9], [24, 5]]) }),
  { samples: 64, aperture: 5 },
);
/** Beats 32–34. Into the line. */
export const trend = shot(
  { clip: 'lifts', length: 1, tap: [-9, 0, 0] },
  (now) => ({ at: [keys(now, [[32, 0.5], [34, 0.2, ease.in3]]), keys(now, [[32, 0.56], [34, 0.655, ease.in3]])], yaw: keys(now, [[32, -34], [34, -26, ease.inOut2]]), pitch: keys(now, [[32, -10], [34, 6, ease.inOut2]]), far: keys(now, [[32, 1080], [34, 130, ease.in3]]), fov: 28, roll: keys(now, [[32, 6], [34, 0]]) }),
  { samples: 40, aperture: 7 },
);
