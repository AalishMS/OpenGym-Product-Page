/** What the shots of the bar share: the dark room, its lights, the bar and what is on it. */
import * as THREE from 'three';
import { INK, Key, bar, plate, seats, studio } from '../parts.js';

/** A dark room with long lights, so steel is drawn by its edges. */
export const nightRoom = (renderer) => studio(renderer, '#030404', [
  { at: [0, 9, 3.4], w: 18, h: 1.5, light: 9 },
  { at: [0, 5, 9], w: 16, h: 0.5, light: 5, soft: 0.6 },
  { at: [0, -2.4, 9], w: 16, h: 0.35, light: 1.2, color: '#41b9b9', soft: 0.6 },
  { at: [-9, 3, -4], w: 1.6, h: 12, light: 12, color: '#eafcff' },
  { at: [10, 2, -5], w: 1.0, h: 12, light: 15 },
  { at: [11, 1.4, 5], w: 0.5, h: 10, light: 5 },
  { at: [3, 1, 11], w: 5, h: 5, light: 0.22, soft: 0.9 },
]);

export function gym({ renderer }, { on = [], cap } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.environment = nightRoom(renderer);
  const rod = bar({ cap });
  const load = new THREE.Group();
  load.add(rod);
  scene.add(load);
  const at = seats(on);
  const loaded = on.map((kg, i) => [1, -1].map((side) => {
    const disc = plate(kg);
    disc.position.x = side * at[i];
    if (side < 0) disc.rotation.y = Math.PI;
    disc.rotation.x = [0.5, 1.35, -0.6, 0.2][i % 4] * side;
    load.add(disc);
    return disc;
  }));
  const key = new Key([1.2, 2.6, 1.8], 0.9, 0.6);
  key.target.position.set(0.85, 0, 0);
  scene.add(key, key.target);
  const camera = new THREE.PerspectiveCamera();
  return { scene, camera, rod, load, plates: loaded, seats: at, key };
}

/** Chalk knocked off by a blow: every grain's flight is known from its start, so any moment can be drawn. */
export class Chalk extends THREE.InstancedMesh {
  constructor(at, { count = 170, speed = 1, size = 1, seed = 3, color = '#fff' } = {}) {
    super(new THREE.CircleGeometry(0.0011, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }), count);
    let a = seed * 7919;
    const roll = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
    this.grains = Array.from({ length: count }, () => {
      const angle = roll() * Math.PI * 2;
      const out = (0.25 + roll() ** 2 * 1.5) * speed;
      return { angle, out, along: (roll() - 0.35) * 0.9 * speed, r: 0.06 + roll() * 0.15, size: (0.35 + roll() ** 3 * 2.1) * size, drag: 3 + roll() * 5 };
    });
    this.at = at;
    this.frustumCulled = false;
  }

  /** `t` seconds after the blow. */
  fly(t, camera) {
    this.visible = t > 0 && t < 1.4;
    if (!this.visible) return;
    const matrix = new THREE.Matrix4();
    const place = new THREE.Vector3();
    const scale = new THREE.Vector3();
    this.grains.forEach((grain, i) => {
      const gone = (1 - Math.exp(-grain.drag * t)) / grain.drag;
      const r = grain.r + grain.out * gone;
      place.set(this.at[0] + grain.along * gone, this.at[1] + r * Math.cos(grain.angle) - 0.16 * t * t, this.at[2] + r * Math.sin(grain.angle));
      const s = grain.size * Math.min(1, t * 40) * Math.max(0, 1 - t / (0.5 + (i % 9) * 0.1));
      this.setMatrixAt(i, matrix.compose(place, camera.quaternion, scale.setScalar(s)));
    });
    this.instanceMatrix.needsUpdate = true;
  }
}
