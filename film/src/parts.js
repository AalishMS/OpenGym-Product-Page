/** The film's props: the page's own barbell (src/stage/mesh.ts) and phone, cut finer for the camera to come close. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Line, CAP } from './lettering.js';

export const INK = '#0d0d0d';
export const PAPER = '#f2f2f1';
export const TEAL = '#41b9b9';

// ─── Turned parts ───

const SLEEVE = 0.025;
export const SHAFT_HALF = 0.655;
export const SEAT = SHAFT_HALF + 0.03;
export const SLEEVE_END = 1.1;
export const CAP_RADIUS = 0.0213;

export const PLATE_SIZE = {
  25: { radius: 0.225, width: 0.052 },
  20: { radius: 0.214, width: 0.046 },
  15: { radius: 0.197, width: 0.04 },
  10: { radius: 0.17, width: 0.034 },
  5: { radius: 0.13, width: 0.028 },
  2.5: { radius: 0.1, width: 0.022 },
  1.25: { radius: 0.078, width: 0.018 },
};
const COAT = { 25: [INK, PAPER], 20: [PAPER, INK], 15: [TEAL, INK], 10: [INK, PAPER], 5: [PAPER, INK], 2.5: [TEAL, INK], 1.25: [INK, PAPER] };

/** Rounds each marked corner of a profile into an arc. */
function rounded(points) {
  const out = [];
  points.forEach((point, i) => {
    const [before, after] = [points[i - 1], points[i + 1]];
    if (!point.round || !before || !after) return out.push(point);
    const [ax, ar, bx, br] = [before.x - point.x, before.r - point.r, after.x - point.x, after.r - point.r];
    const [la, lb] = [Math.hypot(ax, ar), Math.hypot(bx, br)];
    const cut = Math.min(point.round, la * 0.5, lb * 0.5);
    const from = [point.x + (ax / la) * cut, point.r + (ar / la) * cut];
    const to = [point.x + (bx / lb) * cut, point.r + (br / lb) * cut];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const u = 1 - t;
      out.push({
        x: u * u * from[0] + 2 * u * t * point.x + t * t * to[0],
        r: u * u * from[1] + 2 * u * t * point.r + t * t * to[1],
        part: t < 0.5 ? undefined : point.part,
      });
    }
  });
  return out;
}

/** Spins a profile round the bar. Returns one geometry for each part it names. */
function lathe(profile, segments) {
  const points = rounded(profile);
  const parts = new Map();
  let part = points[0].part;
  const normals = points.slice(0, -1).map((p, i) => {
    const q = points[i + 1];
    const length = Math.hypot(q.x - p.x, q.r - p.r) || 1;
    return [-(q.r - p.r) / length, (q.x - p.x) / length];
  });
  let along = 0;
  for (let i = 0; i < points.length - 1; i++) {
    part = points[i].part ?? part;
    if (!parts.has(part)) parts.set(part, { position: [], normal: [], uv: [], index: [] });
    const { position, normal, uv, index } = parts.get(part);
    const own = normals[i];
    const smooth = (other) => {
      if (!other || other[0] * own[0] + other[1] * own[1] < 0.8) return own;
      const length = Math.hypot(other[0] + own[0], other[1] + own[1]);
      return [(other[0] + own[0]) / length, (other[1] + own[1]) / length];
    };
    const step = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].r - points[i].r);
    const base = position.length / 3;
    [[points[i], smooth(normals[i - 1]), along], [points[i + 1], smooth(normals[i + 1]), along + step]].forEach(([p, n, v]) => {
      for (let s = 0; s <= segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        position.push(p.x, p.r * Math.cos(a), p.r * Math.sin(a));
        normal.push(n[0], n[1] * Math.cos(a), n[1] * Math.sin(a));
        // Round the part, then along it, both in metres at the surface of the sleeve.
        uv.push((s / segments) * Math.PI * 2 * SLEEVE, v);
      }
    });
    along += step;
    for (let s = 0; s < segments; s++) {
      const [a, b] = [base + s, base + segments + 1 + s];
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return Object.fromEntries([...parts].map(([name, { position, normal, uv, index }]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return [name, geometry];
  }));
}

// ─── Surfaces ───

/** A tile of surface, drawn from a height at each point. */
function relief(size, height, strength) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (dx, dy) => h[((y + dy + size) % size) * size + ((x + dx + size) % size)];
      const nx = (at(-1, 0) - at(1, 0)) * strength;
      const ny = (at(0, -1) - at(0, 1)) * strength;
      const length = Math.hypot(nx, ny, 1);
      data.set([(nx / length) * 127.5 + 127.5, (ny / length) * 127.5 + 127.5, (1 / length) * 127.5 + 127.5, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 16;
  texture.needsUpdate = true;
  return texture;
}

/** The same grain every time the film is made. */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let surfaces;
export function materials() {
  if (surfaces) return surfaces;
  // Two crossed threads leave the little pyramids a hand holds on to.
  const knurl = relief(128, (x, y) => {
    const a = Math.abs((((x + y) % 1) + 1) % 1 - 0.5) * 2;
    const b = Math.abs((((x - y) % 1) + 1) % 1 - 0.5) * 2;
    return Math.min(1, Math.min(a, b) * 1.7);
  }, 26);
  knurl.repeat.set(1 / 0.0014, 1 / 0.0021);
  const random = dice(7);
  const lines = Array.from({ length: 512 }, () => random());
  // Turned on a lathe: hair-fine rings all the way along.
  const turned = relief(512, (x, y) => {
    const at = y * 512;
    const i = Math.floor(at);
    return lines[i % 512] * 0.7 + lines[(i * 7) % 512] * 0.3;
  }, 0.55);
  turned.repeat.set(1 / 0.02, 1 / 0.02);
  const specks = Array.from({ length: 256 * 256 }, () => random());
  const cast = relief(256, (x, y) => specks[Math.floor(y * 256) * 256 + Math.floor(x * 256)], 0.5);
  cast.repeat.set(1 / 0.03, 1 / 0.03);

  const steel = new THREE.MeshPhysicalMaterial({
    color: '#ccd1d4', metalness: 1, roughness: 0.2, normalMap: turned, normalScale: new THREE.Vector2(0.1, 0.1),
    anisotropy: 0.75, anisotropyRotation: Math.PI / 2,
  });
  const shaft = new THREE.MeshPhysicalMaterial({ color: '#b9bfc3', metalness: 1, roughness: 0.3, normalMap: knurl, normalScale: new THREE.Vector2(0.9, 0.9) });
  const hub = new THREE.MeshPhysicalMaterial({ color: '#aeb4b8', metalness: 1, roughness: 0.34, normalMap: turned, normalScale: new THREE.Vector2(0.25, 0.25) });
  const coat = (color) => new THREE.MeshPhysicalMaterial({
    color: color === INK ? '#101112' : color, metalness: 0, roughness: color === INK ? 0.5 : 0.46,
    clearcoat: 0.35, clearcoatRoughness: 0.3, normalMap: cast, normalScale: new THREE.Vector2(0.12, 0.12),
  });
  const print = (color) => new THREE.MeshPhysicalMaterial({ color: color === INK ? '#101112' : color, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 });
  surfaces = {
    steel, shaft, hub,
    coats: { [INK]: coat(INK), [PAPER]: coat(PAPER), [TEAL]: coat(TEAL) },
    prints: { [INK]: print(INK), [PAPER]: print(PAPER) },
  };
  return surfaces;
}

const part = (geometry, material) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

/** A plate, centred on the bar: steel hub, recessed web, raised rim, raised lettering. */
export function plate(kg) {
  const { radius, width } = PLATE_SIZE[kg];
  const big = kg >= 10;
  const half = width / 2;
  const hub = big ? 0.062 : Math.min(0.046, radius * 0.5);
  const rim = big ? radius * 0.86 : radius * 0.84;
  const deep = big ? 0.0095 : 0.004;
  const edge = big ? 0.007 : 0.0045;
  const [coat, print] = COAT[kg];
  const { coats, prints, hub: metal } = materials();
  const made = lathe([
    { x: -half + 0.001, r: SLEEVE - 0.0002, part: 'hub' },
    { x: -half + 0.001, r: hub, round: 0.0015, part: 'coat' },
    { x: -half + deep, r: hub + deep * 0.5, round: 0.003 },
    { x: -half + deep, r: rim - deep * 1.3, round: 0.006 },
    { x: -half, r: rim, round: 0.004 },
    { x: -half, r: radius, round: edge },
    { x: half, r: radius, round: edge },
    { x: half, r: rim, round: 0.004 },
    { x: half - deep, r: rim - deep * 1.3, round: 0.006 },
    { x: half - deep, r: hub + deep * 0.5, round: 0.003 },
    { x: half - 0.001, r: hub, round: 0.0015, part: 'hub' },
    { x: half - 0.001, r: SLEEVE - 0.0002 },
  ], big ? 256 : 192);
  const group = new THREE.Group();
  group.add(part(made.coat, coats[coat]), part(made.hub, metal));

  // Lettering runs round the web, on both faces.
  const ring = (radius * (big ? 0.86 : 0.84) + hub) / 2;
  const band = radius * (big ? 0.86 : 0.84) - hub;
  const letter = (text, size, middle, face) => {
    const line = new Line(text, { size: 1, load: text === 'OpenGym' ? 0.62 : 0.9, tracking: text === 'OpenGym' ? 0.03 : 0, depth: 0.0016 / size, material: prints[print] });
    line.letters.forEach((mesh) => {
      const wide = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox);
      const centre = (wide.min.x + wide.max.x) / 2;
      const angle = middle + ((mesh.home + centre - line.width / 2) * size) / ring;
      const pivot = new THREE.Group();
      const holder = new THREE.Mesh(mesh.geometry, prints[print]);
      holder.castShadow = holder.receiveShadow = true;
      holder.scale.setScalar(size);
      holder.position.set(-centre * size, ring - (CAP * size) / 2, 0);
      pivot.add(holder);
      pivot.rotation.z = -angle;
      const side = new THREE.Group();
      side.add(pivot);
      side.rotation.y = (face * Math.PI) / 2;
      side.position.x = face * (half - deep - 0.0002);
      group.add(side);
    });
  };
  for (const face of [1, -1]) {
    if (big) {
      letter('OpenGym', band * 0.3, 0, face);
      letter('OpenGym', band * 0.3, Math.PI, face);
      letter(String(kg), band * 0.62, Math.PI / 2, face);
      letter(String(kg), band * 0.62, -Math.PI / 2, face);
    } else {
      letter(String(kg), band * 0.78, 0, face);
      letter(String(kg), band * 0.78, Math.PI, face);
    }
  }
  group.half = half;
  return group;
}

/** The chevron of the wordmark, 1 high, centred, in the plane that faces along +z. */
export function chevron(material) {
  const line = new Line('>', { manrope: true, size: 1, material });
  const [mesh] = line.letters;
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  mesh.position.set(-(min.x + max.x) / 2, -(min.y + max.y) / 2, 0);
  const group = new THREE.Group();
  group.add(line);
  group.high = max.y - min.y;
  group.wide = max.x - min.x;
  return group;
}

/** The bar. `cap` paints its ends. */
export function bar({ cap = TEAL } = {}) {
  const { steel, shaft } = materials();
  const group = new THREE.Group();
  const rings = Array.from({ length: 49 }, (_, i) => ({ x: -SHAFT_HALF + (2 * SHAFT_HALF * i) / 48, r: 0.014, part: 'shaft' }));
  const rod = part(lathe(rings, 96).shaft, shaft);
  const straight = rod.geometry.attributes.position.array.slice();
  group.add(rod);
  const sleeve = lathe([
    { x: SHAFT_HALF, r: 0.014, part: 'steel' },
    { x: SHAFT_HALF, r: 0.037, round: 0.003 },
    { x: SEAT, r: 0.037, round: 0.004 },
    { x: SEAT, r: SLEEVE },
    { x: SLEEVE_END, r: SLEEVE, round: 0.0022 },
    { x: SLEEVE_END, r: 0.0213 },
    { x: SLEEVE_END - 0.0008, r: 0.0211 },
  ], 256).steel;
  for (const side of [1, -1]) {
    const end = new THREE.Group();
    end.add(part(sleeve, steel));
    const face = new THREE.MeshBasicMaterial({ color: cap });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(CAP_RADIUS, 128), face);
    disc.rotation.y = Math.PI / 2;
    disc.position.x = SLEEVE_END - 0.0006;
    const mark = chevron(new THREE.MeshBasicMaterial({ color: INK }));
    mark.scale.setScalar((CAP_RADIUS * 1.02) / mark.high);
    mark.rotation.y = Math.PI / 2;
    mark.position.x = SLEEVE_END - 0.0004;
    end.add(disc, mark);
    end.rotation.y = side > 0 ? 0 : Math.PI;
    group.add(end);
    group[side > 0 ? 'right' : 'left'] = end;
    if (side > 0) Object.assign(group, { disc, mark, face });
  }
  /**
   * Bends the bar by `sag` metres at the shoulder, held at the hands. Returns how
   * the ends hang, for whatever is loaded on them.
   */
  group.flex = (sag) => {
    const { position } = rod.geometry.attributes;
    const GRIP = 0.2;
    const span = SHAFT_HALF - GRIP;
    const drop = (x) => { const u = Math.max(0, Math.abs(x) - GRIP) / span; return -sag * u * u * (1.5 - 0.5 * u); };
    for (let i = 0; i < position.count; i++) position.setY(i, straight[i * 3 + 1] + drop(straight[i * 3]));
    position.needsUpdate = true;
    return { drop: -sag, tilt: (sag * 1.5) / span };
  };
  return group;
}

/** Where the plates of one side sit, from the shoulder out. */
export function seats(plates) {
  let x = SEAT;
  return plates.map((kg) => {
    const { width } = PLATE_SIZE[kg];
    x += width;
    return x - width / 2;
  });
}

// ─── The phone ───

/** In the app's own pixels, of which the screen is 412 wide and 916 high. */
export const SCREEN = { x: 206, y: 458, round: 46 };
const FRONT = { x: 217, y: 469, round: 57 };
const RIM = 4.2;
const DEPTH = 47;
const FRAME = { x: FRONT.x + RIM, y: FRONT.y + RIM, round: FRONT.round + RIM };

/** Stacks rounded rectangles into a body, front to back. */
function loft(outline, rings, { steps = 40, front = false, back = false } = {}) {
  const around = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], corner) => {
    for (let s = 0; s <= steps; s++) {
      const a = (corner + s / steps) * (Math.PI / 2);
      around.push([sx * (outline.x - outline.round), sy * (outline.y - outline.round), Math.cos(a), Math.sin(a)]);
    }
  });
  const position = [];
  const index = [];
  const count = around.length;
  rings.forEach(({ inset, z }) => around.forEach(([cx, cy, nx, ny]) => {
    const round = outline.round - inset;
    position.push(cx + nx * round, cy + ny * round, z);
  }));
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < count; s++) {
      const n = (s + 1) % count;
      const [a, b] = [i * count, (i + 1) * count];
      index.push(a + s, b + s, a + n, b + s, b + n, a + n);
    }
  }
  const close = (ring, flip) => {
    const middle = position.length / 3;
    position.push(0, 0, rings[ring].z);
    for (let s = 0; s < count; s++) {
      const pair = [ring * count + s, ring * count + ((s + 1) % count)];
      index.push(middle, ...(flip ? pair.reverse() : pair));
    }
  };
  if (front) close(0, false);
  if (back) close(rings.length - 1, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const roundedShape = ({ x, y, round }) => {
  const shape = new THREE.Shape();
  shape.moveTo(-x + round, -y);
  shape.lineTo(x - round, -y).absarc(x - round, -y + round, round, -Math.PI / 2, 0);
  shape.lineTo(x, y - round).absarc(x - round, y - round, round, 0, Math.PI / 2);
  shape.lineTo(-x + round, y).absarc(-x + round, y - round, round, Math.PI / 2, Math.PI);
  shape.lineTo(-x, -y + round).absarc(-x + round, -y + round, round, Math.PI, Math.PI * 1.5);
  return shape;
};

/** A flat piece of screen, `at` its place on it from the top left, both in the app's pixels. */
export function pane(at, round = 0) {
  const shape = roundedShape({ x: at.w / 2, y: at.h / 2, round: Math.max(0.01, round) });
  const geometry = new THREE.ShapeGeometry(shape, 24);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / at.w + 0.5, position.getY(i) / at.h + 0.5);
  geometry.translate(at.x + at.w / 2 - SCREEN.x, SCREEN.y - at.y - at.h / 2, 0);
  return geometry;
}

/** Lit from behind and under glass: it shows its picture as it is, and the room on top of it. */
const glass = (map, sheen) => new THREE.MeshPhysicalMaterial({
  color: '#000', emissive: '#fff', emissiveMap: map, roughness: 0.6, specularIntensity: 0,
  clearcoat: sheen, clearcoatRoughness: 0.03,
});

export class Phone extends THREE.Group {
  constructor(map, { sheen = 1 } = {}) {
    super();
    this.sheen = sheen;
    const metal = new THREE.MeshPhysicalMaterial({ color: '#b4babd', metalness: 1, roughness: 0.2, clearcoat: 0.2 });
    const dark = new THREE.MeshPhysicalMaterial({ color: '#020202', roughness: 0.6, clearcoat: sheen, clearcoatRoughness: 0.03 });
    const backing = new THREE.MeshPhysicalMaterial({ color: '#141516', roughness: 0.38, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    const body = new THREE.Group();
    const crown = [];
    // The band is a shallow curve between two cut edges, so light rolls across it.
    const bevel = 3.4;
    crown.push({ inset: RIM, z: 0 }, { inset: bevel, z: -0.2 });
    for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); crown.push({ inset: bevel * (1 - Math.sin(a)), z: -0.2 - bevel * (1 - Math.cos(a)) }); }
    for (let i = 1; i < 12; i++) crown.push({ inset: -0.9 * Math.sin((i / 12) * Math.PI), z: -0.2 - bevel - (i / 12) * (DEPTH - 2 * bevel - 0.4) });
    for (let i = 5; i >= 0; i--) { const a = (i / 5) * (Math.PI / 2); crown.push({ inset: bevel * (1 - Math.sin(a)), z: -DEPTH + 0.2 + bevel * (1 - Math.cos(a)) }); }
    crown.push({ inset: RIM, z: -DEPTH });
    body.add(part(loft(FRAME, crown), metal));
    // The edge of the glass is ground round, which draws the thin line of light a phone has.
    const edge = [];
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); edge.push({ inset: 1.6 * (1 - Math.sin(a)), z: 1.2 - 1.6 * (1 - Math.cos(a)) }); }
    body.add(part(loft(FRONT, edge, { front: true }), dark));
    const rear = part(loft(FRONT, [{ inset: 0, z: -DEPTH + 0.5 }, { inset: 0, z: -DEPTH - 1 }, { inset: 1.4, z: -DEPTH - 1.8 }], { back: true }), backing);
    body.add(rear);
    // Buttons, on its left as it faces us.
    for (const { y, half } of [{ y: 196, half: 34 }, { y: 58, half: 62 }]) {
      const button = part(loft({ x: 2.6, y: half, round: 2.6 }, [{ inset: 1, z: 7 }, { inset: 0.2, z: 6.4 }, { inset: 0, z: 5 }, { inset: 0, z: -5 }, { inset: 0.2, z: -6.4 }, { inset: 1, z: -7 }], { front: true, back: true, steps: 10 }), metal);
      button.position.set(FRAME.x + 1.6, y, -DEPTH / 2);
      body.add(button);
    }
    // The camera bar across the back.
    const visor = part(loft({ x: 178, y: 44, round: 44 }, [{ inset: 0, z: -DEPTH }, { inset: 0, z: -DEPTH - 8 }, { inset: 2.5, z: -DEPTH - 10.5 }], { back: true }), metal);
    visor.position.y = 356;
    body.add(visor);
    for (const x of [130, 46]) {
      const lens = part(loft({ x: 31, y: 31, round: 31 }, [{ inset: 0, z: -DEPTH - 10 }, { inset: 0, z: -DEPTH - 14 }, { inset: 2, z: -DEPTH - 15 }], { back: true }), dark);
      lens.position.set(x, 356, 0);
      body.add(lens);
    }
    this.add(body);
    this.body = body;
    this.screen = new THREE.Mesh(pane({ x: 0, y: 0, w: 412, h: 916 }, SCREEN.round), glass(map, sheen));
    this.screen.position.z = 1.3;
    this.add(this.screen);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(7.4, 48), new THREE.MeshPhysicalMaterial({ color: '#030304', roughness: 0.1, clearcoat: 1 }));
    eye.position.set(0, SCREEN.y - 22, 1.5);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(2.8, 32), new THREE.MeshPhysicalMaterial({ color: '#0a1020', metalness: 0.6, roughness: 0.15, clearcoat: 1 }));
    iris.position.set(0, SCREEN.y - 22, 1.6);
    this.eye = new THREE.Group();
    this.eye.add(eye, iris);
    this.add(this.eye);
    this.closer = [];
  }

  /** Lays a finer picture of one part of the screen over the rest, for the camera to come close to. */
  detail(map, at) {
    const mesh = new THREE.Mesh(pane(at), glass(map, this.sheen));
    mesh.position.z = 1.36;
    mesh.material.polygonOffset = true;
    mesh.material.polygonOffsetFactor = -2;
    mesh.material.polygonOffsetUnits = -2;
    this.add(mesh);
    this.closer.push(mesh);
    return mesh;
  }
}

/** Where a place on the screen, as shares of its width and height from the top left, lies on the phone. */
export const spot = (x, y, z = 0) => new THREE.Vector3((x - 0.5) * 2 * SCREEN.x, (0.5 - y) * 2 * SCREEN.y, z);

/** The finger: a disc of light that lands, presses and lets go. `t` counts seconds from the touch. */
export class Touch extends THREE.Group {
  constructor(radius = 27) {
    super();
    const disc = (r, inner) => {
      const mesh = new THREE.Mesh(inner ? new THREE.RingGeometry(inner, r, 96) : new THREE.CircleGeometry(r, 96),
        new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false }));
      this.add(mesh);
      return mesh;
    };
    this.disc = disc(radius);
    this.rim = disc(radius, radius - 1.6);
    this.wave = disc(radius, radius - 1.8);
    this.wave.position.z = 0.1;
    this.visible = false;
  }

  at(t) {
    const land = 0.13;
    const hold = 0.1;
    this.visible = t > -land && t < 0.6;
    if (!this.visible) return;
    const near = Math.min(1, Math.max(0, 1 + t / land));
    const gone = Math.min(1, Math.max(0, (t - hold) / 0.16));
    const size = 1.9 - 0.9 * (1 - (1 - near) ** 3) - (t > 0 ? 0.12 * Math.min(1, t / 0.04) * (1 - gone) : 0);
    this.disc.scale.setScalar(size);
    this.rim.scale.setScalar(size);
    this.disc.material.opacity = 0.22 * near * near * (1 - gone);
    this.rim.material.opacity = 0.75 * near * near * (1 - gone);
    const spread = Math.min(1, Math.max(0, (t - 0.02) / 0.5));
    this.wave.scale.setScalar(1 + 1.9 * (1 - (1 - spread) ** 3));
    this.wave.material.opacity = t > 0.02 ? 0.55 * (1 - spread) ** 2 : 0;
  }
}

// ─── The room ───

/** A studio: panels of light in a room of one colour. */
export function studio(renderer, room, panels, size = 512) {
  const scene = new THREE.Scene();
  const walls = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: room, side: THREE.BackSide }));
  scene.add(walls);
  for (const { at, w, h, light, color = '#fff', soft = 0.25 } of panels) {
    // Softboxes fall off towards their edges, which is what makes their reflections look like glass and not like tape.
    const material = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color).multiplyScalar(light) }, soft: { value: soft } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform vec3 color; uniform float soft;
        void main() { vec2 d = min(vUv, 1.0 - vUv) * 2.0; float a = smoothstep(0.0, soft, d.x) * smoothstep(0.0, soft, d.y); gl_FragColor = vec4(color, a); }`,
      side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
    });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    panel.position.set(...at);
    panel.lookAt(0, 0, 0);
    scene.add(panel);
  }
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(scene, 0, 0.1, 100, { size });
  return texture;
}

/** The floor of a flat-coloured room: nothing but the shadows that fall on it. */
export function shadowFloor(color, opacity, size = 40) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ color, opacity }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

/** A polished black floor. Each render tips the mirror a little, so what stands further from it is softer in it. */
export class Gloss extends Reflector {
  constructor({ width, height }, { color = INK, strength = 0.4, blur = 0.02, size = 40, fade = 6 } = {}) {
    super(new THREE.PlaneGeometry(size, size), {
      textureWidth: width, textureHeight: height, clipBias: 0.0002, multisample: 0,
      shader: {
        name: 'Gloss',
        uniforms: {
          color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
          ground: { value: new THREE.Color(color) }, strength: { value: strength }, fade: { value: fade },
        },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vAt;
          void main() { vUv = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 ground; uniform float strength; uniform float fade; varying vec4 vUv; varying vec3 vAt;
          void main() {
            vec3 seen = max(texture2DProj(tDiffuse, vUv).rgb - ground, 0.0);
            float flat_ = 1.0 - abs(normalize(cameraPosition - vAt).y);
            float much = strength * (0.35 + 0.65 * pow(flat_, 3.0)) * exp(-length(vAt.xz) / fade);
            gl_FragColor = vec4(ground + min(seen, vec3(4.0)) * much, 1.0);
          }`,
      },
    });
    this.blur = blur;
    this.rotation.x = -Math.PI / 2;
    // The engine places its camera by matrix alone, and a copy of it would never move.
    const mirror = this.getReflectionCamera;
    this.getReflectionCamera = (camera) => Object.assign(mirror.call(this, camera), { matrixAutoUpdate: true, matrixWorldAutoUpdate: true });
  }

  roll(dice) {
    if (!dice) return;
    const r = this.blur * Math.sqrt(-2 * Math.log(1 - 0.98 * dice(2)));
    const a = dice(3) * Math.PI * 2;
    this.rotation.set(-Math.PI / 2 + r * Math.cos(a), r * Math.sin(a) * 0.5, 0);
    this.updateMatrixWorld();
  }
}

/** A key light big enough to give soft shadows: each render sees it from another place. */
export class Key extends THREE.DirectionalLight {
  constructor(at, intensity, reach, size = 2048, wide = 0.5) {
    super('#fff', intensity);
    this.at = new THREE.Vector3(...at);
    this.wide = wide;
    this.castShadow = true;
    this.shadow.mapSize.set(size, size);
    Object.assign(this.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.01, far: this.at.length() * 3 });
    this.shadow.camera.updateProjectionMatrix();
    this.shadow.bias = -0.0004;
    this.shadow.normalBias = reach * 0.002;
    this.shadow.radius = 2;
  }

  roll(dice) {
    this.position.copy(this.at).add(this.target.position);
    if (!dice) return;
    const r = this.wide * Math.sqrt(dice(2));
    const a = dice(3) * Math.PI * 2;
    this.position.x += r * Math.cos(a);
    this.position.z += r * Math.sin(a);
  }
}

