import type { Region, SiteKind } from '@lantern/shared';
import { INK, blob, dots, ink, mix, poly, rgba, shape, trace, wash, type Ctx, type P, type Rnd } from './brush';
import { PALETTES } from './palettes';

/* The places around each campfire, and everything in them that moves. All drawn with their base at (0,0). */

const roof = (ctx: Ctx, r: Rnd, x: number, y: number, w: number, h: number, c: string) => shape(ctx, [[x - w, y], [x - w * 0.62, y - h * 0.42], [x - 2, y - h], [x + 2, y - h], [x + w * 0.62, y - h * 0.42], [x + w, y], [x, y + 5]], c, r, { line: 3.4, blooms: 4 });
const pane = (ctx: Ctx, r: Rnd, x: number, y: number, w: number, h: number) => shape(ctx, blob(x, y, w, h, r, 0.04, 12), '#ffce6a', r, { line: 2.6, light: '#fff6cf', shade: '#d8702a', blooms: 1 });

/** One tall picture for each kind of place, in the colours of its region, so it can be found from far away. */
export function drawLandmark(ctx: Ctx, kind: SiteKind, region: Region, r: Rnd): void {
  const pal = PALETTES[region];
  const stone = { forest: '#d9c79a', library: '#e8d3a4', mountain: '#d5e4ea', carnival: '#f2e6c9', cellar: '#cbb48a' }[region];
  const warm = { forest: '#a5522f', library: '#7d3b2d', mountain: '#d77a76', carnival: '#b8362f', cellar: '#8b5a3a' }[region];
  const cool = { forest: '#1f6f54', library: '#27606e', mountain: '#3d7ea8', carnival: '#2b7f86', cellar: '#5d4a52' }[region];
  switch (kind) {
    case 'tower':
      shape(ctx, poly([[-34, 0], [-27, -122], [27, -124], [35, 0]], r, 3), stone, r, { line: 4, shade: '#75675a', blooms: 7 });
      for (const [x, y] of [[-14, -22], [12, -46], [-10, -72], [14, -94]]) ink(ctx, [[x - 11, y], [x, y - 2], [x + 11, y + 1]], 1.7, r, { a: 0.5 });
      shape(ctx, poly([[-33, -120], [-31, -160], [31, -162], [33, -121]], r, 2), mix(stone, '#ffffff', 0.2), r, { line: 3.6, shade: '#6f6152' });
      ctx.fillStyle = rgba('#241a28', 0.92);
      ctx.fillRect(-21, -156, 42, 32);
      shape(ctx, [[-4, -154], [-10, -143], [-14, -130], [0, -126], [14, -130], [10, -143], [4, -154]], '#e9b949', r, { line: 2.4, light: '#fff1b8', shade: '#8a5a1c', blooms: 1 });
      roof(ctx, r, 0, -158, 46, 48, warm);
      ink(ctx, [[0, -204], [0, -220]], 3, r);
      shape(ctx, [[0, -220], [20, -214], [1, -208]], pal.accent2, r, { line: 1.8, blooms: 0 });
      ink(ctx, [[2, -128], [5, -84], [-1, -40]], 2.6, r, { color: '#7a5a34' });
      break;
    case 'hall':
      shape(ctx, poly([[-72, 0], [-70, -80], [70, -83], [73, 0]], r, 3), stone, r, { line: 4, shade: '#75675a', blooms: 8 });
      roof(ctx, r, 0, -78, 88, 66, warm);
      for (const x of [-46, 0, 46]) {
        shape(ctx, [[x - 14, 0], [x - 14, -34], [x - 8, -46], [x + 8, -46], [x + 14, -34], [x + 14, 0], [x, 3]], x === 0 ? cool : mix(cool, '#2a2030', 0.35), r, { line: 3, blooms: 2 });
        ctx.fillStyle = '#ffd77a';
        ctx.beginPath();
        ctx.arc(x + 7, -18, 2.4, 0, 6.28);
        ctx.fill();
      }
      for (const x of [-24, 24]) pane(ctx, r, x, -62, 9, 9);
      shape(ctx, blob(0, -108, 15, 15, r, 0.03, 14), '#fbf0d2', r, { line: 3 });
      ink(ctx, [[0, -117], [0, -108], [7, -104]], 2.4, r, { taper: false });
      break;
    case 'mill':
      shape(ctx, poly([[-20, 0], [-18, -96], [58, -98], [62, 0]], r, 3), stone, r, { line: 4, shade: '#75675a', blooms: 6 });
      roof(ctx, r, 20, -93, 54, 56, warm);
      pane(ctx, r, 30, -58, 10, 12);
      ink(ctx, blob(-30, -58, 50, 50, r, 0.012, 22), 6, r, { closed: true, color: '#5a3524' });
      ink(ctx, blob(-30, -58, 37, 37, r, 0.012, 20), 3, r, { closed: true });
      for (let k = 0; k < 8; k++) {
        const a = k * 0.785 + 0.2;
        ink(ctx, [[-30, -58], [-30 + Math.cos(a) * 48, -58 + Math.sin(a) * 48]], 3.4, r, { taper: false, color: '#5a3524' });
        shape(ctx, poly([[-30 + Math.cos(a - 0.14) * 44, -58 + Math.sin(a - 0.14) * 44], [-30 + Math.cos(a - 0.14) * 60, -58 + Math.sin(a - 0.14) * 60], [-30 + Math.cos(a + 0.14) * 60, -58 + Math.sin(a + 0.14) * 60], [-30 + Math.cos(a + 0.14) * 44, -58 + Math.sin(a + 0.14) * 44]], r, 1), '#c98a4b', r, { line: 2, blooms: 0 });
      }
      for (const x of [-64, -44, -22]) ink(ctx, [[x, 0], [x + 9, -6], [x + 20, 0]], 3, r, { color: pal.water });
      break;
    case 'split':
      shape(ctx, [[-78, 0], [-80, -58], [-58, -104], [-26, -112], [0, -84], [26, -114], [60, -104], [80, -56], [78, 0], [0, 5]], cool, r, { line: 4, blooms: 9 });
      for (const s of [-1, 1]) {
        shape(ctx, [[s * 40 - 22, 0], [s * 40 - 22, -40], [s * 40 - 10, -66], [s * 40 + 10, -66], [s * 40 + 22, -40], [s * 40 + 22, 0], [s * 40, 3]], '#1c1622', r, { line: 3.4, blooms: 2 });
        shape(ctx, blob(s * 40, -84, 9, 9, r, 0.05, 10), s < 0 ? pal.accent : pal.accent2, r, { line: 2.4, blooms: 0 });
      }
      break;
    case 'climb':
      shape(ctx, [[-46, 4], [-52, -30], [-40, -44], [40, -44], [52, -30], [46, 4], [0, 12]], stone, r, { line: 4, shade: '#6e6152', blooms: 7 });
      shape(ctx, blob(0, -42, 40, 13, r, 0.03, 18), '#1c1622', r, { line: 3 });
      for (const s of [-1, 1]) ink(ctx, [[s * 38, -38], [s * 34, -124]], 7, r, { taper: false, color: '#5a3524' });
      roof(ctx, r, 0, -118, 54, 38, warm);
      ink(ctx, [[-32, -104], [32, -106]], 6, r, { taper: false, color: '#7a4a2a' });
      ink(ctx, [[4, -104], [5, -76]], 2.4, r, { taper: false });
      shape(ctx, poly([[-7, -76], [17, -77], [14, -56], [-4, -55]], r, 1), '#c98a4b', r, { line: 2.6 });
      break;
    case 'raft':
      for (const x of [-52, -18, 18, 52]) ink(ctx, [[x, 10], [x + 1, -34]], 6, r, { taper: false, color: '#5a3524' });
      shape(ctx, poly([[-66, -18], [-64, -30], [66, -33], [68, -20]], r, 2), '#c98a4b', r, { line: 3 });
      shape(ctx, poly([[-42, -30], [-40, -84], [24, -86], [26, -31]], r, 2), cool, r, { line: 3.6, blooms: 5 });
      roof(ctx, r, -8, -82, 46, 40, warm);
      pane(ctx, r, -8, -58, 10, 11);
      ink(ctx, [[52, -30], [54, -78], [44, -92]], 4, r, { taper: false });
      shape(ctx, blob(43, -80, 8, 10, r, 0.05, 10), '#ffc95e', r, { line: 2.4, blooms: 0 });
      for (const x of [-60, -20, 26, 58]) ink(ctx, [[x - 14, 12], [x, 6], [x + 14, 12]], 3, r, { color: pal.water });
      break;
    case 'wind':
      shape(ctx, [[-54, 4], [-36, -26], [-12, -38], [16, -34], [44, -18], [58, 4], [0, 10]], stone, r, { line: 3.6, shade: '#6e6152', blooms: 6 });
      ink(ctx, [[0, -30], [2, -104], [-1, -182]], 6, r, { taper: false, color: '#5a3524' });
      ink(ctx, [[-26, -168], [26, -172]], 3.6, r, { taper: false });
      shape(ctx, [[-26, -168], [-14, -178], [-12, -160]], pal.accent, r, { line: 2, blooms: 0 });
      for (let i = 0; i < 4; i++) {
        const y = -154 + i * 25;
        shape(ctx, [[2, y], [30, y - 7 + (i % 2) * 5], [58, y + 3], [32, y + 9], [3, y + 15]], [pal.accent, pal.accent2, cool, warm][i], r, { line: 2.4, blooms: 1 });
      }
      break;
    case 'maze':
      for (let i = 0; i < 5; i++) {
        const x = -60 + i * 30;
        const pale = i % 2 === 0;
        shape(ctx, poly([[x - 14, 0], [x - 13, -92 - (i % 3) * 13], [x + 13, -94 - (i % 3) * 13], [x + 14, 0]], r, 2), pale ? '#f4ecd8' : '#25202e', r, { line: 3.4, shade: pale ? '#9a8f86' : '#0c0a12', light: pale ? '#ffffff' : '#5b5168', blooms: 4 });
        shape(ctx, blob(x, -62 - (i % 3) * 13, 6, 8, r, 0.04, 10), pale ? '#25202e' : '#ffd77a', r, { line: 1.8, blooms: 0 });
      }
      break;
    case 'locks':
      shape(ctx, poly([[-64, 0], [-62, -58], [62, -60], [66, 0]], r, 3), stone, r, { line: 4, shade: '#6e6152', blooms: 7 });
      for (const x of [-38, 0, 38]) {
        shape(ctx, [[x - 13, -8], [x - 13, -32], [x, -42], [x + 13, -32], [x + 13, -8]], '#1c1622', r, { line: 2.8, blooms: 1 });
        ink(ctx, [[x - 4, -12], [x - 5, 2], [x - 8, 12]], 6, r, { color: pal.water, taper: false });
        ink(ctx, [[x + 5, -12], [x + 5, 4], [x + 8, 12]], 5, r, { color: mix(pal.water, '#ffffff', 0.4), taper: false });
      }
      ink(ctx, [[0, -58], [0, -86]], 7, r, { taper: false });
      ink(ctx, blob(0, -112, 28, 28, r, 0.015, 18), 6, r, { closed: true, color: pal.accent });
      for (let k = 0; k < 3; k++) ink(ctx, [[Math.cos(k * 1.047) * 27, -112 + Math.sin(k * 1.047) * 27], [-Math.cos(k * 1.047) * 27, -112 - Math.sin(k * 1.047) * 27]], 4, r, { taper: false, color: pal.accent });
      break;
  }
}

/* ---------- the pieces ---------- */

type Draw = (c: Ctx, r: Rnd) => void;
const bar = (c: Ctx, r: Rnd, pts: P[], w: number, color: string) => {
  ink(c, pts, w + 3.4, r, { taper: false });
  ink(c, pts, w, r, { taper: false, color });
};
const disk = (c: Ctx, r: Rnd, x: number, y: number, a: number, b: number, color: string, line = 2.2) => shape(c, blob(x, y, a, b, r, 0.03, 14), color, r, { line, blooms: 1 });
const ringOf = (c: Ctx, r: Rnd, x: number, y: number, a: number, w: number, color: string) => {
  ink(c, blob(x, y, a, a, r, 0.02, 14), w + 3.4, r, { closed: true });
  ink(c, blob(x, y, a, a, r, 0.02, 14), w, r, { closed: true, color });
};
const GOLD = '#f0b53a';
const IRON = '#8fa0ac';
const WOOD = '#c98a4b';
const PIECE: [RegExp, Draw][] = [
  [/rope/, (c, r) => { for (const [x, y] of [[-3, -8], [1, -14], [-2, -20]]) ringOf(c, r, x, y, 11, 4, '#e0bd7c'); bar(c, r, [[8, -12], [16, -4], [13, 4]], 3.6, '#e0bd7c'); }],
  [/key/, (c, r) => { ringOf(c, r, -9, -20, 8, 4, GOLD); bar(c, r, [[-3, -15], [14, 1]], 4, GOLD); bar(c, r, [[8, -4], [13, -10]], 3.4, GOLD); bar(c, r, [[13, 1], [18, -4]], 3.4, GOLD); }],
  [/gear|wheel$|bolt/, (c, r) => { for (let k = 0; k < 8; k++) bar(c, r, [[Math.cos(k * 0.785) * 11, -14 + Math.sin(k * 0.785) * 11], [Math.cos(k * 0.785) * 17, -14 + Math.sin(k * 0.785) * 17]], 5, IRON); disk(c, r, 0, -14, 13, 13, IRON, 2.6); disk(c, r, 0, -14, 5, 5, '#2a2433', 2); }],
  [/handle/, (c, r) => { bar(c, r, [[-12, 0], [-8, -12], [8, -18]], 5, IRON); disk(c, r, 10, -23, 6, 7, '#d8442a'); disk(c, r, -13, 1, 6, 6, IRON); }],
  [/telescope/, (c, r) => { bar(c, r, [[-15, -2], [-4, -11]], 8, GOLD); bar(c, r, [[-4, -11], [8, -20]], 11, '#b8703a'); disk(c, r, 13, -24, 8, 9, '#c9eef2'); }],
  [/pole/, (c, r) => { bar(c, r, [[-20, 2], [20, -28]], 4.4, '#d8442a'); bar(c, r, [[-9, -6], [0, -13]], 4.4, '#f6e8c8'); disk(c, r, -20, 2, 4, 4, GOLD); disk(c, r, 20, -28, 4, 4, GOLD); }],
  [/acorn/, (c, r) => { shape(c, [[-10, -16], [-9, -5], [0, 5], [9, -5], [10, -16]], '#c97b3c', r, { line: 2.4 }); shape(c, [[-13, -15], [-9, -25], [9, -25], [13, -15], [0, -12]], '#7a4a2a', r, { line: 2.4 }); ink(c, [[0, -25], [3, -32]], 3.4, r); }],
  [/bookmark/, (c, r) => shape(c, poly([[-9, -32], [9, -33], [10, 2], [0, -8], [-9, 3]], r, 1), '#d8442a', r, { line: 2.4 })],
  [/pickaxe/, (c, r) => { shape(c, [[-20, -10], [-8, -23], [8, -24], [21, -12], [8, -16], [-8, -15]], IRON, r, { line: 2.6 }); bar(c, r, [[0, -19], [1, 3]], 4, WOOD); }],
  [/ticket/, (c, r) => { shape(c, poly([[-17, -5], [-14, -25], [18, -21], [15, 0]], r, 1), GOLD, r, { line: 2.4 }); ink(c, [[-6, -20], [-8, -6]], 1.6, r); c.fillStyle = '#d8442a'; c.beginPath(); c.arc(6, -12, 4, 0, 6.3); c.fill(); }],
  [/spoon/, (c, r) => { bar(c, r, [[-13, 4], [3, -14]], 4, '#dfe6ea'); disk(c, r, 9, -21, 7, 9, '#dfe6ea'); }],
  [/bucket/, (c, r) => { ink(c, [[-12, -18], [0, -34], [12, -18]], 2.6, r, { taper: false }); shape(c, poly([[-13, -19], [13, -20], [9, 3], [-9, 3]], r, 1), WOOD, r, { line: 2.6 }); ink(c, [[-11, -9], [11, -10]], 3, r, { taper: false, color: IRON }); }],
  [/bell/, (c, r) => { shape(c, [[-4, -30], [-9, -18], [-14, -3], [0, 1], [14, -3], [9, -18], [4, -30]], '#dfe6ea', r, { line: 2.6 }); disk(c, r, 0, 3, 4, 4, IRON); }],
  [/pulley/, (c, r) => { disk(c, r, 0, -16, 13, 13, WOOD, 2.8); disk(c, r, 0, -16, 5, 5, IRON); ink(c, [[-13, -16], [-13, 5]], 3, r, { taper: false }); ink(c, [[13, -16], [13, 2]], 3, r, { taper: false }); }],
  [/hook/, (c, r) => { bar(c, r, [[0, -32], [0, -14], [8, -4], [0, 4], [-9, -4]], 4.4, IRON); ringOf(c, r, 0, -34, 4, 2.4, IRON); }],
  [/lamp/, (c, r) => { shape(c, poly([[-9, -20], [9, -20], [10, 1], [-10, 1]], r, 1), '#ffc95e', r, { line: 2.6 }); shape(c, poly([[-12, -19], [0, -30], [12, -19]], r, 1), IRON, r, { line: 2.4 }); ink(c, [[-5, -29], [0, -36], [5, -29]], 2.4, r); }],
  [/scroll/, (c, r) => { shape(c, poly([[-13, -24], [13, -26], [13, -2], [-13, 0]], r, 1), '#fbf0d2', r, { line: 2.4 }); for (const y of [-26, 0]) bar(c, r, [[-15, y + 1], [15, y - 1]], 4, '#e0bd7c'); disk(c, r, 0, -12, 5, 5, '#d8442a', 1.8); }],
  [/flag/, (c, r) => { bar(c, r, [[-12, 4], [-11, -32]], 3, WOOD); shape(c, [[-10, -32], [6, -28], [17, -30], [16, -14], [4, -13], [-10, -16]], '#d8442a', r, { line: 2.4 }); }],
  [/crown/, (c, r) => shape(c, poly([[-16, 0], [-18, -23], [-7, -13], [0, -28], [7, -13], [18, -24], [16, 0]], r, 1), GOLD, r, { line: 2.6 })],
  [/seal/, (c, r) => { for (const x of [-6, 6]) shape(c, poly([[x - 5, -10], [x + 5, -10], [x + 4, 6], [x, 1], [x - 4, 6]], r, 1), GOLD, r, { line: 2, blooms: 0 }); disk(c, r, 0, -16, 14, 13, '#c9502b', 2.8); ink(c, [[-5, -17], [0, -12], [6, -21]], 2.6, r, { color: '#ffe0c0' }); }],
  [/cock/, (c, r) => { bar(c, r, [[0, 4], [0, -8]], 3.4, IRON); shape(c, [[-17, -22], [-9, -13], [-2, -17], [4, -29], [11, -29], [15, -24], [9, -20], [7, -8], [-6, -7], [-14, -12]], GOLD, r, { line: 2.4 }); }],
  [/weight/, (c, r) => { shape(c, [[-15, 1], [-12, -16], [0, -24], [12, -16], [15, 1], [0, 4]], '#7fc4c0', r, { line: 2.6, light: '#ffffff' }); disk(c, r, 0, -10, 4, 4, '#e8604c', 1.6); }],
  [/horn/, (c, r) => { shape(c, [[-16, -28], [-2, -18], [10, -4], [18, -8], [14, 6], [-1, 1], [-12, -14]], '#efe0bd', r, { line: 2.6 }); ink(c, [[-6, -16], [2, -8]], 3, r, { color: '#d8442a' }); }],
  [/latch/, (c, r) => { shape(c, poly([[-16, -4], [-16, -20], [2, -20], [2, -4]], r, 1), IRON, r, { line: 2.6 }); bar(c, r, [[-8, -12], [17, -12]], 5, GOLD); }],
  [/shears/, (c, r) => { bar(c, r, [[-9, -1], [9, -32]], 3.6, IRON); bar(c, r, [[9, -1], [-9, -32]], 3.6, IRON); ringOf(c, r, -11, 2, 5, 2.6, '#d8442a'); ringOf(c, r, 11, 2, 5, 2.6, '#d8442a'); }],
  [/lens/, (c, r) => { bar(c, r, [[5, -10], [14, 3]], 4, WOOD); disk(c, r, -2, -19, 12, 12, '#c9eef2', 4); }],
  [/prism/, (c, r) => { shape(c, poly([[-14, 1], [0, -30], [14, 1]], r, 1), '#dff4fa', r, { line: 2.6, light: '#ffffff', shade: '#5fa9c9' }); ink(c, [[0, -28], [3, 0]], 1.8, r); for (const [i, k] of ['#e8556a', '#f7c65b', '#5fa9c9'].entries()) ink(c, [[8, -8 + i * 3], [21, -7 + i * 6]], 3, r, { color: k }); }],
  [/mirror/, (c, r) => { bar(c, r, [[0, -8], [0, 6]], 4.6, GOLD); disk(c, r, 0, -21, 11, 13, '#c9eef2', 4); }],
  [/ring/, (c, r) => { ringOf(c, r, 0, -13, 12, 5, GOLD); disk(c, r, 0, -28, 4, 4, '#d8442a', 1.8); }],
];
/** A piece, by its name. It glows a little, so nobody walks past it. */
export function drawPiece(ctx: Ctx, name: string, r: Rnd): void {
  const g = ctx.createRadialGradient(0, -13, 4, 0, -13, 27);
  g.addColorStop(0, 'rgba(255,226,140,.95)');
  g.addColorStop(0.6, 'rgba(255,190,80,.4)');
  g.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-30, -42, 60, 60);
  (PIECE.find(([k]) => k.test(name))?.[1] ?? PIECE[1][1])(ctx, r);
}

/* ---------- furniture ---------- */

const flame = (ctx: Ctx, r: Rnd, x: number, y: number, k: number, w = 0): void => {
  shape(ctx, [[x - 9 * k, y], [x - 12 * k, y - 11 * k], [x - 5 * k, y - 20 * k], [x + w * 3, y - 36 * k], [x + 7 * k, y - 19 * k], [x + 12 * k, y - 10 * k], [x + 9 * k, y], [x, y + 3 * k]], '#f08a2c', r, { line: 2.4, light: '#ffd77a', shade: '#d8442a', blooms: 1 });
  shape(ctx, [[x - 4 * k, y - 1], [x - 5 * k, y - 9 * k], [x + w, y - 20 * k], [x + 5 * k, y - 9 * k], [x + 4 * k, y - 1]], '#fff3c0', r, { line: 0, blooms: 0 });
};
export function drawTorch(ctx: Ctx, r: Rnd, lit: boolean, phase = 0): void {
  shape(ctx, blob(0, 0, 15, 6, r, 0.08, 12), '#a8966e', r, { line: 2.2 });
  bar(ctx, r, [[0, -2], [1, -34]], 5, '#8a5638');
  shape(ctx, poly([[-9, -32], [9, -33], [7, -44], [-7, -43]], r, 1), '#5d5a5e', r, { line: 2.4 });
  if (lit) flame(ctx, r, 0, -42, 0.95, Math.sin(phase * 6.283));
  else for (const x of [-4, 2]) ink(ctx, [[x, -44], [x + 1, -50]], 3, r);
}
/** A clearing's fire: a ring of stones, crossed logs and a flame that does not mind the rain. */
export function drawCamp(ctx: Ctx, r: Rnd, phase: number): void {
  for (let k = 0; k < 11; k++) {
    const a = k * 0.571;
    shape(ctx, blob(Math.cos(a) * 44, Math.sin(a) * 19, 10, 7.5, r, 0.12, 10), mix('#b9b3aa', '#8a7c70', r()), r, { line: 2.2, blooms: 1 });
  }
  for (const s of [-1, 1]) bar(ctx, r, [[s * 28, 6], [-s * 12, -12]], 9, '#8a5638');
  const w = Math.sin(phase * 6.283);
  flame(ctx, r, -11 - w * 2, 0, 1.25, w);
  flame(ctx, r, 12 + w, 1, 1.05, -w);
  flame(ctx, r, 0, 3, 1.7, w * 1.6);
}
export function drawBrazier(ctx: Ctx, r: Rnd, lit: boolean): void {
  for (const s of [-1, 0, 1]) bar(ctx, r, [[s * 14, 4], [s * 6, -22]], 4, IRON);
  shape(ctx, [[-27, -42], [-20, -24], [0, -17], [20, -24], [27, -42], [0, -36]], '#6d6a74', r, { line: 3.2 });
  if (lit) for (const x of [-10, 10, 0]) flame(ctx, r, x, -38, x ? 1 : 1.5);
  else ink(ctx, [[-17, -40], [0, -44], [17, -41]], 5, r, { color: '#2a2433' });
}
/** The board outside a hall: whoever holds it can read which doors are safe. */
export function drawBoard(ctx: Ctx, r: Rnd): void {
  for (const s of [-1, 1]) bar(ctx, r, [[s * 19, 4], [s * 18, -34]], 4, '#8a5638');
  shape(ctx, poly([[-31, -22], [-30, -60], [30, -61], [31, -23]], r, 2), '#e9d6a4', r, { line: 3.4, shade: '#8a6a44', blooms: 4 });
  for (const [i, x] of [-16, 0, 16].entries()) ink(ctx, blob(x, -42, 5, 7, r, 0.06, 9), 2, r, { closed: true, color: ['#d8442a', '#2f63c4', '#119a83'][i] });
}
export function drawLever(ctx: Ctx, r: Rnd, on: boolean): void {
  bar(ctx, r, [[0, -10], [on ? 20 : -20, -44]], 5, IRON);
  disk(ctx, r, on ? 21 : -21, -47, 7, 7, on ? '#5fae4a' : '#d8442a', 2.6);
  shape(ctx, poly([[-17, 5], [-13, -14], [13, -14], [17, 5]], r, 1.5), '#a8966e', r, { line: 3 });
}
/** One arm of the great wheel, lying along +x. */
export function drawArm(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[4, -11], [198, -15], [212, 0], [198, 15], [4, 11]], r, 3), '#9b6238', r, { line: 3.6, shade: '#4a2a20', blooms: 7 });
  for (const x of [40, 88, 136, 182]) {
    ink(ctx, [[x, -12], [x + 2, 12]], 5, r, { taper: false, color: IRON });
    ink(ctx, [[x, -12], [x + 2, 12]], 1.4, r, { taper: false });
  }
}
export function drawHub(ctx: Ctx, r: Rnd): void {
  disk(ctx, r, 0, 0, 34, 30, '#b8763f', 4);
  disk(ctx, r, 0, 0, 14, 12, IRON, 3);
}
export function drawRaft(ctx: Ctx, r: Rnd): void {
  for (let i = -2; i <= 2; i++) shape(ctx, poly([[-50, i * 13 - 6], [50, i * 13 - 7], [53, i * 13 + 5], [-52, i * 13 + 6]], r, 2.5), mix('#c98a4b', '#9b6238', r()), r, { line: 2.8, shade: '#5a3524' });
  for (const x of [-34, 34]) ink(ctx, [[x, -34], [x + 1, 0], [x, 34]], 5, r, { taper: false, color: '#e0bd7c' });
}
/** One tile of a shut way: bars that sink into the ground when it opens. */
export function drawBars(ctx: Ctx, r: Rnd, region: Region): void {
  const c = { forest: '#6b8f4a', library: '#a5482f', mountain: '#8cc9d6', carnival: '#d8442a', cellar: '#b98a45' }[region];
  for (const x of [-17, 0, 17]) {
    bar(ctx, r, [[x, 6], [x + (r() - 0.5) * 3, -52]], 7, c);
    shape(ctx, [[x - 6, -50], [x, -64], [x + 6, -50]], mix(c, '#fff3d0', 0.35), r, { line: 2.2, blooms: 0 });
  }
  for (const y of [-14, -38]) bar(ctx, r, [[-26, y], [26, y - 1]], 4, IRON);
}
/** Solid only in the light: a sheet of frosted paper-glass. */
export function drawPale(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-25, 6], [-25, -52], [25, -54], [25, 5]], r, 1.5), '#fbf5e2', r, { line: 3, light: '#ffffff', shade: '#cfc3a2', blooms: 3 });
  for (const [x, y] of [[-10, -40], [9, -20]]) ink(ctx, [[x - 7, y + 7], [x + 7, y - 7]], 2.6, r, { color: '#e0b64c', a: 0.8 });
}
/** Solid only in the dark: a wall of standing ink. */
export function drawBlack(ctx: Ctx, r: Rnd): void {
  shape(ctx, [[-27, 6], [-26, -36], [-18, -54], [-9, -44], [0, -62], [9, -46], [18, -56], [26, -36], [27, 6], [0, 9]], '#14101c', r, { line: 2, light: '#4a3f5e', shade: '#050309', blooms: 2 });
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#cdbfe8';
    ctx.beginPath();
    ctx.ellipse(s * 7, -28, 2.6, 4, 0, 0, 6.283);
    ctx.fill();
  }
}
/** A step made of nothing but lantern light. */
export function drawStep(ctx: Ctx, r: Rnd): void {
  shape(ctx, blob(0, 0, 25, 23, r, 0.05, 16), '#ffe39a', r, { line: 2.6, light: '#fffbe6', shade: '#f0ae34', blooms: 2 });
  ink(ctx, [[-13, 3], [0, -2], [13, 4]], 2, r, { color: '#c4761c', a: 0.8 });
}
export function drawFloodTile(ctx: Ctx, r: Rnd, water: string): void {
  trace(ctx, blob(0, 0, 32, 31, r, 0.05, 14));
  ctx.fillStyle = rgba(mix(water, '#0e3f57', 0.35), 0.93);
  ctx.fill();
  ink(ctx, [[-16, -4], [-4, -8], [8, -3], [17, -7]], 2, r, { color: '#eafffb', a: 0.7 });
  ink(ctx, [[-10, 10], [2, 6], [12, 11]], 1.7, r, { color: '#eafffb', a: 0.5 });
}
export function drawMound(ctx: Ctx, r: Rnd, open: boolean): void {
  if (open) {
    shape(ctx, blob(0, 0, 26, 15, r, 0.08, 14), '#241a28', r, { line: 2.8, blooms: 1 });
    dots(ctx, 0, 0, 30, 10, '#8a6a44', r, 3);
    return;
  }
  shape(ctx, [[-26, 6], [-16, -9], [0, -16], [16, -10], [26, 6], [0, 12]], '#b58a56', r, { line: 2.8, shade: '#5a3b2a', blooms: 4 });
  ink(ctx, [[-7, -7], [7, 3]], 4, r, { color: '#d8442a' });
  ink(ctx, [[7, -8], [-7, 4]], 4, r, { color: '#d8442a' });
}
/** The low pan of the great scale. */
export function drawPan(ctx: Ctx, r: Rnd): void {
  shape(ctx, blob(0, 0, 78, 52, r, 0.02, 24), '#d9b25a', r, { line: 4.4, light: '#fff0b4', shade: '#7d5520', blooms: 8 });
  ink(ctx, blob(0, 0, 62, 39, r, 0.02, 22), 2.4, r, { closed: true });
  for (let k = 0; k < 3; k++) disk(ctx, r, Math.cos(k * 2.09 - 0.5) * 70, Math.sin(k * 2.09 - 0.5) * 45, 7, 6, IRON, 2.4);
}
/** A stone weight. Dots say how heavy it is. */
export function drawWeight(ctx: Ctx, r: Rnd, n: number): void {
  const k = 0.75 + n * 0.09;
  shape(ctx, poly([[-19 * k, 5], [-14 * k, -30 * k], [14 * k, -31 * k], [20 * k, 5]], r, 1.6), '#a8b0b6', r, { line: 3.2, shade: '#4c5460', blooms: 4 });
  ringOf(ctx, r, 0, -36 * k, 7, 3, IRON);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = '#d8442a';
    ctx.beginPath();
    ctx.arc(((i % 3) - (Math.min(3, n) - 1) / 2) * 9, -9 - Math.floor(i / 3) * 10, 3.6, 0, 6.283);
    ctx.fill();
  }
}

/** The Gatekeeper, facing right: a mountain of ink with a lamp-white eye and iron pins along its back. */
export function drawGuard(ctx: Ctx, r: Rnd, phase: number, pins: number): void {
  const w = Math.sin(phase * 6.283);
  const D = '#100d18';
  for (const [x, s] of [[-46, 1], [-20, -1], [26, -1], [50, 1]] as const) {
    ink(ctx, [[x, -22], [x + s * w * 6, 2], [x + s * w * 10 + 6, 20]], 19, r, { color: D, taper: false });
    for (const k of [-6, 1, 8]) ink(ctx, [[x + s * w * 10 + 6 + k, 18], [x + s * w * 10 + 9 + k, 27]], 3.6, r, { color: '#d8cdb8' });
  }
  trace(ctx, [[-78, -14], [-74, -58], [-48, -94 - w * 2], [-8, -102 - w * 2], [28, -88], [60, -80], [90, -62], [96, -36], [76, -18], [34, -8], [-30, -4]]);
  ctx.fillStyle = D;
  ctx.fill();
  // Old gate iron, grown into the hide.
  for (let i = 0; i < 4; i++) ink(ctx, [[-60 + i * 25, -70 - (i % 2) * 8], [-54 + i * 25, -42], [-58 + i * 25, -16]], 3, r, { color: '#5b5168', a: 0.9 });
  for (const [x, y] of [[44, -82], [58, -78]]) ink(ctx, [[x, y], [x - 4, y - 24], [x + 9, y - 40 + w * 2]], 7, r, { color: D });
  shape(ctx, blob(72, -52, 9, 11, r, 0.04, 14), '#fff3c4', r, { line: 2, light: '#ffffff', shade: '#f0ae34', blooms: 0 });
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(75, -51, 4, 0, 6.283);
  ctx.fill();
  for (let i = 0; i < 6; i++) ink(ctx, [[58 + i * 6, -24 - i * 1.5], [61 + i * 6, -14 - i * 1.5]], 3, r, { color: '#efe6d2' });
  for (let i = 0; i < 3; i++) {
    const [x, y] = [[-62, -72], [-34, -98], [0, -104]][i];
    if (i < 3 - pins) {
      bar(ctx, r, [[x, y + 12], [x - 7, y - 24]], 6, GOLD);
      disk(ctx, r, x - 8, y - 30, 9, 9, '#d8442a', 3);
    } else {
      wash(ctx, blob(x, y + 6, 9, 7, r, 0.1, 10), '#ffc95e', r, { blooms: 0 });
      dots(ctx, x, y - 2, 12, 6, '#ffd77a', r, 3);
    }
  }
}
export function drawCandle(ctx: Ctx, r: Rnd): void {
  shape(ctx, poly([[-4, 0], [-4, -15], [4, -16], [4, 0]], r, 0.6), '#f6edd0', r, { line: 2, blooms: 1 });
  shape(ctx, [[-4, -16], [-3, -23], [1, -31], [5, -22], [4, -16]], '#ffc95e', r, { line: 1.6, light: '#fffbe6', blooms: 0 });
}
/** The night's signpost beside each place. */
export function drawPost(ctx: Ctx, r: Rnd): void {
  bar(ctx, r, [[0, 4], [1, -58]], 5, '#8a5638');
  shape(ctx, poly([[-24, -36], [-25, -55], [20, -57], [31, -46], [21, -35]], r, 1.5), '#e9c186', r, { line: 2.8, shade: '#8a5a34', blooms: 3 });
}
/** One tile of a low wall inside a place: solid, but never tall enough to hide a keeper. */
export function drawBlock(ctx: Ctx, r: Rnd, region: Region): void {
  const pal = PALETTES[region];
  switch (region) {
    case 'forest':
      shape(ctx, [[-29, 8], [-31, -16], [-22, -36], [-4, -42], [17, -40], [30, -24], [30, 7], [0, 12]], '#1f7a55', r, { line: 3.6, light: '#8fc25a', shade: '#0d3a34', blooms: 6 });
      for (let i = 0; i < 4; i++) {
        const x = -18 + i * 12;
        ink(ctx, [[x - 5, -12 - (i % 2) * 12], [x, -17 - (i % 2) * 12], [x + 5, -12 - (i % 2) * 12]], 2, r, { a: 0.6 });
      }
      break;
    case 'library':
      shape(ctx, poly([[-27, 9], [-27, -38], [27, -39], [27, 9]], r, 1.5), '#7d3b2d', r, { line: 3.4, shade: '#2c141c', blooms: 4 });
      for (let i = 0; i < 6; i++) shape(ctx, poly([[-22 + i * 7.4, 3], [-22 + i * 7.4, -24 - r() * 8], [-16 + i * 7.4, -24 - r() * 6], [-16 + i * 7.4, 3]], r, 0.8), [pal.accent, pal.accent2, '#efe0bd', '#27606e'][Math.floor(r() * 4)], r, { line: 1.8, blooms: 0 });
      break;
    case 'mountain':
      shape(ctx, poly([[-28, 9], [-25, -28], [-8, -44], [12, -37], [27, -20], [29, 9]], r, 2), '#a9d8e8', r, { line: 3.6, light: '#ffffff', shade: '#2b4f7c', blooms: 5 });
      ink(ctx, [[-8, -42], [-3, -14], [-10, 6]], 2, r, { a: 0.5 });
      ink(ctx, [[12, -36], [9, -10], [17, 6]], 2, r, { a: 0.5 });
      break;
    case 'carnival':
      shape(ctx, poly([[-27, 9], [-27, -34], [27, -35], [27, 9]], r, 1.5), '#efe0c0', r, { line: 3.4, shade: '#6a3a4c', blooms: 3 });
      for (const x of [-20, -2, 16]) shape(ctx, poly([[x - 5, 8], [x - 5, -33], [x + 5, -34], [x + 5, 8]], r, 1), '#c93f36', r, { line: 1.6, shade: '#6a1a24', blooms: 1 });
      break;
    case 'cellar':
      for (const [x, y] of [[-14, 6], [14, 6], [0, -16]]) shape(ctx, poly([[x - 14, y + 3], [x - 14, y - 18], [x + 14, y - 19], [x + 14, y + 3]], r, 1.6), mix('#8b5a4a', '#5d3a3a', r()), r, { line: 3, shade: '#231820', blooms: 2 });
      for (const x of [-16, 3, 18]) shape(ctx, [[x - 5, -35], [x - 4, -20 + r() * 8], [x, -12 + r() * 8], [x + 4, -22], [x + 5, -36]], '#efe2bd', r, { line: 2, blooms: 0 });
      break;
  }
}
