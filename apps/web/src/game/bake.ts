import type { Drum, Inst } from './score';

/*
 * Every instrument is worked out once, note by note, the first time it is needed, and then replayed like a
 * recording. That costs far less while playing than running dozens of live oscillators, and sounds fuller.
 */
export interface Sample { buf: AudioBuffer; base: number; loop: boolean }

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Adds one ringing partial: a sine that dies away, by the cheap two-multiply recurrence. */
function ring(d: Float32Array, sr: number, f: number, amp: number, decay: number, from = 0): void {
  if (f > sr * 0.45) return;
  const w = (2 * Math.PI * f) / sr;
  const r = Math.exp(-1 / (decay * sr));
  const a = 2 * r * Math.cos(w);
  const b = -r * r;
  let y1 = 0;
  let y2 = -Math.sin(w) * amp;
  for (let i = from; i < d.length; i++) {
    const y = a * y1 + b * y2;
    d[i] += y;
    y2 = y1;
    y1 = y;
  }
}
function finish(d: Float32Array, sr: number, peak = 0.9, tail = 0.06): void {
  let m = 0;
  for (const v of d) m = Math.max(m, Math.abs(v));
  const n = Math.floor(sr * tail);
  for (let i = 0; i < d.length; i++) d[i] = (d[i] / (m || 1)) * peak * Math.min(1, (d.length - i) / n);
}
/** A plucked string: a burst of noise going round a loop that softens it a little each time. */
function pluck(c: BaseAudioContext, midi: number, soft: number, bright: number, secs: number): Sample {
  const sr = 32000;
  const f = hz(midi);
  const n = Math.floor(sr / f - soft);
  const buf = c.createBuffer(1, Math.floor(sr * secs), sr);
  const d = buf.getChannelData(0);
  let lp = 0;
  let l2 = 0;
  // A finger, not a needle: the burst holds only the overtones a string this long would carry.
  const k = Math.min(0.75, ((2 * Math.PI * f) / sr) * bright);
  for (let i = -n; i <= n; i++) {
    lp += (Math.random() * 2 - 1 - lp) * k;
    l2 += (lp - l2) * k;
    if (i >= 0) d[i] = l2;
  }
  // Plucked near the end of the string, which thins some of its overtones.
  const p = Math.floor(n * 0.19);
  for (let i = n; i >= p; i--) d[i] -= d[i - p] * 0.8;
  let mean = 0;
  for (let i = 0; i <= n; i++) mean += d[i] / (n + 1);
  for (let i = 0; i <= n; i++) d[i] -= mean;
  const keep = Math.exp((-6.9 * (n + soft)) / (sr * secs * (midi > 70 ? 0.75 : 1)));
  for (let i = n + 1; i < d.length; i++) d[i] = keep * ((1 - soft) * d[i - n] + soft * d[i - n - 1]);
  for (let i = 0; i < 48; i++) d[i] *= i / 48;
  finish(d, sr);
  return { buf, base: 69 + 12 * Math.log2(sr / (n + soft) / 440), loop: false };
}
function struck(c: BaseAudioContext, midi: number, secs: number, parts: [ratio: number, amp: number, decay: number][], tap: number): Sample {
  const sr = 32000;
  const buf = c.createBuffer(1, Math.floor(sr * secs), sr);
  const d = buf.getChannelData(0);
  const f = hz(midi);
  for (const [r, a, t] of parts) ring(d, sr, f * r, a, t);
  let lp = 0;
  for (let i = 0; i < sr * 0.03; i++) {
    lp += (Math.random() * 2 - 1 - lp) * 0.25;
    d[i] += lp * tap * (1 - i / (sr * 0.03)) ** 2;
  }
  // A few samples of rise, so it never clicks.
  for (let i = 0; i < 40; i++) d[i] *= i / 40;
  finish(d, sr);
  return { buf, base: midi, loop: false };
}
/**
 * A held note: several players reading the same one-cycle wave, each a little out of tune and with their own
 * vibrato. Every pitch and wobble fits the loop a whole number of times, so it can be held for ever.
 */
function held(c: BaseAudioContext, midi: number, amp: (n: number, f: number) => number, cents: number[], depth: number, breath = 0): Sample {
  const sr = 22050;
  const secs = 4;
  const N = sr * secs;
  const f = hz(midi);
  const W = 2048;
  const table = new Float32Array(W + 1);
  for (let n = 1; n * f < 8500 && n < 48; n++) {
    const a = amp(n, n * f);
    if (a < 0.0008) continue;
    const ph = (n * n * 2.399) % 6.283;
    for (let i = 0; i <= W; i++) table[i] += a * Math.sin((2 * Math.PI * n * i) / W + ph * (n > 1 ? 1 : 0));
  }
  const buf = c.createBuffer(2, N, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  cents.forEach((ct, v) => {
    const cyc = Math.max(1, Math.round(f * 2 ** (ct / 1200) * secs));
    const vib = Math.round((4.6 + ((v * 0.37) % 1) * 1.3) * secs);
    const side = cents.length === 1 ? 0.5 : v / (cents.length - 1);
    const gl = Math.cos((side * 0.7 + 0.15) * 1.5708);
    const gr = Math.sin((side * 0.7 + 0.15) * 1.5708);
    // The wobble moves the reading point by up to `depth` cents of pitch.
    const sway = ((f * depth) / 1731) * (secs / vib) * W * 0.159;
    const start = ((v * 0.618) % 1) * W;
    const step = (cyc * W) / N;
    let sw = 0;
    let ds = 0;
    for (let i = 0; i < N; i++) {
      // The wobble is slow, so it is only worked out every so often and drawn straight in between.
      if (i % 20 === 0) {
        sw = sway * Math.sin((2 * Math.PI * vib * i) / N + v);
        ds = (sway * Math.sin((2 * Math.PI * vib * (i + 20)) / N + v) - sw) / 20;
      } else sw += ds;
      const p = start + i * step + sw;
      const q = p - Math.floor(p / W) * W;
      const j = q | 0;
      const y = table[j] + (table[j + 1] - table[j]) * (q - j);
      L[i] += y * gl;
      R[i] += y * gr;
    }
  });
  if (breath) {
    // Air: noise that meets itself at the seam.
    const M = sr >> 2;
    const air = new Float32Array(N + M);
    let a = 0;
    let b = 0;
    for (let i = 0; i < N + M; i++) {
      a += (Math.random() * 2 - 1 - a) * 0.5;
      b += (a - b) * 0.12;
      air[i] = a - b;
    }
    for (let i = 0; i < M; i++) air[i] = air[i] * (i / M) + air[N + i] * (1 - i / M);
    for (let i = 0; i < N; i++) {
      L[i] += air[i] * breath;
      R[i] += air[(i + 4001) % N] * breath;
    }
  }
  let m = 0;
  for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i < N; i++) {
    L[i] = (L[i] / m) * 0.8;
    R[i] = (R[i] / m) * 0.8;
  }
  return { buf, base: midi, loop: true };
}
const hump = (f: number, at: number, wide: number) => Math.exp(-(((f - at) / wide) ** 2));

export function bakeNote(c: BaseAudioContext, inst: Inst, midi: number): Sample {
  switch (inst) {
    case 'harp': return pluck(c, midi, 0.3, 14, 2.8);
    case 'guitar': return pluck(c, midi, 0.45, 9, 2.4);
    case 'box': return struck(c, midi, 2.4, [[1, 1, 0.75], [2.002, 0.22, 0.4], [3.01, 0.1, 0.25], [6.27, 0.16, 0.12], [9.6, 0.05, 0.05]], 0.12);
    case 'piano': return struck(c, midi, 3.4, [1, 2, 3, 4, 5, 6, 7].flatMap((n) => [-0.35, 0.35].map((o): [number, number, number] => [n * Math.sqrt(1 + 0.00035 * n * n) * 2 ** ((o * (n > 1 ? 1.4 : 1)) / 1200), 0.5 / n ** 1.75, (1.25 * 2 ** ((60 - midi) / 24)) / n ** 0.6])), 0.28);
    case 'bell': return struck(c, midi, 5, [[0.5, 0.45, 2.4], [1, 1, 1.8], [1.19, 0.5, 1.2], [1.5, 0.3, 0.9], [2, 0.55, 0.9], [2.74, 0.3, 0.5], [3.76, 0.16, 0.3], [5.2, 0.1, 0.16]], 0.1);
    case 'flute': return held(c, midi, (n, f) => [0, 1, 0.42, 0.16, 0.07, 0.03][n] * (f < 5000 ? 1 : 0.4) || 0, [0], 13, 0.055);
    case 'strings': return held(c, midi, (n, f) => (1 / n) * (1 / (1 + (f / 3600) ** 2)) * (1 + 0.8 * hump(f, 480, 160) + 0.7 * hump(f, 1100, 260) + 0.9 * hump(f, 2600, 500)), [-9, 5, 0, -4, 10], 11);
    case 'choir': return held(c, midi, (n, f) => (1 / n ** 0.6) * (hump(f, 420, 210) + 0.6 * hump(f, 920, 220) + 0.3 * hump(f, 2600, 460) + (n === 1 ? 0.5 : 0)), [-13, 8, 1, -6, 14], 17, 0.03);
    case 'organ': return held(c, midi, (n, f) => (n % 2 ? 1 : 0.55) / n ** 0.85 / (1 + (f / 3000) ** 2), [-7, 8], 3, 0.012);
    case 'brass': return held(c, midi, (n, f) => (1 / n ** 0.75) / (1 + (f / 2100) ** 3), [-5, 4, 0], 6);
    case 'sub': return held(c, midi, (n) => [0, 1, 0.55, 0.3, 0.16, 0.08, 0.04][n] || 0, [0], 0);
  }
}

export function bakeDrum(c: BaseAudioContext, name: Drum): AudioBuffer {
  const sr = 32000;
  const make = (secs: number, fn: (t: number, d: Float32Array, i: number) => number, peak = 0.9) => {
    const buf = c.createBuffer(1, Math.floor(sr * secs), sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = fn(i / sr, d, i);
    finish(d, sr, peak, 0.02);
    return buf;
  };
  const rnd = () => Math.random() * 2 - 1;
  let ph = 0;
  let lp = 0;
  let hp = 0;
  const skin = (t: number, lo: number, hi: number, fall: number) => {
    ph += (2 * Math.PI * (lo + (hi - lo) * Math.exp(-t * fall))) / sr;
    return Math.sin(ph);
  };
  const dull = (k: number) => (lp += (rnd() - lp) * k);
  const thin = (k: number) => {
    const n = rnd();
    hp += (n - hp) * k;
    return n - hp;
  };
  switch (name) {
    case 'taiko': return make(1.5, (t) => Math.min(1, t * 700) * (skin(t, 52, 128, 26) * Math.exp(-t * 4.2) + dull(0.12) * 1.5 * Math.exp(-t * 28)));
    case 'frame': return make(0.7, (t) => Math.min(1, t * 900) * (skin(t, 84, 150, 34) * Math.exp(-t * 8) + dull(0.2) * 0.7 * Math.exp(-t * 34)));
    case 'tek': return make(0.16, (t) => Math.min(1, t * 2000) * (thin(0.35) * Math.exp(-t * 55) + 0.5 * skin(t, 700, 1100, 60) * Math.exp(-t * 60)));
    case 'shaker': return make(0.12, (t) => thin(0.7) * Math.min(1, t * 60) * Math.exp(-t * 48));
    case 'wood': return make(0.2, (t) => Math.min(1, t * 1500) * (skin(t, 410, 640, 90) * Math.exp(-t * 34) + dull(0.3) * 0.5 * Math.exp(-t * 60)));
    case 'boom': return make(2.8, (t) => Math.min(1, t * 300) * (skin(t, 30, 92, 5) * Math.exp(-t * 1.7) + dull(0.05) * 2 * Math.exp(-t * 6)));
    case 'swell': return make(2.4, (t) => thin(0.5) * (t < 1.9 ? (t / 1.9) ** 3 : Math.exp(-(t - 1.9) * 7)));
  }
}

export type Air = 'fire' | 'rain' | 'wind' | 'water' | 'rumble' | 'night';
/** Weather and hearths, each a few seconds that loop without a seam. */
export function bakeAir(c: BaseAudioContext, name: Air): AudioBuffer {
  const sr = 22050;
  const N = sr * 7;
  const buf = c.createBuffer(2, N, sr);
  const rnd = () => Math.random() * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const M = sr;
    const bed = new Float32Array(N + M);
    let a = 0;
    let b = 0;
    let e = 0;
    const [k1, k2, amp] = { fire: [0.05, 0.004, 0.5], rain: [0.75, 0.2, 0.34], wind: [0.09, 0.004, 1.5], water: [0.12, 0.02, 0.7], rumble: [0.012, 0.0008, 5], night: [0.02, 0.002, 0.25] }[name];
    for (let i = 0; i < N + M; i++) {
      a += (rnd() - a) * k1;
      b += (a - b) * k2;
      bed[i] = (a - b) * amp;
    }
    for (let i = 0; i < M; i++) bed[i] = bed[i] * Math.sqrt(i / M) + bed[N + i] * Math.sqrt(1 - i / M);
    for (let i = 0; i < N; i++) {
      const t = (2 * Math.PI * i) / N;
      const sway = name === 'wind' ? 0.55 + 0.25 * Math.sin(t * 2 + ch) + 0.2 * Math.sin(t * 5 + ch * 2) : name === 'water' ? 0.7 + 0.3 * Math.sin(t * 9 + ch) : name === 'rumble' ? 0.7 + 0.3 * Math.sin(t * 13) : 1;
      d[i] = bed[i] * sway;
    }
    const drop = (at: number, f0: number, f1: number, secs: number, vol: number) => {
      let p = 0;
      const n = Math.floor(sr * secs);
      for (let i = 0; i < n; i++) {
        const x = i / n;
        p += (2 * Math.PI * (f0 + (f1 - f0) * x)) / sr;
        d[(at + i) % N] += Math.sin(p) * vol * Math.min(1, x * 12) * (1 - x) ** 2;
      }
    };
    const at = () => Math.floor(Math.random() * N);
    if (name === 'fire')
      for (let i = 0; i < 95; i++) {
        const s = at();
        const vol = 0.1 + Math.random() ** 3 * 0.9;
        const n = Math.floor(sr * (0.002 + Math.random() * 0.012));
        e = 0;
        for (let j = 0; j < n; j++) {
          e += (rnd() - e) * 0.7;
          d[(s + j) % N] += e * vol * (1 - j / n) ** 2;
        }
      }
    if (name === 'rain') for (let i = 0; i < 260; i++) drop(at(), 1500 + Math.random() * 2600, 900, 0.012 + Math.random() * 0.02, 0.05 + Math.random() * 0.13);
    if (name === 'water') for (let i = 0; i < 60; i++) drop(at(), 260 + Math.random() * 500, 700 + Math.random() * 700, 0.05 + Math.random() * 0.07, 0.05 + Math.random() * 0.09);
    if (name === 'night')
      for (let i = 0; i < 5; i++) {
        // Crickets, in bursts.
        const s = at();
        const f = 3900 + Math.random() * 900;
        const vol = 0.025 + Math.random() * 0.03;
        for (let k = 0; k < 14; k++) drop(s + Math.floor(k * sr * 0.052), f, f * 1.01, 0.03, vol);
      }
  }
  return buf;
}
