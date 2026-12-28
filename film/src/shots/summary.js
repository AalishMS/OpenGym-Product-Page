/** Beats 27.7–32. One tap logs it all, and what was done is counted out beside it. */
import * as THREE from 'three';
import { CAP, Line } from '../lettering.js';
import { INK, Key, PAPER, Phone, Touch, spot } from '../parts.js';
import { Reel, frameOf } from '../reel.js';
import { accentRoom } from './reveal.js';
import { ease, keys, look, mix, ramp, ring, shake } from '../moves.js';

const TAP = [28, 0.5, 0.571];
/** Each heavier than the last. */
const DONE = [['49 minutes.', 29, 0.16], ['17 sets.', 30, 0.5], ['112 reps.', 31, 0.95]];

export function summary(set) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAPER);
  scene.environment = accentRoom(set.renderer, '#dcdcda');
  const camera = new THREE.PerspectiveCamera();
  const reel = new Reel();
  const phone = new Phone(reel.map, { sheen: 0.28 });
  const touch = new Touch();
  touch.position.copy(spot(TAP[1], TAP[2], 2.6));
  phone.add(touch);
  const hold = new THREE.Group();
  hold.add(phone);
  hold.position.set(set.wide ? 440 : 0, set.wide ? 0 : -330, 0);
  if (!set.wide) hold.scale.setScalar(1.3);
  scene.add(hold);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.ShadowMaterial({ color: INK, opacity: 0.26 }));
  wall.position.z = -240;
  wall.receiveShadow = true;
  scene.add(wall);
  const key = new Key([-700, 900, 1300], 1.0, 1100, 2048, 340);
  scene.add(key, key.target);
  const size = set.wide ? 196 : 158;
  const lines = DONE.map(([text, hit, load], i) => {
    const line = new Line(text, { color: INK, load });
    const x = set.wide ? -905 : -470;
    const y = (set.wide ? size * 0.98 : 800) - i * size * 0.98 - (CAP * size) / 2;
    line.position.set(x, y, -230);
    scene.add(line);
    return { line, hit, load, y };
  });
  return {
    strike: () => reel.strike(),
    ready: (now) => reel.show(`/takes/dark/finish/${frameOf(now, TAP[0], 120)}.png`),
    stage(now, dice) {
      key.roll(dice);
      const t = (now - TAP[0]) / 2;
      const give = t < 0 ? 0 : t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) * 11) * Math.cos((t - 0.05) * 26);
      phone.rotation.x = 0.008 * give;
      phone.position.z = -8 * give;
      touch.at(t);
      hold.rotation.set(keys(now, [[27.7, 0.1], [32, 0.02, ease.out3]]), keys(now, [[27.7, 0.62], [29.4, -0.3, ease.out3], [32, -0.42, ease.line]]), keys(now, [[27.7, -0.1], [29.4, 0.03, ease.out3], [32, 0.045, ease.line]]));
      lines.forEach(({ line, hit, load, y }) => {
        line.visible = now > hit - 0.1;
        line.load(mix(0, load, ramp(now, hit - 0.08, hit + 0.32, ease.outBack)));
        const s = size * mix(1.3, 1, ramp(now, hit - 0.1, hit + 0.12, ease.out4)) * (1 + 0.01 * ring(now, hit, 2, 4));
        line.scale.setScalar(s);
        line.position.y = y - (s - size) * CAP * 0.5;
      });
      look(camera, {
        at: [keys(now, [[27.7, set.wide ? 300 : 0], [29.2, 0, ease.inOut3]]), 0, 0],
        yaw: keys(now, [[27.7, 5], [32, -3, ease.out2]]), pitch: 0,
        far: keys(now, [[27.7, set.wide ? 1750 : 3100], [29.2, set.wide ? 2080 : 3650, ease.inOut3], [32, set.wide ? 2020 : 3540, ease.line]]),
        fov: 28, near: 20, end: 12000, shaken: shake(now, DONE.map(([, hit, force]) => [hit, force]), 9, 0.004),
      });
      return { scene, camera, look: { samples: 48, shutter: 0.6, bloom: 0 } };
    },
  };
}
