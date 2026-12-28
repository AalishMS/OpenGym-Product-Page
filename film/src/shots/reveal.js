/** Beats 8–16. The cap's mark becomes the wordmark, and the phone comes up in front of it. */
import * as THREE from 'three';
import { Line } from '../lettering.js';
import { INK, Key, Phone, TEAL, Touch, chevron, spot, studio } from '../parts.js';
import { Reel, frameOf } from '../reel.js';
import { ease, keys, look, mix, ramp, ring } from '../moves.js';

/** The page's own ground as a room: bright all round, so the phone belongs to it. */
export const accentRoom = (renderer, color = TEAL) => studio(renderer, color, [
  { at: [-9, 2, 5], w: 3, h: 13, light: 5.5 },
  { at: [10, 1, 2], w: 1.6, h: 13, light: 7 },
  { at: [0, 11, 2], w: 12, h: 5, light: 3.4 },
  { at: [0, -9, 2], w: 14, h: 5, light: 0.12, color: '#0d0d0d' },
]);

const TAP = 14;

export async function reveal(set) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(TEAL);
  scene.environment = accentRoom(set.renderer);
  const camera = new THREE.PerspectiveCamera();
  const fov = 26;
  // The picture is 10 high at the wall the words stand on.
  const far = 5 / Math.tan((fov * Math.PI) / 360);
  const width = 10 * set.aspect;

  const ink = new THREE.MeshBasicMaterial({ color: INK });
  const mark = chevron(ink);
  scene.add(mark);
  const word = new Line('OpenGym', { manrope: true, material: new THREE.MeshBasicMaterial({ color: INK, clippingPlanes: [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)] }) });
  set.renderer.localClippingEnabled = true;
  scene.add(word);
  const size = (width * (set.wide ? 0.88 : 0.94)) / (word.width + 0.72);
  word.scale.setScalar(size);
  const left = -(width * (set.wide ? 0.88 : 0.94)) / 2;
  const base = -0.36 * size;
  const homeX = left + (mark.wide * size) / 2;
  const homeY = base + 0.36 * size;
  const start = left + 0.72 * size;
  // The cap was drawn so its mark was this high when it filled the picture.
  const full = 10 * 1.02 * 0.525 * Math.hypot(1, set.aspect);

  const reel = new Reel();
  const phone = new Phone(reel.map, { sheen: 0.28 });
  const touch = new Touch();
  const at = spot(0.5, 0.269, 2.4);
  touch.position.copy(at);
  phone.add(touch);
  const hold = new THREE.Group();
  hold.add(phone);
  scene.add(hold);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ color: INK, opacity: 0.34 }));
  wall.receiveShadow = true;
  wall.position.z = -0.02;
  scene.add(wall);
  const key = new Key([-5, 9, 14], 1.1, 9, 2048, 3.2);
  scene.add(key, key.target);
  const tall = (set.wide ? 10.6 : 10.2) / 950;

  return {
    ready: (now) => reel.show(`/takes/dark/start/${frameOf(now, TAP, 60)}.png`),
    strike: () => reel.strike(),
    stage(now, dice) {
      key.roll(dice);
      const go = ramp(now, 8.1, 9.25, ease.inOut5);
      mark.scale.setScalar(mix(full / mark.high, size, go));
      mark.position.set(mix(0, homeX, go), mix(0, homeY - 0.02 * size, go), 0.01);
      const edge = mark.position.x + (mark.wide * mark.scale.x) * 0.42;
      word.material.clippingPlanes[0].constant = -edge;
      word.position.set(start, base, 0);
      word.letters.forEach((letter, i) => {
        const out = ramp(now, 8.5 + i * 0.05, 9.5 + i * 0.05, ease.out4);
        letter.position.x = mix(-1.2 - i * 0.25, letter.home, out);
      });
      // Up from below, spinning off its last turn.
      const rise = ramp(now, 10, 11.9, ease.outExpo);
      const settle = ramp(now, 10, 12.8, ease.out4);
      const push = ramp(now, 14.7, 15.75, ease.in3);
      hold.position.set(0, mix(-15, 0, rise), mix(4, 2.4, settle));
      hold.scale.setScalar(tall * 0.84);
      const give = now > TAP - 0.02 ? ring(now, TAP, 1.4, 5) : 0;
      phone.rotation.set(mix(0.5, 0, settle) - 0.035 * give, keys(now, [[10, -4.4], [12.3, -0.3, ease.out4], [14.2, 0.06, ease.sine], [15.75, 0.1, ease.line]]), mix(0.35, 0, settle) + 0.05 * Math.sin((now - 12.4) * 1.7) * ramp(now, 11.6, 13));
      phone.position.z = -14 * Math.max(0, give);
      touch.at((now - TAP) / 2);
      const near = far * mix(1.04, 0.98, ramp(now, 8, 15.4, ease.line));
      look(camera, { at: [0, mix(0, 2.05, push), 0], far: near * mix(1, 0.52, push), fov, near: 0.1 });
      return { scene, camera, look: { samples: now > 9.9 && now < 12 ? 40 : 28, shutter: 0.6, bloom: 0.03 } };
    },
  };
}
