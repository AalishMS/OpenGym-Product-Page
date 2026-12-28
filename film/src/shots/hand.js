/** What the shots of the phone share. Here the scene is measured in the app's own pixels, 412 to the screen. */
import * as THREE from 'three';
import { INK, Phone, Touch, spot, studio } from '../parts.js';
import { Reel, frameOf } from '../reel.js';

/** The parts of the screen that were also filmed close up (see the takes). */
const CLOSE = { table: { x: 0, y: 150, w: 412, h: 340 }, keypad: { x: 0, y: 576, w: 412, h: 340 } };

const phoneRoom = (renderer) => studio(renderer, '#040505', [
  { at: [-10, 3, 3], w: 1.4, h: 14, light: 9, color: '#eafcff' },
  { at: [10, 2, -1], w: 1.2, h: 14, light: 12 },
  { at: [0, 11, -4], w: 12, h: 2, light: 3.2 },
  { at: [-5, 8, 9], w: 7, h: 0.8, light: 1.1 },
]);

/**
 * A phone in the dark playing one clip. `tap` is where and when the finger
 * lands: [beat, x, y], the place as shares of the screen.
 */
export function hand(set, { clip, length, tap, close = [], dir = 'dark', sheen = 1 }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.environment = phoneRoom(set.renderer);
  const camera = new THREE.PerspectiveCamera();
  const screen = new Reel();
  const phone = new Phone(screen.map, { sheen });
  scene.add(phone);
  const reels = close.map((name) => {
    const reel = new Reel();
    phone.detail(reel.map, CLOSE[name]);
    return [name, reel];
  });
  const touch = new Touch();
  const [beat, x, y] = tap;
  touch.position.copy(spot(x, y, 2.6));
  phone.add(touch);
  return {
    scene, camera, phone, touch,
    ready: (now) => {
      const frame = frameOf(now, beat, length);
      return Promise.all([
        screen.show(`/takes/${dir}/${clip}/${frame}.png`),
        ...reels.map(([name, reel]) => reel.show(`/takes/${dir}/${clip}/${name}-${frame}.png`)),
      ]);
    },
    strike: () => { screen.strike(); reels.forEach(([, reel]) => reel.strike()); },
    /** The phone gives under the finger, about where it was touched. */
    press(now) {
      const t = (now - beat) / 2;
      const give = t < 0 ? 0 : t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) * 11) * Math.cos((t - 0.05) * 26);
      phone.rotation.set((0.5 - y) * -0.03 * give, (x - 0.5) * 0.045 * give, 0);
      phone.position.z = -5 * give;
      touch.at(t);
    },
  };
}
