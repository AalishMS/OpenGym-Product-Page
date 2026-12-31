/** Beats 24–28. The bar with the new weight on it lands, and the figure takes the load. */
import * as THREE from 'three';
import { CAP, Line } from '../lettering.js';
import { INK, Key, TEAL } from '../parts.js';
import { accentRoom } from './reveal.js';
import { Chalk, gym } from './gym.js';
import { ease, keys, loadOf, look, mix, ramp, ring, shake } from '../moves.js';

const HIT = 24;
const STAMP = 26;

export function drop(set) {
  const { scene, camera, plates, load, rod, key, seats } = gym(set, { on: [25, 5], cap: '#f2f2f1' });
  scene.background = new THREE.Color(TEAL);
  scene.environment = accentRoom(set.renderer);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ color: INK, opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.225;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.remove(key, key.target);
  const sun = new Key([-1.1, 3.2, 1.5], 1.5, 1.9, 4096, 0.7);
  scene.add(sun, sun.target);
  const fov = 24;
  const far = set.wide ? 3.9 : 7.2;
  const middle = set.wide ? 0.3 : 0.42;
  const high = 2 * far * Math.tan((fov * Math.PI) / 360);

  // The words stand square to the picture, behind the bar.
  const board = new THREE.Group();
  scene.add(board);
  const back = 0.75;
  const deep = (far + back) / far;
  const wide = high * set.aspect * deep;
  const figure = new Line('80', { align: 'middle', color: INK, load: 1 });
  const unit = new Line('kg', { align: 'left', color: INK, load: 0.8 });
  board.add(figure, unit);
  const size = Math.min((wide * (set.wide ? 0.62 : 0.86)) / figure.width, high * deep * 0.98);

  const stamp = new THREE.Group();
  const label = new Line('New record', { align: 'middle', color: TEAL, load: 1 });
  const tag = (w, h, r) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2).lineTo(w / 2 - r, -h / 2);
    s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0).lineTo(w / 2, h / 2 - r);
    s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2).lineTo(-w / 2 + r, h / 2);
    s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI).lineTo(-w / 2, -h / 2 + r);
    s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5);
    return new THREE.Mesh(new THREE.ShapeGeometry(s, 16), new THREE.MeshBasicMaterial({ color: INK }));
  };
  const across = label.width + 0.62;
  const plaque = tag(across, 1.28, 0.26);
  plaque.position.set(0, CAP / 2, -0.01);
  stamp.add(plaque, label);
  // In front of everything, like a stamp on the picture itself.
  stamp.traverse((o) => { if (o.material) { o.material.depthTest = false; o.renderOrder = o === plaque ? 10 : 11; } });
  board.add(stamp);
  const chalk = new Chalk([seats[0], -0.2, 0], { seed: 11, count: 220, speed: 1.2, size: 1.5, color: '#f2f2f1' });
  const chalk2 = new Chalk([-seats[0], -0.2, 0], { seed: 17, count: 220, speed: 1.2, size: 1.5, color: '#f2f2f1' });
  scene.add(chalk, chalk2);

  return {
    stage(now, dice) {
      sun.roll(dice);
      // It falls as things fall, and bounces twice, a little.
      const t = (now - HIT) / 2;
      const fall = t < 0 ? 4.9 * t * t * 3.2 : 0;
      const hop = (at, long, up) => (t > at && t < at + long ? up * 4 * ((t - at) / long) * (1 - (t - at) / long) : 0);
      const y = fall + hop(0.0, 0.26, 0.07) + hop(0.26, 0.15, 0.018);
      load.position.y = y;
      const blow = 0.03 * ring(now, HIT, 3.2, 3.2) - (t < 0 ? 0.0 : 0);
      const hang = rod.flex(blow);
      load.rotation.z = 0.01 * ring(now, HIT, 1.3, 2.4);
      for (const [end, side] of [[rod.right, 1], [rod.left, -1]]) { end.position.y = hang.drop; end.rotation.z = -side * hang.tilt * 0.5; }
      plates.forEach((pair, i) => pair.forEach((disc, k) => {
        disc.position.y = hang.drop;
        disc.position.x = (k ? -1 : 1) * (seats[i] + 0.012 * i * Math.max(0, ring(now, HIT, 2.2, 3)));
      }));
      chalk.fly(t, camera);
      chalk2.fly(t, camera);
      const hits = [[HIT, 1.25], [STAMP, 0.8]];
      look(camera, {
        at: [0, middle, 0], yaw: keys(now, [[23.7, 27], [28, 19, ease.out2]]), pitch: keys(now, [[23.7, 6], [28, 8, ease.out2]]),
        far: far * keys(now, [[23.7, 1.05], [28, 0.97, ease.out2]]), fov, near: 0.05, shaken: shake(now, hits, 0.035),
      });
      board.position.set(0, middle, 0).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(back));
      board.quaternion.copy(camera.quaternion);
      const lit = mix(loadOf(20), 1, ramp(now, HIT - 0.02, HIT + 0.3, ease.outBack));
      figure.load(lit);
      figure.visible = unit.visible = now > HIT - 0.12;
      const s = size * (1 + 0.03 * ring(now, HIT, 1.5, 4));
      const lift = set.wide ? 0.2 : 0.66;
      figure.scale.setScalar(s);
      figure.position.set(set.wide ? -0.09 * wide : 0, -(CAP * s) / 2 + lift, 0);
      unit.scale.setScalar(size * 0.24);
      unit.position.set(figure.position.x + (figure.width * s) / 2 + 0.03 * wide, figure.position.y, 0);
      if (!set.wide) unit.position.set((figure.width * s) / 2 - unit.width * size * 0.24, figure.position.y - size * 0.26, 0);
      const press = ramp(now, STAMP - 0.22, STAMP, ease.in3);
      stamp.visible = now > STAMP - 0.22;
      // As large as it can be with both ends inside the picture.
      const big = Math.min(high * (set.wide ? 0.17 : 0.075), (wide * (set.wide ? 0.58 : 0.88)) / across);
      stamp.scale.setScalar(big * mix(3.6, 1, press) * (1 - 0.05 * ring(now, STAMP, 2, 5)));
      stamp.rotation.z = mix(0.2, -0.122, press) * -1 * -1;
      stamp.position.set(set.wide ? 0.16 * wide : 0.02 * wide, set.wide ? 0.3 * high : 0.33 * high, 0.05);
      return { scene, camera, look: { samples: 44, shutter: 0.6, bloom: 0.03 } };
    },
  };
}
