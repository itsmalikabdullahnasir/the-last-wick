import { T, TILE, type Level } from '@lantern/shared';
import { blob, canvas, ink, mix, rgba, seeded, trace, wash, type Ctx, type P } from './brush';
import { PALETTES } from './palettes';

export const GROUND_SCALE = 0.5;
const CHUNK = 512;
/** How much world one painted sheet covers. */
export const SHEET_WORLD = CHUNK / GROUND_SCALE;
export const sheetCount = (lv: Level): number => Math.ceil((lv.w * TILE * GROUND_SCALE) / CHUNK);

/** Paints one sheet of a level's ground in watercolour. Terrain is grown from soft blobs, so no tile edges show. */
export function paintSheet(lv: Level, index: number): HTMLCanvasElement {
  const pal = PALETTES[lv.region];
  const S = GROUND_SCALE;
  const W = lv.w * TILE * S;
  const H = lv.h * TILE * S;
  const t = TILE * S;

  const ox = index * CHUNK;
  const [cv, ctx] = canvas(Math.min(CHUNK, W - ox), H);
  ctx.translate(-ox, 0);
  // Tiles near this sheet, with a margin so shapes continue across the seam. Every tile seeds its own randomness.
  const c0 = Math.floor(ox / t) - 3;
  const c1 = Math.ceil((ox + CHUNK) / t) + 3;
  const each = (fn: (c: number, r: number, k: number) => void) => {
    for (let r = 0; r < lv.h; r++) for (let c = c0; c <= c1; c++) if (c >= 0 && c < lv.w) fn(c, r, r * lv.w + c);
  };
  const paintAll = (test: (k: number) => boolean, grow: number, color: (rn: () => number) => string, a: number, salt: number) =>
    each((c, r, k) => {
      if (!test(lv.tiles[k])) return;
      const rn = seeded(k * 31 + salt);
      trace(ctx, blob((c + 0.5) * t, (r + 0.5) * t, t * grow, t * grow, rn, 0.12, 9));
      ctx.fillStyle = rgba(color(rn), a);
      ctx.fill();
    });

  // Undergrowth beneath the walls.
  ctx.fillStyle = mix(pal.wall[0], '#0f1626', 0.55);
  ctx.fillRect(ox, 0, CHUNK, H);
  each((c, r, k) => {
    const rn = seeded(k * 17 + 3);
    if (rn() < 0.5) return;
    const b = blob((c + rn()) * t, (r + rn()) * t, t * (0.7 + rn() * 0.9), t * (0.6 + rn() * 0.7), rn, 0.2, 10);
    trace(ctx, b);
    ctx.fillStyle = rgba(mix(pal.wall[Math.floor(rn() * pal.wall.length)], '#10203a', 0.38), 0.4);
    ctx.fill();
  });

  const floor = (v: number) => v !== T.WALL && v !== T.CHASM && v !== T.BRIDGE && v !== T.STONES;
  paintAll(floor, 1.02, () => mix(pal.ground[1], '#2a2030', 0.55), 1, 5);
  paintAll(floor, 0.86, () => pal.ground[0], 1, 7);
  each((c, r, k) => {
    if (!floor(lv.tiles[k])) return;
    const rn = seeded(k * 53 + 11);
    if (rn() < 0.55) return;
    const col = pal.ground[Math.floor(rn() * pal.ground.length)];
    const x = (c + rn()) * t;
    const y = (r + rn()) * t;
    const rad = t * (0.8 + rn() * 1.6);
    const g = ctx.createRadialGradient(x, y, rad * 0.15, x, y, rad);
    g.addColorStop(0, rgba(col, 0.34));
    g.addColorStop(0.8, rgba(col, 0.3));
    g.addColorStop(0.93, rgba(mix(col, '#3a3040', 0.25), 0.2));
    g.addColorStop(1, rgba(col, 0));
    ctx.save();
    // Keep stray washes on the floor by only painting where floor blobs already are.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    ctx.restore();
  });

  // Region terrain.
  paintAll((v) => v === T.SHALLOW, 0.98, () => mix(pal.water, '#ffffff', 0.25), 0.55, 21);
  paintAll((v) => v === T.SHALLOW, 0.76, (rn) => mix(pal.water, rn() < 0.5 ? '#0e3f57' : '#8fe0d8', rn() * 0.3), 0.85, 22);
  // Carnival boards that move, and cold wax.
  paintAll((v) => v === T.BELT, 0.98, () => '#8a4a35', 0.55, 41);
  paintAll((v) => v === T.BELT, 0.8, (rn) => mix('#d9845a', '#e9b06a', rn()), 0.95, 42);
  paintAll((v) => v === T.WAX, 1.0, () => '#8f7a58', 0.5, 51);
  paintAll((v) => v === T.WAX, 0.82, (rn) => mix('#f6edd0', '#e4d3a2', rn()), 0.95, 52);
  paintAll((v) => v === T.ICE, 1.0, () => '#7fb9d6', 0.5, 31);
  paintAll((v) => v === T.ICE, 0.8, (rn) => mix('#d8f1f7', '#a7d8ea', rn()), 0.92, 32);
  each((c, r, k) => {
    const v = lv.tiles[k];
    const rn = seeded(k * 71 + 1);
    const x = (c + rn()) * t;
    const y = (r + rn()) * t;
    if (v === T.SHALLOW && rn() < 0.6) {
      const w = 5 + rn() * 9;
      ink(ctx, [[x - w, y], [x - w * 0.3, y - 2.5], [x + w * 0.4, y + 1], [x + w, y - 1]], 1.1, rn, { color: '#f3fffb', a: 0.8 });
    } else if (v === T.ICE && rn() < 0.4) {
      ink(ctx, [[x - 8, y - 5], [x, y + rn() * 4], [x + 9, y - 2 + rn() * 6]], 0.9, rn, { color: '#4f94ad', a: 0.8 });
    } else if (v === T.BELT) {
      ink(ctx, [[x - 13, (r + 0.5) * t - 7], [x + 13, (r + 0.5) * t - 7]], 1.2, rn, { a: 0.55 });
      ink(ctx, [[x - 13, (r + 0.5) * t + 7], [x + 13, (r + 0.5) * t + 7]], 1.2, rn, { a: 0.55 });
    } else if (v === T.WAX && rn() < 0.5) {
      ink(ctx, [[x - 6, y - 3], [x - 1, y + 4], [x + 6, y + 1]], 2.2, rn, { color: '#fffbe6', a: 0.9 });
    } else if (v === T.FLOOR && rn() < 0.22) {
      const w = 3 + rn() * 5;
      ink(ctx, [[x - w * 0.5, y], [x - w * 0.3, y - w * 0.9]], 1.2, rn, { a: 0.34 });
      ink(ctx, [[x, y], [x + w * 0.35, y - w]], 1.2, rn, { a: 0.34 });
    }
  });

  // The brush line where floor meets wall, traced around the shapes rather than along tile sides.
  for (const line of contours(lv)) {
    if (line.maxX * S < ox - 40 || line.minX * S > ox + CHUNK + 40) continue;
    const rn = seeded(line.seed);
    ink(ctx, line.pts.map(([x, y]) => [x * S, y * S] as P), 3.1, rn, { a: 0.9, taper: false });
    ink(ctx, line.pts.map(([x, y]) => [x * S + 2.4, y * S + 3.2] as P), 1.2, rn, { a: 0.35, taper: false });
  }
  // Water last, so no brush line crosses it.
  chasms(ctx, lv, t, c0, c1, pal.deep, pal.water);
  return cv;
}

interface Line { pts: P[]; minX: number; maxX: number; seed: number }
let cached: { lv: Level; lines: Line[] } | null = null;

/** Smooth outlines around all walkable ground, in world pixels. */
function contours(lv: Level): Line[] {
  if (cached?.lv === lv) return cached.lines;
  // Two samples per tile, softened, so corners round off.
  const W = lv.w * 2;
  const H = lv.h * 2;
  const raw = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = lv.tiles[(y >> 1) * lv.w + (x >> 1)];
      raw[y * W + x] = v === T.WALL || v === T.CHASM || v === T.STONES || v === T.BRIDGE ? 0 : 1;
    }
  const f = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let sum = 0;
      let n = 0;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const k = 5 - Math.abs(i) - Math.abs(j);
          if (k <= 0) continue;
          const xx = Math.min(W - 1, Math.max(0, x + i));
          const yy = Math.min(H - 1, Math.max(0, y + j));
          sum += raw[yy * W + xx] * k;
          n += k;
        }
      f[y * W + x] = sum / n + Math.sin(x * 0.9 + lv.seed) * 0.05 + Math.sin(y * 1.1 + x * 0.35) * 0.05;
    }
  const u = TILE / 2;
  const L = 0.36;
  const segs = new Map<string, [P, string]>();
  const pt = (x0: number, y0: number, x1: number, y1: number): P => {
    const a = f[y0 * W + x0];
    const b = f[y1 * W + x1];
    const t = (L - a) / (b - a || 1);
    return [(x0 + (x1 - x0) * t + 0.5) * u, (y0 + (y1 - y0) * t + 0.5) * u];
  };
  const id = (p: P) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      const c = (f[y * W + x] > L ? 8 : 0) | (f[y * W + x + 1] > L ? 4 : 0) | (f[(y + 1) * W + x + 1] > L ? 2 : 0) | (f[(y + 1) * W + x] > L ? 1 : 0);
      if (c === 0 || c === 15) continue;
      const top = () => pt(x, y, x + 1, y);
      const right = () => pt(x + 1, y, x + 1, y + 1);
      const bot = () => pt(x, y + 1, x + 1, y + 1);
      const left = () => pt(x, y, x, y + 1);
      // Each pair runs with the floor on the same side, so the pieces chain into loops.
      const pairs: [P, P][] = ({
        1: [[left(), bot()]], 2: [[bot(), right()]], 3: [[left(), right()]], 4: [[right(), top()]], 5: [[left(), top()], [right(), bot()]], 6: [[bot(), top()]], 7: [[left(), top()]],
        8: [[top(), left()]], 9: [[top(), bot()]], 10: [[top(), right()], [bot(), left()]], 11: [[top(), right()]], 12: [[right(), left()]], 13: [[right(), bot()]], 14: [[bot(), left()]],
      } as Record<number, [P, P][]>)[c];
      for (const [p, q] of pairs) segs.set(id(p), [q, id(q)]);
      for (const [p] of pairs) starts.set(id(p), p);
    }
  const lines: Line[] = [];
  let n = 0;
  while (segs.size) {
    const first = segs.keys().next().value as string;
    let k = first;
    const pts: P[] = [starts.get(first)!];
    while (segs.has(k)) {
      const [p, next] = segs.get(k)!;
      segs.delete(k);
      pts.push(p);
      k = next;
    }
    // Break long loops into brush-length strokes with small overlaps.
    const thin = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);
    for (let i = 0; i < thin.length - 1; i += 16) {
      const part = thin.slice(i, i + 18);
      if (part.length < 2) continue;
      const xs = part.map((p) => p[0]);
      lines.push({ pts: part, minX: Math.min(...xs), maxX: Math.max(...xs), seed: ++n * 71 });
    }
  }
  starts.clear();
  cached = { lv, lines };
  return lines;
}
const starts = new Map<string, P>();

function chasms(ctx: Ctx, lv: Level, t: number, c0: number, c1: number, deep: string, water: string): void {
  // Two coats: a slightly larger one in ink makes the bank, the second is the water.
  for (const coat of [2.6, 0])
    for (let r = 0; r < lv.h; r++)
      for (let c = Math.max(0, c0); c <= Math.min(lv.w - 1, c1); c++) {
        const k = r * lv.w + c;
        const v = lv.tiles[k];
        if (v !== T.CHASM && v !== T.BRIDGE && v !== T.STONES) continue;
        const rn = seeded(k * 41);
        const x = (c + 0.5) * t;
        const y = (r + 0.5) * t;
        trace(ctx, blob(x + (rn() - 0.5) * 5, y, t * (0.85 + rn() * 0.35) + coat, t * 0.95 + coat, rn, 0.16, 9));
        ctx.fillStyle = coat ? '#17151d' : mix(deep, '#05070f', 0.35 + rn() * 0.15);
        ctx.fill();
      }
  for (let r = 0; r < lv.h; r++)
    for (let c = Math.max(0, c0); c <= Math.min(lv.w - 1, c1); c++) {
      const k = r * lv.w + c;
      const v = lv.tiles[k];
      if (v !== T.CHASM && v !== T.BRIDGE && v !== T.STONES) continue;
      const rn = seeded(k * 43);
      const x = (c + 0.5) * t;
      const y = (r + 0.5) * t;
      const deepLine = (rn() - 0.5) * t;
      if (rn() < 0.55) ink(ctx, [[x - 14, y + deepLine], [x - 3, y - 3 + deepLine], [x + 6, y + 3 + deepLine], [x + 17, y + deepLine]], 1 + rn() * 1.6, rn, { color: water, a: 0.35 + rn() * 0.4 });
      if (v === T.STONES) {
        for (let i = 0; i < 2; i++) {
          const b = blob(x + (rn() - 0.5) * t * 0.5, y + (i - 0.5) * t * 0.5, t * 0.24, t * 0.18, rn, 0.12, 10);
          wash(ctx, b, '#d8cba8', rn, { shade: '#5d5a5e' });
          ink(ctx, b, 1.6, rn, { closed: true });
        }
      }
    }
}
