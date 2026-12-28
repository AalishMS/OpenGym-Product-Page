/** Beats 46–52. The app's eight accents, two to a beat, and then all of them at once. */
import * as THREE from 'three';
import { CAP, Line } from '../lettering.js';
import { INK, Key, PAPER, Phone, SCREEN } from '../parts.js';
import { accentRoom } from './reveal.js';
import { Reel } from '../reel.js';
import { clamp, ease, keys, look, mix, ramp, shake } from '../moves.js';

/** `lib/providers/settings_provider.dart`, in the order they flash by. */
const ACCENTS = [['Teal', '#41b9b9', 4], ['Coral', '#e98764', 2], ['Violet', '#a399e1', 5], ['Amber', '#db9339', 1], ['Rose', '#e282a4', 3], ['Green', '#59bd79', 7], ['Blue', '#6aa9ed', 0], ['Slate', '#96a6bb', 6]];
const START = 46;
const ALL = 50;

export async function flashes(set) {
  const camera = new THREE.PerspectiveCamera();
  const rooms = ACCENTS.map(([, seed]) => accentRoom(set.renderer, seed));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  // Both appearances take turns, so light and dark are in it too.
  const reels = await Promise.all(ACCENTS.map(async ([, , index], i) => {
    const reel = new Reel();
    await reel.show(`/takes/dark/home/${i % 2 ? 'light' : 'dark'}-${index}.png`);
    return reel;
  }));
  const phone = new Phone(reels[0].map, { sheen: 0.28 });
  scene.add(phone);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.ShadowMaterial({ color: INK, opacity: 0.3 }));
  wall.position.z = -420;
  wall.receiveShadow = true;
  scene.add(wall);
  const key = new Key([-500, 900, 1300], 1.0, 1000, 2048, 320);
  scene.add(key, key.target);
  return {
    strike: () => { reels.forEach((reel) => reel.strike()); rooms.forEach((room) => room.dispose()); },
    stage(now, dice) {
      key.roll(dice);
      const i = clamp(Math.floor((now - START) * 2 + 1e-6), 0, 7);
      const since = now - START - i / 2;
      scene.background.set(ACCENTS[i][1]);
      scene.environment = rooms[i];
      phone.screen.material.emissiveMap = reels[i].map;
      // Each change kicks it round a little further than it was going.
      const turn = (i + ease.outExpo(clamp(since / 0.5))) / 8;
      phone.rotation.set(0.08 * Math.sin(turn * 7), mix(-0.8, 0.8, turn), mix(0.2, -0.2, turn));
      phone.scale.setScalar(1 + 0.035 * Math.exp(-since * 9));
      look(camera, { at: [0, set.wide ? 120 : 30, 0], far: (set.wide ? 1420 : 1900) * mix(1.04, 0.94, (now - START) / 4), fov: 30, near: 10, end: 9000 });
      return { scene, camera, look: { samples: 48, shutter: 0.6, bloom: 0.02 } };
    },
  };
}

export async function lineup(set) {
  const camera = new THREE.PerspectiveCamera();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAPER);
  scene.environment = accentRoom(set.renderer, '#dcdcda');
  const reels = [];
  const phones = await Promise.all(ACCENTS.map(async ([, , index], i) => {
    const reel = new Reel();
    await reel.show(`/takes/dark/home/${i % 2 ? 'light' : 'dark'}-${index}.png`);
    reels.push(reel);
    const phone = new Phone(reel.map, { sheen: 0.28 });
    scene.add(phone);
    return phone;
  }));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), new THREE.ShadowMaterial({ color: INK, opacity: 0.32 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -SCREEN.y - 18;
  floor.receiveShadow = true;
  scene.add(floor);
  const key = new Key([-1200, 2600, 1500], 1.2, 2600, 4096, 700);
  scene.add(key, key.target);
  const lines = set.wide ? ['Make it yours.'] : ['Make it', 'yours.'];
  const words = lines.map((text) => {
    const line = new Line(text, { align: 'middle', color: INK, load: 0.92 });
    scene.add(line);
    return line;
  });
  return {
    strike: () => reels.forEach((reel) => reel.strike()),
    stage(now, dice) {
      key.roll(dice);
      const gap = set.wide ? 500 : 330;
      phones.forEach((phone, i) => {
        const place = i - 3.5;
        const way = ramp(now, ALL - 0.35 + Math.abs(place) * 0.05, ALL + 0.95 + Math.abs(place) * 0.05, ease.outExpo);
        phone.position.set(place * gap * mix(0.18, 1, way), 0, (set.wide ? -Math.abs(place) * 40 : i % 2 ? -420 : 0) - (1 - way) * 300);
        phone.rotation.set(0, mix(1.5, 0.42, way) - place * 0.035 + 0.12 * Math.sin((now - ALL) * 0.8), 0);
      });
      look(camera, {
        at: [0, set.wide ? 215 : 420, 0], yaw: keys(now, [[49.7, -10], [52, 4, ease.out2]]), pitch: 5,
        far: keys(now, [[49.7, set.wide ? 5200 : 6900], [52, set.wide ? 4750 : 6400, ease.out3]]), fov: 28, near: 50, end: 30000, shaken: shake(now, [[ALL, 1]], 26, 0.008),
      });
      const size = set.wide ? 505 : 400;
      words.forEach((line, i) => {
        const hit = ALL + i * 0.5;
        line.visible = now > hit - 0.1;
        line.load(mix(0.08, 0.92, ramp(now, hit - 0.08, hit + 0.3, ease.outBack)));
        line.scale.setScalar(size * mix(1.3, 1, ramp(now, hit - 0.1, hit + 0.12, ease.out4)));
        line.position.set(0, (set.wide ? 830 : 1400) - i * size * 0.98 - (CAP * size) / 2 + 60, -700);
      });
      return { scene, camera, look: { samples: 48, shutter: 0.6, bloom: 0 } };
    },
  };
}
