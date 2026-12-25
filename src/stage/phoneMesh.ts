import type { Mesh } from './mesh';

/**
 * The phone's body, in the replica's own pixels, of which the screen is 432
 * wide. Like CSS it has x to the right, y down and z towards the viewer, with
 * the front of the glass at z = 0 and the middle of the phone at the origin.
 */

export const GLASS = 0;
export const METAL = 1;
export const BEVEL = 2;
export const BACK = 3;
export const VISOR = 4;
export const LENS = 5;
export const FLASH = 6;

/** Half the glass front, which is also the box the page lays the phone out in. */
const FRONT = { x: 227, y: 491, round: 56 };
/** How far the metal stands out around the glass. */
const RIM = 4.5;
export const DEPTH = 54;
const FRAME = { x: FRONT.x + RIM, y: FRONT.y + RIM, round: FRONT.round + RIM };

/** The camera bar across the back, seen from the back. */
export const CAMERA = { x: 0, y: -376, halfX: 196, halfY: 47, tall: 11 };
export const LENSES = [{ x: -143, y: -376 }, { x: -52, y: -376 }] as const;
export const LENS_RADIUS = 36;
export const FLASH_AT = { x: 143, y: -376, radius: 13 };

/** Middle, half its length, on the right-hand side. */
export const BUTTONS = [{ y: -205, half: 34 }, { y: -58, half: 66 }] as const;
/** The flat band is not quite flat, so light rolls across it. */
const CROWN = 0.24;
const BUTTON = { half: 8, tall: 3.4 };

type Point = readonly [x: number, y: number, z: number];

interface Ring {
  /** Drawn in from the outline by this much, at this depth. */
  inset: number;
  z: number;
  /** The surface that starts here. */
  material?: number;
  /** 1 is open, 0 is a corner no light reaches. */
  open?: number;
  /** Leans the surface here towards the front (above 0) or the back, in radians, as if it were gently crowned. */
  lean?: number;
}

const FLOATS = 8;

class Builder {
  private readonly vertices: number[] = [];
  private readonly indices: number[] = [];

  /**
   * Stacks rounded rectangles into a body, front to back, and closes the first
   * and last of them if asked. `place` stands the finished shape somewhere.
   */
  loft(outline: { x: number; y: number; round: number }, rings: readonly Ring[], {
    steps = 14, front, back, place = (p) => p,
  }: { steps?: number; front?: number; back?: number; place?: (p: Point) => Point } = {}) {
    const around: { cx: number; cy: number; nx: number; ny: number }[] = [];
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
    corners.forEach(([sx, sy], corner) => {
      for (let s = 0; s <= steps; s++) {
        const angle = (corner + s / steps) * (Math.PI / 2);
        around.push({
          cx: sx * (outline.x - outline.round), cy: sy * (outline.y - outline.round),
          nx: Math.cos(angle), ny: Math.sin(angle),
        });
      }
    });
    const count = around.length;
    const origin = place([0, 0, 0]);
    const add = (p: Point, n: Point, material: number, open: number) => {
      const at = place(p);
      const towards = place(n);
      this.vertices.push(...at, towards[0] - origin[0], towards[1] - origin[1], towards[2] - origin[2], material, open);
      return this.vertices.length / FLOATS - 1;
    };
    const ring = (inset: number, z: number, nr: number, nz: number, material: number, open: number) => {
      const start = this.vertices.length / FLOATS;
      const round = outline.round - inset;
      for (const { cx, cy, nx, ny } of around) add([cx + nx * round, cy + ny * round, z], [nx * nr, ny * nr, nz], material, open);
      return start;
    };

    const normals = rings.slice(0, -1).map((a, i) => {
      const b = rings[i + 1];
      const [out, deep] = [a.inset - b.inset, b.z - a.z];
      const length = Math.hypot(out, deep) || 1;
      return { r: -deep / length, z: out / length };
    });
    let material = rings[0].material ?? METAL;
    for (let i = 0; i < rings.length - 1; i++) {
      material = rings[i].material ?? material;
      const own = normals[i];
      const smooth = (other?: { r: number; z: number }) => {
        if (!other || other.r * own.r + other.z * own.z < 0.86) return own;
        const [r, z] = [own.r + other.r, own.z + other.z];
        const length = Math.hypot(r, z);
        return { r: r / length, z: z / length };
      };
      const crowned = ({ lean }: Ring, normal: { r: number; z: number }) =>
        (lean === undefined ? normal : { r: Math.cos(lean), z: Math.sin(lean) });
      const from = crowned(rings[i], smooth(normals[i - 1]));
      const to = crowned(rings[i + 1], smooth(normals[i + 1]));
      const a = ring(rings[i].inset, rings[i].z, from.r, from.z, material, rings[i].open ?? 1);
      const b = ring(rings[i + 1].inset, rings[i + 1].z, to.r, to.z, material, rings[i + 1].open ?? 1);
      for (let s = 0; s < count; s++) {
        const next = (s + 1) % count;
        this.indices.push(a + s, a + next, b + s, b + s, a + next, b + next);
      }
    }
    const close = ({ inset, z }: Ring, nz: number, surface: number) => {
      const middle = add([0, 0, z], [0, 0, nz], surface, 1);
      const start = ring(inset, z, 0, nz, surface, 1);
      for (let s = 0; s < count; s++) this.indices.push(middle, start + s, start + ((s + 1) % count));
    };
    if (front !== undefined) close(rings[0], 1, front);
    if (back !== undefined) close(rings[rings.length - 1], -1, back);
  }

  mesh(): Mesh {
    return { vertices: new Float32Array(this.vertices), indices: new Uint16Array(this.indices) };
  }
}

export function phoneMesh(): Mesh {
  const body = new Builder();

  // The glass, its edge ground down to the metal. Laid out from the frame's outline, like everything else.
  body.loft(FRAME, [
    { inset: RIM + 3.2, z: 0, material: GLASS },
    { inset: RIM + 1.4, z: -0.35 },
    { inset: RIM + 0.4, z: -1.1 },
    { inset: RIM + 0.1, z: -2.2 },
  ], { front: GLASS });

  // The frame: a lip, a polished bevel, a flat satin band, and the same again behind.
  const end = -DEPTH;
  body.loft(FRAME, [
    { inset: RIM + 0.2, z: -2.4, material: BEVEL, open: 0.25 },
    { inset: RIM - 0.4, z: -0.9 },
    { inset: RIM - 1.3, z: -0.8 },
    { inset: 0.75, z: -3.5 },
    { inset: 0.2, z: -4.7 },
    { inset: 0, z: -6.4, material: METAL, lean: CROWN },
    { inset: 0, z: end / 2, lean: 0 },
    { inset: 0, z: end + 6.4, material: BEVEL, lean: -CROWN },
    { inset: 0.2, z: end + 4.7 },
    { inset: 0.75, z: end + 3.5 },
    { inset: RIM - 1.3, z: end + 0.8 },
    { inset: RIM - 0.2, z: end + 0.9 },
    { inset: RIM + 0.2, z: end + 2, open: 0.3 },
  ]);

  // The back, a sheet of etched glass that rounds off towards the frame.
  body.loft(FRAME, [
    { inset: RIM, z: end + 2, material: BACK, open: 0.6 },
    { inset: RIM + 0.6, z: end + 0.6 },
    { inset: RIM + 2.4, z: end - 0.4 },
    { inset: RIM + 6, z: end - 0.9 },
  ], { back: BACK });

  // What stands on the back is modelled facing the viewer, then turned round.
  const behind = (x: number, y: number): ((p: Point) => Point) => ([px, py, pz]) => [-(px + x), py + y, end - 0.8 - pz];
  body.loft({ x: CAMERA.halfX, y: CAMERA.halfY, round: CAMERA.halfY }, [
    { inset: 4.6, z: CAMERA.tall - 0.6, material: VISOR },
    { inset: 3.6, z: CAMERA.tall - 1.2, material: BEVEL },
    { inset: 3, z: CAMERA.tall },
    { inset: 1.2, z: CAMERA.tall - 0.5 },
    { inset: 0.2, z: CAMERA.tall - 2.6, material: METAL },
    { inset: 0, z: 2, open: 0.7 },
    { inset: -0.4, z: 0, open: 0.3 },
  ], { steps: 20, front: VISOR, place: behind(CAMERA.x, CAMERA.y) });
  for (const { x, y } of LENSES) {
    const place = behind(x, y);
    body.loft({ x: LENS_RADIUS, y: LENS_RADIUS, round: LENS_RADIUS }, [
      { inset: 5.4, z: CAMERA.tall + 1.2, material: LENS },
      { inset: 4.6, z: CAMERA.tall + 1.4, material: BEVEL },
      { inset: 3.4, z: CAMERA.tall + 3.4 },
      { inset: 1.2, z: CAMERA.tall + 3 },
      { inset: 0, z: CAMERA.tall + 1.2, material: METAL },
      { inset: 0, z: CAMERA.tall - 1, open: 0.4 },
    ], { steps: 16, front: LENS, place });
  }
  body.loft({ x: FLASH_AT.radius, y: FLASH_AT.radius, round: FLASH_AT.radius }, [
    { inset: 1.4, z: CAMERA.tall - 0.1, material: FLASH },
    { inset: 0, z: CAMERA.tall - 0.8, material: BEVEL },
  ], { steps: 8, front: FLASH, place: behind(FLASH_AT.x, FLASH_AT.y) });

  for (const { y, half } of BUTTONS) {
    body.loft({ x: BUTTON.half, y: half, round: BUTTON.half - 0.5 }, [
      { inset: 1.8, z: BUTTON.tall, material: METAL },
      { inset: 0.6, z: BUTTON.tall - 0.4, material: BEVEL },
      { inset: 0, z: BUTTON.tall - 1.4 },
      { inset: 0, z: -1, open: 0.3 },
    ], { steps: 6, front: METAL, place: ([px, py, pz]) => [FRAME.x + pz, py + y, -DEPTH / 2 - px] });
  }
  return body.mesh();
}
