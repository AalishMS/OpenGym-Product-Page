/** Beats 52–57. The slack comes out, the bar breaks from the floor, and between its plates is the line it was all for. */
import { CAP, Line } from '../lettering.js';
import { Gloss, PAPER, Key } from '../parts.js';
import { Chalk, gym } from './gym.js';
import { clamp, ease, keys, look, mix, ramp, ring, shake } from '../moves.js';

const BREAK = 53;
const LOCK = 54;
/** How wide the words may be: the bar between the inner plates, less a finger each side. */
const SPAN = 1.13;

export function lift(set) {
  const { scene, camera, plates, load, rod, key, seats } = gym(set, { on: [25, 20, 15] });
  scene.remove(key, key.target);
  const sun = new Key([0.8, 3, 1.4], 0.9, 1.6, 2048, 0.5);
  scene.add(sun, sun.target);
  const floor = new Gloss(set, { strength: 0.6, blur: 0.014, size: 30, fade: 3.4 });
  scene.add(floor);
  const lines = ['Make every', 'set count.'].map((text) => {
    const line = new Line(text, { align: 'middle', color: PAPER, load: 0.95 });
    load.add(line);
    return line;
  });
  const size = SPAN / Math.max(...lines.map((line) => line.width));
  const dust = [1, -1].map((side) => {
    const chalk = new Chalk([side * seats[1], 0.02, 0], { seed: 23 + side, count: 200, speed: 0.7, size: 1.1 });
    scene.add(chalk);
    return chalk;
  });
  return {
    stage(now, dice) {
      floor.roll(dice);
      sun.roll(dice);
      const slack = ramp(now, 52.1, BREAK, ease.inOut2);
      const drive = ramp(now, BREAK, LOCK, (t) => t * t * (2.2 - 1.2 * t));
      const over = now > LOCK ? 0.018 * ring(now, LOCK, 1.7, 2.6) : 0;
      const sag = 0.026 * slack + 0.012 * Math.sin(clamp((now - BREAK) / 0.5) * Math.PI) - (now > LOCK ? 0.016 * ring(now, LOCK, 1.7, 2.2) : 0) - 0.014 * ramp(now, LOCK, LOCK + 1);
      const { drop, tilt } = rod.flex(sag);
      const height = 0.75;
      // Until it breaks, the plates stay down and only the hands rise.
      load.position.y = 0.225 + (now < BREAK ? sag : 0.026 + drive * height + over);
      for (const [end, side] of [[rod.right, 1], [rod.left, -1]]) { end.position.y = drop; end.rotation.z = -side * tilt * 0.5; }
      plates.forEach((pair, i) => pair.forEach((disc, k) => {
        const side = k ? -1 : 1;
        disc.position.set(side * seats[i], drop - (seats[i] - 0.655) * Math.sin(tilt * 0.5), 0);
        disc.rotation.z = -side * tilt * 0.5;
      }));
      dust.forEach((chalk) => chalk.fly((now - BREAK) / 2, camera));
      // The camera goes up with the bar, a little behind it.
      const follow = ramp(now, BREAK + 0.1, LOCK + 0.35, ease.inOut2);
      look(camera, {
        at: [0, mix(0.3, 0.95, follow), 0],
        yaw: keys(now, [[52, 34], [BREAK, 29, ease.line], [54.6, 11, ease.inOut2], [57, 7, ease.line]]),
        pitch: keys(now, [[52, 5], [BREAK, 5], [54.6, 0, ease.inOut2]]),
        far: keys(now, set.wide ? [[52, 2.75], [BREAK, 2.6, ease.line], [54.6, 2.12, ease.inOut2], [57, 2.0, ease.line]] : [[52, 5.6], [BREAK, 5.4, ease.line], [54.6, 5.75, ease.inOut2], [57, 5.5, ease.line]]),
        fov: 32, shaken: shake(now, [[BREAK, 0.5], [LOCK, 1], [LOCK + 0.5, 0.5]], 0.012),
      });
      lines.forEach((line, i) => {
        const hit = LOCK + i * 0.5;
        line.visible = now > hit - 0.1;
        line.load(mix(0.02, 0.95, ramp(now, hit - 0.08, hit + 0.34, ease.outBack)));
        line.scale.setScalar(size * mix(1.1, 1, ramp(now, hit - 0.1, hit + 0.12, ease.out4)));
        // One stands on the bar, and one hangs from it.
        line.position.set(0, i ? -CAP * line.scale.y - 0.05 : 0.06, 0);
      });
      scene.environmentIntensity = mix(0.35, 1.05, ramp(now, 52, 53.6, ease.inOut2));
      scene.environmentRotation.set(0, 0.14 * (now - 52), 0);
      return { scene, camera, look: { samples: 64, shutter: 0.6, aperture: 0.004, focus: camera.position.length() ? camera.position.distanceTo(load.position) - 0.1 : 2, vignette: 0.45, bloom: 0.08 } };
    },
  };
}
