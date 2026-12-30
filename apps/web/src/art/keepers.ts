import type { Role } from '@lantern/shared';
import { INK, blob, ink, mix, poly, rgba, seeded, shape, trace, wash, type Ctx, type P } from './brush';
import { ROLE } from './palettes';

export type View = 'front' | 'back' | 'side';

/** Draws a keeper with their feet at (0,0), about 70 units tall. `step` 0..1 drives the walking sway. */
export function drawKeeper(ctx: Ctx, role: Role, view: View, step = 0, seed = 5): void {
  const r = seeded(seed + view.length * 13);
  const { color, dark } = ROLE[role];
  const sw = Math.sin(step * Math.PI * 2);
  const cw = Math.cos(step * Math.PI * 2);
  const side = view === 'side' ? 1 : 0;
  const light = mix(color, '#fff1cf', 0.5);

  // Feet.
  for (const s of [-1, 1]) {
    const lift = Math.max(0, s * sw) * 5;
    shape(ctx, blob(s * 7 + side * s * sw * 6, -3 - lift, 6, 4, r, 0.05, 10), '#4a3a3a', r, { line: 1.6, blooms: 0 });
  }

  if (role === 'moth') wings(ctx, view, sw, r, color, dark);
  if (role === 'warden' && view !== 'front') shield(ctx, view === 'side' ? -13 : 0, -27, r);

  // Cloak: a bell that swings with each step.
  const wide = role === 'warden' ? 23 : role === 'moth' ? 16 : 19;
  const hem = sw * 3;
  const cloak: P[] = [
    [-8, -50], [-13 - (role === 'warden' ? 5 : 0), -40], [-wide + 2, -24], [-wide - 1 + hem * 0.4, -9], [-wide * 0.6 + hem, -5 - cw * 1.5],
    [-3 + hem, -8 + cw], [wide * 0.45 + hem, -5 + cw * 1.5], [wide + 1 + hem * 0.4, -9], [wide - 2, -24], [13 + (role === 'warden' ? 5 : 0), -40], [8, -50],
  ];
  shape(ctx, cloak, color, r, { line: 2.6, shade: dark, light, blooms: 3 });
  for (const fx of [-7, 1, 8]) ink(ctx, [[fx, -38], [fx * 1.35 + hem * 0.5, -22], [fx * 1.6 + hem, -10]], 1.3, r, { a: 0.5, color: dark });

  // Chest details carry the role even in plain ink.
  if (role === 'ember' && view !== 'back') {
    ink(ctx, [[-13, -38], [0, -29], [14, -21]], 3.4, r, { color: '#4b2a1e' });
    for (const k of [0.25, 0.55, 0.85]) shape(ctx, blob(-13 + 27 * k, -37 + 17 * k + 3, 3.4, 4.6, r, 0.05, 9), '#f7bd3c', r, { line: 1.4, blooms: 0 });
  }
  if (role === 'weaver') {
    ink(ctx, [[-16, -20], [0, -15], [16, -20]], 2, r, { color: '#f4e3b2' });
    ink(ctx, [[-17, -15], [0, -10], [17, -15]], 1.6, r, { color: '#f4e3b2', a: 0.8 });
  }
  if (role === 'warden' && view === 'front') {
    ink(ctx, [[-16, -36], [0, -31], [16, -36]], 3, r, { color: '#e7d9a8' });
    shield(ctx, 15, -22, r, 0.72);
  }

  // Hood.
  const hx = side * 2;
  let hood: P[];
  if (role === 'ember') hood = [[-16, -48], [-17, -60], [-10, -71], [-1, -78], [6 - sw * 2, -90], [8, -78], [14, -68], [17, -57], [14, -46], [0, -42]];
  else if (role === 'warden') hood = [[-15, -46], [-18, -58], [-15, -70], [-5, -75], [5, -75], [15, -70], [18, -58], [15, -46], [0, -42]];
  else hood = [[-14, -47], [-16, -58], [-11, -69], [0, -74], [11, -69], [16, -58], [14, -47], [0, -42]];
  shape(ctx, hood.map(([x, y]) => [x + hx, y] as P), color, r, { line: 2.7, shade: dark, light, blooms: 2 });
  if (role === 'warden') ink(ctx, [[hx, -74], [hx, -84], [hx + 5, -90]], 4, r, { color: '#e7d9a8' });

  if (view !== 'back') {
    const fx = hx + side * 5;
    const face = blob(fx, -56, view === 'side' ? 9 : 11, 9.5, r, 0.04, 12);
    trace(ctx, face);
    ctx.fillStyle = '#1b1722';
    ctx.fill();
    ink(ctx, face, 1.5, r, { closed: true });
    for (const s of view === 'side' ? [0.4] : [-1, 1]) {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.ellipse(fx + s * 4.3, -56, 2.1, 3.1, 0, 0, 6.28);
      ctx.fill();
    }
  } else ink(ctx, [[hx - 5, -66], [hx, -56], [hx - 1, -46]], 1.4, r, { color: dark, a: 0.6 });

  if (role === 'weaver') {
    // A broad spool hat with a loose thread.
    shape(ctx, blob(hx, -67, 27, 7.5, r, 0.03, 16), '#f0dba2', r, { line: 2.4, shade: '#a77f3f', blooms: 2 });
    shape(ctx, [[hx - 11, -69], [hx - 9, -81], [hx, -84], [hx + 9, -81], [hx + 11, -69], [hx, -66]], color, r, { line: 2.2, shade: dark, light, blooms: 1 });
    for (const y of [-78, -73]) ink(ctx, [[hx - 10, y], [hx, y + 2], [hx + 10, y]], 1.4, r, { color: '#f4e3b2' });
    ink(ctx, [[hx + 24, -67], [hx + 30 + sw * 3, -52], [hx + 25 + sw * 5, -40]], 1.5, r, { color: '#f0dba2' });
  }
  if (role === 'moth') {
    for (const s of [-1, 1]) {
      const pts: P[] = [[hx + s * 5, -72], [hx + s * 12, -84], [hx + s * 21 + sw, -90]];
      ink(ctx, pts, 2.2, r);
      for (let i = 0; i < 5; i++) ink(ctx, [[hx + s * (9 + i * 2.6), -79 - i * 2.3], [hx + s * (14 + i * 2.6), -76 - i * 2.6]], 1.2, r, { a: 0.8 });
    }
    shape(ctx, blob(hx, -44, 13, 5.5, r, 0.16, 14), '#fff4e6', r, { line: 1.6, blooms: 0 });
  }
}

function wings(ctx: Ctx, view: View, sw: number, r: () => number, color: string, dark: string): void {
  const sides = view === 'side' ? [-1] : [-1, 1];
  for (const s of sides) {
    const f = view === 'side' ? 1.1 : 1;
    const o = sw * 2.5;
    shape(ctx, [[s * 6, -46], [s * 22 * f, -58 - o], [s * 35 * f, -48 - o], [s * 33 * f, -33], [s * 20 * f, -24], [s * 8, -30]], mix(color, '#fff3e0', 0.35), r, { line: 2.3, shade: dark, blooms: 3 });
    shape(ctx, [[s * 8, -32], [s * 24 * f, -28], [s * 28 * f, -14 + o], [s * 17 * f, -7 + o], [s * 7, -18]], color, r, { line: 2.1, shade: dark, blooms: 2 });
    shape(ctx, blob(s * 25 * f, -45 - o, 5, 5, r, 0.05, 10), '#7a2f52', r, { line: 1.5, blooms: 0 });
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(s * 25 * f, -45 - o, 1.9, 0, 6.28);
    ctx.fill();
  }
}
function shield(ctx: Ctx, x: number, y: number, r: () => number, k = 1): void {
  const p: P[] = [[x - 13 * k, y - 14 * k], [x, y - 18 * k], [x + 13 * k, y - 14 * k], [x + 12 * k, y + 4 * k], [x, y + 17 * k], [x - 12 * k, y + 4 * k]];
  shape(ctx, p, '#e7d9a8', r, { line: 2.4, shade: '#8f7a42', blooms: 2 });
  ink(ctx, [[x, y - 14 * k], [x, y + 12 * k]], 2, r, { color: '#2f63c4' });
  ink(ctx, [[x - 9 * k, y - 4 * k], [x + 9 * k, y - 4 * k]], 2, r, { color: '#2f63c4' });
}

/** The lantern: a glass gourd in a bent-wire cage. `fuel` sets the height of the flame. */
export function drawLantern(ctx: Ctx, glass: string, lit = 1, seed = 3): void {
  const r = seeded(seed);
  ink(ctx, [[-9, -30], [-5, -41], [0, -44], [5, -41], [9, -30]], 2.2, r);
  shape(ctx, blob(0, -17, 13, 15, r, 0.03, 14), glass, r, { line: 2.4, a: 0.9, blooms: 2 });
  if (lit > 0) {
    const f = 6 + lit * 8;
    trace(ctx, [[-4, -11], [-3, -15], [0, -11 - f], [3, -15], [4, -11], [0, -7]]);
    ctx.fillStyle = '#fff7d6';
    ctx.fill();
  }
  for (const x of [-7, 0, 7]) ink(ctx, [[x * 0.7, -30], [x * 1.3, -17], [x * 0.7, -4]], 1.5, r, { a: 0.85 });
  shape(ctx, poly([[-10, -34], [10, -34], [8, -29], [-8, -29]], r, 0.6), '#7a4a2a', r, { line: 1.8, blooms: 0 });
  shape(ctx, poly([[-9, -5], [9, -5], [11, 0], [-11, 0]], r, 0.6), '#7a4a2a', r, { line: 1.8, blooms: 0 });
}

/** Colour-blind-safe role marks: flame, spool, shield, wing. Centred, radius about 10. */
export function drawMark(ctx: Ctx, role: Role, size: number, o: { fill?: string; line?: string } = {}): void {
  const k = size / 10;
  const s = (pts: P[]) => pts.map(([x, y]) => [x * k, y * k] as P);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.8 * k;
  ctx.strokeStyle = o.line ?? INK;
  ctx.fillStyle = o.fill ?? ROLE[role].color;
  if (role === 'ember') trace(ctx, s([[0, 9], [-7, 5], [-7, -1], [-2, -4], [0, -11], [4, -5], [7, 0], [6, 6]]));
  else if (role === 'weaver') {
    ctx.beginPath();
    ctx.arc(0, 0, 8.4 * k, 0, 6.28);
  } else if (role === 'warden') {
    ctx.beginPath();
    s([[-8, -8], [8, -8], [8, 2], [0, 10], [-8, 2]]).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  } else {
    ctx.beginPath();
    s([[0, -10], [9, 0], [0, 10], [-9, 0]]).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  if (role === 'weaver') {
    ctx.beginPath();
    ctx.arc(0, 0, 3.2 * k, 0, 6.28);
    ctx.stroke();
  }
  ctx.restore();
}

/** Shadows are spilled ink with a hungry middle. */
export function drawShadow(ctx: Ctx, kind: 'stalker' | 'snuffer', phase: number): void {
  const r = seeded(kind === 'stalker' ? 11 : 29);
  const w = Math.sin(phase * 6.28);
  if (kind === 'stalker') {
    for (let i = 0; i < 6; i++) {
      const a = 0.5 + i * 0.42;
      ink(ctx, [[Math.cos(a) * 14, 4 + Math.sin(a) * 8], [Math.cos(a) * 26 + w * 4, 18 + Math.sin(a) * 9], [Math.cos(a) * 30 - w * 6, 30 + Math.sin(a + w * 0.3) * 8]], 6, r, { color: '#0b0a12' });
    }
    trace(ctx, blob(0, -6 + w * 1.5, 22, 28, r, 0.14, 16));
  } else {
    for (const s of [-1, 1]) ink(ctx, [[s * 12, 0], [s * 32, -10 - w * 8], [s * 40, 6 + w * 5]], 7, r, { color: '#0b0a12' });
    trace(ctx, blob(0, 0, 25, 17 + w * 2, r, 0.18, 16));
  }
  ctx.fillStyle = rgba('#0b0a12', 0.97);
  ctx.fill();
  if (kind === 'stalker') {
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#f5f0e4';
      ctx.beginPath();
      ctx.ellipse(s * 7, -13, 3, 5.6, s * 0.28, 0, 6.28);
      ctx.fill();
    }
  } else {
    // One wide, blowing mouth.
    ctx.fillStyle = '#f5f0e4';
    ctx.beginPath();
    ctx.ellipse(0, 1, 9, 5.5 + w, 0, 0, 6.28);
    ctx.fill();
    ctx.fillStyle = '#0b0a12';
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 6, 3.4 + w, 0, 0, 6.28);
    ctx.fill();
  }
}

export function drawBoss(ctx: Ctx, kind: 'stag' | 'eel' | 'moth' | 'master', phase: number): void {
  if (kind === 'master') return ringmaster(ctx, phase);
  const w = Math.sin(phase * 6.28);
  const r = seeded(77);
  const D = '#0c0b14';
  if (kind === 'stag') {
    for (const [x, l] of [[-30, 1], [-16, -1], [18, 1], [32, -1]] as const) ink(ctx, [[x, 10], [x + l * w * 7, 34], [x + l * w * 11, 56]], 10, r, { color: D, taper: false });
    trace(ctx, blob(0, 0, 50, 30, r, 0.12, 20));
    ctx.fillStyle = D;
    ctx.fill();
    trace(ctx, [[30, -14], [46, -46], [62, -52], [74, -38], [60, -26], [44, 6]]);
    ctx.fill();
    for (const s of [0, 1]) {
      const bx = 50 + s * 9;
      ink(ctx, [[bx, -48], [bx - 14 + s * 22, -74], [bx - 24 + s * 46, -92 + w * 2]], 6, r, { color: D });
      ink(ctx, [[bx - 8 + s * 14, -66], [bx - 28 + s * 34, -70]], 4.5, r, { color: D });
      ink(ctx, [[bx - 15 + s * 26, -80], [bx - 34 + s * 60, -78]], 4, r, { color: D });
      ink(ctx, [[bx - 20 + s * 34, -86], [bx - 16 + s * 24, -104]], 4, r, { color: D });
    }
    // Colour it swallowed shows through its ribs.
    for (let i = 0; i < 5; i++) ink(ctx, [[-26 + i * 12, -14], [-30 + i * 12, 2], [-24 + i * 12, 16]], 3.4, r, { color: ['#d9432f', '#f2b233', '#5a9b3f', '#2f7f86', '#f2b233'][i] });
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(62, -40, 3.6, 4.4, 0, 0, 6.28);
    ctx.fill();
  } else if (kind === 'eel') {
    const spine: P[] = Array.from({ length: 9 }, (_, i) => [-86 + i * 19, Math.sin(i * 0.95 + phase * 6.28) * 15] as P);
    for (let i = 0; i < spine.length; i++) {
      const k = 9 + 17 * Math.sin(((i + 1) / 10) * Math.PI * 0.72);
      trace(ctx, blob(spine[i][0], spine[i][1], 16, k, r, 0.08, 12));
      ctx.fillStyle = D;
      ctx.fill();
      if (i > 0 && i < 8) {
        ink(ctx, [[spine[i][0], spine[i][1] - k], [spine[i][0] - 9, spine[i][1] - k - 13]], 4, r, { color: D });
        wash(ctx, blob(spine[i][0], spine[i][1] + k * 0.25, 5, 5, r, 0.08, 10), i % 2 ? '#39c4b8' : '#e9b949', r, { blooms: 0 });
      }
    }
    const h = spine[8];
    trace(ctx, [[h[0] - 10, h[1] - 25], [h[0] + 18, h[1] - 21], [h[0] + 46, h[1] - 4], [h[0] + 46, h[1] + 7], [h[0] + 16, h[1] + 23], [h[0] - 10, h[1] + 24]]);
    ctx.fillStyle = D;
    ctx.fill();
    ink(ctx, [[h[0] + 44, h[1] + 4], [h[0] + 26, h[1] + 9 + w * 2], [h[0] + 10, h[1] + 10]], 2.4, r, { color: '#f5f0e4' });
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(h[0] + 16, h[1] - 8, 5, 6, 0, 0, 6.28);
    ctx.fill();
  } else {
    for (const s of [-1, 1]) {
      const f = 1 - Math.abs(w) * 0.16;
      shape(ctx, [[s * 8, -10], [s * 44 * f, -62], [s * 88 * f, -56], [s * 82 * f, -14], [s * 46 * f, 8], [s * 10, 8]], '#a9d8ea', r, { line: 4, shade: '#2b4f7c', a: 0.88, blooms: 6 });
      shape(ctx, [[s * 9, 8], [s * 46 * f, 12], [s * 62 * f, 42], [s * 34 * f, 58], [s * 10, 28]], '#f0b7bb', r, { line: 3.6, shade: '#7c3550', a: 0.88, blooms: 4 });
      for (const [a, b, c, d] of [[14, -8, 74, -48], [14, -4, 78, -22], [14, 10, 48, 44]]) ink(ctx, [[s * a, b], [s * ((a + c) / 2) * f, (b + d) / 2 - 4], [s * c * f, d]], 2.4, r, { color: D });
      shape(ctx, blob(s * 58 * f, -36, 10, 10, r, 0.06, 12), D, r, { line: 0, blooms: 0 });
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(s * 58 * f, -36, 3.6, 0, 6.28);
      ctx.fill();
      ink(ctx, [[s * 4, -30], [s * 14, -56], [s * 28, -68 + w * 2]], 3, r, { color: D });
    }
    trace(ctx, blob(0, 0, 13, 36, r, 0.08, 16));
    ctx.fillStyle = D;
    ctx.fill();
  }
}

const WAX = '#dcd3b4';
const WAX_DARK = '#6d6473';
/** Tallow: a keeper of cold wax with a dead wick on his head. Feet at (0,0), about 170 units tall. */
export function drawTallow(ctx: Ctx, phase: number, reach: boolean): void {
  const r = seeded(91);
  const w = Math.sin(phase * 6.283);
  const D = '#121019';
  // A coat that never quite reaches the floor.
  const coat: P[] = [[-13, -118], [-22, -90], [-24, -50], [-31 + w * 3, -8], [-18, -14 + w * 2], [-10 + w * 2, 2], [0, -10], [11 + w * 2, 3], [19, -13 - w * 2], [30 + w * 3, -6], [24, -52], [22, -90], [13, -118]];
  trace(ctx, coat);
  ctx.fillStyle = D;
  ctx.fill();
  for (const x of [-12, 0, 11]) ink(ctx, [[x * 0.6, -108], [x, -60], [x * 1.5 + w * 2, -14]], 1.6, r, { color: '#4b4658', a: 0.9 });
  // Wax has run down the collar and set.
  shape(ctx, [[-17, -122], [-20, -108], [-16, -92], [-12, -104], [-7, -84], [-2, -103], [4, -90], [8, -105], [13, -80], [17, -106], [18, -121], [0, -127]], WAX, r, { line: 2.2, shade: WAX_DARK, blooms: 3 });
  // Arms that are far too long.
  for (const s of [-1, 1]) {
    const hand: P = reach ? [s * 38 + w * 3, -128 - s * w * 4] : [s * 35 + w * 2, -34 + s * w * 3];
    const elbow: P = reach ? [s * 40, -92] : [s * 33, -78];
    ink(ctx, [[s * 14, -112], elbow, hand], 9, r, { color: D, taper: false });
    for (let k = -2; k <= 2; k++) {
      const a = (reach ? -Math.PI / 2 : Math.PI / 2) + k * 0.3 + s * 0.12;
      ink(ctx, [hand, [hand[0] + Math.cos(a) * 11, hand[1] + Math.sin(a) * 11], [hand[0] + Math.cos(a + k * 0.09) * 23, hand[1] + Math.sin(a + k * 0.09) * 23]], 3.6, r, { color: WAX, taper: false });
    }
  }
  tallowHead(ctx, 0, -138, 1, w, reach);
}
function tallowHead(ctx: Ctx, x: number, y: number, k: number, w: number, open: boolean): void {
  const r = seeded(17);
  const q = (pts: P[]) => pts.map(([a, b]) => [x + a * k, y + b * k] as P);
  shape(ctx, q([[-15, 18], [-17, 0], [-19, -14], [-14, -21], [-7, -17], [-2, -24], [6, -19], [13, -23], [18, -12], [16, 2], [15, 19], [9, 27], [5, 20], [0, 30], [-6, 21], [-11, 26]]), WAX, r, { line: 2.6 * k ** 0.5, shade: WAX_DARK, light: '#fffbe6', blooms: 5 });
  // Drips.
  for (const [a, b, l] of [[-12, -8, 13], [11, -9, 19], [3, -14, 8]] as const) ink(ctx, q([[a, b], [a + 0.6, b + l * 0.6], [a, b + l]]), 3.4 * k, r, { color: '#f4eed6', taper: false });
  for (const s of [-1, 1]) {
    trace(ctx, blob(x + s * 6.6 * k, y + 1 * k, 4.2 * k, (open ? 7.4 : 6) * k, r, 0.12, 12));
    ctx.fillStyle = '#0a0910';
    ctx.fill();
    ink(ctx, q([[s * 6.6, 6], [s * 7.4, 13], [s * 6.4, 19]]), 2 * k, r, { color: '#0a0910', a: 0.85 });
    ctx.fillStyle = '#fff6d2';
    ctx.beginPath();
    ctx.arc(x + s * 6.6 * k, y + 1.6 * k, 1.15 * k, 0, 6.283);
    ctx.fill();
  }
  trace(ctx, blob(x + 0.5 * k, y + (open ? 16 : 14) * k, (open ? 5.6 : 4) * k, (open ? 7.5 : 1.6) * k, r, 0.1, 12));
  ctx.fillStyle = '#0a0910';
  ctx.fill();
  // The dead wick, and a last thread of smoke.
  ink(ctx, q([[1, -20], [2, -29], [6, -35]]), 3.6 * k, r, { color: '#17151d', taper: false });
  ink(ctx, q([[6, -36], [2 + w * 4, -46], [9 - w * 3, -56], [4 + w * 5, -68]]), 2 * k, r, { color: '#b9b3c4', a: 0.6 });
}
/** Only his face, large enough to fill a screen for a moment. Centred. */
export function drawTallowFace(ctx: Ctx): void {
  tallowHead(ctx, 0, 0, 7, 0.4, true);
}

/** Hands reaching up out of the ground. Base at (0,0). */
export function drawHands(ctx: Ctx, phase: number): void {
  const r = seeded(37);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    const x = Math.cos(a) * 21;
    const y = Math.sin(a) * 9;
    const h = 28 + (i % 3) * 7 + Math.sin(phase * 6.283 + i * 1.9) * 5;
    const tx = x * 0.42 + Math.sin(phase * 6.283 + i) * 3;
    ink(ctx, [[x, y], [x * 1.18, y - h * 0.5], [tx, y - h]], 7.5, r, { color: '#0b0a12', taper: false });
    for (let k = -1; k <= 1; k++) ink(ctx, [[tx, y - h], [tx + k * 5, y - h - 6], [tx + k * 4 - x * 0.14, y - h - 12]], 3.2, r, { color: '#0b0a12', taper: false });
  }
}
/** A black puddle with fingertips just under the surface. */
export function drawPuddle(ctx: Ctx): void {
  const r = seeded(43);
  trace(ctx, blob(0, 0, 31, 16, r, 0.16, 18));
  ctx.fillStyle = '#0e0c16';
  ctx.fill();
  ink(ctx, [[-20, -4], [-8, -9], [6, -8]], 2, r, { color: '#8d87a5', a: 0.8 });
  for (const [x, y] of [[-9, 3], [-4, 5], [2, 4], [7, 1]]) {
    ctx.fillStyle = '#2c2838';
    ctx.beginPath();
    ctx.ellipse(x, y, 2.6, 3.6, 0.2, 0, 6.283);
    ctx.fill();
  }
}

/** The Ringmaster: a coat, a hat and gloves, with nobody inside. */
function ringmaster(ctx: Ctx, phase: number): void {
  const r = seeded(63);
  const w = Math.sin(phase * 6.283);
  const D = '#121019';
  for (const s of [-1, 1]) ink(ctx, [[s * 13, 18], [s * 17 + w * 5 * s, 44], [s * 22 + w * 7 * s, 62]], 9, r, { color: D, taper: false });
  shape(ctx, [[-30, -46], [-40, -8], [-52 - w * 4, 40], [-26, 30], [0, 42], [26, 30], [52 - w * 4, 40], [40, -8], [30, -46], [0, -52]], '#b8362f', r, { line: 4, shade: '#4f1414', blooms: 6 });
  shape(ctx, [[-13, -46], [-15, 8], [0, 18], [15, 8], [13, -46]], '#f6e8c8', r, { line: 2.8 });
  for (const y of [-30, -12, 4]) shape(ctx, blob(0, y, 4, 4, r, 0.05, 8), '#f2b233', r, { line: 1.5, blooms: 0 });
  for (const s of [-1, 1]) {
    const hx = s * (74 + w * 6);
    const hy = -52 - w * 12 * s;
    ink(ctx, [[s * 32, -34], [s * 56, -26], [hx, hy + 12]], 10, r, { color: '#8a2016', taper: false });
    shape(ctx, blob(hx, hy, 13, 14, r, 0.08, 12), '#fbf5e6', r, { line: 2.6 });
  }
  // Only a grin where the face should be.
  trace(ctx, blob(0, -70, 25, 23, r, 0.05, 16));
  ctx.fillStyle = D;
  ctx.fill();
  ink(ctx, [[-15, -68], [-7, -58 + w], [0, -56 + w], [8, -58 + w], [16, -69]], 5, r, { color: '#fbf5e6' });
  for (const s of [-1, 1]) ink(ctx, [[s * 5, -78], [s * 10, -82], [s * 15, -77]], 3.2, r, { color: '#ffc95e' });
  shape(ctx, blob(0, -88, 40, 8, r, 0.03, 16), '#1f1c28', r, { line: 3 });
  shape(ctx, poly([[-23, -90], [-27, -132], [27, -134], [23, -90]], r, 2), '#1f1c28', r, { line: 3.4, light: '#5a546a' });
  ink(ctx, [[-24, -98], [0, -95], [24, -98]], 7, r, { color: '#d8442a', taper: false });
}

/** A false friend showing what is under the hood. `open` runs 0..1. */
export function drawMaw(ctx: Ctx, open: number): void {
  const r = seeded(29);
  const k = open;
  shape(ctx, [[-20, 0], [-22, -34], [-19 - k * 9, -62], [-9 - k * 13, -84 - k * 12], [-2 - k * 5, -62 + k * 16], [0, -46 + k * 14], [2 + k * 5, -62 + k * 16], [9 + k * 13, -84 - k * 12], [19 + k * 9, -62], [22, -34], [20, 0], [0, 5]], '#5c5a66', r, { line: 3, shade: '#1b1926', blooms: 4 });
  trace(ctx, blob(0, -54, 8 + k * 13, 10 + k * 22, r, 0.1, 16));
  ctx.fillStyle = '#0a0910';
  ctx.fill();
  const n = 7;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const a = ((i + 0.5) / n - 0.5) * 2.5;
    const x = s * (8 + k * 12) * Math.cos(a);
    const y = -54 + (10 + k * 20) * Math.sin(a);
    ink(ctx, [[x, y], [x - s * (5 + k * 7), y + 1.5]], 3.4, r, { color: '#f5f0e4' });
  }
}
/** The same, filling the page. */
export function drawMawFace(ctx: Ctx): void {
  const r = seeded(31);
  shape(ctx, [[-120, 220], [-150, 40], [-140, -90], [-96, -210], [-40, -120], [0, -70], [40, -120], [96, -210], [140, -90], [150, 40], [120, 220], [0, 250]], '#57545f', r, { line: 12, shade: '#17151f', blooms: 8 });
  trace(ctx, blob(0, 30, 96, 150, r, 0.05, 26));
  ctx.fillStyle = '#08070d';
  ctx.fill();
  for (let i = 0; i < 11; i++) for (const s of [-1, 1]) {
    const a = ((i + 0.5) / 11 - 0.5) * 2.7;
    const x = s * 92 * Math.cos(a);
    const y = 30 + 142 * Math.sin(a);
    trace(ctx, [[x, y - 11], [x - s * (34 + (i % 3) * 9), y + 2], [x, y + 13]]);
    ctx.fillStyle = '#f5f0e4';
    ctx.fill();
  }
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#fff6d2';
    ctx.beginPath();
    ctx.arc(s * 104, -104, 9, 0, 6.283);
    ctx.fill();
  }
}

/** Where each role's hat sits, above the feet. */
export const HAT_AT: Record<Role, number> = { ember: -76, weaver: -83, warden: -74, moth: -73 };
/** Hats, drawn with the brim at (0,0). */
export function drawHat(ctx: Ctx, id: string): void {
  const r = seeded(id.length * 19 + id.charCodeAt(0));
  if (id === 'acorn') {
    shape(ctx, [[-17, 2], [-16, -8], [-6, -15], [6, -15], [16, -8], [17, 2], [0, 5]], '#8a5638', r, { line: 2.4 });
    for (const x of [-9, 0, 9]) ink(ctx, [[x, -11], [x * 1.2, 1]], 1.3, r, { a: 0.6 });
    ink(ctx, [[0, -14], [4, -23]], 3.4, r);
  } else if (id === 'pot') {
    shape(ctx, poly([[-17, 2], [-18, -16], [18, -17], [17, 2]], r, 1), '#8d97a3', r, { line: 2.6, light: '#e6edf2' });
    ink(ctx, [[-21, 1], [0, 4], [21, 1]], 4, r, { taper: false });
    ink(ctx, [[17, -10], [36, -13]], 5, r, { taper: false });
  } else if (id === 'frog') {
    shape(ctx, blob(0, -7, 13, 9, r, 0.04, 12), '#6bab46', r, { line: 2.2, light: '#d5e88a' });
    for (const s of [-1, 1]) {
      shape(ctx, blob(s * 6, -16, 4.6, 4.6, r, 0.03, 9), '#8fc85a', r, { line: 1.8, blooms: 0 });
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(s * 6.4, -16, 1.9, 0, 6.283);
      ctx.fill();
    }
    ink(ctx, [[-6, -6], [0, -3], [6, -6]], 1.8, r);
  } else if (id === 'crown') {
    shape(ctx, poly([[-16, 2], [-18, -16], [-9, -8], [0, -20], [9, -8], [18, -16], [16, 2]], r, 0.8), '#f2b233', r, { line: 2.4, light: '#fff0a8' });
    for (const x of [-9, 0, 9]) shape(ctx, blob(x, -3, 2.4, 2.4, r, 0.05, 7), '#d8442a', r, { line: 1, blooms: 0 });
  } else if (id === 'mushroom') {
    shape(ctx, [[-22, 1], [-17, -13], [0, -20], [17, -13], [22, 1], [0, 5]], '#d9432f', r, { line: 2.6 });
    for (const [x, y] of [[-9, -7], [3, -12], [11, -4]]) shape(ctx, blob(x, y, 3.4, 2.8, r, 0.1, 8), '#fff6de', r, { line: 0, blooms: 0 });
  } else if (id === 'fish') {
    shape(ctx, [[-19, -9], [-6, -19], [11, -16], [17, -9], [11, -2], [-6, 0]], '#36a3a0', r, { line: 2.4, light: '#d8f3e6' });
    shape(ctx, [[-17, -9], [-29, -17], [-27, -2]], '#e8604c', r, { line: 2.2, blooms: 1 });
    ctx.fillStyle = '#fff6d2';
    ctx.beginPath();
    ctx.arc(8, -11, 3.8, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(8.6, -11, 1.8, 0, 6.283);
    ctx.fill();
    ink(ctx, [[14, -5], [11, -4]], 1.8, r);
  } else if (id === 'icicle') {
    for (const [x, h] of [[-13, 15], [-5, 23], [4, 27], [13, 17]] as const) shape(ctx, poly([[x - 5, 2], [x, -h], [x + 5, 2]], r, 0.6), '#a7d8ea', r, { line: 2.2, light: '#ffffff', shade: '#3d7ea8', blooms: 1 });
  } else if (id === 'party') {
    shape(ctx, poly([[-13, 2], [1, -34], [14, 1]], r, 0.8), '#36a3a0', r, { line: 2.4 });
    for (const [x, y] of [[-4, -7], [5, -12], [0, -21]]) shape(ctx, blob(x, y, 3, 3, r, 0.05, 8), '#f2b233', r, { line: 0, blooms: 0 });
    shape(ctx, blob(1, -35, 5.5, 5.5, r, 0.25, 10), '#d8442a', r, { line: 1.8, blooms: 0 });
  } else if (id === 'candle') {
    shape(ctx, poly([[-8, 2], [-8, -18], [8, -19], [8, 2]], r, 0.8), '#f3e8c6', r, { line: 2.3 });
    ink(ctx, [[-6, -17], [-6, -8]], 3, r, { color: '#fffbe6', taper: false });
    shape(ctx, [[-5, -21], [0, -38], [6, -21], [0, -17]], '#f7a92c', r, { line: 1.8, light: '#fff6d2', blooms: 0 });
  }
}
