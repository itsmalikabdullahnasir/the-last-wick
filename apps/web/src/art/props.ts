import type { Region } from '@lantern/shared';
import { INK, blob, dots, ink, mix, poly, rgba, shape, trace, wash, type Ctx, type P, type Rnd } from './brush';
import { PALETTES } from './palettes';

type Draw = (ctx: Ctx, r: Rnd) => void;
export interface PropDef { w: number; h: number; draw: Draw }
const pick = <A,>(r: Rnd, a: A[]): A => a[Math.floor(r() * a.length)];

/* All props are drawn with their base at (0,0). */

export function tree(ctx: Ctx, r: Rnd, h = 150, tones = PALETTES.forest.wall): void {
  const lean = (r() - 0.5) * 22;
  shape(ctx, [[-11, 0], [-7, -h * 0.3], [-6 + lean * 0.5, -h * 0.55], [6 + lean * 0.5, -h * 0.55], [8, -h * 0.3], [13, 0], [2, 3]], '#8a5638', r, { line: 3, shade: '#3b2130', blooms: 3 });
  ink(ctx, [[-2, -6], [1, -h * 0.25], [lean * 0.4, -h * 0.5]], 1.6, r, { a: 0.6 });
  const n = 5;
  const c = [...Array(n)].map((_, i) => ({ x: lean + Math.cos((i / n) * 6.28 + r()) * h * 0.2, y: -h * 0.68 + Math.sin((i / n) * 6.28) * h * 0.14, s: h * (0.2 + r() * 0.08) }));
  c.sort((a, b) => a.y - b.y);
  for (const b of c) {
    const t = pick(r, tones);
    shape(ctx, blob(b.x, b.y, b.s * 1.12, b.s, r, 0.17, 15), t, r, { line: 3, light: mix(t, '#ffe58a', 0.55), blooms: 5 });
    for (let k = 0; k < 4; k++) {
      const a = r() * 6.28;
      const x = b.x + Math.cos(a) * b.s * 0.55;
      const y = b.y + Math.sin(a) * b.s * 0.5;
      ink(ctx, [[x - 6, y], [x, y - 5], [x + 6, y + 1]], 1.6, r, { a: 0.6 });
    }
  }
  if (r() < 0.6) dots(ctx, lean, -h * 0.68, h * 0.26, 9, pick(r, ['#f2b233', '#e8604c', '#ffe58a']), r, 3.4);
}
function pine(ctx: Ctx, r: Rnd): void {
  const h = 165;
  shape(ctx, [[-6, 0], [-4, -40], [4, -40], [7, 0], [0, 3]], '#7b4a35', r, { line: 2.6 });
  for (let i = 0; i < 4; i++) {
    const y = -26 - i * 32;
    const w = 50 - i * 10;
    const t = pick(r, PALETTES.forest.wall);
    shape(ctx, [[-w, y], [-w * 0.45, y - 22], [0, y - 48], [w * 0.45, y - 22], [w, y], [w * 0.4, y + 7], [0, y + 2], [-w * 0.4, y + 8]], t, r, { line: 2.8, light: mix(t, '#f5e08a', 0.5) });
  }
  void h;
}
function mushroom(ctx: Ctx, r: Rnd, s = 1): void {
  shape(ctx, [[-6 * s, 0], [-4 * s, -20 * s], [4 * s, -20 * s], [7 * s, 0], [0, 3 * s]], '#f3e3c3', r, { line: 2 });
  shape(ctx, [[-22 * s, -18 * s], [-17 * s, -34 * s], [0, -42 * s], [17 * s, -34 * s], [22 * s, -18 * s], [0, -14 * s]], pick(r, ['#d9432f', '#e8792f', '#c93a56']), r, { line: 2.6 });
  dots(ctx, 0, -29 * s, 13 * s, 6, '#fff6de', r, 3 * s);
}
function fern(ctx: Ctx, r: Rnd): void {
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.36 + (r() - 0.5) * 0.15;
    const l = 30 + r() * 16;
    const col = pick(r, ['#3f8f4c', '#6bab46', '#1f7a5e']);
    const tip: P = [Math.cos(a) * l, Math.sin(a) * l + Math.abs(i - 3) * 3];
    ink(ctx, [[0, 0], [tip[0] * 0.5, tip[1] * 0.62], tip], 7, r, { color: col });
    ink(ctx, [[0, 0], [tip[0] * 0.5, tip[1] * 0.62], tip], 1.4, r, { a: 0.75 });
  }
}
function flowers(ctx: Ctx, r: Rnd, cols = ['#e8556a', '#f2b233', '#fff2d8']): void {
  for (let i = 0; i < 4; i++) {
    const x = (r() - 0.5) * 40;
    const y = -10 - r() * 18;
    ink(ctx, [[x * 0.6, 0], [x, y]], 1.8, r, { color: '#2c6b45' });
    const c = pick(r, cols);
    for (let k = 0; k < 5; k++) wash(ctx, blob(x + Math.cos(k * 1.257) * 4, y + Math.sin(k * 1.257) * 4, 3.6, 3.6, r, 0.05, 8), c, r, { blooms: 0 });
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, 6.28);
    ctx.fill();
  }
}
function stump(ctx: Ctx, r: Rnd): void {
  shape(ctx, [[-24, 0], [-19, -24], [19, -24], [26, 0], [0, 6]], '#8a5638', r, { line: 2.8 });
  shape(ctx, blob(0, -25, 20, 8, r, 0.04, 14), '#e6c08a', r, { line: 2.2 });
  ink(ctx, blob(0, -25, 11, 4, r, 0.05, 10), 1.2, r, { closed: true, a: 0.6 });
}

function book(ctx: Ctx, r: Rnd, x: number, y: number, w: number, h: number, c: string): void {
  shape(ctx, poly([[x, y], [x + w, y + (r() - 0.5) * 3], [x + w, y + h], [x, y + h]], r), c, r, { line: 2, blooms: 2 });
  ink(ctx, [[x + 4, y + h * 0.3], [x + w - 4, y + h * 0.3]], 1.4, r, { color: '#f3dfae', a: 0.9 });
}
const BOOKS = ['#b8452f', '#27808c', '#d9983a', '#7d3b2d', '#e9ddb8', '#3b5f8f', '#5f8d55'];
function bookPile(ctx: Ctx, r: Rnd, n = 6): void {
  let y = 0;
  for (let i = 0; i < n; i++) {
    const w = 62 - i * 3 + r() * 12;
    const h = 12 + r() * 7;
    y -= h;
    book(ctx, r, -w / 2 + (r() - 0.5) * 10, y, w, h, pick(r, BOOKS));
  }
}
function shelf(ctx: Ctx, r: Rnd): void {
  const w = 104;
  const h = 158;
  shape(ctx, poly([[-w / 2, 0], [-w / 2 + 3, -h], [w / 2 - 3, -h - 6], [w / 2, 0]], r, 3), '#8b4f31', r, { line: 3.4, shade: '#3a1f28', blooms: 5 });
  for (let s = 0; s < 4; s++) {
    const y = -12 - s * 36;
    ctx.fillStyle = rgba('#2a1622', 0.85);
    ctx.fillRect(-w / 2 + 9, y - 28, w - 18, 27);
    let x = -w / 2 + 10;
    while (x < w / 2 - 16) {
      const bw = 6 + r() * 7;
      const bh = 17 + r() * 9;
      if (r() < 0.86) {
        const c = pick(r, BOOKS);
        shape(ctx, poly([[x, y], [x + 1, y - bh], [x + bw, y - bh], [x + bw, y]], r, 1), c, r, { line: 1.3, blooms: 0 });
      }
      x += bw + 0.8;
    }
    ink(ctx, [[-w / 2 + 6, y + 1], [w / 2 - 6, y]], 3, r);
  }
  if (r() < 0.6) coral(ctx, r, w / 2 - 14, -h, 0.7);
}
function coral(ctx: Ctx, r: Rnd, x = 0, y = 0, k = 1): void {
  const c = pick(r, ['#e8604c', '#f08a6b', '#e9b949', '#2aa7a0']);
  const grow = (x0: number, y0: number, a: number, l: number, w: number) => {
    const x1 = x0 + Math.cos(a) * l;
    const y1 = y0 + Math.sin(a) * l;
    ink(ctx, [[x0, y0], [(x0 + x1) / 2 + r() * 3, (y0 + y1) / 2], [x1, y1]], w + 2.6, r, { taper: false });
    ink(ctx, [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]], w, r, { color: c, taper: false });
    if (l > 9) for (const d of [-0.5, 0.45]) grow(x1, y1, a + d + (r() - 0.5) * 0.3, l * 0.68, w * 0.72);
  };
  grow(x, y, -Math.PI / 2, 20 * k, 8 * k);
}
function column(ctx: Ctx, r: Rnd): void {
  const h = 90 + r() * 60;
  shape(ctx, poly([[-19, 0], [-16, -h], [15, -h - 7], [19, 0]], r, 2), '#efe0bd', r, { line: 3, shade: '#8a7a68', blooms: 5 });
  for (const x of [-8, 0, 8]) ink(ctx, [[x, -8], [x * 0.95, -h + 8]], 1.5, r, { a: 0.5 });
  shape(ctx, poly([[-26, 0], [-24, -11], [24, -11], [26, 0]], r, 1.5), '#e0c995', r, { line: 2.6 });
  wash(ctx, blob(-6, -14, 16, 7, r, 0.2, 12), '#3f8f6a', r, { a: 0.7 });
}
function pages(ctx: Ctx, r: Rnd): void {
  for (let i = 0; i < 3; i++) {
    const x = (r() - 0.5) * 42;
    const y = -4 - r() * 14;
    shape(ctx, poly([[x - 11, y - 5], [x + 9, y - 9], [x + 12, y + 4], [x - 8, y + 8]], r, 2), '#fbf0d2', r, { line: 1.6 });
    for (const k of [-2, 1]) ink(ctx, [[x - 6, y + k], [x + 6, y + k - 2]], 0.9, r, { a: 0.6 });
  }
}
function lampPost(ctx: Ctx, r: Rnd): void {
  ink(ctx, [[0, 0], [2, -46], [-2, -82]], 5, r, { taper: false });
  shape(ctx, blob(-2, -92, 11, 13, r, 0.05, 12), '#e9b949', r, { line: 2.4 });
  shape(ctx, blob(0, -1, 14, 5, r, 0.05, 12), '#8b6b3a', r, { line: 2 });
}

function crystal(ctx: Ctx, r: Rnd, big = 1): void {
  const n = 3 + Math.floor(r() * 2);
  const parts = [...Array(n)].map((_, i) => ({ x: (i - (n - 1) / 2) * 24 * big + (r() - 0.5) * 8, h: (70 + r() * 75) * big, w: (15 + r() * 9) * big, l: (i - (n - 1) / 2) * 13 * big }));
  parts.sort((a, b) => b.h - a.h);
  for (const p of parts) {
    const c = pick(r, PALETTES.mountain.wall);
    const pts: P[] = [[p.x - p.w, 0], [p.x - p.w * 0.85 + p.l, -p.h * 0.76], [p.x + p.l * 1.4, -p.h], [p.x + p.w * 0.85 + p.l, -p.h * 0.7], [p.x + p.w, 0]];
    shape(ctx, poly(pts, r, 1.5), c, r, { line: 3, light: mix(c, '#ffffff', 0.72), shade: mix(c, '#1d3c70', 0.6), blooms: 5 });
    ink(ctx, [[p.x + p.l * 1.4, -p.h + 3], [p.x + p.w * 0.1 + p.l, -p.h * 0.6], [p.x + p.w * 0.2, -3]], 1.7, r, { a: 0.7 });
    ctx.save();
    trace(ctx, poly(pts, r, 0));
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.beginPath();
    ctx.moveTo(p.x - p.w * 0.7, 0);
    ctx.lineTo(p.x - p.w * 0.5 + p.l, -p.h * 0.72);
    ctx.lineTo(p.x - p.w * 0.12 + p.l, -p.h * 0.72);
    ctx.lineTo(p.x - p.w * 0.35, 0);
    ctx.fill();
    ctx.restore();
  }
}
function snowRock(ctx: Ctx, r: Rnd): void {
  shape(ctx, [[-32, 0], [-28, -24], [-8, -39], [15, -34], [31, -14], [33, 0], [0, 6]], '#8fa3b8', r, { line: 3, shade: '#3c4c70' });
  shape(ctx, [[-27, -23], [-8, -40], [15, -35], [28, -17], [12, -21], [0, -15], [-13, -22]], '#fdfdf8', r, { line: 2, shade: '#b9d8e6' });
}
function iceFlower(ctx: Ctx, r: Rnd): void {
  const c = pick(r, ['#e8556a', '#f7c65b', '#5fa9c9']);
  ink(ctx, [[0, 0], [2, -14], [0, -25]], 2.2, r, { color: '#3d7ea8' });
  for (let k = 0; k < 6; k++) {
    const a = k * 1.047;
    shape(ctx, [[0, -26], [Math.cos(a - 0.3) * 9, -26 + Math.sin(a - 0.3) * 7], [Math.cos(a) * 15, -26 + Math.sin(a) * 12], [Math.cos(a + 0.3) * 9, -26 + Math.sin(a + 0.3) * 7]], c, r, { line: 1.2, blooms: 0 });
  }
}
function cairn(ctx: Ctx, r: Rnd): void {
  let y = 0;
  for (const [w, h] of [[26, 11], [20, 9], [14, 8], [8, 6]]) {
    shape(ctx, blob((r() - 0.5) * 5, y - h, w, h, r, 0.07, 12), pick(r, ['#c9cfd6', '#e9d5c6', '#9fb4c4']), r, { line: 2.3 });
    y -= h * 1.75;
  }
  ink(ctx, [[0, y], [12, y - 16], [30, y - 12]], 1.8, r);
  for (let i = 0; i < 3; i++) shape(ctx, poly([[8 + i * 8, y - 14], [14 + i * 8, y - 14], [11 + i * 8, y - 4]], r, 1), ['#e8556a', '#f7c65b', '#5fa9c9'][i], r, { line: 1.1, blooms: 0 });
}

/* ---------- carnival ---------- */

function tent(ctx: Ctx, r: Rnd): void {
  const c = pick(r, ['#b8362f', '#2b7f86', '#d9982b']);
  const h = 118 + r() * 30;
  shape(ctx, [[-62, 0], [-56, -48], [-66, -56], [-30, -h * 0.78], [0, -h], [30, -h * 0.78], [66, -56], [56, -48], [62, 0], [0, 5]], '#f2e6c9', r, { line: 3.2, shade: '#8a6a58', blooms: 6 });
  for (const k of [-0.72, 0, 0.72]) {
    trace(ctx, poly([[k * 62 - 9, 0], [k * 60 - 9, -54], [k * 4 - 1, -h + 3], [k * 4 + 1, -h + 3], [k * 60 + 9, -54], [k * 62 + 9, 0]], r, 1));
    ctx.fillStyle = rgba(c, 0.88);
    ctx.fill();
  }
  ink(ctx, [[-66, -56], [-44, -47], [-22, -57], [0, -47], [22, -57], [44, -47], [66, -56]], 2.8, r);
  ink(ctx, [[-62, 0], [-56, -48], [-66, -56], [-30, -h * 0.78], [0, -h], [30, -h * 0.78], [66, -56], [56, -48], [62, 0]], 3, r, { taper: false });
  ink(ctx, [[0, -h], [1, -h - 18]], 3, r);
  shape(ctx, [[1, -h - 18], [20, -h - 13], [2, -h - 7]], '#f2b233', r, { line: 1.8, blooms: 0 });
}
function booth(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-36, 0], [-34, -96], [34, -98], [36, 0]], r, 2), '#2b7f86', r, { line: 3.2, shade: '#123c48', blooms: 5 });
  shape(ctx, poly([[-23, -46], [-22, -82], [22, -83], [23, -46]], r, 1.5), '#20222e', r, { line: 2.4, blooms: 1 });
  shape(ctx, poly([[-44, -92], [-36, -122], [36, -124], [44, -93]], r, 2), '#d8442a', r, { line: 3, shade: '#6a1d1a' });
  shape(ctx, poly([[-28, -44], [28, -45], [31, -36], [-31, -35]], r, 1), '#e9c186', r, { line: 2.4 });
  for (let i = -3; i <= 3; i++) shape(ctx, blob(i * 12, -92, 4.4, 4.4, r, 0.05, 8), '#ffe39a', r, { line: 1.3, blooms: 0 });
}
function horse(ctx: Ctx, r: Rnd): void {
  ink(ctx, [[0, 4], [1, -90], [0, -164]], 6.5, r, { taper: false });
  ink(ctx, [[0, 0], [1, -90], [0, -160]], 2.6, r, { color: '#f2b233', taper: false });
  const c = pick(r, ['#f6ead0', '#e9a28e', '#9ccfc6']);
  for (const [x, k] of [[-22, -8], [-13, 6], [15, 8], [24, -8]]) ink(ctx, [[x, -62], [x + k, -44], [x + k * 0.4, -30]], 7, r, { taper: false });
  shape(ctx, [[-32, -74], [-26, -92], [0, -96], [22, -94], [30, -118], [44, -124], [54, -112], [44, -104], [38, -82], [24, -62], [-20, -60]], c, r, { line: 3, shade: '#7c5560', blooms: 5 });
  shape(ctx, [[-10, -98], [8, -99], [12, -80], [-12, -78]], '#d8442a', r, { line: 2.2 });
  ink(ctx, [[28, -118], [22, -106], [16, -96]], 6, r, { color: '#d9982b' });
  ink(ctx, [[-32, -80], [-46, -76], [-44, -58]], 6, r, { color: '#d9982b' });
  shape(ctx, blob(0, 2, 20, 7, r, 0.05, 12), '#b8362f', r, { line: 2.4 });
}
function wheel(ctx: Ctx, r: Rnd): void {
  for (const s of [-1, 1]) ink(ctx, [[s * 34, 0], [s * 5, -100]], 7, r, { taper: false });
  ink(ctx, blob(0, -100, 62, 62, r, 0.01, 22), 5, r, { closed: true });
  ink(ctx, blob(0, -100, 50, 50, r, 0.01, 22), 2.4, r, { closed: true });
  for (let k = 0; k < 8; k++) {
    const a = k * 0.785 + 0.2;
    ink(ctx, [[0, -100], [Math.cos(a) * 60, -100 + Math.sin(a) * 60]], 2.6, r, { taper: false });
    shape(ctx, blob(Math.cos(a) * 64, -97 + Math.sin(a) * 64, 11, 9, r, 0.05, 10), ['#d8442a', '#f2b233', '#36a3a0', '#f6e8c8'][k % 4], r, { line: 2.2, blooms: 1 });
  }
}
function balloons(ctx: Ctx, r: Rnd): void {
  for (const [x, y, c] of [[-13, -46, '#d8442a'], [10, -58, '#f2b233'], [20, -38, '#36a3a0']] as const) {
    ink(ctx, [[0, 0], [x * 0.5, y * 0.4], [x, y + 11]], 1.5, r);
    shape(ctx, blob(x, y, 11, 13, r, 0.04, 12), c, r, { line: 2.2, light: '#fff3d8' });
  }
  shape(ctx, blob(0, 0, 8, 5, r, 0.1, 9), '#8b6a49', r, { line: 1.8 });
}
function popcorn(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-13, 0], [-17, -27], [17, -28], [13, 0]], r, 1), '#f6e8c8', r, { line: 2.4 });
  for (const x of [-9, 1, 11]) ink(ctx, [[x, -2], [x * 1.2, -26]], 4, r, { color: '#d8442a' });
  for (let i = 0; i < 8; i++) shape(ctx, blob(-14 + i * 4, -31 - (i % 3) * 5, 5, 4.4, r, 0.2, 8), '#fff3c8', r, { line: 1.3, blooms: 0 });
}
function tickets(ctx: Ctx, r: Rnd): void {
  for (let i = 0; i < 4; i++) {
    const x = (r() - 0.5) * 44;
    const y = -3 - r() * 12;
    shape(ctx, poly([[x - 9, y - 4], [x + 9, y - 6], [x + 10, y + 3], [x - 8, y + 5]], r, 1.5), pick(r, ['#f2b233', '#e9a28e', '#f6e8c8']), r, { line: 1.5, blooms: 0 });
  }
}

/* ---------- cellar ---------- */

function candle(ctx: Ctx, r: Rnd, x: number, h: number, w: number, lit = false): void {
  shape(ctx, [[x - w, 0], [x - w * 0.95, -h * 0.5], [x - w * 0.9, -h], [x - w * 0.2, -h - 4], [x + w * 0.9, -h + 2], [x + w, -h * 0.45], [x + w * 1.05, 0], [x, 4]], pick(r, ['#e9dcb4', '#d9c492', '#f3e8c6', '#cdb48a']), r, { line: 2.8, shade: '#7a6258', blooms: 4 });
  for (let k = 0; k < 3; k++) {
    const dx = (r() - 0.5) * w * 1.5;
    ink(ctx, [[x + dx, -h + 3], [x + dx, -h + 13 + r() * 18]], 4.5, r, { color: '#fbf3da', taper: false });
  }
  ink(ctx, [[x, -h - 3], [x + 1.5, -h - 13]], 2.6, r);
  if (lit) shape(ctx, [[x - 4, -h - 14], [x, -h - 30], [x + 5, -h - 13], [x + 1, -h - 9]], '#ffc95e', r, { line: 1.6, light: '#fff6d2', blooms: 0 });
}
function candles(ctx: Ctx, r: Rnd): void {
  const n = 4 + Math.floor(r() * 2);
  const c = [...Array(n)].map((_, i) => ({ x: (i - (n - 1) / 2) * 21 + (r() - 0.5) * 8, h: 54 + r() * 96, w: 10 + r() * 6 })).sort((a, b) => b.h - a.h);
  for (const k of c) candle(ctx, r, k.x, k.h, k.w);
}
function waxFall(ctx: Ctx, r: Rnd): void {
  shape(ctx, [[-42, 0], [-36, -52], [-44, -98], [-26, -142], [0, -154], [27, -140], [43, -92], [34, -50], [44, 0], [0, 6]], '#dccb9f', r, { line: 3.2, shade: '#74594c', blooms: 8 });
  for (const x of [-26, -10, 6, 22]) ink(ctx, [[x, -132 + Math.abs(x)], [x * 1.1, -76], [x * 1.05, -26 - r() * 20]], 7, r, { color: '#f6ebcb', taper: true });
  for (const x of [-18, 14]) shape(ctx, blob(x, -96, 6, 9, r, 0.1, 10), '#2a2028', r, { line: 1.6, blooms: 0 });
}
function rack(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-52, 0], [-50, -142], [50, -145], [52, 0]], r, 2.5), '#6a4d42', r, { line: 3.3, shade: '#2a1c22', blooms: 5 });
  for (let s = 0; s < 3; s++) {
    const y = -14 - s * 44;
    ctx.fillStyle = rgba('#20161c', 0.85);
    ctx.fillRect(-43, y - 35, 86, 35);
    for (let x = -34; x <= 34; x += 15) {
      ctx.save();
      ctx.translate(0, y);
      candle(ctx, r, x + (r() - 0.5) * 4, 12 + r() * 14, 4.6);
      ctx.restore();
    }
    ink(ctx, [[-47, y + 1], [47, y]], 3, r);
  }
}
function stool(ctx: Ctx, r: Rnd): void {
  for (const x of [-13, 0, 13]) ink(ctx, [[x * 0.7, -24], [x, 0]], 4.6, r, { taper: false });
  shape(ctx, blob(0, -26, 20, 8, r, 0.04, 14), '#b98a45', r, { line: 2.6 });
}
function matches(ctx: Ctx, r: Rnd): void {
  for (let i = 0; i < 5; i++) {
    const a = r() * 6.28;
    const x = (r() - 0.5) * 34;
    ink(ctx, [[x, -4], [x + Math.cos(a) * 18, -4 + Math.sin(a) * 8]], 2.6, r, { color: '#c9a36a' });
    shape(ctx, blob(x + Math.cos(a) * 18, -4 + Math.sin(a) * 8, 2.8, 2.8, r, 0.1, 7), '#2a2028', r, { line: 0, blooms: 0 });
  }
}

/** Tall things that make up the walls, and small things that dress the floor. */
export const WALL_PROPS: Record<Region, PropDef[]> = {
  forest: [
    { w: 150, h: 180, draw: (c, r) => tree(c, r) }, { w: 150, h: 180, draw: (c, r) => tree(c, r, 128) }, { w: 130, h: 190, draw: pine },
    { w: 160, h: 190, draw: (c, r) => tree(c, r, 160, ['#2c8a5a', '#8fae3f', '#c9a13a']) },
  ],
  carnival: [{ w: 140, h: 170, draw: tent }, { w: 140, h: 170, draw: tent }, { w: 100, h: 135, draw: booth }, { w: 110, h: 175, draw: horse }, { w: 160, h: 180, draw: wheel }],
  cellar: [{ w: 130, h: 175, draw: candles }, { w: 130, h: 175, draw: candles }, { w: 100, h: 165, draw: waxFall }, { w: 115, h: 160, draw: rack }],
  library: [
    { w: 130, h: 190, draw: shelf }, { w: 130, h: 190, draw: shelf }, { w: 110, h: 150, draw: (c, r) => bookPile(c, r, 8) }, { w: 90, h: 180, draw: column },
  ],
  mountain: [
    { w: 170, h: 180, draw: (c, r) => crystal(c, r) }, { w: 170, h: 180, draw: (c, r) => crystal(c, r) }, { w: 110, h: 80, draw: snowRock }, { w: 130, h: 140, draw: (c, r) => crystal(c, r, 0.7) },
  ],
};
export const FLOOR_PROPS: Record<Region, PropDef[]> = {
  forest: [{ w: 70, h: 60, draw: (c, r) => mushroom(c, r, 0.8) }, { w: 100, h: 70, draw: fern }, { w: 70, h: 50, draw: flowers }, { w: 70, h: 50, draw: stump }, { w: 50, h: 40, draw: (c, r) => mushroom(c, r, 0.5) }],
  carnival: [{ w: 70, h: 80, draw: balloons }, { w: 60, h: 55, draw: popcorn }, { w: 80, h: 40, draw: tickets }, { w: 70, h: 50, draw: (c, r) => flowers(c, r, ['#d8442a', '#f2b233', '#36a3a0']) }],
  cellar: [{ w: 60, h: 80, draw: (c, r) => candle(c, r, 0, 26 + r() * 24, 9) }, { w: 60, h: 50, draw: stool }, { w: 70, h: 40, draw: matches }, { w: 80, h: 70, draw: (c, r) => { candle(c, r, -12, 34, 8); candle(c, r, 9, 21, 9); } }],
  library: [{ w: 80, h: 50, draw: pages }, { w: 90, h: 70, draw: (c, r) => coral(c, r, 0, 0, 0.9) }, { w: 100, h: 70, draw: (c, r) => bookPile(c, r, 3) }, { w: 50, h: 120, draw: lampPost }],
  mountain: [{ w: 60, h: 60, draw: iceFlower }, { w: 90, h: 80, draw: cairn }, { w: 90, h: 90, draw: (c, r) => crystal(c, r, 0.36) }, { w: 90, h: 60, draw: snowRock }],
};

/* ---------- things that matter ---------- */

export function drawFlask(ctx: Ctx, r: Rnd): void {
  shape(ctx, [[-5, -20], [-6, -13], [-12, -5], [-9, 2], [0, 4], [9, 2], [12, -5], [6, -13], [5, -20]], '#f7a92c', r, { line: 2.4, light: '#fff0a8', shade: '#c4461c' });
  shape(ctx, poly([[-6, -26], [6, -26], [5, -19], [-5, -19]], r, 0.8), '#7a4a2a', r, { line: 1.8, blooms: 0 });
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.beginPath();
  ctx.ellipse(-4, -6, 2, 4, 0.4, 0, 6.28);
  ctx.fill();
}
export function drawPlank(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-25, -9], [24, -15], [26, -5], [-23, 2]], r, 1.5), '#c98a4b', r, { line: 2.4, shade: '#6e3d25' });
  ink(ctx, [[-17, -5], [4, -8], [19, -9]], 1.2, r, { a: 0.6 });
  for (const x of [-18, 18]) dots(ctx, x, -6, 1, 1, INK, r, 3);
}
export function drawShard(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-13, -3], [-9, -21], [4, -27], [14, -12], [7, 2]], r, 1.2), '#e9ddb8', r, { line: 2.4, shade: '#877a62' });
  ink(ctx, [[-5, -9], [0, -18], [5, -9], [-4, -13], [6, -14]], 2.2, r, { color: '#d9432f' });
}
export function drawMemory(ctx: Ctx, r: Rnd): void {
  for (let k = 0; k < 6; k++) {
    const a = k * 1.047 - 0.5;
    shape(ctx, [[0, -14], [Math.cos(a - 0.45) * 11, -14 + Math.sin(a - 0.45) * 9], [Math.cos(a) * 19, -14 + Math.sin(a) * 15], [Math.cos(a + 0.45) * 11, -14 + Math.sin(a + 0.45) * 9]], k % 2 ? '#ff9db0' : '#ffd77a', r, { line: 1.7, blooms: 1 });
  }
  shape(ctx, blob(0, -14, 5, 4, r, 0.05, 10), '#fff8dc', r, { line: 1.4, blooms: 0 });
}
export function drawHeavy(ctx: Ctx, r: Rnd, region: Region): void {
  if (region === 'forest') {
    shape(ctx, blob(0, -14, 36, 30, r, 0.06, 18), '#c97b3c', r, { line: 3.6, shade: '#5f2f24', blooms: 6 });
    shape(ctx, [[-30, -28], [-16, -48], [6, -51], [25, -40], [31, -26], [0, -20]], '#7a4a2a', r, { line: 3 });
    ink(ctx, [[3, -50], [6, -60], [13, -64]], 5, r);
  } else if (region === 'library') {
    shape(ctx, poly([[-38, 12], [-36, -26], [34, -32], [38, 8]], r, 3), '#b8452f', r, { line: 3.6, shade: '#4f1a22', blooms: 6 });
    shape(ctx, poly([[-36, -26], [-28, -40], [40, -45], [34, -32]], r, 2), '#fbf0d2', r, { line: 2.6 });
    ink(ctx, blob(0, -9, 14, 11, r, 0.05, 12), 2.6, r, { closed: true, color: '#f3c65a' });
  } else if (region === 'carnival') {
    shape(ctx, blob(0, -16, 34, 32, r, 0.03, 18), '#f6e8c8', r, { line: 3.6, shade: '#8a5a50', blooms: 5 });
    for (const x of [-18, 0, 18]) ink(ctx, [[x, -44 + Math.abs(x) * 0.5], [x * 1.4, -16], [x, 12 - Math.abs(x) * 0.4]], 8, r, { color: '#d8442a' });
    shape(ctx, blob(0, -16, 11, 11, r, 0.04, 12), '#f2b233', r, { line: 2.4 });
  } else if (region === 'cellar') {
    candle(ctx, r, 0, 54, 30);
  } else crystal(ctx, r, 0.58);
  for (const s of [-1, 1]) ink(ctx, [[s * 33, -20], [s * 47, -12], [s * 33, -3]], 4.4, r, { color: '#f0dba2' });
}
export function drawPlate(ctx: Ctx, r: Rnd): void {
  shape(ctx, blob(0, 0, 42, 27, r, 0.04, 20), '#e4d3a6', r, { line: 3.2, shade: '#8b7a58', blooms: 6 });
  ink(ctx, blob(0, 0, 31, 19, r, 0.03, 18), 2, r, { closed: true });
  // A footprint, so it reads without words.
  shape(ctx, blob(-7, 1, 6, 9, r, 0.05, 10), '#d9432f', r, { line: 0, blooms: 0 });
  shape(ctx, blob(8, -2, 6, 9, r, 0.05, 10), '#d9432f', r, { line: 0, blooms: 0 });
}
export function drawCrank(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-7, 4], [-6, -48], [7, -50], [8, 4]], r, 1.5), '#9b6238', r, { line: 3 });
  shape(ctx, blob(0, -36, 19, 19, r, 0.03, 16), '#e6c08a', r, { line: 3 });
  for (let k = 0; k < 4; k++) ink(ctx, [[0, -36], [Math.cos(k * 1.57 + 0.5) * 24, -36 + Math.sin(k * 1.57 + 0.5) * 24]], 4, r, { taper: false });
}
export function drawMirror(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-16, 6], [-11, -6], [11, -6], [16, 6]], r, 1), '#9b6238', r, { line: 2.8 });
  ink(ctx, [[0, -4], [0, -20]], 6, r, { taper: false });
  shape(ctx, blob(0, -44, 23, 27, r, 0.02, 20), '#c9eef2', r, { line: 5, light: '#ffffff', shade: '#4f94ad', blooms: 4 });
  ink(ctx, [[-10, -52], [2, -62]], 3, r, { color: '#ffffff' });
  ink(ctx, [[-10, -40], [8, -58]], 3, r, { color: '#ffffff' });
}
export function drawSeal(ctx: Ctx, r: Rnd): void {
  shape(ctx, blob(0, 0, 24, 24, r, 0.05, 16), '#f2d98a', r, { line: 3.4, shade: '#a8762a' });
  for (let k = 0; k < 8; k++) ink(ctx, [[Math.cos(k * 0.785) * 9, Math.sin(k * 0.785) * 9], [Math.cos(k * 0.785) * 19, Math.sin(k * 0.785) * 19]], 2.6, r);
  shape(ctx, blob(0, 0, 7, 7, r, 0.04, 10), '#fff8dc', r, { line: 2, blooms: 0 });
}
export function drawBell(ctx: Ctx, r: Rnd): void {
  for (const s of [-1, 1]) ink(ctx, [[s * 30, 4], [s * 26, -72]], 6, r, { taper: false });
  ink(ctx, [[-34, -72], [0, -78], [34, -72]], 7, r, { taper: false });
  shape(ctx, [[-6, -72], [-15, -56], [-18, -32], [-26, -21], [0, -16], [26, -21], [18, -32], [15, -56], [6, -72]], '#e9b949', r, { line: 3.2, light: '#fff1b8', shade: '#8a5a1c' });
  shape(ctx, blob(0, -15, 6, 6, r, 0.05, 10), '#8a5a1c', r, { line: 2, blooms: 0 });
}
export function drawSocket(ctx: Ctx, r: Rnd): void {
  shape(ctx, blob(0, 0, 48, 32, r, 0.05, 20), '#cdbb8c', r, { line: 3, shade: '#5d5140' });
  shape(ctx, blob(0, 2, 34, 21, r, 0.05, 18), '#4a3d42', r, { line: 2.4 });
}
export function drawBeacon(ctx: Ctx, r: Rnd): void {
  shape(ctx, [[-62, 8], [-50, -14], [50, -14], [64, 8], [0, 20]], '#d9cba6', r, { line: 4, shade: '#6e6252', blooms: 6 });
  shape(ctx, poly([[-31, -10], [-23, -104], [23, -106], [32, -10]], r, 3), '#efe3c4', r, { line: 4, shade: '#8a7c70', blooms: 7 });
  for (let k = 0; k < 4; k++) ink(ctx, [[-28 + k * 1.5, -30 - k * 20], [0, -26 - k * 20], [28 - k * 1.5, -31 - k * 20]], 1.8, r, { a: 0.6 });
  shape(ctx, [[-40, -102], [-46, -124], [-28, -114], [0, -110], [28, -114], [46, -126], [40, -102], [0, -95]], '#b0793a', r, { line: 4, shade: '#54301f' });
  for (const s of [-1, 1]) ink(ctx, [[s * 38, -106], [s * 44, -136], [s * 26, -160]], 5.5, r);
}
/** The beacon's fire: a tall, many-coloured blaze. Base at (0,0). */
export function drawBlaze(ctx: Ctx, r: Rnd, phase = 0): void {
  const w = Math.sin(phase * 6.283);
  const flame = (k: number, h: number, c: string, light: string, shade: string, line: number, x = 0) =>
    shape(ctx, [[x - 34 * k, 0], [x - 42 * k, -h * 0.28], [x - 24 * k, -h * 0.52], [x - 20 * k + w * 5, -h * 0.8], [x + w * 9, -h], [x + 10 * k + w * 4, -h * 0.74], [x + 26 * k, -h * 0.6], [x + 40 * k, -h * 0.3], [x + 32 * k, 0], [x, 6]], c, r, { line, light, shade, blooms: 3 });
  flame(0.62, 82, '#e8556a', '#ff9db0', '#8d2a4a', 3, -24 - w * 3);
  flame(0.58, 90, '#f08a2c', '#ffd77a', '#a63a1a', 3, 25 + w * 2);
  flame(1, 150, '#e2502b', '#ffb84d', '#8a2016', 4);
  flame(0.66, 104, '#f7a92c', '#fff0a8', '#d8602a', 0);
  flame(0.36, 62, '#fff3c0', '#ffffff', '#f7c65b', 0);
}
export function drawBramble(ctx: Ctx, r: Rnd): void {
  const dark = '#2a1524';
  for (let i = 0; i < 4; i++) {
    const x0 = -44 + r() * 26;
    const x1 = 18 + r() * 28;
    const y0 = 10 - r() * 26;
    const h = 24 + r() * 26;
    const at = (t: number): P => [x0 + (x1 - x0) * t, y0 + (r() - 0.5) * 2 - Math.sin(t * Math.PI) * h + t * (r() * 3)];
    const line = [0, 0.2, 0.4, 0.6, 0.8, 1].map(at);
    ink(ctx, line, 7.5, r, { color: dark, taper: false });
    ink(ctx, line.map(([x, y]) => [x - 1, y - 1.6] as P), 1.8, r, { color: '#8d3f4e', a: 0.8 });
    for (let k = 1; k < 9; k++) {
      const [x, y] = at(k / 9);
      const s = k % 2 ? 1 : -1;
      ink(ctx, [[x, y], [x + 3 * s, y - 6 * s], [x + 7 * s, y - 10 * s]], 3.2, r, { color: dark });
    }
    if (r() < 0.6) shape(ctx, blob(x0 + (x1 - x0) * 0.5, y0 - h + 3, 5.5, 5.5, r, 0.1, 9), '#d9432f', r, { line: 1.6, blooms: 0 });
  }
}

/** A stone to press, with a glyph cut into it. */
export function drawStone(ctx: Ctx, r: Rnd, glyph: string): void {
  shape(ctx, blob(0, 0, 38, 26, r, 0.05, 18), '#d9c79a', r, { line: 3.2, shade: '#6f604e', blooms: 5 });
  ctx.save();
  ctx.translate(-20, -20);
  ctx.scale(1.66, 1.66);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#8a2016';
  ctx.stroke(new Path2D(glyph));
  ctx.restore();
}
export function drawTablet(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-26, 4], [-28, -52], [-14, -68], [14, -68], [28, -52], [26, 4]], r, 2), '#cbb98c', r, { line: 3.4, shade: '#5f5348', blooms: 6 });
  for (const y of [-50, -36, -22]) ink(ctx, [[-14, y], [0, y - 2], [14, y]], 3, r, { color: '#8a2016' });
  shape(ctx, blob(0, 6, 32, 9, r, 0.06, 14), '#a8966e', r, { line: 2.6 });
}
/** Where the lantern must stand for the light to be handed on. */
export function drawFont(ctx: Ctx, r: Rnd): void {
  shape(ctx, blob(0, 0, 46, 28, r, 0.04, 20), '#e6d3a0', r, { line: 3.2, shade: '#85704e', blooms: 6 });
  for (let k = 0; k < 10; k++) {
    const a = k * 0.628;
    ink(ctx, [[Math.cos(a) * 24, Math.sin(a) * 14], [Math.cos(a) * 38, Math.sin(a) * 22]], 3, r, { color: '#c9502b' });
  }
  shape(ctx, blob(0, 0, 15, 9, r, 0.04, 14), '#3a2c30', r, { line: 2.2 });
}
export function drawBowl(ctx: Ctx, r: Rnd, color: string, light: string): void {
  shape(ctx, [[-28, -24], [-22, -6], [-9, 3], [9, 3], [22, -6], [28, -24], [0, -18]], '#b99c70', r, { line: 3, shade: '#4f3c35' });
  shape(ctx, [[-17, -23], [-19, -38], [-9, -48], [-3, -68], [7, -48], [18, -38], [16, -23], [0, -18]], color, r, { line: 2.6, light, blooms: 3 });
  shape(ctx, [[-7, -23], [-6, -36], [1, -47], [7, -35], [6, -23]], light, r, { line: 0, blooms: 0 });
}
export function drawRelic(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-24, 0], [-26, -22], [26, -23], [24, 0]], r, 1.5), '#b8662f', r, { line: 3, shade: '#4f2418' });
  shape(ctx, [[-27, -21], [-22, -36], [0, -41], [22, -36], [27, -22], [0, -19]], '#d98a3f', r, { line: 3, shade: '#6a3420' });
  shape(ctx, blob(0, -21, 7, 8, r, 0.05, 10), '#ffc95e', r, { line: 2.2, blooms: 0 });
}
export function drawFrog(ctx: Ctx, r: Rnd, hop: boolean): void {
  const y = hop ? -10 : 0;
  for (const s of [-1, 1]) ink(ctx, [[s * 8, y - 5], [s * (hop ? 19 : 16), y - (hop ? -1 : 8)], [s * (hop ? 24 : 12), y + (hop ? 8 : 0)]], 5.5, r, { color: '#3f7f3c', taper: false });
  shape(ctx, blob(0, y - 9, 15, hop ? 10 : 11, r, 0.04, 14), '#6bab46', r, { line: 2.4, light: '#d5e88a', shade: '#2c5a3a' });
  for (const s of [-1, 1]) {
    shape(ctx, blob(s * 7, y - 20, 5.4, 5.4, r, 0.03, 10), '#8fc85a', r, { line: 2, blooms: 0 });
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(s * 7.4, y - 20, 2.3, 0, 6.283);
    ctx.fill();
  }
  ink(ctx, [[-7, y - 8], [0, y - 5], [7, y - 8]], 2, r);
}
