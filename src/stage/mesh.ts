/** Turned parts: every piece of a barbell is a profile spun around its axis. */

export interface Mesh {
  /** x along the bar, y and z across it, then the normal, then material and occlusion. */
  vertices: Float32Array;
  indices: Uint16Array;
}

const COAT = 0;
const STEEL = 1;
const KNURL = 2;
const CAP = 3;

interface ProfilePoint {
  x: number;
  r: number;
  /** Radius that rounds this corner, so its edge catches the light. */
  round?: number;
  /** Material of the surface that starts here. */
  material?: number;
  /** 1 is open, 0 is a corner no light reaches. */
  open?: number;
}

const FLOATS = 8;

/** Rounds each marked corner into a short arc. */
function roundCorners(points: readonly ProfilePoint[]): ProfilePoint[] {
  const out: ProfilePoint[] = [];
  points.forEach((point, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    if (!point.round || !before || !after) {
      out.push(point);
      return;
    }
    const a = { x: before.x - point.x, r: before.r - point.r };
    const b = { x: after.x - point.x, r: after.r - point.r };
    const la = Math.hypot(a.x, a.r);
    const lb = Math.hypot(b.x, b.r);
    const cut = Math.min(point.round, la * 0.5, lb * 0.5);
    const from = { x: point.x + (a.x / la) * cut, r: point.r + (a.r / la) * cut };
    const to = { x: point.x + (b.x / lb) * cut, r: point.r + (b.r / lb) * cut };
    const steps = 4;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      out.push({
        x: u * u * from.x + 2 * u * t * point.x + t * t * to.x,
        r: u * u * from.r + 2 * u * t * point.r + t * t * to.r,
        // The arc still belongs to the surface before the corner until its midpoint.
        material: t < 0.5 ? undefined : point.material,
        open: point.open,
      });
    }
  });
  return out;
}

/**
 * Spins a profile into a mesh. Normals are shared across gentle bends and
 * split at hard corners. Profiles run so that the outside is up when x grows.
 */
function lathe(profile: readonly ProfilePoint[], segments = 96): Mesh {
  const points = roundCorners(profile);
  const vertices: number[] = [];
  const indices: number[] = [];
  let material = points[0].material ?? COAT;

  const normals = points.slice(0, -1).map((p, i) => {
    const q = points[i + 1];
    const length = Math.hypot(q.x - p.x, q.r - p.r) || 1;
    return { x: -(q.r - p.r) / length, r: (q.x - p.x) / length };
  });

  for (let i = 0; i < points.length - 1; i++) {
    material = points[i].material ?? material;
    const own = normals[i];
    const smooth = (other?: { x: number; r: number }) => {
      if (!other || other.x * own.x + other.r * own.r < 0.8) return own;
      const x = other.x + own.x;
      const r = other.r + own.r;
      const length = Math.hypot(x, r);
      return { x: x / length, r: r / length };
    };
    const ends = [
      { point: points[i], normal: smooth(normals[i - 1]) },
      { point: points[i + 1], normal: smooth(normals[i + 1]) },
    ];
    const base = vertices.length / FLOATS;
    for (const { point, normal } of ends) {
      for (let s = 0; s <= segments; s++) {
        const angle = (s / segments) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        vertices.push(
          point.x, point.r * cos, point.r * sin,
          normal.x, normal.r * cos, normal.r * sin,
          material, point.open ?? 1,
        );
      }
    }
    for (let s = 0; s < segments; s++) {
      const a = base + s;
      const b = base + segments + 1 + s;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

/** A disc-shaped plate: steel hub, recessed web, raised rim. Centred on x = 0. */
export function plateMesh(radius: number, width: number, big: boolean): Mesh {
  const half = width / 2;
  const hole = 0.0262;
  const hub = big ? 0.062 : Math.min(0.046, radius * 0.5);
  const rim = big ? radius * 0.86 : radius * 0.84;
  const deep = big ? 0.0095 : 0.004;
  const edge = big ? 0.007 : 0.0045;
  // The -x face from the hole out, around the rim, and back in along the +x face.
  return lathe([
    { x: -half + 0.001, r: hole, material: STEEL, open: 0.5 },
    { x: -half + 0.001, r: hub, round: 0.0015, material: COAT },
    { x: -half + deep, r: hub + deep * 0.5, round: 0.003, open: 0.55 },
    { x: -half + deep, r: rim - deep * 1.3, round: 0.006, open: 0.6 },
    { x: -half, r: rim, round: 0.004 },
    { x: -half, r: radius, round: edge },
    { x: half, r: radius, round: edge },
    { x: half, r: rim, round: 0.004 },
    { x: half - deep, r: rim - deep * 1.3, round: 0.006, open: 0.6 },
    { x: half - deep, r: hub + deep * 0.5, round: 0.003, open: 0.55 },
    { x: half - 0.001, r: hub, round: 0.0015, material: STEEL },
    { x: half - 0.001, r: hole, open: 0.5 },
  ], big ? 96 : 60);
}

export const SHAFT_HALF = 0.655;
const SHOULDER_WIDTH = 0.03;
export const SLEEVE_END = 1.1;
const SLEEVE_RADIUS = 0.025;
/** Where the first plate sits against the shoulder. */
export const SEAT = SHAFT_HALF + SHOULDER_WIDTH;

/** The bar between the sleeves: smooth in the middle and by the shoulders, knurled where hands go. */
export function shaftMesh(): Mesh {
  const r = 0.014;
  const points: ProfilePoint[] = [];
  // Many short rings, so the shaft bends smoothly.
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const x = -SHAFT_HALF + (2 * SHAFT_HALF * i) / steps;
    const a = Math.abs(x);
    const knurled = (a > 0.2 && a < 0.42) || (a > 0.435 && a < 0.6) || a < 0.06;
    points.push({ x, r, material: knurled ? KNURL : STEEL });
  }
  return lathe(points, 24);
}

/** One sleeve with its shoulder. Origin at the bar's centre, on the +x side. Finely cut: the hero ends up inside it. */
export function sleeveMesh(): Mesh {
  return lathe([
    { x: SHAFT_HALF, r: 0.014, material: STEEL, open: 0.6 },
    { x: SHAFT_HALF, r: 0.037, round: 0.003 },
    { x: SEAT, r: 0.037, round: 0.004 },
    { x: SEAT, r: SLEEVE_RADIUS, open: 0.45 },
    { x: SEAT + 0.05, r: SLEEVE_RADIUS },
    { x: SLEEVE_END, r: SLEEVE_RADIUS, round: 0.0022 },
    { x: SLEEVE_END, r: 0.0205 },
  ], 128);
}

export const CAP_RADIUS = 0.0213;

/** The flat end of the sleeve, a touch inside its rim. */
export function capMesh(): Mesh {
  return lathe([
    { x: SLEEVE_END - 0.0004, r: CAP_RADIUS, material: CAP },
    { x: SLEEVE_END - 0.0004, r: 0 },
  ], 128);
}
