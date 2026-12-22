/**
 * The barbell's shaders. The set is a seamless sweep in the page's accent, lit
 * by one overhead softbox, a strip behind and a black flag at the horizon (the
 * dark band that makes steel read as steel). All of it is a formula, so there
 * are no textures or environment maps to download.
 */

/** How the bar hangs: straight between the hands, bowed out to the shoulder, then along its tangent. */
const FLEX = /* glsl */ `
uniform float uSag;
const float GRIP = 0.2;
const float SHOULDER = 0.655;
vec2 flex(float x) {
  float a = abs(x);
  float t = clamp((a - GRIP) / (SHOULDER - GRIP), 0.0, 1.0);
  float slope = -2.0 * t / (SHOULDER - GRIP);
  float drop = -t * t + slope * max(0.0, a - SHOULDER);
  return uSag * vec2(drop, sign(x) * slope);
}
`;

export const partVertex = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aSurface;
uniform mat4 uView;
uniform vec2 uShift;
uniform vec3 uPlace;   // x along the bar, extra height, extra depth
uniform vec2 uTurn;    // mirror (-1 on the left), spin about the bar
uniform float uRigid;  // 1 for a plate or sleeve, 0 for the shaft, which bends along its length
uniform vec3 uBar;     // height, tilt, depth of the whole bar
out vec3 vPosition;
out vec3 vNormal;
out vec3 vLocal;
out vec3 vFace;
out vec2 vSurface;
${FLEX}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec3 p = aPosition * vec3(uTurn.x, 1.0, 1.0);
  vec3 n = aNormal * vec3(uTurn.x, 1.0, 1.0);
  vLocal = p;
  vFace = n;
  vSurface = aSurface;
  mat2 spin = turn(uTurn.y);
  p.yz = spin * p.yz;
  n.yz = spin * n.yz;

  float at = uPlace.x + (1.0 - uRigid) * p.x;
  vec2 bend = flex(uRigid > 1.5 ? uTurn.x * SHOULDER : at);
  if (uRigid > 1.5) {
    // A sleeve is modelled in place, so it pivots about the shoulder.
    p.x -= uTurn.x * SHOULDER;
    at = uTurn.x * SHOULDER;
  } else if (uRigid < 0.5) {
    p.x = 0.0;
  }
  mat2 lean = turn(atan(bend.y));
  p.xy = lean * p.xy;
  n.xy = lean * n.xy;
  p += vec3(at, bend.x + uPlace.y, uPlace.z);

  mat2 tilt = turn(uBar.y);
  p.xy = tilt * p.xy;
  n.xy = tilt * n.xy;
  p += vec3(0.0, uBar.x, uBar.z);

  vPosition = p;
  vNormal = n;
  gl_Position = uView * vec4(p, 1.0);
  gl_Position.xy += uShift * gl_Position.w;
}`;

export const partFragment = /* glsl */ `#version 300 es
precision highp float;
in vec3 vPosition;
in vec3 vNormal;
in vec3 vLocal;
in vec3 vFace;
in vec2 vSurface;
uniform vec3 uEye;
uniform vec3 uAccent;
uniform vec3 uCoat;
uniform vec3 uPrint;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform sampler2D uStamps;
uniform vec4 uCell;       // column and row of this plate's stamp, and 1 / columns, 1 / rows
uniform float uRadius;
uniform vec2 uTouching;   // radius of the plate against the outer face, and against the inner face
uniform float uStackEnd;  // where the plates stop along the sleeve
uniform float uAlpha;
uniform float uDive;      // 1 when the camera is inside the end cap
out vec4 outColor;

float panel(vec3 d, vec3 facing, vec3 across, vec2 size, float blur) {
  float z = dot(d, facing);
  if (z <= 0.0) return 0.0;
  vec2 p = abs(vec2(dot(d, across), dot(d, cross(facing, across))) / z) - size;
  vec2 s = 1.0 - smoothstep(-blur, blur, p);
  return s.x * s.y;
}

const vec3 KEY = vec3(0.1110, 0.9254, 0.3624);
const vec3 BACK = vec3(-0.3007, 0.3866, -0.8720);

/** Light arriving from one direction, softened by how rough the surface is. */
vec3 studio(vec3 d, float rough) {
  float blur = 0.03 + rough * 0.8;
  // Metal shows its surroundings with a little of their colour washed out.
  vec3 set = mix(uAccent, vec3(dot(uAccent, vec3(0.2126, 0.7152, 0.0722))), 0.35);
  vec3 c = set * mix(0.16, 1.25, smoothstep(-0.6 - rough * 0.4, 0.75 + rough * 0.4, d.y));
  float flag = exp(-pow((d.y + 0.06) / (0.15 + rough * 0.35), 2.0));
  c *= 1.0 - 0.94 * flag * (1.0 - rough * 0.6);
  c += 4.2 * panel(d, KEY, vec3(0.9929, -0.1191, 0.0), vec2(1.6, 0.34), blur);
  c += 2.4 * panel(d, BACK, vec3(0.9454, 0.0, -0.3260), vec2(1.9, 0.12), blur);
  c += 0.6 * panel(d, vec3(0.5883, 0.1961, 0.7845), vec3(0.8, 0.0, -0.6), vec2(0.45, 0.75), blur + 0.12);
  return c;
}

/** Light spread over a matte surface. */
vec3 wash(vec3 n) {
  float up = n.y * 0.5 + 0.5;
  vec3 c = uAccent * mix(0.26, 0.36, up) + vec3(0.16) * up;
  c += vec3(1.12) * max(dot(n, KEY) * 0.84 + 0.16, 0.0);
  c += vec3(0.34) * max(dot(n, BACK), 0.0);
  c += vec3(0.62) * max(dot(n, vec3(0.5883, 0.1961, 0.7845)), 0.0);
  return c;
}

/** Tilts a normal by how much the surface rises towards the next pixel across and up. */
vec3 bump(vec3 n, vec2 rise) {
  vec3 px = dFdx(vPosition), py = dFdy(vPosition);
  vec3 r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  return normalize(abs(det) * n - sign(det) * (rise.x * r1 + rise.y * r2));
}

float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

float chevron(vec2 p) {
  p.y = abs(p.y);
  vec2 a = vec2(0.30, 0.0), b = vec2(-0.26, 0.52);
  vec2 ab = b - a, ap = p - a;
  return length(ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0)) - 0.13;
}

vec3 srgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 encode(vec3 c) {
  // Only highlights are compressed, so the accent stays exactly the page's accent.
  float peak = max(c.r, max(c.g, c.b));
  if (peak > 0.8) {
    float squeezed = 1.0 - 0.04 / (peak - 0.6);
    c = mix(c * squeezed / peak, vec3(squeezed), 1.0 - 1.0 / (0.15 * (peak - squeezed) + 1.0));
  }
  return srgb(c);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uEye - vPosition);
  float material = vSurface.x;
  float open = vSurface.y;
  vec3 color;

  if (material > 2.5) {
    // The end cap is flat paper: the same colour as the page it opens onto.
    vec2 q = vec2(-sign(vFace.x) * vLocal.z, vLocal.y) / 0.0213;
    float d = chevron(q * 1.25);
    float line = 1.0 - smoothstep(-fwidth(d), fwidth(d), d);
    color = mix(uPaper, uInk, line * (1.0 - uDive));
    float edge = length(q);
    color *= mix(1.0 - 0.28 * smoothstep(0.8, 1.0, edge), 1.0, smoothstep(0.0, 0.25, uDive));
    outColor = vec4(srgb(color), 1.0) * uAlpha;
    return;
  }

  float along = abs(vPosition.x);
  if (material > 0.5) {
    float rough = 0.2;
    float knurl = 0.0;
    if (material > 1.5) {
      float around = atan(vLocal.z, vLocal.y) * 0.014;
      vec2 g = vec2(vLocal.x + around, vLocal.x - around) * 2300.0;
      float seen = 1.0 - smoothstep(0.7, 2.2, max(fwidth(g.x), fwidth(g.y)));
      knurl = sin(g.x) * sin(g.y) * seen;
      n = bump(n, vec2(dFdx(knurl), dFdy(knurl)) * 0.00022);
      rough = 0.42;
    } else if (vLocal.x * vLocal.x > 0.43 && uRadius == 0.0) {
      // Sleeves are turned: faint rings across the steel.
      rough = 0.26;
    }
    vec3 r = reflect(-v, n);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    vec3 steel = vec3(0.60, 0.605, 0.62);
    vec3 fresnel = steel + (1.0 - steel) * pow(1.0 - facing, 5.0);
    color = studio(r, rough) * fresnel;
    color += wash(n) * 0.055;
    color *= mix(0.4, 1.0, open);
    // Shade gathers where the sleeve meets the plates.
    if (uRadius == 0.0) color *= mix(0.3, 1.0, smoothstep(-0.002, 0.07, along - uStackEnd) + step(along, 0.62));
    color *= 1.0 + 0.25 * knurl;
  } else {
    vec2 q = vec2(-sign(vFace.x) * vLocal.z, vLocal.y) / uRadius;
    float far = length(q) * uRadius;
    float face = smoothstep(0.9, 0.98, abs(vFace.x));
    vec2 at = (uCell.xy + vec2(0.5 + q.x * 0.5, 0.5 - q.y * 0.5)) * uCell.zw;
    float stamp = texture(uStamps, at).r * face;
    vec2 rise = vec2(texture(uStamps, at + dFdx(at)).r, texture(uStamps, at + dFdy(at)).r) * face - stamp;
    n = bump(n, rise * 0.0009);
    float touching = vFace.x * sign(vPosition.x) > 0.0 ? uTouching.x : uTouching.y;
    float shade = mix(1.0, 1.0 - 0.72 * exp(-max(far - touching, 0.0) / 0.02), face * step(0.001, touching));
    open = mix(0.45, 1.0, open) * shade;

    vec3 paint = mix(uCoat, uPrint, stamp * 0.92);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = 0.04 + 0.4 * pow(1.0 - facing, 5.0);
    color = paint * wash(n) * open;
    color += studio(reflect(-v, n), 0.34) * fresnel * open;
  }
  // Half a level of noise, so slow gradients do not band.
  outColor = vec4(encode(color) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0) * uAlpha;
}`;

export const floorVertex = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPosition;
uniform mat4 uView;
uniform vec2 uShift;
uniform float uFloor;
out vec2 vGround;
void main() {
  // Only as much floor as a shadow can reach.
  vGround = aPosition * vec2(1.85, 1.1);
  gl_Position = uView * vec4(vGround.x, uFloor, vGround.y, 1.0);
  gl_Position.xy += uShift * gl_Position.w;
}`;

export const MAX_SHADOWS = 20;

export const floorFragment = /* glsl */ `#version 300 es
precision highp float;
in vec2 vGround;
uniform vec4 uCast[${MAX_SHADOWS}];  // centre along the bar, half width, half depth, height off the floor
uniform int uCasts;
uniform vec3 uShade;
uniform float uStrength;
out vec4 outColor;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 erf(vec2 x) {
  vec2 s = sign(x), a = abs(x);
  x = 1.0 + (0.278393 + (0.230389 + 0.078108 * (a * a)) * a) * a;
  x *= x;
  return s - s / (x * x);
}
/** A rectangle's shadow under a soft light, blurred in closed form. */
float shadow(vec2 p, vec2 half_, float blur) {
  vec2 x = erf((p.x + vec2(-half_.x, half_.x)) / blur);
  vec2 z = erf((p.y + vec2(-half_.y, half_.y)) / blur);
  return 0.25 * (x.y - x.x) * (z.y - z.x);
}
void main() {
  float light = 1.0;
  for (int i = 0; i < uCasts; i++) {
    vec4 c = uCast[i];
    float up = max(c.w, 0.0);
    vec2 p = vGround - vec2(c.x, -0.22 * up);
    float blur = 0.06 + up * 0.6;
    vec2 reach = vec2(c.y * 1.2, c.z * 0.9);
    if (any(greaterThan(abs(p), reach + 2.2 * blur))) continue;
    // A disc is closest to the floor at its middle, so its shadow is tight there and soft at the ends.
    float tight = shadow(p, vec2(c.y, c.z * 0.34), 0.016 + up * 0.42);
    float wide = shadow(p, reach, blur);
    float fade = 1.0 / (1.0 + up * 1.4);
    light *= 1.0 - fade * clamp(0.7 * tight + 0.75 * wide, 0.0, 0.96);
  }
  float a = (1.0 - light) * uStrength;
  a *= smoothstep(1.85, 1.45, abs(vGround.x)) * smoothstep(1.1, 0.7, abs(vGround.y));
  a = max(0.0, a + (grain(gl_FragCoord.xy) - 0.5) / 180.0 * step(0.002, a));
  outColor = vec4(uShade * a, a);
}`;

export const chalkVertex = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aGrain;  // position and size
layout(location = 1) in float aAlpha;
uniform mat4 uView;
uniform vec2 uShift;
uniform float uScale;
out float vAlpha;
void main() {
  gl_Position = uView * vec4(aGrain.xyz, 1.0);
  gl_Position.xy += uShift * gl_Position.w;
  gl_PointSize = clamp(aGrain.w * uScale / gl_Position.w, 1.0, 220.0);
  vAlpha = aAlpha;
}`;

export const chalkFragment = /* glsl */ `#version 300 es
precision mediump float;
in float vAlpha;
uniform vec3 uChalk;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = vAlpha * pow(max(0.0, 1.0 - d), 1.6);
  outColor = vec4(uChalk * a, a);
}`;
