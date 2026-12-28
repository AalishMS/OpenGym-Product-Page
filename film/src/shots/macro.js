/** Beats 0–4. Out of the dark, close enough to feel the knurl. */
import { gym } from './gym.js';
import { ease, keys, look, ramp } from '../moves.js';

export function macro(set) {
  const { scene, camera, key } = gym(set);
  return {
    stage(now, dice) {
      key.roll(dice);
      const x = keys(now, [[0, 0.5], [4, 1.0, (t) => t * 0.55 + 0.45 * t ** 3]]);
      // The lights come round the bar while the camera runs along it.
      scene.environmentRotation.set(keys(now, [[0, -1.9], [3.75, 0.25, ease.out2]]), 0, 0.12);
      scene.environmentIntensity = ramp(now, 0, 1.4, ease.in2) * 1.15;
      key.intensity = 0.8 * ramp(now, 0.8, 3, ease.sine);
      const far = keys(now, [[0, 0.13], [3.75, 0.24, ease.inOut2]]);
      look(camera, { at: [x, 0.004, 0], yaw: keys(now, [[0, -34], [3.75, 28, ease.inOut2]]), pitch: keys(now, [[0, 9], [3.75, 20, ease.inOut2]]), far, fov: 34, roll: keys(now, [[0, -7], [3.75, 3]]) });
      return { scene, camera, look: { samples: 72, aperture: 0.0042, focus: far - 0.016, vignette: 0.5, bloom: 0.09 } };
    },
  };
}
