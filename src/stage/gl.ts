import type { Mesh } from './mesh';

/** What the bar and the phone share: compiling shaders without a freeze, and putting a mesh on the graphics card. */

export interface Part {
  vao: WebGLVertexArrayObject;
  count: number;
}

const nextFrame = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => resolve());
  // A tab in the background gets no frames.
  window.setTimeout(resolve, 200);
});

/**
 * Compiles every program at once and waits for the driver off the main thread
 * where the browser can say when it is done. Asking for a program sooner
 * freezes the page until its shaders are ready.
 */
export async function compile<Name extends string>(
  gl: WebGL2RenderingContext, sources: Record<Name, readonly [vertex: string, fragment: string]>,
): Promise<Record<Name, WebGLProgram>> {
  // Asked for before anything is linked: only then does the browser keep track without blocking.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const names = Object.keys(sources) as Name[];
  const programs = {} as Record<Name, WebGLProgram>;
  for (const name of names) {
    const program = gl.createProgram()!;
    sources[name].forEach((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    programs[name] = program;
  }
  if (parallel) {
    const done = () => names.every((name) => gl.getProgramParameter(programs[name], parallel.COMPLETION_STATUS_KHR));
    do await nextFrame(); while (!gl.isContextLost() && !done());
  }
  for (const name of names) {
    if (gl.getProgramParameter(programs[name], gl.LINK_STATUS)) continue;
    const logs = gl.getAttachedShaders(programs[name])?.map((shader) => gl.getShaderInfoLog(shader)).join('\n');
    throw new Error(`The ${name} shaders did not compile: ${gl.getProgramInfoLog(programs[name])}\n${logs}`);
  }
  return programs;
}

/** Positions, normals and two numbers for the surface, eight floats to a corner. */
export function upload(gl: WebGL2RenderingContext, mesh: Mesh): Part {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([index, size, offset]) => {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 32, offset);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: mesh.indices.length };
}

/** Looks each uniform up once. */
export function uniforms(gl: WebGL2RenderingContext) {
  const known = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  return (program: WebGLProgram, name: string) => {
    let places = known.get(program);
    if (!places) known.set(program, (places = new Map()));
    let place = places.get(name);
    if (place === undefined) places.set(name, (place = gl.getUniformLocation(program, name)));
    return place;
  };
}

/**
 * A picture with smoothed edges, drawn in a buffer of its own and then copied to
 * the canvas. The browser would smooth the canvas itself if asked, but where two
 * pages or two renderers share the graphics card, parts of its picture now and
 * then went missing.
 */
export class Smooth {
  private readonly gl: WebGL2RenderingContext;
  private readonly buffer: WebGLFramebuffer;
  private readonly layers: WebGLRenderbuffer[] = [];
  private width = 0;
  private height = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.buffer = gl.createFramebuffer()!;
  }

  /** Clears the picture, which is as large as the canvas, and sends what is drawn next to it. */
  begin() {
    const { gl, layers } = this;
    const { width, height } = gl.canvas;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    if (width !== this.width || height !== this.height) {
      Object.assign(this, { width, height });
      const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
      [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]].forEach(([place, format], i) => {
        gl.deleteRenderbuffer(layers[i] ?? null);
        layers[i] = gl.createRenderbuffer()!;
        gl.bindRenderbuffer(gl.RENDERBUFFER, layers[i]);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, layers[i]);
      });
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  /** Puts the finished picture on the canvas. */
  end() {
    const { gl, width, height } = this;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  }
}
