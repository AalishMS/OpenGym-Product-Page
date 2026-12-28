/** How things move. Every helper takes the beat it is now, so a move is written where it falls in the music. */
import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;

export const ease = {
  line: (t) => t,
  in2: (t) => t * t,
  in3: (t) => t ** 3,
  in4: (t) => t ** 4,
  out2: (t) => 1 - (1 - t) ** 2,
  out3: (t) => 1 - (1 - t) ** 3,
  out4: (t) => 1 - (1 - t) ** 4,
  out5: (t) => 1 - (1 - t) ** 5,
  inOut2: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inOut3: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  inOut5: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
  sine: (t) => (1 - Math.cos(t * Math.PI)) / 2,
  outBack: (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
  /** Leaves at once, and never quite stops: how a camera on rails lands. */
  outExpo: (t) => (t >= 1 ? 1 : (1 - 2 ** (-10 * t)) / (1 - 2 ** -10)),
};

/** 0 before `from`, 1 after `to`, eased in between. */
export const ramp = (now, from, to, curve = ease.inOut3) => curve(clamp((now - from) / (to - from)));

/** A value through keyframes: [beat, value, curve into it]. */
export function keys(now, frames) {
  let i = 0;
  while (i < frames.length - 1 && now >= frames[i + 1][0]) i++;
  if (now <= frames[0][0] || i === frames.length - 1) return frames[now <= frames[0][0] ? 0 : i][1];
  const [a, b] = [frames[i], frames[i + 1]];
  const t = (b[2] ?? ease.inOut3)((now - a[0]) / (b[0] - a[0]));
  return Array.isArray(a[1]) ? a[1].map((v, k) => mix(v, b[1][k], t)) : mix(a[1], b[1], t);
}

/** Rings after a blow at `hit`: 1 at the blow, dying away. */
export const ring = (now, hit, speed = 5, die = 3) =>
  (now < hit ? 0 : Math.exp(-(now - hit) * die) * Math.cos((now - hit) * speed * Math.PI * 2));

/** Settles onto 1 like a sprung thing. `bounce` from 0 to 1. */
export const spring = (now, from, speed = 1.6, bounce = 0.35) => {
  if (now <= from) return 0;
  const t = (now - from) * speed * Math.PI;
  const damp = 1 - bounce;
  const w = Math.sqrt(Math.max(1e-4, 1 - damp * damp));
  return 1 - Math.exp(-damp * t * 1.4) * (Math.cos(w * t * 1.4) + (damp / w) * Math.sin(w * t * 1.4));
};

/** The hand and the floor shaking after a blow: `size` in the scene's own measure, `turn` in radians. */
export function shake(now, hits, size, turn = size * 0.35) {
  let [x, y, roll] = [0, 0, 0];
  for (const [hit, force] of hits) {
    if (now < hit) continue;
    const a = (now - hit) / 2;
    const left = Math.exp(-a * 13) * force;
    x += left * size * Math.sin(a * 95 + hit * 5);
    y += left * size * Math.cos(a * 118 + hit * 3);
    roll += left * turn * Math.sin(a * 80 + hit);
  }
  return { x, y, roll };
}

const DEG = Math.PI / 180;
const eye = new THREE.Vector3();

/** Stands the camera round a point: yaw 0 looks along -z, 90 along -x; pitch looks down. */
export function look(camera, { at = [0, 0, 0], yaw = 0, pitch = 0, far: distance = 1, fov = 30, roll = 0, near = 0.01, end = 200, shaken }) {
  camera.fov = fov;
  camera.near = near;
  camera.far = end;
  const [y, p] = [yaw * DEG, pitch * DEG];
  eye.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(distance);
  camera.position.set(at[0], at[1], at[2]).add(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(at[0], at[1], at[2]);
  camera.rotateZ(roll * DEG);
  if (shaken) {
    camera.translateX(shaken.x);
    camera.translateY(shaken.y);
    camera.rotateZ(shaken.roll);
  }
  return camera;
}

/** The page's rule: how heavy type is for a load in kilograms (src/stage/plates.ts). */
export const loadOf = (kg) => clamp((1 - Math.exp(-(kg - 20) / 85)) / (1 - Math.exp(-240 / 85)));
