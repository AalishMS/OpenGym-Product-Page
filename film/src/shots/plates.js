/** Beats 4–8. Three plates, one to a beat, and the total behind them gets heavier with each. Then in, through the end of the bar. */
import * as THREE from 'three';
import { CAP, Line } from '../lettering.js';
import { CAP_RADIUS, PAPER, SLEEVE_END } from '../parts.js';
import { Chalk, gym } from './gym.js';
import { clamp, ease, keys, loadOf, look, mix, ramp, ring, shake } from '../moves.js';

/** How near the cap fills the picture, corners and all. */
const filling = (fov, aspect) => CAP_RADIUS / Math.tan((fov * Math.PI) / 360) / (1.05 * Math.hypot(1, aspect));
const FOV = 34;
/** The swing round to the end of the bar, and the way in. */
const DIVE = 6.55;
const THROUGH = 7.96;

const SHOTS = {
  25: {
    hit: 4, on: [25], total: ['70', loadOf(20), loadOf(70)], spin: 0.5,
    view: (now) => ({ at: [0.78, 0.01, 0], yaw: keys(now, [[3.75, 57], [4.8, 53, ease.out3]]), pitch: 7, far: keys(now, [[3.75, 1.0], [4.8, 0.92, ease.out3]]) }),
    back: 1.2, shift: [-0.3, -0.05], figure: [0.27, 0.08, 0.74],
  },
  20: {
    hit: 5, on: [25, 20], total: ['110', loadOf(70), loadOf(110)], spin: 1.35,
    view: (now) => ({ at: [0.72, 0.03, 0], yaw: keys(now, [[4.75, 16], [5.8, 22, ease.out3]]), pitch: -7, far: keys(now, [[4.75, 1.12], [5.8, 1.02, ease.out3]]), roll: -3 }),
    back: 1.0, shift: [-0.52, 0], figure: [0.2, 0.06, 0.74],
  },
  15: {
    hit: 6, on: [25, 20, 15], total: ['140', loadOf(110), loadOf(140)], spin: -0.6,
    view: (now, near) => ({
      at: [keys(now, [[DIVE, 0.8], [7.4, SLEEVE_END, ease.inOut3]]), 0, 0],
      yaw: keys(now, [[5.75, 72], [DIVE, 69.5, ease.out2], [7.45, 90, ease.inOut3]]),
      pitch: keys(now, [[5.75, 5], [DIVE, 5], [7.45, 0, ease.inOut3]]),
      // By proportion, so that closing in looks steady and then goes all at once.
      far: Math.exp(keys(now, [[5.75, Math.log(1.1)], [DIVE, Math.log(1.17), ease.out2], [THROUGH, Math.log(near), (t) => 0.12 * t + 0.88 * t ** 2.7]])),
    }),
    back: 1.3, shift: [-0.52, 0], figure: [0.2, 0.06, 0.72], dive: true,
  },
};

export const plates = (kg) => (set) => {
  const { hit, on, total, view, back, spin, dive, ...frame } = SHOTS[kg];
  // The bar stands to one side and the figure to the other; upright, one above the other.
  const slide = set.wide ? frame.shift : [0, -0.34];
  const [px, py, share] = set.wide ? frame.figure : [0, 0.45, 1.1];
  const near = filling(FOV, set.aspect);
  const { scene, camera, plates: loaded, seats, load, key } = gym(set, { on });
  const [text, before, after] = total;
  const figure = new Line(text, { align: 'middle', color: PAPER, load: after });
  const board = new THREE.Group();
  board.add(figure);
  scene.add(board);
  const chalk = new Chalk([seats[on.length - 1], 0, 0], { seed: kg });
  scene.add(chalk);
  const arriving = loaded[on.length - 1];
  const toward = new THREE.Vector3();

  return {
    stage(now, dice) {
      key.roll(dice);
      // It comes in at speed, meets what is there, and gives back a little.
      const way = 1 - ramp(now, hit - 0.3, hit, ease.line);
      const bounce = now > hit ? 0.007 * Math.max(0, Math.sin(clamp((now - hit) / 0.14) * Math.PI)) : 0;
      arriving.forEach((disc, i) => {
        const side = i ? -1 : 1;
        disc.position.x = side * (seats[on.length - 1] + way * 0.62 + bounce);
        disc.rotation.x = side * spin + way * 1.3;
      });
      load.position.set(-0.006 * ring(now, hit, 6, 7), 0.004 * ring(now, hit, 5, 5), 0);
      load.rotation.z = 0.004 * ring(now, hit, 5, 5);
      chalk.fly((now - hit) / 2, camera);

      const shaken = shake(now, [[hit, 1]], 0.012);
      // The figure stands behind the bar, square to the picture; once the camera leaves, it stays where it stood.
      const still = view(dive ? Math.min(now, DIVE) : now, near);
      look(camera, { ...still, fov: FOV, shaken });
      camera.getWorldDirection(toward);
      const depth = still.far + back;
      const high = 2 * depth * Math.tan((FOV * Math.PI) / 360);
      const size = Math.min(high * 0.92, (high * set.aspect * 0.94) / (text.length * 0.7)) * share;
      board.position.set(...still.at).addScaledVector(toward, back);
      board.quaternion.copy(camera.quaternion);
      figure.load(now < hit ? before : mix(before, after, ramp(now, hit, hit + 0.34, ease.outBack)));
      figure.scale.setScalar(size * (1 + 0.035 * ring(now, hit, 1.6, 5)));
      figure.position.set(((px - slide[0]) * high * set.aspect) / 2, -(CAP * figure.scale.y) / 2 + ((py - slide[1]) * high) / 2, 0);

      const v = view(now, near);
      if (dive) look(camera, { ...v, fov: FOV, near: Math.min(0.01, near / 4), shaken: now < DIVE ? shaken : undefined });
      const gone = dive ? ramp(now, DIVE, 7.5, ease.inOut3) : 0;
      const bright = dive ? 1 - ramp(now, 7.3, 7.9) : 1;
      scene.environmentRotation.set(0, 0.25 * Math.sin(now * 0.8) + gone * 1.1, 0);
      return {
        scene, camera,
        look: {
          samples: dive && now > DIVE ? 72 : 64, shutter: 0.6, shift: slide.map((s) => s * (1 - gone)),
          aperture: 0.004 * (dive ? clamp((v.far - near * 3) / 0.4) : 1), focus: v.far - 0.05 * (1 - gone),
          vignette: 0.45 * bright, bloom: (0.07 + 0.12 * Math.max(0, 1 - Math.abs(now - hit) * 5)) * bright,
        },
      };
    },
  };
};
