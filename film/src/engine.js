/**
 * Turns a scene into film. Every frame is the average of many renders, each a
 * slightly different moment, through a slightly different part of the lens, a
 * fraction of a pixel aside. Motion blur, depth of field, soft shadows and
 * smooth edges all come from that one average, as they do in a camera.
 */
import * as THREE from 'three';

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const pass = (fragmentShader, uniforms = {}, more = {}) => new THREE.ShaderMaterial({
  uniforms: Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])),
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vUv;\n${fragmentShader}`,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
  ...more,
});

const BLOOMS = 6;

/** Numbers that fill the unit cube evenly however many are taken (the R4 sequence). */
const PHI = 1.1673039782614187;
const evenly = (i, k) => (0.5 + i * PHI ** -(k + 1)) % 1;

/** What a shot may ask of the camera and of the grade. */
export const LOOK = {
  samples: 24,
  /** The share of a frame the shutter stays open. */
  shutter: 0.55,
  /** Radius of the lens in the scene's units; 0 is a pinhole. */
  aperture: 0,
  /** Distance to what is sharp. */
  focus: 1,
  bloom: 0.05,
  vignette: 0,
  exposure: 1,
  /** Slides the picture without turning the camera, in halves of it. */
  shift: [0, 0],
};

export class Engine {
  constructor(canvas, width, height) {
    this.width = width;
    this.height = height;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    this.renderer = renderer;
    const target = (w, h, type, more) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, ...more });
    this.moment = target(width, height, THREE.HalfFloatType, { depthBuffer: true });
    this.sum = target(width, height, THREE.FloatType);
    this.blooms = Array.from({ length: BLOOMS }, (_, i) => target(width >> (i + 1), height >> (i + 1), THREE.HalfFloatType));
    this.add = pass('uniform sampler2D map; uniform float share; void main() { gl_FragColor = vec4(min(texture2D(map, vUv).rgb, vec3(24.0)) * share, 1.0); }',
      { map: this.moment.texture, share: 1 },
      { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.down = pass(/* glsl */ `
      uniform sampler2D map; uniform vec2 texel; uniform float knee;
      void main() {
        vec3 c = texture2D(map, vUv).rgb * 4.0;
        for (int i = 0; i < 4; i++) c += texture2D(map, vUv + texel * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb * 3.0;
        c /= 16.0;
        if (knee > 0.0) { float peak = max(c.r, max(c.g, c.b)); c *= smoothstep(knee * 0.95, knee * 2.4, peak); }
        gl_FragColor = vec4(c, 1.0);
      }`, { map: null, texel: new THREE.Vector2(), knee: 0 });
    this.up = pass(/* glsl */ `
      uniform sampler2D map; uniform vec2 texel;
      void main() {
        vec3 c = vec3(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
          c += texture2D(map, vUv + texel * vec2(x, y)).rgb * float((2 - abs(x)) * (2 - abs(y)));
        gl_FragColor = vec4(c / 16.0, 1.0);
      }`, { map: null, texel: new THREE.Vector2() },
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.grade = pass(/* glsl */ `
      uniform sampler2D map; uniform sampler2D glow;
      uniform float bloom; uniform float vignette; uniform float exposure; uniform float aspect; uniform float seed;
      float noise(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // Only highlights are squeezed, so the accent stays exactly the page's accent.
      vec3 film(vec3 c) {
        float peak = max(c.r, max(c.g, c.b));
        if (peak > 0.86) {
          float squeezed = 1.0 - 0.0196 / (peak - 0.72);
          c = mix(c * squeezed / peak, vec3(squeezed), 1.0 - 1.0 / (0.12 * (peak - squeezed) + 1.0));
        }
        return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      }
      void main() {
        vec3 c = texture2D(map, vUv).rgb + texture2D(glow, vUv).rgb * bloom;
        vec2 q = (vUv - 0.5) * vec2(min(aspect, 1.0 + (aspect - 1.0) * 0.6), min(1.0 / aspect, 1.0 + (1.0 / aspect - 1.0) * 0.6));
        c *= exposure * (1.0 - vignette * smoothstep(0.18, 1.02, length(q)));
        // Two throws of the dice make a soft step, too fine to see and enough to keep dark gradients from banding.
        float grain = noise(gl_FragCoord.xy + seed * 61.7) + noise(gl_FragCoord.yx + seed * 23.1 + 91.0) - 1.0;
        gl_FragColor = vec4(film(c) + grain * 0.9 / 255.0, 1.0);
      }`, { map: this.sum.texture, glow: this.blooms[0].texture, bloom: 0, vignette: 0, exposure: 1, aspect: width / height, seed: 0 });
    this.bytes = new Uint8Array(width * height * 4);
    this.lens = new THREE.PerspectiveCamera();
  }

  draw(material, target, clear = true) {
    const { renderer } = this;
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.autoClear = clear;
    renderer.render(quad, flat);
    renderer.autoClear = true;
  }

  /**
   * Exposes one frame. `stage(time, dice)` sets the world as it is at `time`
   * seconds and returns { scene, camera, look }.
   */
  expose(frame, fps, last, stage, quality = 1) {
    const { renderer, lens } = this;
    renderer.setRenderTarget(this.sum);
    renderer.setClearColor(0, 0);
    renderer.clear();
    let look = { ...LOOK, ...stage(frame / fps, null).look };
    const samples = Math.max(1, Math.round(look.samples * quality));
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    for (let s = 0; s < samples; s++) {
      // The shutter opens on the frame, and never sees past the cut that ends the shot.
      const time = Math.min((frame + ((s + 0.5) / samples) * look.shutter) / fps, last);
      const dice = (k) => evenly(s, k);
      const { scene, camera, look: now } = stage(time, dice);
      look = { ...LOOK, ...now };
      camera.updateMatrixWorld();
      lens.copy(camera, false);
      lens.aspect = this.width / this.height;
      lens.matrixWorld.copy(camera.matrixWorld);
      lens.matrixAutoUpdate = false;
      lens.matrixWorldAutoUpdate = false;
      const half = Math.tan((lens.fov * Math.PI) / 360) * lens.near;
      let dx = ((dice(0) - 0.5) * 1.15 / this.width) * 2 - look.shift[0];
      let dy = ((dice(1) - 0.5) * 1.15 / this.height) * 2 - look.shift[1];
      if (look.aperture > 0) {
        lens.matrixWorld.extractBasis(right, up, ahead);
        const r = look.aperture * Math.sqrt(dice(2));
        const a = dice(3) * Math.PI * 2;
        const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
        lens.matrixWorld.elements[12] += right.x * x + up.x * y;
        lens.matrixWorld.elements[13] += right.y * x + up.y * y;
        lens.matrixWorld.elements[14] += right.z * x + up.z * y;
        // Everything at the focus stays where it was on the film.
        const near = lens.near / look.focus;
        dx -= (x * near) / (half * lens.aspect);
        dy -= (y * near) / half;
      }
      lens.matrixWorldInverse.copy(lens.matrixWorld).invert();
      lens.projectionMatrix.makePerspective(
        half * lens.aspect * (dx - 1), half * lens.aspect * (dx + 1), half * (dy + 1), half * (dy - 1), lens.near, lens.far, lens.coordinateSystem);
      lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
      renderer.setRenderTarget(this.moment);
      renderer.setClearColor(0, 1);
      renderer.clear();
      renderer.render(scene, lens);
      this.add.uniforms.share.value = 1 / samples;
      this.draw(this.add, this.sum, false);
    }
    this.finish(look, frame);
  }

  finish(look, seed) {
    const { blooms, down, up, grade } = this;
    let from = this.sum;
    blooms.forEach((to, i) => {
      down.uniforms.map.value = from.texture;
      down.uniforms.texel.value.set(1 / from.width, 1 / from.height);
      down.uniforms.knee.value = i ? 0 : 1;
      this.draw(down, to);
      from = to;
    });
    for (let i = BLOOMS - 1; i > 0; i--) {
      up.uniforms.map.value = blooms[i].texture;
      up.uniforms.texel.value.set(1 / blooms[i].width, 1 / blooms[i].height);
      this.draw(up, blooms[i - 1], false);
    }
    grade.uniforms.bloom.value = look.bloom;
    grade.uniforms.vignette.value = look.vignette;
    grade.uniforms.exposure.value = look.exposure;
    grade.uniforms.seed.value = seed % 97;
    this.draw(grade, null);
  }

  /** The finished frame, bottom row first. */
  pixels() {
    const gl = this.renderer.getContext();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, this.width, this.height, gl.RGBA, gl.UNSIGNED_BYTE, this.bytes);
    return this.bytes;
  }
}
