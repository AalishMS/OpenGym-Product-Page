/** Words as outlines, at any load: 0 is an empty bar's hairline, 1 is the heaviest and widest Archivo goes. */
import * as THREE from 'three';

let sheet;
export const loadLettering = async () => {
  sheet = await (await fetch('/work/type.json')).json();
};

const between = (steps, load, read) => {
  const at = Math.min(1, Math.max(0, load)) * (sheet.steps - 1);
  const i = Math.min(sheet.steps - 2, Math.floor(at));
  return read(steps[i], steps[i + 1], at - i);
};
const mix = (a, b, t) => a + (b - a) * t;

/** One glyph as shapes, in ems, with its left edge at 0. */
function shapesOf(name, load) {
  const path = new THREE.ShapePath();
  between(sheet.glyphs[name], load, (a, b, t) => a.forEach((contour, c) => {
    contour.forEach((op, k) => {
      const to = b[c][k];
      const v = op.map((value, n) => (n ? mix(value, to[n], t) / 1000 : value));
      if (v[0] === 'M') path.moveTo(v[1], v[2]);
      else if (v[0] === 'L') path.lineTo(v[1], v[2]);
      else path.quadraticCurveTo(v[1], v[2], v[3], v[4]);
    });
  }));
  // TrueType draws outsides clockwise and holes the other way; overlapping strokes are separate outsides.
  const outsides = [];
  const holes = [];
  for (const sub of path.subPaths) (THREE.ShapeUtils.isClockWise(sub.getPoints(4)) ? outsides : holes).push(sub);
  const inside = (hole, shape) => {
    const p = hole.getPoints(2)[0];
    const ring = shape.getPoints(6);
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = [ring[i], ring[j]];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
    }
    return odd;
  };
  return outsides.map((sub) => {
    const shape = new THREE.Shape();
    shape.curves = sub.curves;
    shape.holes = holes.filter((hole) => inside(hole, sub));
    return shape;
  });
}

const cache = new Map();
/** Loads are rounded to steps too fine to see, so a held word is cut once. */
const STEP = 200;

export function glyphGeometry(name, load, depth = 0) {
  const step = Math.round(Math.min(1, Math.max(0, load)) * STEP);
  const key = `${name}|${step}|${depth}`;
  let geometry = cache.get(key);
  if (!geometry) {
    const shapes = shapesOf(name, step / STEP);
    geometry = depth
      ? new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: depth * 0.35, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 3, curveSegments: 10 })
      : new THREE.ShapeGeometry(shapes, 12);
    cache.set(key, geometry);
  }
  return geometry;
}

/** The capitals' height, in ems: what a word is centred by. */
export const CAP = 0.686;

/**
 * A line of type standing in the scene. Its size is the height of an em, its
 * origin the left, middle or right of its baseline.
 */
export class Line extends THREE.Group {
  constructor(text, { size = 1, align = 'left', color = 0x0d0d0d, load = 1, tracking = -0.02, depth = 0, material, manrope = false } = {}) {
    super();
    const key = manrope ? `manrope:${text}` : text;
    this.line = sheet.lines[key];
    if (!this.line) throw new Error(`"${text}" is not in words.json`);
    this.align = align;
    this.tracking = manrope ? -0.03 : tracking;
    this.depth = depth;
    this.material = material ?? new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    this.letters = this.line.glyphs.filter((name) => !name.endsWith('space')).map(() => {
      const mesh = new THREE.Mesh(undefined, this.material);
      mesh.frustumCulled = false;
      this.add(mesh);
      return mesh;
    });
    this.scale.setScalar(size);
    this.load(load);
  }

  /** The width of the line, in ems, at the load it carries. */
  load(load) {
    const { line, tracking } = this;
    const count = line.glyphs.length;
    this.width = between(line.width, load, (a, b, t) => mix(a, b, t)) / 1000 + tracking * (count - 1);
    const start = { left: 0, middle: -this.width / 2, right: -this.width }[this.align];
    let k = 0;
    line.glyphs.forEach((name, i) => {
      if (name.endsWith('space')) return;
      const letter = this.letters[k++];
      letter.geometry = glyphGeometry(name, load, this.depth);
      letter.home = start + between(line.x, load, (a, b, t) => mix(a[i], b[i], t)) / 1000 + tracking * i;
      letter.position.x = letter.home;
    });
    return this;
  }
}
