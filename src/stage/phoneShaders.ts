import { BUTTONS, CAMERA, DEPTH, FLASH_AT, LENSES, LENS_RADIUS } from './phoneMesh';
import { EYE } from './phoneRoom';

/**
 * The phone's shaders. It stands in its own small studio: tall strip lights to
 * either side, a softbox overhead, and the page's ground all around, so its
 * steel belongs to the page it stands on. As it turns, the strips run along
 * the band. Like the bar's, all of it is a formula.
 */

const f = (value: number) => value.toFixed(3);

export const phoneVertex = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aSurface;
uniform mat3 uTurn;
uniform float uAway;
uniform vec2 uRoom;   // half the picture, in the replica's pixels
centroid out vec3 vPosition;
centroid out vec3 vNormal;
centroid out vec3 vLocal;
out vec3 vFace;
flat out float vMaterial;
out float vOpen;
const float EYE = ${f(EYE)};
const float NEAR = EYE - 800.0;
const float FAR = EYE + 2600.0;
void main() {
  vec3 p = uTurn * aPosition;
  p.z += uAway;
  vLocal = aPosition;
  vFace = aNormal;
  vPosition = p;
  vNormal = uTurn * aNormal;
  vMaterial = aSurface.x;
  vOpen = aSurface.y;
  // The same perspective the page gives the screen: x and y grow by EYE / (EYE - z).
  float d = EYE - p.z;
  float depth = ((FAR + NEAR) * d - 2.0 * FAR * NEAR) / (FAR - NEAR);
  gl_Position = vec4(p.x / uRoom.x, -p.y / uRoom.y, depth / EYE, d / EYE);
}`;

export const phoneFragment = /* glsl */ `#version 300 es
precision highp float;
centroid in vec3 vPosition;
centroid in vec3 vNormal;
centroid in vec3 vLocal;
in vec3 vFace;
flat in float vMaterial;
in float vOpen;
uniform vec3 uGround;
uniform vec3 uAccent;
out vec4 outColor;

/** A softbox: how much of it is seen in this direction. */
float panel(vec3 d, vec3 facing, vec3 across, vec2 size, float blur) {
  float z = dot(d, facing);
  if (z <= 0.0) return 0.0;
  vec2 p = abs(vec2(dot(d, across), dot(d, cross(facing, across))) / z) - size;
  vec2 s = 1.0 - smoothstep(-blur, blur, p);
  return s.x * s.y;
}

vec3 studio(vec3 d, float rough) {
  float blur = 0.02 + rough * 0.7;
  vec3 set = max(uGround * 0.85, vec3(0.17));
  // The set falls off towards the floor and behind the camera, or steel would have nothing dark to show.
  vec3 c = set * mix(0.10, 0.62, smoothstep(-0.8, 0.9, d.y));
  c *= mix(0.22, 1.0, smoothstep(0.95, -0.35, d.z + 0.25 * d.y));
  // Behind it the dark page has a light, which draws its outline. On a pale page that outline would be
  // white on white, so black cards stand there instead.
  float day = smoothstep(0.25, 0.75, dot(uGround, vec3(0.2126, 0.7152, 0.0722)));
  c *= mix(1.0, 0.2, day * smoothstep(-0.3, -0.8, d.z));
  c += 1.5 * panel(d, normalize(vec3(0.80, 0.12, 0.59)), normalize(vec3(-0.59, 0.0, 0.80)), vec2(0.10, 1.5), blur);
  c += 1.5 * panel(d, normalize(vec3(-0.93, 0.10, 0.30)), normalize(vec3(0.30, 0.0, 0.93)), vec2(0.16, 1.7), blur);
  c += 1.5 * (1.0 - day) * panel(d, normalize(vec3(0.55, 0.05, -0.83)), normalize(vec3(0.83, 0.0, 0.55)), vec2(0.20, 1.6), blur);
  c += 2.8 * panel(d, normalize(vec3(-0.10, 0.93, 0.36)), vec3(1.0, 0.0, 0.0), vec2(1.3, 0.30), blur);
  return c;
}

float box(vec2 p, vec2 size, float round) {
  vec2 q = abs(p) - size + round;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round;
}

/** The app's mark, about one unit high. */
float chevron(vec2 p) {
  p.y = abs(p.y);
  vec2 a = vec2(0.26, 0.0), b = vec2(-0.24, 0.46);
  vec2 ab = b - a, ap = p - a;
  return length(ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0)) - 0.115;
}

float cover(float d) { return 1.0 - smoothstep(-0.5, 0.5, d / max(fwidth(d), 1e-4)); }
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

vec3 encode(vec3 c) {
  c = c / (1.0 + 0.18 * c);
  c = min(c, vec3(1.0));
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec3 n = normalize(vNormal);
  // Where a bevel turns within a pixel, its highlight is spread over that pixel instead of flickering.
  float bend = min(0.5, 1.4 * length(fwidth(n)));
  vec3 v = normalize(vec3(0.0, 0.0, ${f(EYE)}) - vPosition);
  if (dot(n, v) < 0.0) n = normalize(n - 2.0 * dot(n, v) * v);
  // The page counts y downwards; light comes from above.
  vec3 r = reflect(-v, n) * vec3(1.0, -1.0, 1.0);
  // The lights stand close, so a flat sheet as large as the back catches them in one place and not in another.
  vec3 close = normalize(r * 520.0 + vec3(vPosition.x, -vPosition.y, 0.0));
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float edge = pow(1.0 - facing, 5.0);
  float up = -n.y * 0.5 + 0.5;
  vec3 ambient = mix(uGround, vec3(1.0), 0.25) * mix(0.25, 0.6, up);
  vec3 color;

  if (vMaterial < 0.5) {
    // Black glass.
    color = vec3(0.0022) + studio(r, 0.02) * (0.022 + 0.9 * edge);
  } else if (vMaterial < 2.5) {
    float polished = step(1.5, vMaterial);
    vec3 steel = mix(vec3(0.50, 0.505, 0.52), vec3(0.74, 0.745, 0.76), polished);
    float rough = mix(0.24, 0.07, polished);
    float open = vOpen;
    float z = vLocal.z + ${f(DEPTH / 2)};
    if (polished < 0.5) {
      // Plastic breaks let the radios out.
      float gap = min(abs(abs(vLocal.y) - 408.0), abs(abs(vLocal.x) - 146.0) + 1e3 * step(abs(vLocal.y), 480.0));
      float seam = cover(gap - 1.4);
      steel = mix(steel, vec3(0.16), seam * 0.8);
      rough = mix(rough, 0.6, seam);
      if (vFace.y > 0.9) {
        float port = box(vec2(vLocal.x, z), vec2(20.0, 6.2), 6.2);
        float holes = min(
          length(vec2(mod(vLocal.x, 11.0) - 5.5, z)) - 2.7 + 1e3 * step(38.0, abs(abs(vLocal.x) - 88.0)),
          1e3);
        open *= mix(1.0, 0.04, max(cover(port), cover(holes)));
        open *= 1.0 + 0.5 * cover(abs(port - 0.9) - 0.7);
      }
      ${BUTTONS.map(({ y, half }) => `if (vFace.x > 0.9 && vLocal.x < 232.0) open *= mix(0.25, 1.0, smoothstep(0.0, 3.0, box(vec2(vLocal.y - ${f(y)}, z), vec2(${f(half)}, 8.0), 7.5)));`).join('\n      ')}
    }
    vec3 fresnel = steel + (1.0 - steel) * edge;
    color = (studio(r, min(1.0, rough + bend)) * fresnel + ambient * steel * 0.16) * open;
  } else if (vMaterial < 3.5) {
    // Etched glass: soft light on near-black, with the mark laid into it.
    vec2 q = vec2(-vLocal.x, vLocal.y);
    float mark = cover(chevron((q - vec2(0.0, 40.0)) / 150.0)) * step(vFace.z, -0.9);
    vec3 paint = mix(vec3(0.017, 0.0174, 0.0188), uAccent, mark);
    color = paint * (ambient * 0.9 + 0.55 * studio(r, 1.0));
    color += vec3(0.0055) * up * (1.0 - mark);
    color += studio(close, mix(0.42, 0.24, mark)) * (0.052 + 0.6 * edge) * mix(0.85, 0.6, mark);
    // The camera bar stands clear of the back and shades it.
    float near = box(q - vec2(${f(CAMERA.x)}, ${f(CAMERA.y + 5)}), vec2(${f(CAMERA.halfX)}, ${f(CAMERA.halfY)}), ${f(CAMERA.halfY)});
    color *= mix(0.35, 1.0, smoothstep(-2.0, 20.0, near)) * vOpen;
  } else if (vMaterial < 4.5) {
    vec2 q = vec2(-vLocal.x, vLocal.y);
    float ring = min(length(q - vec2(${f(LENSES[0].x)}, ${f(LENSES[0].y)})), length(q - vec2(${f(LENSES[1].x)}, ${f(LENSES[1].y)})));
    color = vec3(0.004) + studio(close, 0.05) * (0.018 + 0.9 * edge);
    color *= mix(0.4, 1.0, smoothstep(${f(LENS_RADIUS - 1)}, ${f(LENS_RADIUS + 7)}, ring));
  } else if (vMaterial < 5.5) {
    // A lens: black rings stepping down to a coated element that catches the strips.
    vec2 q = vec2(-vLocal.x, vLocal.y);
    vec2 a = q - vec2(${f(LENSES[0].x)}, ${f(LENSES[0].y)}), b = q - vec2(${f(LENSES[1].x)}, ${f(LENSES[1].y)});
    vec2 c = (dot(a, a) < dot(b, b) ? a : b) / ${f(LENS_RADIUS - 5)};
    float far = length(c);
    color = mix(vec3(0.002), vec3(0.02), smoothstep(0.62, 0.66, far) * (1.0 - smoothstep(0.90, 0.96, far)) * (0.6 + 0.4 * sin(far * 90.0)));
    color += vec3(0.05) * cover(abs(far - 0.64) - 0.012);
    vec3 dome = normalize(n + vec3(-c.x, c.y, 0.0) * 0.55 * step(far, 0.62));
    vec3 s = reflect(-v, dome) * vec3(1.0, -1.0, 1.0);
    vec3 coat = mix(vec3(0.20, 0.32, 0.85), vec3(0.62, 0.22, 0.75), smoothstep(-0.4, 0.5, c.x - c.y));
    color += studio(s, 0.05) * mix(vec3(0.05), coat * 0.22, step(far, 0.62) * smoothstep(0.62, 0.2, far));
    color += studio(r, 0.02) * (0.035 + 0.9 * edge);
  } else {
    float far = length(vec2(-vLocal.x, vLocal.y) - vec2(${f(FLASH_AT.x)}, ${f(FLASH_AT.y)})) / ${f(FLASH_AT.radius)};
    color = mix(vec3(0.95, 0.86, 0.62), vec3(0.42, 0.38, 0.30), smoothstep(0.1, 0.95, far)) * (0.5 + 0.35 * studio(r, 0.5));
  }
  outColor = vec4(encode(color) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
