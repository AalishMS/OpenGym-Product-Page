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
uniform vec4 uTouching;   // radius of what stands against the outer face and the inner face, then how far each sticks out
uniform vec2 uHub;        // where this plate's middle hangs: height and depth
uniform float uReach;     // how far the sleeve sticks out of the outer face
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
  float flag = exp(-pow((d.y - 0.04) / (0.2 + rough * 0.35), 2.0));
  c *= 1.0 - 0.95 * flag * (1.0 - rough * 0.5);
  c += 4.2 * panel(d, KEY, vec3(0.9929, -0.1191, 0.0), vec2(1.6, 0.34), blur);
  c += 2.4 * panel(d, BACK, vec3(0.9454, 0.0, -0.3260), vec2(1.9, 0.12), blur);
  c += 0.6 * panel(d, vec3(0.5883, 0.1961, 0.7845), vec3(0.8, 0.0, -0.6), vec2(0.45, 0.75), blur + 0.12);
  return c;
}

/** Light spread over a matte surface, of which lit of the softbox gets through. */
vec3 wash(vec3 n, float lit) {
  float up = n.y * 0.5 + 0.5;
  vec3 c = uAccent * mix(0.26, 0.36, up) + vec3(0.16) * up;
  c += vec3(1.12) * max(dot(n, KEY) * 0.84 + 0.16, 0.0) * lit;
  c += vec3(0.34) * max(dot(n, BACK), 0.0);
  c += vec3(0.62) * max(dot(n, vec3(0.5883, 0.1961, 0.7845)), 0.0) * mix(0.45, 1.0, lit);
  return c;
}

/** Tilts a normal by how much the surface rises towards the next pixel across and up. */
vec3 bump(vec3 n, vec2 rise) {
  vec3 px = dFdx(vPosition), py = dFdy(vPosition);
  vec3 r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  return normalize(abs(det) * n - sign(det) * (rise.x * r1 + rise.y * r2));
}

/**
 * How much of the softbox a round thing standing on a plate hides from a point
 * beside it. The box is long and runs the way the bar does, so the shade is
 * deep at the foot and soon thins out.
 */
float hidden(vec2 p, float radius, float tall) {
  const vec2 LIGHT = vec2(0.9311, 0.3647);
  float side = abs(p.x * LIGHT.y - p.y * LIGHT.x);
  float half_ = sqrt(max(radius * radius - side * side, 0.0));
  float away = max(-dot(p, LIGHT) - half_, 0.0);
  float soft = 0.004 + 0.3 * away;
  float across = smoothstep(soft, -soft, side - radius) * smoothstep(-0.004, 0.004, -dot(p, LIGHT));
  return across * min(1.0, tall / (0.012 + 1.5 * away));
}

/** The shaft is cut into diamonds where hands go, and left smooth between them and at the rings lifters measure from. */
float cut(float x) {
  float a = abs(x);
  float edge = max(fwidth(x), 0.0008);
  float hands = smoothstep(0.2 - edge, 0.2 + edge, a) * smoothstep(0.636 + edge, 0.636 - edge, a);
  float rings = smoothstep(0.004 - edge, 0.004 + edge, abs(a - 0.405));
  return max(hands * rings, smoothstep(0.06 + edge, 0.06 - edge, a));
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float speckle(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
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
    bool shaft = material > 1.5;
    vec3 steel = vec3(0.60, 0.605, 0.62);
    // Along the bar, and round it.
    vec3 t = normalize(vec3(1.0, 0.0, 0.0) - n * n.x + vec3(0.0, 1e-5, 0.0));
    vec3 b = cross(n, t);
    float rough = shaft ? 0.12 : 0.16;
    float shade = mix(0.4, 1.0, open);
    if (uRadius > 0.0) {
      // The hub is turned on a lathe, and held by six bolts.
      float far = length(vLocal.yz);
      float turned = sin(far * 5200.0) * (1.0 - smoothstep(0.8, 2.4, fwidth(far) * 5200.0));
      n = normalize(n + 0.05 * turned * vec3(0.0, normalize(vPosition.yz + 1e-5)));
      float sixth = mod(atan(vLocal.z, vLocal.y) + 0.5236, 1.0472) - 0.5236;
      float bolt = length(far * vec2(cos(sixth), sin(sixth)) - vec2(0.045, 0.0));
      float px = max(fwidth(bolt), 0.0004);
      shade *= mix(1.0, 0.42, smoothstep(0.0011 + px, 0.0011, abs(bolt - 0.0046)) * step(0.05, uRadius - 0.05));
      rough = 0.24;
    } else if (!shaft && along > 0.69) {
      // Sleeves are grooved, so plates do not creep.
      float groove = vLocal.x * 3600.0;
      float seen = 1.0 - smoothstep(0.8, 2.4, fwidth(groove));
      n = normalize(n + 0.10 * sin(groove) * seen * t);
      shade *= 1.0 - 0.10 * seen * (0.5 - 0.5 * cos(groove));
      rough = 0.17;
    }
    vec3 r = reflect(-v, n);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    vec3 fresnel = steel + (1.0 - steel) * pow(1.0 - facing, 5.0);
    color = studio(r, rough);
    float diamonds = shaft ? cut(vLocal.x) : 0.0;
    if (diamonds > 0.0) {
      // Two sets of grooves cross and leave pyramids. Each side of a pyramid mirrors a different part of
      // the set; from afar, where they are finer than a pixel, the eye gets all four at once.
      float around = atan(vLocal.z, vLocal.y) * 0.014;
      vec2 g = vec2(vLocal.x + around, vLocal.x - around) * 460.0;
      vec2 slope = fract(g) - 0.5;
      vec2 tall = 1.0 - 2.0 * abs(slope);
      float seen = 1.0 - smoothstep(0.22, 0.6, max(fwidth(vLocal.x), fwidth(vLocal.y) + fwidth(vLocal.z)) * 460.0);
      vec3 one = (t + b) * 0.36, two = (t - b) * 0.36;
      vec3 all = 0.25 * (studio(reflect(-v, normalize(n + one)), 0.3) + studio(reflect(-v, normalize(n - one)), 0.3)
        + studio(reflect(-v, normalize(n + two)), 0.3) + studio(reflect(-v, normalize(n - two)), 0.3));
      vec3 side = tall.x < tall.y ? -one * sign(slope.x) : -two * sign(slope.y);
      vec3 near = studio(reflect(-v, normalize(n - side)), 0.22) * mix(0.35, 1.25, min(tall.x, tall.y));
      // From across the room a knurl is only slightly duller steel: any more, and the shaft falls into pieces.
      color = mix(color, mix(all * 0.8, near * 0.9, seen), diamonds * mix(0.26, 1.0, seen));
    }
    color = (color * fresnel + wash(n, 1.0) * 0.05) * shade;
    // Shade gathers at the shoulders, and where the sleeve meets the plates.
    if (shaft) color *= 1.15 * mix(0.4, 1.0, smoothstep(0.0, 0.1, 0.655 - along));
    else if (uRadius == 0.0) color *= mix(0.3, 1.0, smoothstep(-0.002, 0.07, along - uStackEnd));
  } else {
    vec2 q = vec2(-sign(vFace.x) * vLocal.z, vLocal.y) / uRadius;
    float far = length(q) * uRadius;
    float face = smoothstep(0.9, 0.98, abs(vFace.x));
    vec2 at = (uCell.xy + vec2(0.5 + q.x * 0.5, 0.5 - q.y * 0.5)) * uCell.zw;
    float stamp = texture(uStamps, at).r * face;
    // The letters are raised. Their slope is read over a few of the sheet's own pixels, so it stays smooth up close.
    vec2 texel = 1.5 / vec2(textureSize(uStamps, 0));
    vec2 slope = vec2(
      texture(uStamps, at + vec2(texel.x, 0.0)).r - texture(uStamps, at - vec2(texel.x, 0.0)).r,
      texture(uStamps, at + vec2(0.0, texel.y)).r - texture(uStamps, at - vec2(0.0, texel.y)).r) * face / (2.0 * texel);
    vec2 rise = vec2(dot(slope, dFdx(at)), dot(slope, dFdy(at)));
    // Baked paint is not quite flat. Too fine to see from afar, where it would only shimmer.
    vec2 pebble = q * uRadius * 520.0;
    float seen = 1.0 - smoothstep(0.25, 0.7, max(fwidth(pebble.x), fwidth(pebble.y)));
    float skin = seen > 0.0 ? speckle(pebble) * seen * face : 0.0;
    n = bump(n, rise * 0.0012 + vec2(dFdx(skin), dFdy(skin)) * 0.00006);
    bool outside = vFace.x * sign(vPosition.x) > 0.0;
    float touching = outside ? uTouching.x : uTouching.y;
    float shade = mix(1.0, 1.0 - 0.6 * exp(-max(far - touching, 0.0) / 0.012), face * step(0.001, touching));
    open = mix(0.45, 1.0, open) * shade;
    vec2 from = vPosition.yz - uHub;
    float lit = 1.0 - 0.85 * face * max(
      hidden(from, touching, outside ? uTouching.z : uTouching.w),
      outside ? hidden(from, 0.025, uReach) : hidden(from, 0.014, 0.3));

    vec3 paint = mix(uCoat, uPrint, stamp * 0.92);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = 0.045 + 0.5 * pow(1.0 - facing, 5.0);
    color = paint * wash(n, lit) * open;
    color += studio(reflect(-v, n), 0.2) * fresnel * open * mix(0.5, 1.0, lit);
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
