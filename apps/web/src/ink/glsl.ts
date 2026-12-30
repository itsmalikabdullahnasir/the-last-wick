/**
 * Living ink. Two passes:
 *  1. PAINT keeps a slow, low-resolution memory of where light has been. Colour wicks outward with ragged,
 *     wet edges and drains back over a few seconds.
 *  2. COMPOSITE shows the same picture twice, as grey ink and as watercolour, and lets the paint memory choose.
 * The menus and the game share this code, so the whole interface obeys one rule.
 */
export const MAX_LIGHTS = 16;

const COMMON = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
// Turned lookups keep the noise lattice from ever lining up with the page.
vec2 turnA(vec2 p) { return vec2(p.x * 0.829 - p.y * 0.559, p.x * 0.559 + p.y * 0.829); }
vec2 turnB(vec2 p) { return vec2(p.x * 0.454 - p.y * 0.891, p.x * 0.891 + p.y * 0.454); }
`;

export const PAINT_FRAG = `${COMMON}
uniform sampler2D uMainSampler;
uniform sampler2D uNoise;
uniform vec2 uView;     // size of the view in world units
uniform vec2 uOrigin;   // world position of the top-left corner
uniform vec2 uShift;    // how far the view moved since the last frame, in uv
uniform vec2 uTexel;
uniform vec4 uLights[${MAX_LIGHTS}]; // x, y, radius, strength (world units)
uniform vec4 uBeam;     // x, y, angle, length (0 = off)
uniform float uBeamHalf;
uniform float uDt;
uniform float uTime;
uniform float uDrain;

void main() {
  vec2 uv = outTexCoord;
  vec2 world = uOrigin + vec2(uv.x, 1.0 - uv.y) * uView;

  vec2 p = uv + uShift;
  vec4 was = texture2D(uMainSampler, p);
  // Wet paint creeps into its neighbours, more where the paper drinks.
  vec4 n1 = texture2D(uNoise, turnA(world) / 900.0);
  vec4 n2 = texture2D(uNoise, turnB(world) / 290.0 + 0.37);
  float drink = 0.6 + n2.r * 1.6;
  float around = max(
    max(texture2D(uMainSampler, p + vec2(uTexel.x, 0.0) * drink).r, texture2D(uMainSampler, p - vec2(uTexel.x, 0.0) * drink).r),
    max(texture2D(uMainSampler, p + vec2(0.0, uTexel.y) * drink).r, texture2D(uMainSampler, p - vec2(0.0, uTexel.y) * drink).r));
  float inside = step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);
  float paint = was.r * inside;
  float glow = was.g * inside;
  around *= inside;

  float ragged = (n1.g - 0.5) * 0.62 + (n2.r - 0.5) * 0.30;
  float want = 0.0;
  float soft = 0.0;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec4 l = uLights[i];
    if (l.z > 0.0) {
      float d = distance(world, l.xy) / l.z;
      want = max(want, l.w * (1.0 - smoothstep(0.74, 1.04, d + ragged * 0.55)));
      soft = max(soft, l.w * (1.0 - smoothstep(0.1, 1.75, d)));
    }
  }
  if (uBeam.w > 0.0) {
    vec2 to = world - uBeam.xy;
    float d = length(to);
    float a = atan(to.y, to.x) - uBeam.z;
    a = abs(mod(a + 3.14159265, 6.2831853) - 3.14159265);
    float along = d / uBeam.w;
    float across = a / uBeamHalf;
    float m = (1.0 - smoothstep(0.72, 1.1, across + ragged * 0.7)) * (1.0 - smoothstep(0.8, 1.04, along + ragged * 0.3));
    want = max(want, m);
    soft = max(soft, (1.0 - smoothstep(0.4, 1.7, across)) * (1.0 - smoothstep(0.7, 1.2, along)));
  }

  // Colour floods in quickly where the light is strong and wicks slowly at the rim.
  float wick = max(want, min(around * 0.985, want + 0.35));
  float rise = (1.6 + 6.0 * want) * uDt;
  float up = paint + (wick - paint) * clamp(rise, 0.0, 1.0);
  float grain = fract(sin(dot(uv * 911.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  float down = paint - uDrain * uDt * (0.55 + n1.b * 1.1);
  paint = wick > paint ? up : max(want, down);
  paint += grain / 255.0;
  glow += (soft - glow) * clamp(uDt * (soft > glow ? 6.0 : 1.6), 0.0, 1.0) + grain / 255.0;

  gl_FragColor = vec4(clamp(paint, 0.0, 1.0), clamp(glow, 0.0, 1.0), 0.0, 1.0);
}
`;

export const COMPOSITE_FRAG = `${COMMON}
uniform sampler2D uMainSampler;
uniform sampler2D uPaint;
uniform sampler2D uNoise;
uniform vec2 uView;
uniform vec2 uOrigin;
uniform vec2 uPixel;
uniform vec3 uInkDeep;
uniform vec3 uInkPale;
uniform vec4 uLamp;     // x, y, radius, strength of the warm lantern glow
uniform vec3 uLampTint;
uniform float uTime;
uniform float uFade;    // this keeper's own fading, 0..1
uniform float uLift;    // raises ink brightness on menus
uniform float uBloom;   // 0..1 floods the whole view with colour
uniform vec2 uPaintOff; // the paint memory sits on its own texel grid

float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }

void main() {
  vec2 uv = outTexCoord;
  vec2 world = uOrigin + vec2(uv.x, 1.0 - uv.y) * uView;
  vec4 n = texture2D(uNoise, turnA(world) / 620.0);
  vec4 fine = texture2D(uNoise, turnB(world) / 210.0);
  float paper = texture2D(uNoise, turnA(world) / 97.0).r * 0.55 + texture2D(uNoise, turnB(world) / 71.0).g * 0.45;

  vec2 mem = texture2D(uPaint, uv + uPaintOff).rg;
  float paint = max(mem.r, smoothstep(0.0, 1.0, uBloom * 1.6 - n.g * 0.6));
  float glow = max(mem.g, uBloom);

  // Fresh washes bend the picture very slightly, like damp paper.
  vec2 warp = (vec2(fine.r, fine.g) - 0.5) * uPixel * 2.2 * (1.0 - paint);
  vec3 src = texture2D(uMainSampler, uv + warp).rgb;

  // --- grey ink ---
  float l = lum(src);
  float lr = lum(texture2D(uMainSampler, uv + warp + vec2(uPixel.x * 1.4, 0.0)).rgb);
  float lu = lum(texture2D(uMainSampler, uv + warp + vec2(0.0, uPixel.y * 1.4)).rgb);
  float edge = clamp((abs(l - lr) + abs(l - lu)) * 2.6, 0.0, 1.0);
  float tone = pow(clamp(l * 1.06, 0.0, 1.0), 1.25);
  tone = floor(tone * 5.0 + 0.5 + (fine.r - 0.5) * 0.9) / 5.0 * 0.35 + tone * 0.65;
  float hatch = sin((world.x + world.y) * 0.55 + n.r * 9.0) * 0.5 + 0.5;
  float shade = smoothstep(0.42, 0.1, l) * smoothstep(0.35, 0.8, hatch) * 0.35;
  tone = clamp(tone - shade - edge * 0.5, 0.0, 1.0);
  float near = mix(0.34 + uLift, 1.0, smoothstep(0.0, 0.85, glow));
  vec3 ink = mix(uInkDeep, uInkPale, tone * near);
  ink *= 0.93 + paper * 0.14;

  // --- watercolour ---
  float e = paint + (paper - 0.5) * 0.24 * (1.0 - smoothstep(0.7, 1.0, paint));
  float wash = smoothstep(0.16, 0.46, e);
  float rim = smoothstep(0.12, 0.27, e) * (1.0 - smoothstep(0.30, 0.62, e));
  vec3 col = src;
  float g = lum(col);
  // At the end of a won run the whole page drinks its colour back, richer than before.
  col = mix(vec3(g), col, 1.12 + uBloom * 0.22);
  col *= 0.95 + uBloom * 0.1 + (paper - 0.5) * 0.17;
  col = mix(col, col * col * 1.05, rim * 0.85);
  float ld = distance(world, uLamp.xy) / max(uLamp.z, 1.0);
  float warm = uLamp.w * (1.0 - smoothstep(0.0, 1.15, ld));
  col = col * mix(vec3(1.0), uLampTint, warm * 0.42) + uLampTint * warm * warm * 0.13;
  col *= mix(0.74, 1.05, clamp(glow * 1.25, 0.0, 1.0));

  vec3 outc = mix(ink, col, wash);
  outc = mix(outc, outc * 0.55 + uInkDeep * 0.1, rim * (1.0 - wash) * 0.6);

  // A fading keeper sees the world lose its colour from the corners in.
  if (uFade > 0.0) {
    float d = distance(uv, vec2(0.5)) * 1.45 + (n.g - 0.5) * 0.5;
    float close = smoothstep(1.25 - uFade * 1.15, 1.7 - uFade * 1.05, d + 0.35);
    outc = mix(outc, mix(uInkDeep, vec3(lum(outc)), 0.35), close * min(1.0, uFade * 1.5));
    outc = mix(outc, vec3(lum(outc)) * vec3(0.92, 0.95, 1.0), uFade * 0.55);
  }
  gl_FragColor = vec4(outc, 1.0);
}
`;

export const QUAD_VERT = `
attribute vec2 aPos;
varying vec2 outTexCoord;
void main() { outTexCoord = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
`;

/** Tiling noise. r and g: soft clouds at two seeds, b: broader clouds. */
export function makeNoise(size = 256): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.createImageData(size, size);
  const hash = (x: number, y: number, s: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const value = (x: number, y: number, cells: number, s: number) => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const u = fx - ix;
    const v = fy - iy;
    const su = u * u * (3 - 2 * u);
    const sv = v * v * (3 - 2 * v);
    const h = (a: number, b: number) => hash((ix + a) % cells, (iy + b) % cells, s);
    return (h(0, 0) * (1 - su) + h(1, 0) * su) * (1 - sv) + (h(0, 1) * (1 - su) + h(1, 1) * su) * sv;
  };
  const fbm = (x: number, y: number, base: number, oct: number, s: number) => {
    let a = 0.5;
    let sum = 0;
    let tot = 0;
    for (let i = 0; i < oct; i++) {
      sum += value(x, y, base << i, s + i) * a;
      tot += a;
      a *= 0.55;
    }
    return sum / tot;
  };
  const stretch = (v: number) => Math.max(0, Math.min(255, ((v - 0.5) * 1.75 + 0.5) * 255));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      img.data[i] = stretch(fbm(x, y, 8, 4, 1));
      img.data[i + 1] = stretch(fbm(x, y, 6, 5, 9));
      img.data[i + 2] = stretch(fbm(x, y, 4, 4, 21));
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return cv;
}
