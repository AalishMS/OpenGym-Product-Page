import { BAR_KG, PLATES, PLATE_COAT, PLATE_SIZE, formatKg, platesPerSide, type Plate } from './plates';
import { CAP_RADIUS, SEAT, SHAFT_HALF, SLEEVE_END, capMesh, plateMesh, shaftMesh, sleeveMesh, type Mesh } from './mesh';
import { Smooth, compile, uniforms, upload, type Part } from './gl';
import {
  MAX_SHADOWS, chalkFragment, chalkVertex, floorFragment, floorVertex, partFragment, partVertex,
} from './shaders';

type Side = 1 | -1;
type Rgb = readonly [number, number, number];

export interface Camera {
  /** Degrees around the bar: 0 faces it, 90 looks down the sleeve. */
  yaw: number;
  /** Degrees above the bar. */
  pitch: number;
  /** Metres from the target. */
  distance: number;
  /** The point looked at: along the bar, and above it. */
  x: number;
  y: number;
  /** Vertical field of view in degrees. */
  fov: number;
  /** Where that point lands on the canvas, from -1 to 1. */
  left: number;
  up: number;
}

export interface StagePalette {
  accent: string;
  ink: string;
  paper: string;
}

export interface Impact {
  plate: Plate;
  side: Side;
  /** 0 to 1, from the lightest change plate to a 25. */
  force: number;
}

interface PlateOnBar {
  plate: Plate;
  side: Side;
  seat: number;
  x: number;
  v: number;
  y: number;
  vy: number;
  spin: number;
  spinV: number;
  wait: number;
  leaving: boolean;
  alpha: number;
}

const linear = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((shift) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DEG = Math.PI / 180;
/** Half the straight stretch between the hands; outside it the shaft bows. The shaders bend it by the same numbers. */
const GRIP = 0.2;

const STAMP = 512;
const STAMP_COLUMNS = 4;
const STAMP_ROWS = 2;
const GRAINS = 260;
/** The heaviest of the page's own typeface, which the plates are lettered in. */
export const LETTERS = '900 60px Archivo';
/** How far the bar bows at the shoulder per kilogram, drawn a little livelier than steel. */
const SAG_PER_KG = 0.000095;
/** From the floor to lockout, in metres. */
const LIFT = 0.62;
/** The plates' share of that bow: they hang past the shoulder. */
const HANG = 1.42;
/** Seconds a dropped bar takes to reach its place, however far above it the picture ends. */
const DROP = 0.4;
/** The fastest it lands, in metres per second, which is how hard it rings. */
const LANDING = 4;

interface Options {
  onImpact?: (impact: Impact) => void;
  onDraw?: (stage: Barbell) => void;
}
type Programs = Record<'part' | 'floor' | 'chalk', WebGLProgram>;

/** Worked out for the first bar and kept for the next one. */
let shapes: { plates: Mesh[]; shaft: Mesh; sleeve: Mesh; cap: Mesh } | undefined;
let lettering: { sheet: HTMLCanvasElement; final: boolean } | undefined;

/**
 * A barbell on a photographer's sweep. Plates slide on with real weight, the
 * shaft bows and rings under them, and nothing is drawn while nothing moves.
 */
export class Barbell {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly onImpact?: (impact: Impact) => void;
  private readonly onDraw?: (stage: Barbell) => void;
  private readonly programs: Programs;
  private readonly at: ReturnType<typeof uniforms>;
  private readonly smooth: Smooth;
  private readonly plates = new Map<Plate, Part>();
  private readonly shaft: Part;
  private readonly sleeve: Part;
  private readonly end: Part;
  private readonly floor: WebGLVertexArrayObject;
  private readonly chalkArray: WebGLVertexArrayObject;
  private readonly chalkBuffer: WebGLBuffer;
  private readonly stamps: WebGLTexture;
  private lettered = false;

  private readonly view = new Float32Array(16);
  private readonly eye = new Float32Array(3);
  private readonly casts = new Float32Array(MAX_SHADOWS * 4);
  private readonly grains = new Float32Array(GRAINS * 5);
  private readonly grainMotion = new Float32Array(GRAINS * 4);
  private nextGrain = 0;
  private grainsAlive = 0;

  private accent: Rgb = [0.05, 0.48, 0.48];
  private ink: Rgb = [0.004, 0.004, 0.004];
  private paper: Rgb = [0.89, 0.89, 0.88];

  private bar: PlateOnBar[] = [];
  private kg = BAR_KG;
  private sag = 0;
  private sagV = 0;
  private height = 0;
  private heightV = 0;
  private falling = false;
  private tilt = 0;
  private tiltV = 0;
  private lift: number | null = null;

  readonly camera: Camera = { yaw: 38, pitch: 9, distance: 3.6, x: 0.1, y: 0, fov: 26, left: 0, up: 0 };
  private readonly target: Camera = { ...this.camera };
  private readonly moving: Camera = { yaw: 0, pitch: 0, distance: 0, x: 0, y: 0, fov: 0, left: 0, up: 0 };
  /** How quickly the camera closes on its target, per second. It never swings past it. */
  private pace = 9;
  /** How far the bar's end has opened onto what lies behind it. */
  private open = 0;
  private floorY = -0.42;
  private strength = 0.62;

  private raf = 0;
  private restless = false;
  private last = 0;
  private visible = true;
  private still = false;
  private quality = 1;
  private slowFrames = 0;
  private crawls = 0;
  private readonly born = performance.now();
  private lost = false;

  /**
   * Sets the bar up on a canvas, or fails where it cannot be drawn. `onDraw`
   * hears of every frame, once it is on the canvas.
   */
  static async create(canvas: HTMLCanvasElement, options: Options = {}) {
    const gl = canvas.getContext('webgl2', {
      alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available');
    const programs = await compile(gl, {
      part: [partVertex, partFragment],
      floor: [floorVertex, floorFragment],
      chalk: [chalkVertex, chalkFragment],
    });
    if (gl.isContextLost()) throw new Error('The graphics card went away');
    return new Barbell(canvas, gl, programs, options);
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, programs: Programs, options: Options) {
    this.canvas = canvas;
    this.gl = gl;
    this.programs = programs;
    this.at = uniforms(gl);
    this.smooth = new Smooth(gl);
    this.onImpact = options.onImpact;
    this.onDraw = options.onDraw;
    shapes ??= {
      plates: PLATES.map((plate) => plateMesh(PLATE_SIZE[plate].radius, PLATE_SIZE[plate].width, plate >= 10)),
      shaft: shaftMesh(),
      sleeve: sleeveMesh(),
      cap: capMesh(),
    };
    PLATES.forEach((plate, i) => this.plates.set(plate, upload(gl, shapes!.plates[i])));
    this.shaft = upload(gl, shapes.shaft);
    this.sleeve = upload(gl, shapes.sleeve);
    this.end = upload(gl, shapes.cap);

    this.floor = gl.createVertexArray()!;
    gl.bindVertexArray(this.floor);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.chalkArray = gl.createVertexArray()!;
    this.chalkBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.chalkArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.chalkBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.grains.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    gl.bindVertexArray(null);

    this.stamps = gl.createTexture()!;
    this.stampPlates();

    canvas.addEventListener('webglcontextlost', this.onLost);
    this.sag = this.restingSag();
    this.resize();
  }

  // ─── What the page asks for ───

  setPalette({ accent, ink, paper }: StagePalette) {
    this.accent = linear(accent);
    this.ink = linear(ink);
    this.paper = linear(paper);
    this.wake();
  }

  /** Puts a weight on the bar. Plates already on it stay where they are. */
  load(kg: number, { instant = false } = {}) {
    if (kg === this.kg && this.bar.length) return;
    this.kg = kg;
    const wanted = platesPerSide(kg);
    for (const side of [1, -1] as const) {
      const on = this.bar.filter((p) => p.side === side && !p.leaving);
      let same = 0;
      while (same < on.length && same < wanted.length && on[same].plate === wanted[same]) same++;
      const off = on.slice(same).reverse();
      off.forEach((p, i) => {
        p.leaving = true;
        p.wait = i * 0.05;
        p.v = 0;
      });
      let seat = SEAT;
      wanted.forEach((plate, i) => {
        const { width } = PLATE_SIZE[plate];
        const centre = seat + width / 2 + 0.0006;
        seat += width + 0.0012;
        if (i < same) return;
        this.bar.push({
          plate, side, seat: centre,
          x: centre + (instant ? 0 : 0.62), v: instant ? 0 : -1.6, y: 0, vy: 0,
          spin: Math.random() * Math.PI * 2, spinV: 0,
          wait: instant ? 0 : (off.length ? 0.14 : 0) + (i - same) * 0.085 + (side < 0 ? 0.02 : 0),
          leaving: false, alpha: instant ? 1 : 0,
        });
      });
    }
    if (instant) {
      this.bar = this.bar.filter((p) => !p.leaving);
      this.sag = this.restingSag();
      this.sagV = 0;
    }
    this.wake();
  }

  /** Moves the camera. Values left out keep their place. */
  look(camera: Partial<Camera>, { cut = false, pace }: { cut?: boolean; pace?: number } = {}) {
    Object.assign(this.target, camera);
    if (pace) this.pace = pace;
    if (cut || this.still) this.cut();
    this.wake();
  }

  private cut() {
    Object.assign(this.camera, this.target);
    for (const key of Object.keys(this.moving) as (keyof Camera)[]) this.moving[key] = 0;
  }

  /** Steps the camera back, so that it closes in on its target from there. */
  arrive(from: number) {
    this.camera.distance = this.target.distance * from;
    this.pace = 4.4;
    this.wake();
  }

  /** Drops the bar into place from just above the picture. */
  dropIn() {
    this.aim();
    const { view } = this;
    const edge = 1 - this.camera.up;
    const above = (x: number) =>
      (edge * (view[3] * x + view[15]) - view[1] * x - view[13]) / (view[5] - edge * view[7]);
    this.height = Math.max(above(SLEEVE_END), above(-SLEEVE_END)) + 0.05;
    // It comes into view already falling, so it lands on the same beat from any height.
    this.heightV = Math.min(0, 4.9 * DROP - this.height / DROP);
    this.falling = true;
    this.wake();
  }

  /** Stands the bar on the floor (0) or pulls it up to lockout (1). Null hangs it in the air. */
  setLift(value: number | null) {
    if (value === this.lift) return;
    this.lift = value;
    this.wake();
  }

  /** Sets the plates turning, as if brushed by a hand. */
  spin(speed: number) {
    for (const p of this.bar) p.spinV += speed * (0.8 + Math.random() * 0.4);
    this.wake();
  }

  /** A cloud of chalk at a point along the bar. */
  chalk(x: number, y: number, amount: number, speed = 1) {
    if (this.still) return;
    for (let i = 0; i < amount; i++) {
      const g = this.nextGrain;
      this.nextGrain = (g + 1) % GRAINS;
      const angle = Math.random() * Math.PI * 2;
      const push = (0.12 + Math.random() ** 2 * 0.8) * speed;
      this.grains.set([
        x + (Math.random() - 0.5) * 0.05, y + (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.1,
        0.012 + Math.random() ** 3 * 0.15, 0,
      ], g * 5);
      this.grainMotion.set([
        Math.cos(angle) * push * 0.7, Math.random() * push * 0.8 + 0.05, Math.sin(angle) * push, 1,
      ], g * 4);
    }
    this.wake();
  }

  setFloor(y: number, strength = this.strength) {
    this.floorY = y;
    this.strength = strength;
    this.wake();
  }

  /** With motion reduced, every change lands at once and nothing swings. */
  setStill(still: boolean) {
    this.still = still;
    if (still) {
      this.bar = this.bar.filter((p) => !p.leaving);
      for (const p of this.bar) Object.assign(p, { x: p.seat, v: 0, wait: 0, alpha: 1, spinV: 0 });
      this.cut();
      this.height = this.heightV = this.tilt = this.tiltV = this.sagV = 0;
      this.falling = false;
      this.sag = this.restingSag();
    }
    this.wake();
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible) this.wake();
    else {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  /** Redraws the lettering, for when the page's typeface arrives after the bar does. */
  restamp() {
    if (this.lettered) return;
    this.stampPlates();
    this.wake();
  }

  resize() {
    const { clientWidth, clientHeight } = this.canvas;
    if (!clientWidth || !clientHeight) return;
    const wanted = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    // Above about three megapixels the extra sharpness costs more than it shows.
    const ratio = Math.min(wanted, Math.sqrt(3.2e6 / (clientWidth * clientHeight)));
    this.canvas.width = Math.round(clientWidth * ratio);
    this.canvas.height = Math.round(clientHeight * ratio);
    this.draw();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.lost = true;
  }

  // ─── Motion ───

  private readonly onLost = () => this.giveUp();

  private wake() {
    if (!this.visible || this.lost) return;
    this.restless = true;
    if (this.raf) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number) => {
    if (this.lost) return;
    // A plate that lands wakes the bar from inside a frame. That must ask for the
    // next one, not start a second loop beside this one, so raf stays set until the end.
    this.restless = false;
    const elapsed = this.last ? (now - this.last) / 1000 : 1 / 60;
    this.watchSpeed(elapsed);
    this.last = now;
    // Time is kept even when frames are not: a slow device sees fewer of them, not slow motion.
    const moving = this.step(Math.min(elapsed, 0.1));
    this.draw();
    this.raf = (moving || this.restless) && this.visible && !this.lost ? requestAnimationFrame(this.frame) : 0;
  };

  /**
   * A device that cannot keep up draws fewer pixels rather than fewer frames.
   * One that still crawls at half size is better served by a still picture,
   * but only if that is clear at the start: later on it would pull the scene
   * away from under someone.
   */
  private watchSpeed(elapsed: number) {
    this.slowFrames = elapsed > 0.024
      ? this.slowFrames + Math.min(4, elapsed / 0.024)
      : Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames <= 20) return;
    this.slowFrames = 0;
    if (this.quality > 0.5) {
      this.quality *= 0.78;
      this.resize();
    } else if (elapsed > 0.12 && performance.now() - this.born < 6000 && ++this.crawls > 3) this.giveUp();
  }

  private giveUp() {
    this.lost = true;
    cancelAnimationFrame(this.raf);
    this.canvas.dispatchEvent(new CustomEvent('stagelost'));
  }

  private restingSag() {
    return Math.max(0, this.kg - BAR_KG * 0.5) * SAG_PER_KG;
  }

  private step(dt: number) {
    let moving = false;
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) moving = this.stepBar(h) || moving;

    // A critically damped spring, solved exactly, so a slow frame lands where many quick ones would.
    const fade = Math.exp(-this.pace * dt);
    for (const key of Object.keys(this.target) as (keyof Camera)[]) {
      const zoom = key === 'distance';
      // Zooming is judged by proportion: a millimetre matters inside the cap and nowhere else.
      const gap = zoom ? Math.log(this.camera.distance / this.target.distance) : this.camera[key] - this.target[key];
      const push = (this.moving[key] + this.pace * gap) * dt;
      this.moving[key] = (this.moving[key] - this.pace * push) * fade;
      const left = (gap + push) * fade;
      if (Math.abs(left) < 0.00035 && Math.abs(this.moving[key]) < 0.004) {
        this.camera[key] = this.target[key];
        this.moving[key] = 0;
      } else {
        this.camera[key] = zoom ? this.target.distance * Math.exp(left) : this.target[key] + left;
        moving = true;
      }
    }
    return this.stepChalk(dt) || moving;
  }

  private stepBar(h: number) {
    let moving = false;
    if (this.still) {
      this.settleStill();
      return false;
    }
    for (const p of this.bar) {
      if (p.wait > 0) {
        p.wait -= h;
        moving = true;
        continue;
      }
      if (p.spinV) {
        p.spin += p.spinV * h;
        p.spinV *= Math.exp(-0.9 * h);
        if (Math.abs(p.spinV) < 0.02) p.spinV = 0;
        moving = true;
      }
      if (p.leaving) {
        moving = true;
        p.v += 26 * h;
        p.x += p.v * h;
        const free = p.x - PLATE_SIZE[p.plate].width / 2 > SLEEVE_END;
        if (free) {
          p.vy -= 9.8 * h;
          p.y += p.vy * h;
          p.alpha -= 5.5 * h;
        }
        continue;
      }
      if (p.x !== p.seat || p.v) {
        moving = true;
        p.alpha = Math.min(1, p.alpha + 9 * h);
        p.v -= 30 * h;
        p.x += p.v * h;
        if (p.x <= p.seat) {
          p.x = p.seat;
          const speed = -p.v;
          if (speed > 0.9) this.strike(p, speed);
          p.v = speed > 0.9 ? speed * 0.16 : 0;
        }
      }
    }
    if (this.bar.some((p) => p.leaving && p.alpha <= 0)) this.bar = this.bar.filter((p) => !p.leaving || p.alpha > 0);

    if (this.falling) {
      this.heightV -= 9.8 * h;
      this.height += this.heightV * h;
      moving = true;
      if (this.height <= 0) {
        const speed = Math.min(LANDING, -this.heightV);
        this.sagV += speed * 0.16;
        this.height = 0;
        this.heightV = speed * 0.22;
        if (Math.abs(this.heightV) < 0.25) {
          this.heightV = 0;
          this.falling = false;
        }
      }
    }

    // The shaft is a spring: the more it holds, the slower and deeper it rings.
    const rest = this.lift === null ? this.restingSag() : this.liftedSag();
    const pitch = (2 * Math.PI * 6.4) / Math.sqrt(1 + this.kg / 45);
    this.sagV += (-(pitch * pitch) * (this.sag - rest) - 2 * 0.13 * pitch * this.sagV) * h;
    this.sag += this.sagV * h;
    this.tiltV += (-900 * this.tilt - 9 * this.tiltV) * h;
    this.tilt += this.tiltV * h;
    if (Math.abs(this.sagV) > 0.0006 || Math.abs(this.sag - rest) > 0.00004) moving = true;
    if (Math.abs(this.tiltV) > 0.002 || Math.abs(this.tilt) > 0.00005) moving = true;
    return moving;
  }

  private settleStill() {
    this.bar = this.bar.filter((p) => !p.leaving);
    for (const p of this.bar) Object.assign(p, { x: p.seat, v: 0, wait: 0, alpha: 1 });
    this.sag = this.lift === null ? this.restingSag() : this.liftedSag();
  }

  private strike(p: PlateOnBar, speed: number) {
    const force = Math.sqrt(p.plate / 25);
    this.sagV += force * speed * 0.03;
    this.tiltV += p.side * force * (p.side > 0 ? 0.05 : 0.03);
    p.spinV += (Math.random() - 0.5) * 1.4;
    this.chalk(p.side * (p.seat + 0.02), PLATE_SIZE[p.plate].radius * 0.55, Math.round(4 + force * 9), 0.8);
    this.onImpact?.({ plate: p.plate, side: p.side, force });
  }

  private biggest() {
    return this.bar.reduce((r, p) => Math.max(r, p.leaving ? 0 : PLATE_SIZE[p.plate].radius), 0.03);
  }

  /** How far below the shaft's middle the bar's end hangs once it is at rest. */
  capHeight() {
    return this.endOf(this.restingSag()).y;
  }

  /** The middle of the bar's end, drooping along the line the shaft leaves the shoulder on. */
  private endOf(sag: number) {
    const slope = -2 / (SHAFT_HALF - GRIP);
    const lean = Math.atan(sag * slope);
    const out = SLEEVE_END - SHAFT_HALF;
    return { x: SHAFT_HALF + out * Math.cos(lean), y: -sag + out * Math.sin(lean) };
  }

  /** How far the bar droops beneath a plate at `x`: the shader's own curve. */
  private flexAt(x: number) {
    return -this.sag * (1 + (2 * Math.max(0, x - SHAFT_HALF)) / (SHAFT_HALF - GRIP));
  }

  /** Where the cap was just drawn, in shares of the canvas's height: its middle from the top left, and its radius. */
  cap() {
    const { view, camera } = this;
    const { x, y } = this.endOf(this.sag);
    const at = (row: number) => view[row] * x + view[4 + row] * (y + this.height) + view[12 + row];
    const depth = at(3);
    const aspect = this.canvas.width / this.canvas.height;
    const radius = depth > 0 ? CAP_RADIUS / Math.tan((camera.fov * DEG) / 2) / depth / 2 : 0;
    return {
      x: ((at(0) / depth + camera.left + 1) / 2) * aspect,
      y: (1 - at(1) / depth - camera.up) / 2,
      radius,
      /** How far its mark has made way for what lies behind it, from 0 to 1. */
      open: Math.min(1, Math.max(0, (radius - 0.16) / 0.2)),
    };
  }

  /** Where the lifted bar was just drawn and where it locks out, in shares of the canvas's height from the top. */
  hang() {
    const floor = this.floorY + this.biggest();
    return { shaft: this.onCanvas(floor + this.pulled()), lockout: this.onCanvas(floor + LIFT) };
  }

  private pulled() {
    return (this.lift ?? 0) * LIFT;
  }

  /** How far down the canvas a height on the bar's own plane lands. */
  private onCanvas(y: number) {
    const { view } = this;
    return (1 - (view[5] * y + view[13]) / (view[7] * y + view[15]) - this.camera.up) / 2;
  }

  /** The middle of the bar comes up first; the plates stay down until the slack is out of it. */
  private liftedSag() {
    return Math.min(this.pulled() / HANG, this.restingSag() * 1.25);
  }

  private stepChalk(dt: number) {
    this.grainsAlive = 0;
    for (let g = 0; g < GRAINS; g++) {
      const life = this.grainMotion[g * 4 + 3];
      if (life <= 0) continue;
      this.grainsAlive++;
      const drag = Math.exp(-3.2 * dt);
      this.grainMotion[g * 4] *= drag;
      this.grainMotion[g * 4 + 1] = this.grainMotion[g * 4 + 1] * drag - 0.16 * dt;
      this.grainMotion[g * 4 + 2] *= drag;
      for (let k = 0; k < 3; k++) this.grains[g * 5 + k] += this.grainMotion[g * 4 + k] * dt;
      const big = this.grains[g * 5 + 3] > 0.05;
      if (big) this.grains[g * 5 + 3] += 0.09 * dt;
      const left = life - dt * (big ? 0.75 : 0.95);
      this.grainMotion[g * 4 + 3] = left;
      this.grains[g * 5 + 4] = left > 0 ? Math.min(1, (1 - left) * 12) * left ** 1.5 * (big ? 0.16 : 0.75) : 0;
    }
    return this.grainsAlive > 0;
  }

  // ─── Drawing ───

  private draw() {
    const { gl, canvas } = this;
    if (this.lost || !canvas.width) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.smooth.begin();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.aim();
    this.open = this.cap().open;
    const barY = this.lift === null ? this.height : this.floorY + this.biggest() + this.pulled();
    this.drawFloor(barY);
    this.drawParts(barY);
    if (this.grainsAlive) this.drawChalk();
    this.smooth.end();
    this.onDraw?.(this);
  }

  private aim() {
    const c = this.camera;
    const yaw = c.yaw * DEG;
    const pitch = c.pitch * DEG;
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    this.eye[0] = c.x + back[0] * c.distance;
    this.eye[1] = c.y + back[1] * c.distance;
    this.eye[2] = back[2] * c.distance;
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const up = [
      back[1] * right[2] - back[2] * right[1],
      back[2] * right[0] - back[0] * right[2],
      back[0] * right[1] - back[1] * right[0],
    ];
    const f = 1 / Math.tan((c.fov * DEG) / 2);
    const aspect = this.canvas.width / this.canvas.height;
    const near = Math.min(0.05, c.distance * 0.2);
    const far = 12;
    const z = (far + near) / (near - far);
    const w = (2 * far * near) / (near - far);
    const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const rows = [right, up, back];
    const shift = [-dot(right, this.eye), -dot(up, this.eye), -dot(back, this.eye)];
    for (let col = 0; col < 3; col++) {
      this.view[col * 4] = (rows[0][col] * f) / aspect;
      this.view[col * 4 + 1] = rows[1][col] * f;
      this.view[col * 4 + 2] = rows[2][col] * z;
      this.view[col * 4 + 3] = -rows[2][col];
    }
    this.view[12] = (shift[0] * f) / aspect;
    this.view[13] = shift[1] * f;
    this.view[14] = shift[2] * z + w;
    this.view[15] = -shift[2];
  }

  private use(program: WebGLProgram) {
    const { gl } = this;
    gl.useProgram(program);
    gl.uniformMatrix4fv(this.at(program, 'uView'), false, this.view);
    gl.uniform2f(this.at(program, 'uShift'), this.camera.left, this.camera.up);
  }

  private drawFloor(barY: number) {
    const { gl } = this;
    const program = this.programs.floor;
    this.use(program);
    const drop = this.sag;
    let count = 0;
    const cast = (x: number, half: number, depth: number, up: number) => {
      if (count < MAX_SHADOWS) this.casts.set([x, half, depth, up], count++ * 4);
    };
    cast(0, 0.64, 0.014, barY - this.floorY);
    for (const side of [1, -1]) cast(side * 0.88, 0.22, 0.025, barY - this.floorY - 0.02);
    for (const p of this.bar) {
      if (p.alpha < 0.3) continue;
      const { radius, width } = PLATE_SIZE[p.plate];
      cast(p.side * p.x, width / 2, radius, barY + p.y - drop * HANG - radius - this.floorY);
    }
    gl.uniform4fv(this.at(program, 'uCast'), this.casts);
    gl.uniform1i(this.at(program, 'uCasts'), count);
    gl.uniform3fv(this.at(program, 'uShade'), mix(this.accent, this.ink, 0.86).map((c) => c ** (1 / 2.2)));
    gl.uniform1f(this.at(program, 'uStrength'), this.strength * (1 - this.open));
    gl.uniform1f(this.at(program, 'uFloor'), this.floorY);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.floor);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private drawParts(barY: number) {
    const { gl } = this;
    const program = this.programs.part;
    this.use(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.uniform1f(this.at(program, 'uSag'), this.sag);
    gl.uniform3f(this.at(program, 'uBar'), barY, this.tilt, 0);
    gl.uniform3fv(this.at(program, 'uEye'), this.eye);
    gl.uniform3fv(this.at(program, 'uAccent'), this.accent as unknown as Float32List);
    gl.uniform3fv(this.at(program, 'uPaper'), this.paper as unknown as Float32List);
    gl.uniform3fv(this.at(program, 'uInk'), this.ink as unknown as Float32List);
    gl.uniform1f(this.at(program, 'uDive'), this.open);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.stamps);
    gl.uniform1i(this.at(program, 'uStamps'), 0);

    const place = this.at(program, 'uPlace');
    const turn = this.at(program, 'uTurn');
    const rigid = this.at(program, 'uRigid');
    const radius = this.at(program, 'uRadius');
    const alpha = this.at(program, 'uAlpha');
    const stackEnd = this.at(program, 'uStackEnd');

    gl.uniform1f(radius, 0);
    gl.uniform1f(alpha, 1);
    gl.uniform3f(place, 0, 0, 0);
    gl.uniform2f(turn, 1, 0);
    gl.uniform1f(rigid, 0);
    gl.uniform1f(stackEnd, 0);
    this.face(1);
    this.drawPart(this.shaft);

    gl.uniform1f(rigid, 2);
    for (const side of [1, -1] as const) {
      const end = this.bar.reduce(
        (x, p) => (p.side === side && p.x === p.seat ? Math.max(x, p.x + PLATE_SIZE[p.plate].width / 2) : x), 0);
      gl.uniform2f(turn, side, 0);
      gl.uniform1f(stackEnd, end);
      this.face(side);
      this.drawPart(this.sleeve);
      this.drawPart(this.end);
    }

    gl.uniform1f(rigid, 1);
    const solid = this.bar.filter((p) => p.alpha > 0);
    // Nearest first, so what they hide is never shaded. Plates fading in or out
    // go last, so what is behind them is already drawn.
    const near = (p: PlateOnBar) => Math.abs(this.eye[0] - p.side * p.x);
    solid.sort((a, b) => Number(a.alpha < 1) - Number(b.alpha < 1) || near(a) - near(b));
    for (const p of solid) this.drawPlate(p, solid, barY);
    gl.disable(gl.CULL_FACE);
  }

  /** The left side is the right side mirrored, which turns its triangles over. */
  private face(side: Side) {
    this.gl.frontFace(side > 0 ? this.gl.CCW : this.gl.CW);
  }

  private drawPlate(p: PlateOnBar, all: readonly PlateOnBar[], barY: number) {
    const { gl } = this;
    const program = this.programs.part;
    const { radius, width } = PLATE_SIZE[p.plate];
    const [coat, print] = PLATE_COAT[p.plate];
    const index = PLATES.indexOf(p.plate);
    // The shoulder counts as something the first plate stands against.
    const first = p.x - width / 2 < SEAT + 0.01;
    let [outer, outerWidth, inner, innerWidth] = [0, 0, first ? 0.037 : 0, first ? SEAT - SHAFT_HALF : 0];
    for (const other of all) {
      if (other === p || other.side !== p.side) continue;
      const gap = other.x - p.x;
      const reach = (width + PLATE_SIZE[other.plate].width) / 2 + 0.012;
      if (Math.abs(gap) > reach) continue;
      const next = PLATE_SIZE[other.plate];
      if (gap > 0) [outer, outerWidth] = [next.radius, next.width];
      else [inner, innerWidth] = [next.radius, next.width];
    }
    const paint = (name: 'ink' | 'accent' | 'paper'): Rgb =>
      name === 'ink' ? mix(this.ink, this.accent, 0.02) : name === 'accent' ? this.accent : this.paper;
    gl.uniform3f(this.at(program, 'uPlace'), p.side * p.x, p.y, 0);
    gl.uniform2f(this.at(program, 'uTurn'), p.side, p.spin);
    gl.uniform1f(this.at(program, 'uRadius'), radius);
    gl.uniform4f(this.at(program, 'uTouching'), outer, inner, outerWidth, innerWidth);
    gl.uniform1f(this.at(program, 'uReach'), Math.max(0, SLEEVE_END - p.x - width / 2));
    gl.uniform2f(this.at(program, 'uHub'), barY + p.y + this.flexAt(p.x), 0);
    gl.uniform1f(this.at(program, 'uAlpha'), Math.min(1, p.alpha));
    gl.uniform4f(this.at(program, 'uCell'),
      index % STAMP_COLUMNS, Math.floor(index / STAMP_COLUMNS), 1 / STAMP_COLUMNS, 1 / STAMP_ROWS);
    gl.uniform3fv(this.at(program, 'uCoat'), paint(coat) as unknown as Float32List);
    gl.uniform3fv(this.at(program, 'uPrint'), paint(print) as unknown as Float32List);
    this.face(p.side);
    this.drawPart(this.plates.get(p.plate)!);
  }

  private drawChalk() {
    const { gl } = this;
    const program = this.programs.chalk;
    this.use(program);
    gl.uniform1f(this.at(program, 'uScale'), this.canvas.height / Math.tan((this.camera.fov * DEG) / 2));
    gl.uniform3f(this.at(program, 'uChalk'), 1, 1, 1);
    gl.bindVertexArray(this.chalkArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.chalkBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.grains);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, GRAINS);
    gl.depthMask(true);
  }

  private drawPart(part: Part) {
    this.gl.bindVertexArray(part.vao);
    this.gl.drawElements(this.gl.TRIANGLES, part.count, this.gl.UNSIGNED_SHORT, 0);
  }

  // ─── Setup ───

  private stampPlates() {
    const { gl } = this;
    // Lettering drawn in a stand-in typeface is only good until the page's own arrives.
    if (!lettering?.final) lettering = { sheet: letterPlates(), final: document.fonts.check(LETTERS) };
    this.lettered = lettering.final;
    gl.bindTexture(gl.TEXTURE_2D, this.stamps);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, lettering.sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
}

/** Letters each plate: its weight left and right, the name above and below. */
function letterPlates() {
  const sheet = document.createElement('canvas');
  sheet.width = STAMP * STAMP_COLUMNS;
  sheet.height = STAMP * STAMP_ROWS;
  const ink = sheet.getContext('2d')!;
  ink.fillStyle = '#000';
  ink.fillRect(0, 0, sheet.width, sheet.height);
  ink.fillStyle = '#fff';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';

  PLATES.forEach((plate, i) => {
    const big = plate >= 10;
    const R = STAMP / 2;
    ink.save();
    ink.translate((i % STAMP_COLUMNS) * STAMP + R, Math.floor(i / STAMP_COLUMNS) * STAMP + R);
    const { radius } = PLATE_SIZE[plate];
    const hub = big ? 0.062 / radius : Math.min(0.046, radius * 0.5) / radius;
    const ring = R * (hub + (big ? 0.86 : 0.84)) * 0.5;
    const band = R * ((big ? 0.86 : 0.84) - hub);
    const along = (text: string, size: number, middle: number, weight: number) => {
      ink.font = `${weight} ${size}px Archivo, Manrope, sans-serif`;
      const widths = [...text].map((letter) => ink.measureText(letter).width + size * 0.03);
      let angle = middle - widths.reduce((a, b) => a + b, 0) / ring / 2;
      [...text].forEach((letter, k) => {
        angle += widths[k] / ring / 2;
        ink.save();
        ink.rotate(angle);
        ink.translate(0, -ring);
        ink.fillText(letter, 0, size * 0.04);
        ink.restore();
        angle += widths[k] / ring / 2;
      });
    };
    const kilograms = formatKg(plate);
    if (big) {
      along('OpenGym', band * 0.3, 0, 800);
      along('OpenGym', band * 0.3, Math.PI, 800);
      along(kilograms, band * 0.66, Math.PI / 2, 900);
      along(kilograms, band * 0.66, -Math.PI / 2, 900);
    } else {
      along(kilograms, band * 0.72, 0, 900);
      along(kilograms, band * 0.72, Math.PI, 900);
    }
    ink.restore();
  });
  return sheet;
}
