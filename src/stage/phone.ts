import { Smooth, compile, uniforms, upload, type Part } from './gl';
import { phoneMesh } from './phoneMesh';
import type { Stance } from './phoneRoom';
import { phoneFragment, phoneVertex } from './phoneShaders';

export interface PhoneLook {
  /** The color the phone stands on, which its metal mirrors. */
  ground: string;
  accent: string;
}

const linear = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((shift) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
};

/** The rotation in rotateX(rx) rotateY(ry) rotateZ(rz), column by column. */
function rotation({ rx, ry, rz }: Stance) {
  const [a, b, c] = [rx, ry, rz].map((angle) => (angle * Math.PI) / 180);
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  return new Float32Array([
    cb * cc, sa * sb * cc + ca * sc, -ca * sb * cc + sa * sc,
    -cb * sc, -sa * sb * sc + ca * cc, ca * sb * sc + sa * cc,
    sb, -sa * cb, ca * cb,
  ]);
}

/**
 * Draws every phone on the page, one at a time, and hands each picture to the
 * canvas that asked for it. One graphics context does for all of them.
 */
export class PhoneStudio {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly at: ReturnType<typeof uniforms>;
  private readonly body: Part;
  private readonly smooth: Smooth;
  lost = false;

  static async create() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
    if (!gl) throw new Error('WebGL2 is not available');
    const { phone } = await compile(gl, { phone: [phoneVertex, phoneFragment] });
    if (gl.isContextLost()) throw new Error('The graphics card went away');
    return new PhoneStudio(gl, phone);
  }

  private constructor(gl: WebGL2RenderingContext, program: WebGLProgram) {
    this.gl = gl;
    this.program = program;
    this.at = uniforms(gl);
    this.body = upload(gl, phoneMesh());
    this.smooth = new Smooth(gl);
    gl.canvas.addEventListener('webglcontextlost', () => (this.lost = true));
  }

  /** `u` is one of the replica's pixels in the canvas's own. Says whether there is a picture. */
  draw(onto: CanvasRenderingContext2D, u: number, stance: Stance, look: PhoneLook) {
    const { gl, program, at } = this;
    if (this.lost || gl.isContextLost()) return false;
    const { width, height } = onto.canvas;
    const room = gl.canvas;
    if (room.width < width || room.height < height) {
      room.width = Math.max(room.width, width);
      room.height = Math.max(room.height, height);
    }
    this.smooth.begin();
    gl.viewport(0, room.height - height, width, height);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(program);
    gl.uniformMatrix3fv(at(program, 'uTurn'), false, rotation(stance));
    gl.uniform1f(at(program, 'uAway'), stance.z);
    gl.uniform2f(at(program, 'uRoom'), width / 2 / u, height / 2 / u);
    gl.uniform3fv(at(program, 'uGround'), linear(look.ground));
    gl.uniform3fv(at(program, 'uAccent'), linear(look.accent));
    gl.bindVertexArray(this.body.vao);
    gl.drawElements(gl.TRIANGLES, this.body.count, gl.UNSIGNED_SHORT, 0);
    this.smooth.end();
    onto.clearRect(0, 0, width, height);
    onto.drawImage(room, 0, 0, width, height, 0, 0, width, height);
    return true;
  }
}
