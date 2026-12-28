/** Beats 34–40. The line in the app is a ridge, and the camera goes up it. */
import * as THREE from 'three';
import { Line } from '../lettering.js';
import { Gloss, INK, PAPER, TEAL, studio } from '../parts.js';
import { clamp, ease, keys, look, loadOf, mix, ramp } from '../moves.js';

/** Seven weeks of the deadlift the app shows, as it works them out. */
const WEEKS = [135.7, 141.8, 148, 151.7, 153, 158.7, 164.3];
const STEP = 1.55;
const high = (kg) => 0.35 + ((kg - 135.7) / 28.6) * 3.1;
const DEEP = 0.7;
/** The beat the line reaches each week. */
const PASS = [34, 34.5, 35, 35.5, 36, 36.5, 37];

export function climb(set) {
  const { renderer } = set;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.environment = studio(renderer, '#040505', [
    { at: [-8, 6, 4], w: 8, h: 2, light: 7 }, { at: [9, 3, 3], w: 1.4, h: 9, light: 8 }, { at: [0, 9, -6], w: 14, h: 2, light: 9 },
  ]);
  renderer.localClippingEnabled = true;
  const camera = new THREE.PerspectiveCamera();
  const points = WEEKS.map((kg, i) => new THREE.Vector2(i * STEP, high(kg)));
  const head = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);

  // The ridge: a lit top edge on a body that fades into the floor.
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  points.forEach((p) => shape.lineTo(p.x, p.y));
  shape.lineTo(points.at(-1).x, 0);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: DEEP, bevelEnabled: false }), new THREE.ShaderMaterial({
    uniforms: { teal: { value: new THREE.Color(TEAL) }, ink: { value: new THREE.Color(INK) }, head: { value: 0 }, step: { value: STEP } },
    vertexShader: 'varying vec3 vAt; varying vec3 vFace; void main() { vAt = position; vFace = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vAt; varying vec3 vFace; uniform vec3 teal; uniform vec3 ink; uniform float head; uniform float step;
      void main() {
        if (vAt.x > head) discard;
        float up = clamp(vAt.y / 3.45, 0.0, 1.0);
        vec3 c = mix(ink, teal * 0.42, pow(up, 1.4));
        // Fresh from the line it is still bright.
        c += teal * 0.55 * exp(-(head - vAt.x) * 3.2) * up;
        // The top is lit from the line, and falls away behind it.
        if (vFace.y > 0.3) c = teal * mix(0.1, 0.62, pow(vAt.z / 0.7, 2.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  scene.add(body);

  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(TEAL).multiplyScalar(1.35), clippingPlanes: [head] });
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, a.distanceTo(b), 8, 24), glow);
    rod.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, DEEP);
    rod.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
    scene.add(rod);
  }
  const marks = points.map((p, i) => {
    const group = new THREE.Group();
    group.position.set(p.x, p.y, DEEP + 0.045);
    const ringed = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 24, 64), new THREE.MeshPhysicalMaterial({ color: '#ccd1d4', metalness: 1, roughness: 0.16 }));
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.1, 48), new THREE.MeshBasicMaterial({ color: INK }));
    group.add(core, ringed);
    scene.add(group);
    const label = new Line(WEEKS[i].toFixed(1), { align: 'middle', color: i === points.length - 1 ? TEAL : PAPER, load: 0.1 });
    label.position.set(p.x, p.y + 0.3, DEEP + 0.02);
    scene.add(label);
    return { group, label, load: loadOf(WEEKS[i]) };
  });
  const floor = new Gloss(set, { strength: 0.55, blur: 0.016, size: 60, fade: 9 });
  scene.add(floor);

  const words = ['See it', 'working.'].map((text) => {
    const line = new Line(text, { color: PAPER, load: 0.9 });
    scene.add(line);
    return line;
  });

  const at = (beat) => {
    let i = 0;
    while (i < PASS.length - 2 && beat > PASS[i + 1]) i++;
    const t = clamp((beat - PASS[i]) / (PASS[i + 1] - PASS[i]));
    const last = i === PASS.length - 2;
    const e = last ? ease.out2(t) : t;
    return [mix(points[i].x, points[i + 1].x, e), mix(points[i].y, points[i + 1].y, e)];
  };

  return {
    stage(now, dice) {
      floor.roll(dice);
      const [x, y] = at(now);
      head.constant = x + 0.001;
      body.material.uniforms.head.value = x;
      marks.forEach(({ group, label, load }, i) => {
        const pop = ramp(now, PASS[i] - 0.04, PASS[i] + 0.4, ease.outBack);
        group.scale.setScalar(Math.max(0.001, pop) * (i === marks.length - 1 ? 1.5 : 1));
        const rise = ramp(now, PASS[i], PASS[i] + 0.5, ease.out4);
        label.visible = now > PASS[i];
        label.load(mix(0.02, load, rise));
        label.scale.setScalar((i === marks.length - 1 ? 0.72 : 0.36) * mix(0.7, 1, rise));
        label.position.y = points[i].y + mix(0.1, i === marks.length - 1 ? 0.36 : 0.26, rise);
      });
      // Low beside the line as it is drawn, then back to see all of it.
      const wide = ramp(now, 36.7, 38.2, ease.inOut3);
      const home = set.wide ? [4.6, 2.3, 0.35] : [6.45, 3.1, 0.35];
      look(camera, {
        at: [mix(x + 0.05, home[0], wide), mix(y + 0.12, home[1], wide), mix(DEEP, home[2], wide)],
        yaw: keys(now, [[34, -52], [36.7, -38, ease.inOut2], [38.2, -13, ease.inOut3], [40, -10, ease.line]]),
        pitch: keys(now, [[34, 4], [36.9, 9, ease.inOut2], [38.4, 5, ease.inOut3]]),
        far: keys(now, [[34, 1.7], [35, 2.6, ease.out2], [36.6, 3.5, ease.inOut2], [38.4, set.wide ? 12.3 : 25.2, ease.inOut3], [40, set.wide ? 11.9 : 24.4, ease.line]]),
        fov: 34, near: 0.05, roll: keys(now, [[34, -8], [36.9, -3, ease.inOut2], [38.4, 0, ease.inOut3]]),
      });
      const size = set.wide ? 1.2 : 1.42;
      words.forEach((line, i) => {
        const hit = 38 + i * 0.5;
        line.visible = now > hit - 0.1;
        line.load(mix(0.08, 0.92, ramp(now, hit - 0.08, hit + 0.3, ease.outBack)));
        line.scale.setScalar(size * mix(1.3, 1, ramp(now, hit - 0.1, hit + 0.12, ease.out4)));
        line.position.set(set.wide ? -0.25 : 2.75, (set.wide ? 4.4 : 7.3) - i * size * 0.98, 0);
        line.rotation.y = 0;
      });
      return { scene, camera, look: { samples: now < 38 ? 80 : 36, shutter: 0.6, aperture: 0.012 * (1 - wide), focus: 1.6, vignette: 0.35, bloom: 0.1 } };
    },
  };
}
