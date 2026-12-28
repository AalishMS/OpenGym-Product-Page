/** Beats 57–64. The mark, the name, and what it costs. */
import * as THREE from 'three';
import { Line } from '../lettering.js';
import { INK, PAPER, TEAL, chevron } from '../parts.js';
import { ease, look, mix, ramp, ring } from '../moves.js';

export function end(set) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  const camera = new THREE.PerspectiveCamera();
  const fov = 26;
  const far = 5 / Math.tan((fov * Math.PI) / 360);
  const width = 10 * set.aspect;
  set.renderer.localClippingEnabled = true;

  const mark = chevron(new THREE.MeshBasicMaterial({ color: TEAL }));
  const clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  const word = new Line('OpenGym', { manrope: true, material: new THREE.MeshBasicMaterial({ color: PAPER, clippingPlanes: [clip] }) });
  const span = width * (set.wide ? 0.56 : 0.84);
  const size = span / (word.width + 0.72);
  word.scale.setScalar(size);
  const base = -0.18 * size;
  scene.add(mark, word);
  const print = new Line('Free. Open source. For Android.', { manrope: true, align: 'middle', color: '#a2a29e' });
  const small = set.wide ? 0.42 : 0.32;
  print.scale.setScalar(small);
  scene.add(print);
  return {
    stage(now) {
      const go = ramp(now, 57.35, 58.3, ease.inOut5);
      const land = ramp(now, 56.98, 57.12, ease.out3);
      const home = [-span / 2 + (mark.wide * size) / 2, base + 0.34 * size];
      mark.scale.setScalar(mix(mix(26, 9, land), size, go) * (1 + 0.03 * ring(now, 57.05, 1.6, 4) * (1 - go)));
      mark.position.set(mix(0, home[0], go), mix(0, home[1], go), 0.01);
      clip.constant = -(mark.position.x + mark.wide * mark.scale.x * 0.42);
      word.position.set(-span / 2 + 0.72 * size, base, 0);
      word.visible = now > 57.4;
      word.letters.forEach((letter, i) => {
        letter.position.x = mix(-1.2 - i * 0.25, letter.home, ramp(now, 57.7 + i * 0.05, 58.7 + i * 0.05, ease.out4));
      });
      const up = ramp(now, 59, 60, ease.out4);
      print.position.set(0, base - 1.15 * small - 0.42 * size - (1 - up) * 0.3, 0);
      print.visible = now > 59;
      print.material.color.set(INK).lerp(new THREE.Color('#a2a29e'), ramp(now, 59, 59.8, ease.line));
      look(camera, { far: far * mix(1.03, 0.985, ramp(now, 57, 64, ease.line)), fov, near: 0.1 });
      // The light goes out at the end, and the film can begin again.
      return { scene, camera, look: { samples: 48, shutter: 0.6, bloom: 0.05, exposure: 1 } };
    },
  };
}
