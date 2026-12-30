import { T, TILE, type Level } from '@lantern/shared';
import { blob, canvas, ink, mix, rgba, seeded, trace, wash, type Ctx, type P } from './brush';
import { PALETTES } from './palettes';

export const GROUND_SCALE = 0.5;
const CHUNK = 1024;

/** Paints the ground of a whole level as watercolour sheets. Terrain is grown from soft blobs, so no tile edges show. */
export function paintGround(lv: Level): { cv: HTMLCanvasElement; x: number; y: number }[] {
  const pal = PALETTES[lv.region];
  const S = GROUND_SCALE;
  const W = lv.w * TILE * S;
  const H = lv.h * TILE * S;
  const out: { cv: HTMLCanvasElement; x: number; y: number }[] = [];
  const at = (c: number, r: number) => (c < 0 || r < 0 || c >= lv.w || r >= lv.h ? T.WALL : lv.tiles[r * lv.w + c]);
  const t = TILE * S;

  for (let ox = 0; ox < W; ox += CHUNK) {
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
    paintAll((v) => v === T.ICE, 1.0, () => '#7fb9d6', 0.5, 31);
    paintAll((v) => v === T.ICE, 0.8, (rn) => mix('#d8f1f7', '#a7d8ea', rn()), 0.92, 32);
    each((c, r, k) => {
      const v = lv.tiles[k];
      const rn = seeded(k * 71 + 1);
      const x = (c + 0.5) * t;
      const y = (r + 0.5) * t;
      if (v === T.SHALLOW && rn() < 0.6) {
        const w = 5 + rn() * 9;
        ink(ctx, [[x - w, y], [x - w * 0.3, y - 2.5], [x + w * 0.4, y + 1], [x + w, y - 1]], 1.1, rn, { color: '#f3fffb', a: 0.8 });
      } else if (v === T.ICE && rn() < 0.4) {
        ink(ctx, [[x - 8, y - 5], [x, y + rn() * 4], [x + 9, y - 2 + rn() * 6]], 0.9, rn, { color: '#4f94ad', a: 0.8 });
      } else if (v === T.FLOOR && rn() < 0.22) {
        const w = 3 + rn() * 5;
        ink(ctx, [[x - w, y], [x, y - w * 0.5], [x + w, y + 1]], 1, rn, { a: 0.32 });
      }
    });

    chasms(ctx, lv, t, c0, c1, pal.deep, pal.water);

    // The brush line where floor meets wall.
    each((c, r, k) => {
      if (!floor(lv.tiles[k])) return;
      const rn = seeded(k * 97 + 5);
      const j = () => (rn() - 0.5) * 4;
      const edge = (dc: number, dr: number) => {
        const v = at(c + dc, r + dr);
        if (v !== T.WALL && v !== T.CHASM) return;
        const cx = (c + 0.5 + dc * 0.62) * t;
        const cy = (r + 0.5 + dr * 0.62) * t;
        const px = dr * t * 0.62;
        const py = dc * t * 0.62;
        const p: P[] = [[cx - px + j(), cy - py + j()], [cx + dc * 2 + j() * 0.5, cy + dr * 2 + j() * 0.5], [cx + px + j(), cy + py + j()]];
        ink(ctx, p, v === T.CHASM ? 3.4 : 2.6, rn, { a: 0.85 });
      };
      edge(1, 0);
      edge(-1, 0);
      edge(0, 1);
      edge(0, -1);
    });
    out.push({ cv, x: ox / S, y: 0 });
  }
  return out;
}

function chasms(ctx: Ctx, lv: Level, t: number, c0: number, c1: number, deep: string, water: string): void {
  for (let r = 0; r < lv.h; r++)
    for (let c = Math.max(0, c0); c <= Math.min(lv.w - 1, c1); c++) {
      const k = r * lv.w + c;
      const v = lv.tiles[k];
      if (v !== T.CHASM && v !== T.BRIDGE && v !== T.STONES) continue;
      const rn = seeded(k * 41);
      const x = (c + 0.5) * t;
      const y = (r + 0.5) * t;
      trace(ctx, blob(x, y, t * 0.92, t * 0.92, rn, 0.1, 9));
      ctx.fillStyle = mix(deep, '#05070f', 0.35 + rn() * 0.15);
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
      if (rn() < 0.35) ink(ctx, [[x - 9, y], [x - 2, y - 2], [x + 5, y + 2], [x + 11, y]], 1.1, rn, { color: water, a: 0.55 });
      if (v === T.STONES) {
        for (let i = 0; i < 2; i++) {
          const b = blob(x + (rn() - 0.5) * t * 0.5, y + (i - 0.5) * t * 0.5, t * 0.24, t * 0.18, rn, 0.12, 10);
          wash(ctx, b, '#d8cba8', rn, { shade: '#5d5a5e' });
          ink(ctx, b, 1.6, rn, { closed: true });
        }
      }
    }
}
