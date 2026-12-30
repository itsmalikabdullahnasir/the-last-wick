import type Phaser from 'phaser';
import { FLAMES, FLAME_INFO, SKINS, STONE_WEIGHTS, siteName, type Level, type Region, type Role } from '@lantern/shared';
import { INK, blob, canvas, ink, mix, poly, rgba, seeded, shape, trace, type Ctx } from '@/art/brush';
import { EMOTE_ICON, GLYPHS, PING_ICON, SIGNS } from '@/art/icons';
import { drawBoss, drawHands, drawHat, drawMaw, drawMawFace, drawKeeper, drawLantern, drawMark, drawPuddle, drawShadow, drawTallow, drawTallowFace, type View } from '@/art/keepers';
import { PALETTES } from '@/art/palettes';
import {
  drawArm, drawBars, drawBlack, drawBlock, drawBoard, drawBrazier, drawCamp, drawCandle, drawFloodTile, drawGuard, drawHub, drawLandmark, drawLever, drawMound, drawPale, drawPan, drawPiece, drawPost, drawRaft, drawStep, drawTorch, drawWeight,
} from '@/art/places';
import {
  FLOOR_PROPS, WALL_PROPS, drawBowl, drawFont, drawFrog, drawRelic, drawStone, drawTablet, drawBeacon, drawBell, drawBlaze, drawBramble, drawCrank, drawFlask, drawHeavy, drawMemory, drawMirror, drawPlank, drawPlate, drawSeal, drawShard, drawSocket,
} from '@/art/props';
import { makeNoise } from '@/ink/glsl';

export const FRAMES = 4;
export const VARIANTS = 10;
interface Item { key: string; cv: HTMLCanvasElement; ax: number; ay: number; scale: number }
export interface Frame { page: string; key: string; ax: number; ay: number; scale: number }
export type Sheet = Map<string, Frame>;

function item(key: string, w: number, h: number, scale: number, ax: number, ay: number, draw: (c: Ctx) => void): Item {
  const [cv, ctx] = canvas(w * scale, h * scale);
  ctx.scale(scale, scale);
  ctx.translate(ax, ay);
  draw(ctx);
  return { key, cv, ax: ax / w, ay: ay / h, scale };
}

function gate(ctx: Ctx, region: Region): void {
  const r = seeded(region.length * 5);
  const pal = PALETTES[region];
  if (region === 'forest') {
    for (let i = 0; i < 11; i++) {
      const x = -58 + r() * 116;
      const w = 9 + r() * 9;
      ink(ctx, [[x, 6], [x + (r() - 0.5) * 60, -60 - r() * 40], [-x * 0.6 + (r() - 0.5) * 40, -150 - r() * 40]], w + 3, r, { taper: false });
      ink(ctx, [[x, 6], [x + (r() - 0.5) * 6, -60], [-x * 0.6, -150]], w * 0.35, r, { color: '#7b4a35', a: 0.8 });
    }
  } else if (region === 'library') {
    shape(ctx, poly([[-62, 6], [-60, -176], [60, -180], [62, 6]], r, 3), '#7d3b2d', r, { line: 4.5, shade: '#2c141c', blooms: 8 });
    shape(ctx, poly([[-48, -6], [-46, -164], [46, -166], [48, -6]], r, 2), '#a5482f', r, { line: 3, shade: '#4f1a22', blooms: 6 });
    ink(ctx, [[0, -4], [1, -85], [0, -166]], 4, r, { taper: false });
  } else if (region === 'carnival') {
    // A striped shutter under a scalloped awning.
    shape(ctx, poly([[-64, 6], [-60, -168], [60, -170], [64, 6]], r, 3), '#efe0c0', r, { line: 4.5, shade: '#6a3a4c', blooms: 6 });
    for (let i = 0; i < 4; i++) shape(ctx, poly([[-54 + i * 30, 2], [-52 + i * 29, -160], [-38 + i * 29, -161], [-39 + i * 30, 2]], r, 1.5), '#c93f36', r, { line: 1.6, shade: '#6a1a24', blooms: 3 });
    for (let i = 0; i < 6; i++) shape(ctx, blob(-60 + i * 24, -168, 14, 17, r, 0.05, 12), i % 2 ? '#efe0c0' : '#2f8f88', r, { line: 3 });
  } else if (region === 'cellar') {
    // A cellar door that candles have been weeping on for years.
    shape(ctx, poly([[-62, 6], [-60, -140], [-38, -176], [38, -178], [60, -142], [62, 6]], r, 3), '#6d4a3a', r, { line: 4.5, shade: '#231820', blooms: 7 });
    for (const y of [-34, -132]) ink(ctx, [[-58, y], [0, y - 3], [58, y]], 9, r, { taper: false });
    for (let i = 0; i < 8; i++) {
      const x = -54 + i * 15.4;
      const len = 26 + r() * 52;
      shape(ctx, poly([[x - 9, -178], [x - 6, -178 + len], [x, -170 + len], [x + 6, -178 + len], [x + 9, -178]], r, 1.5), '#efe2bd', r, { line: 2.4, shade: '#a98a5a', blooms: 2 });
    }
  } else {
    for (const [x, h, w] of [[-44, 150, 24], [44, 158, 24], [-14, 182, 26], [18, 172, 24]] as const)
      shape(ctx, poly([[x - w, 6], [x - w * 0.8, -h * 0.8], [x, -h], [x + w * 0.8, -h * 0.76], [x + w, 6]], r, 2), mix(pal.wall[0], '#ffffff', r() * 0.3), r, { line: 4, light: '#ffffff', shade: '#2b4f7c', blooms: 6 });
  }
  // The sealed eye that opens when the keepers have done their part.
  shape(ctx, blob(0, -92, 26, 26, r, 0.03, 18), pal.accent2, r, { line: 4, shade: '#8a4a1c' });
  ink(ctx, [[-15, -92], [0, -86], [15, -92]], 4, r);
}

/** Everything around the campfires. */
function places(add: (...a: Parameters<typeof item>) => unknown, lv: Level): void {
  const region = lv.region;
  const pal = PALETTES[region];
  const has = new Set(lv.sites.map((s) => s.kind));
  for (const s of lv.sites) {
    add(`land_${s.kind}`, 210, 250, 1.15, 105, 234, (c) => drawLandmark(c, s.kind, region, seeded(s.i * 13 + 5)));
    add(`piece_${s.i}`, 64, 64, 1.9, 32, 46, (c) => drawPiece(c, siteName(region, s.kind).piece, seeded(s.i * 7 + 3)));
  }
  add('torch0', 44, 96, 1.6, 22, 86, (c) => drawTorch(c, seeded(5), false));
  for (let f = 0; f < FRAMES; f++) {
    add(`torch1_${f}`, 44, 96, 1.6, 22, 86, (c) => drawTorch(c, seeded(5), true, f / FRAMES));
    add(`camp${f}`, 130, 112, 1.5, 65, 84, (c) => drawCamp(c, seeded(6), f / FRAMES));
  }
  for (let k = 0; k < 3; k++) add(`block${k}`, 70, 62, 1.4, 35, 48, (c) => drawBlock(c, seeded(k * 9 + 4), region));
  add('candle', 18, 42, 2, 9, 36, (c) => drawCandle(c, seeded(5)));
  add('post', 68, 74, 1.6, 30, 64, (c) => drawPost(c, seeded(5)));
  add('bars', 64, 82, 1.4, 32, 70, (c) => drawBars(c, seeded(5), region));
  add('lever0', 64, 72, 1.6, 32, 60, (c) => drawLever(c, seeded(5), false));
  add('lever1', 64, 72, 1.6, 32, 60, (c) => drawLever(c, seeded(5), true));
  add('pit', 76, 76, 1.2, 38, 38, (c) => {
    const r = seeded(9);
    const pts = blob(0, 0, 33, 32, r, 0.1, 14);
    trace(c, pts);
    c.fillStyle = mix(pal.deep, '#05070f', 0.6);
    c.fill();
    ink(c, pts, 3.4, r, { closed: true });
  });
  SIGNS.forEach((g, i) => add(`sign_${i}`, 48, 48, 1.8, 24, 24, (c) => {
    const r = seeded(i + 11);
    shape(c, poly([[-19, -19], [19, -20], [20, 19], [-20, 20]], r, 1.6), '#fbf0d2', r, { line: 3, shade: '#b89a66', blooms: 2 });
    c.translate(-14.4, -14.4);
    c.scale(1.2, 1.2);
    Object.assign(c, { lineCap: 'round', lineJoin: 'round', lineWidth: 2.6, strokeStyle: '#17151d' });
    c.stroke(new Path2D(g.d));
  }));
  if (has.has('tower')) add('step', 60, 56, 1.4, 30, 28, (c) => drawStep(c, seeded(5)));
  if (has.has('hall')) add('board', 76, 80, 1.7, 38, 70, (c) => drawBoard(c, seeded(5)));
  if (has.has('mill')) {
    add('arm', 224, 44, 1.3, 4, 22, (c) => drawArm(c, seeded(5)));
    add('hub', 80, 72, 1.4, 40, 36, (c) => drawHub(c, seeded(5)));
  }
  if (has.has('raft')) add('raft', 118, 88, 1.5, 59, 44, (c) => drawRaft(c, seeded(5)));
  if (has.has('wind')) for (const on of [0, 1]) add(`brazier${on}`, 72, 114, 1.5, 36, 102, (c) => drawBrazier(c, seeded(5), on === 1));
  if (has.has('maze')) {
    add('pale', 62, 74, 1.4, 31, 62, (c) => drawPale(c, seeded(5)));
    add('black', 66, 84, 1.4, 33, 70, (c) => drawBlack(c, seeded(5)));
  }
  if (has.has('locks')) add('flood', 72, 70, 1.3, 36, 35, (c) => drawFloodTile(c, seeded(5), pal.water));
  for (const o of lv.obstacles) {
    if (o.kind === 'map') for (const k of [0, 1]) add(`mound${k}`, 64, 42, 1.5, 32, 24, (c) => drawMound(c, seeded(5), k === 1));
    if (o.kind === 'scale') {
      add('pan', 172, 122, 1.4, 86, 61, (c) => drawPan(c, seeded(5)));
      for (const w of STONE_WEIGHTS) add(`weight${w}`, 60, 70, 1.7, 30, 60, (c) => drawWeight(c, seeded(w), w));
    }
    if (o.kind === 'guard') for (let p = 0; p <= 3; p++) for (let f = 0; f < 3; f++) add(`guard${p}_${f}`, 210, 186, 1.35, 98, 152, (c) => drawGuard(c, seeded(5), f / 3, p));
  }
}

/** Paints every sprite once and packs them into a few sheets, to keep the number of draw calls low. */
export function bake(scene: Phaser.Scene, lv: Level, roles: Role[], hats: string[]): Sheet {
  const region = lv.region;
  const items: Item[] = [];
  const add = (...a: Parameters<typeof item>) => items.push(item(...a));
  for (const role of new Set(roles))
    for (const view of ['front', 'back', 'side'] as View[])
      for (let f = 0; f < FRAMES; f++) add(`k_${role}_${view}_${f}`, 96, 116, 2, 48, 104, (c) => drawKeeper(c, role, view, f / FRAMES));
  for (const role of roles) add(`mark_${role}`, 30, 30, 2, 15, 15, (c) => drawMark(c, role, 11));

  for (const h of new Set(hats)) if (h !== 'none') add(`hat_${h}`, 80, 60, 2, 34, 46, (c) => drawHat(c, h));
  const kinds = new Set(lv.obstacles.map((o) => o.kind));
  if (kinds.has('code') || lv.sites.length)
    SIGNS.forEach((g, i) => add(`glyph_${i}`, 48, 48, 2, 24, 24, (c) => {
      c.translate(-19, -19);
      c.scale(1.6, 1.6);
      Object.assign(c, { lineCap: 'round', lineJoin: 'round', lineWidth: 2.4, strokeStyle: '#17151d' });
      c.stroke(new Path2D(g.d));
    }));
  if (lv.sites.length) places(add, lv);
  if (kinds.has('code')) {
    GLYPHS.forEach((g, i) => add(`stone${i}`, 90, 64, 1.5, 45, 32, (c) => drawStone(c, seeded(i * 5 + 3), g.d)));
    add('tablet', 80, 90, 1.6, 40, 76, (c) => drawTablet(c, seeded(4)));
  }
  if (kinds.has('chain')) add('font', 104, 68, 1.5, 52, 34, (c) => drawFont(c, seeded(4)));
  if (lv.rooms.length) {
    for (const f of FLAMES) add(`bowl_${f}`, 80, 90, 1.6, 40, 78, (c) => drawBowl(c, seeded(7), { gold: '#f7a92c', blue: '#4b9be0', red: '#d8442a', green: '#5fae4a' }[f], FLAME_INFO[f].color));
    add('relic', 70, 60, 1.6, 35, 48, (c) => drawRelic(c, seeded(5)));
  }
  for (let k = 0; k < 2; k++) add(`frog${k}`, 60, 54, 2, 30, 42, (c) => drawFrog(c, seeded(8), k === 1));
  for (let k = 0; k < 4; k++) add(`maw${k}`, 100, 124, 1.8, 50, 112, (c) => drawMaw(c, k / 3));
  add('mawface', 330, 500, 1, 165, 235, (c) => drawMawFace(c));
  const floorSet = FLOOR_PROPS[region];
  const wallSet = WALL_PROPS[region];
  for (let i = 0; i < VARIANTS; i++) {
    const w = wallSet[i % wallSet.length];
    add(`w${i}`, w.w + 30, w.h + 44, 1.15, (w.w + 30) / 2, w.h + 22, (c) => w.draw(c, seeded(i * 77 + 5)));
    const f = floorSet[i % floorSet.length];
    add(`f${i}`, f.w + 20, f.h + 26, 1.4, (f.w + 20) / 2, f.h + 12, (c) => f.draw(c, seeded(i * 31 + 9)));
  }
  add('flask', 40, 44, 2, 20, 34, (c) => drawFlask(c, seeded(4)));
  add('plank', 66, 36, 2, 33, 26, (c) => drawPlank(c, seeded(4)));
  add('shard', 44, 44, 2, 22, 34, (c) => drawShard(c, seeded(4)));
  add('memory', 60, 50, 2, 30, 38, (c) => drawMemory(c, seeded(4)));
  add('heavy', 120, 100, 1.6, 60, 74, (c) => drawHeavy(c, seeded(8), region));
  add('plate', 96, 66, 1.5, 48, 33, (c) => drawPlate(c, seeded(8)));
  add('crank', 70, 80, 1.6, 35, 68, (c) => drawCrank(c, seeded(8)));
  add('mirror', 70, 96, 1.6, 35, 80, (c) => drawMirror(c, seeded(8)));
  add('seal', 60, 60, 1.6, 30, 30, (c) => drawSeal(c, seeded(8)));
  add('bell', 90, 100, 1.6, 45, 86, (c) => drawBell(c, seeded(8)));
  add('socket', 110, 80, 1.4, 55, 40, (c) => drawSocket(c, seeded(8)));
  add('beacon', 160, 210, 1.6, 80, 180, (c) => drawBeacon(c, seeded(8)));
  for (let f = 0; f < FRAMES; f++) add(`blaze${f}`, 170, 180, 1.4, 85, 166, (c) => drawBlaze(c, seeded(8), f / FRAMES));
  add('gate', 150, 210, 1.4, 75, 194, (c) => gate(c, region));
  add('deck', 60, 150, 1.4, 30, 75, (c) => {
    const r = seeded(6);
    for (const x of [-22, 22]) ink(c, [[x * 0.2 - 25, x * 3], [0, x * 3 + 3], [25, x * 3]], 5, r, { taper: false });
    for (const x of [-15, 0, 15]) shape(c, poly([[x - 8, -66], [x + 6, -68], [x + 7, 66], [x - 7, 68]], r, 2), mix('#c98a4b', '#e9c186', r()), r, { line: 2.4, shade: '#6e3d25' });
  });
  for (let i = 0; i < 3; i++) add(`bramble${i}`, 90, 74, 1.4, 45, 44, (c) => drawBramble(c, seeded(i * 9 + 2)));
  for (const k of ['stalker', 'snuffer'] as const) for (let f = 0; f < FRAMES; f++) add(`s_${k}_${f}`, 100, 90, 1.5, 50, 42, (c) => drawShadow(c, k, f / FRAMES));
  for (let f = 0; f < FRAMES; f++) {
    add(`tallow${f}`, 120, 230, 1.6, 60, 216, (c) => drawTallow(c, f / FRAMES, false));
    add(`tallowr${f}`, 120, 230, 1.6, 60, 216, (c) => drawTallow(c, f / FRAMES, true));
    add(`hands${f}`, 80, 80, 1.6, 40, 62, (c) => drawHands(c, f / FRAMES));
  }
  add('face', 330, 560, 1, 165, 350, (c) => drawTallowFace(c));
  add('puddle', 76, 46, 1.6, 38, 23, (c) => drawPuddle(c));
  const boss = lv.boss;
  for (let f = 0; f < 6; f++) add(`boss${f}`, 250, boss === 'tallow' ? 250 : 220, 1.4, 125, boss === 'tallow' ? 170 : 130, (c) => (boss === 'tallow' ? (c.translate(0, 72), drawTallow(c, f / 6, f % 2 === 1)) : drawBoss(c, boss, f / 6)));
  for (const s of SKINS) add(`lantern_${s.id}`, 36, 56, 2, 18, 50, (c) => drawLantern(c, s.color));
  add('lamp', 60, 60, 1.6, 30, 46, (c) => {
    const r = seeded(3);
    for (let i = 0; i < 5; i++) shape(c, blob(Math.cos(i * 1.25) * 15, Math.sin(i * 1.25) * 6, 7, 5, r, 0.1, 9), '#b9b3aa', r, { line: 1.8 });
    shape(c, [[-9, 0], [-11, -12], [-4, -20], [1, -34], [6, -20], [11, -11], [8, 0], [0, 3]], '#f7a92c', r, { line: 2, light: '#fff3b0', shade: '#d8442a' });
  });
  add('wisp', 50, 60, 2, 25, 40, (c) => {
    const r = seeded(3);
    shape(c, [[-10, 2], [-13, -8], [-7, -18], [2, -32], [6, -18], [13, -7], [9, 3], [0, 7]], '#e9f4ff', r, { line: 2.2, shade: '#8fb2d8' });
    for (const s of [-1, 1]) {
      c.fillStyle = INK;
      c.beginPath();
      c.ellipse(s * 4, -5, 1.8, 2.8, 0, 0, 6.28);
      c.fill();
    }
  });
  add('blot', 40, 40, 1, 20, 20, (c) => {
    trace(c, blob(0, 0, 14, 14, seeded(2), 0.25, 14));
    c.fillStyle = '#ffffff';
    c.fill();
  });
  add('spark', 24, 24, 1.5, 12, 12, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 11);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(-12, -12, 24, 24);
  });
  add('shade', 90, 34, 1, 45, 17, (c) => {
    const g = c.createRadialGradient(0, 0, 4, 0, 0, 42);
    g.addColorStop(0, 'rgba(20,14,30,.6)');
    g.addColorStop(0.7, 'rgba(20,14,30,.35)');
    g.addColorStop(1, 'rgba(20,14,30,0)');
    c.scale(1, 0.38);
    c.fillStyle = g;
    c.fillRect(-45, -45, 90, 90);
  });
  const icon = (key: string, d: string, color: string) =>
    add(key, 44, 44, 2, 22, 22, (c) => {
      trace(c, blob(0, 0, 19, 19, seeded(key.length * 7), 0.06, 16));
      c.fillStyle = '#17151d';
      c.fill();
      c.strokeStyle = rgba('#efe6d2', 0.95);
      c.lineWidth = 1.6;
      c.stroke();
      c.translate(-12.6, -12.6);
      c.scale(1.05, 1.05);
      c.lineCap = c.lineJoin = 'round';
      c.lineWidth = 2.3;
      c.strokeStyle = color;
      c.stroke(new Path2D(d));
    });
  for (const [k, v] of Object.entries(PING_ICON)) icon(`ping_${k}`, v.d, v.color);
  for (const [k, v] of Object.entries(EMOTE_ICON)) icon(`emote_${k}`, v.d, '#ffd46b');

  const sheet: Sheet = new Map();
  const SIZE = 2048;
  items.sort((a, b) => b.cv.height - a.cv.height);
  let page = -1;
  let ctx!: Ctx;
  let cv!: HTMLCanvasElement;
  let x = SIZE;
  let y = SIZE;
  let row = 0;
  const pages: { key: string; cv: HTMLCanvasElement; put: { i: Item; x: number; y: number }[] }[] = [];
  for (const i of items) {
    if (x + i.cv.width + 2 > SIZE) {
      x = 1;
      y += row + 2;
      row = 0;
    }
    if (y + i.cv.height + 2 > SIZE) {
      page++;
      [cv, ctx] = canvas(SIZE, SIZE);
      pages.push({ key: `sheet${page}`, cv, put: [] });
      x = 1;
      y = 1;
      row = 0;
    }
    ctx.drawImage(i.cv, x, y);
    pages[page].put.push({ i, x, y });
    x += i.cv.width + 2;
    row = Math.max(row, i.cv.height);
  }
  for (const p of pages) {
    const tex = scene.textures.addCanvas(p.key, p.cv)!;
    for (const { i, x: fx, y: fy } of p.put) {
      tex.add(i.key, 0, fx, fy, i.cv.width, i.cv.height);
      sheet.set(i.key, { page: p.key, key: i.key, ax: i.ax, ay: i.ay, scale: 1 / i.scale });
    }
  }
  scene.textures.addCanvas('noise', makeNoise());
  return sheet;
}
