import type { Region, Role } from '@lantern/shared';
import { INK, blob, canvas, dots, ink, mix, poly, rgba, seeded, shape, trace, type Ctx, type P, type Rnd } from './brush';
import { HAT_AT, drawHat, drawKeeper, drawLantern, drawTallow } from './keepers';
import { PALETTES } from './palettes';
import { FLOOR_PROPS, WALL_PROPS, drawBeacon, drawBlaze, tree } from './props';

/** Full-screen paintings for the menus. Sizes are CSS pixels; `dpr` sets sharpness. */
export interface Vista { cv: HTMLCanvasElement; marks: Record<string, P> }

function base(w: number, h: number, dpr: number): [HTMLCanvasElement, Ctx] {
  const [cv, ctx] = canvas(w * dpr, h * dpr);
  ctx.scale(dpr, dpr);
  return [cv, ctx];
}
function sky(ctx: Ctx, w: number, h: number, stops: [number, string][], r: Rnd): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Wet clouds with hard drying edges.
  for (let i = 0; i < 16; i++) {
    const x = r() * w;
    const y = r() * h * 0.62;
    const rx = w * (0.07 + r() * 0.16);
    const ry = h * (0.02 + r() * 0.06);
    trace(ctx, blob(x, y, rx, ry, r, 0.22, 18));
    ctx.fillStyle = rgba(r() < 0.55 ? '#fff6df' : stops[0][1], 0.1 + r() * 0.16);
    ctx.fill();
    ctx.strokeStyle = rgba('#fff9ea', 0.12);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
function at(ctx: Ctx, x: number, y: number, s: number, fn: () => void, flip = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -s : s, s);
  fn();
  ctx.restore();
}
function ridge(w: number, y: number, amp: number, r: Rnd, n = 14): P[] {
  const pts: P[] = [[-60, y + amp]];
  for (let i = 0; i <= n; i++) pts.push([(i / n) * (w + 80) - 40, y + (r() - 0.5) * amp * 2]);
  return pts;
}
function hill(ctx: Ctx, w: number, h: number, y: number, amp: number, color: string, r: Rnd, line = 2.6): void {
  const top = ridge(w, y, amp, r);
  shape(ctx, [...top, [w + 70, h + 60], [-70, h + 60]], color, r, { line: 0, blooms: 14, rim: 0.004 });
  ink(ctx, top, line, r, { taper: false });
}

/** Three drowned arches on shared piers, the last one broken. */
function arcade(ctx: Ctx, x0: number, y: number, u: number, r: Rnd): void {
  const bay = 104 * u;
  const pier = 26 * u;
  const h = 132 * u;
  const top: P[] = [[x0 - pier / 2, y - h], [x0 + bay * 1.4, y - h - 6 * u], [x0 + bay * 2.35, y - h + 2 * u], [x0 + bay * 2.62, y - h * 0.8], [x0 + bay * 2.9, y - h * 0.86]];
  const body: P[] = [[x0 - pier / 2, y], ...top, [x0 + bay * 3 + pier / 2, y - h * 0.52], [x0 + bay * 3 + pier / 2, y]];
  shape(ctx, poly(body, r, 4), '#ead7ac', r, { line: 3.4, shade: '#8a6a58', blooms: 12 });
  for (let i = 0; i < 3; i++) {
    const cx = x0 + bay * (i + 0.5);
    const half = (bay - pier) / 2;
    const spring = y - h * 0.44;
    const pts: P[] = [[cx - half, y + 3], [cx - half, spring]];
    for (let k = 1; k < 8; k++) pts.push([cx - Math.cos((k / 8) * Math.PI) * half, spring - Math.sin((k / 8) * Math.PI) * half * (i === 2 ? 0.55 : 1)]);
    pts.push([cx + half, spring], [cx + half, y + 3]);
    ctx.beginPath();
    pts.forEach((p, k) => (k ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath();
    const g = ctx.createLinearGradient(0, spring - half, 0, y);
    g.addColorStop(0, '#f1b98a');
    g.addColorStop(0.5, '#7fc4bd');
    g.addColorStop(1, '#1f8a96');
    ctx.fillStyle = g;
    ctx.fill();
    ink(ctx, pts, 2.8, r, { taper: false });
    for (const a of [0.25, 0.5, 0.75]) ink(ctx, [[cx - Math.cos(a * Math.PI) * half, spring - Math.sin(a * Math.PI) * half], [cx - Math.cos(a * Math.PI) * half * 1.25, spring - Math.sin(a * Math.PI) * half * 1.25]], 1.6, r, { a: 0.6 });
    ink(ctx, [[cx - bay * 0.7, y + 8 * u], [cx, y + 11 * u], [cx + bay * 0.6, y + 7 * u]], 2, r, { color: '#e9fbf6', a: 0.85 });
  }
}

export function landingVista(w: number, h: number, dpr: number): Vista {
  const [cv, ctx] = base(w, h, dpr);
  const r = seeded(2026);
  const tall = h > w;
  const u = Math.min(w / 1440, h / 860) * (tall ? 1.5 : 1);
  sky(ctx, w, h, [[0, '#2f7f95'], [0.28, '#79b8b0'], [0.5, '#f5d9a2'], [0.68, '#f0a676'], [1, '#d98c5f']], r);

  const hx = tall ? w * 0.6 : w * 0.7;
  const horizon = tall ? h * 0.52 : h * 0.6;
  // Low sun behind the mountain.
  for (const [k, a] of [[190, 0.18], [130, 0.24], [84, 0.6]] as const) {
    trace(ctx, blob(hx - 130 * u, horizon - 190 * u, k * u, k * u, r, 0.03, 20));
    ctx.fillStyle = rgba('#fff3c9', a);
    ctx.fill();
  }

  // The Glass Mountain and its dark beacon.
  const mtn: P[] = [[hx - 420 * u, horizon + 60], [hx - 270 * u, horizon - 120 * u], [hx - 190 * u, horizon - 150 * u], [hx - 80 * u, horizon - 330 * u], [hx - 20 * u, horizon - 400 * u], [hx + 30 * u, horizon - 395 * u], [hx + 110 * u, horizon - 250 * u], [hx + 190 * u, horizon - 215 * u], [hx + 330 * u, horizon - 60 * u], [hx + 450 * u, horizon + 60]];
  shape(ctx, poly(mtn, r, 6), '#8cc9d6', r, { line: 3.6, light: '#fdf1ea', shade: '#34628f', blooms: 12 });
  for (const f of [
    [[-20, -400], [-60, -250], [-20, -160], [-110, 20]], [[30, -395], [60, -240], [10, -130], [70, 30]], [[-190, -150], [-170, -80], [-240, 20]], [[190, -215], [160, -120], [230, 20]],
  ] as P[][]) ink(ctx, poly(f.map(([x, y]) => [hx + x * u, horizon + y * u] as P), r, 2), 2.6, r, { a: 0.65 });
  for (const f of [[[-20, -400], [-80, -330], [-60, -250]], [[30, -395], [110, -250], [60, -240]], [[-60, -250], [-20, -160], [60, -240]]] as P[][]) {
    trace(ctx, poly(f.map(([x, y]) => [hx + x * u, horizon + y * u] as P), r, 2));
    ctx.fillStyle = rgba(f[0][0] > 0 ? '#e38d86' : '#ffffff', 0.4);
    ctx.fill();
  }
  at(ctx, hx + 4 * u, horizon - 392 * u, 0.62 * u, () => drawBeacon(ctx, r));

  hill(ctx, w, h, horizon - 6 * u, 26 * u, '#7fb08a', r);
  // Drowned arches and a still lake on the right.
  const ly = horizon + 40 * u;
  shape(ctx, blob(w * (tall ? 0.95 : 0.93), ly + 62 * u, 440 * u, 84 * u, r, 0.05, 24), '#2aa0a6', r, { line: 2.8, shade: '#0e4a63', light: '#c6efe2', blooms: 12 });
  arcade(ctx, w - 356 * u, ly + 52 * u, u, r);
  for (const [x, y, s, k] of [[w - 60 * u, ly + 104 * u, 0.95, 8], [w - 415 * u, ly + 84 * u, 0.6, 3], [w - 235 * u, ly + 112 * u, 0.5, 5]] as const) at(ctx, x, y, s * u, () => WALL_PROPS.library[2].draw(ctx, seeded(k)));

  hill(ctx, w, h, horizon + 118 * u, 22 * u, '#a9bf62', r, 3);

  // Forest on the left, deepening toward the viewer.
  for (let i = 0; i < 9; i++) {
    const k = i / 9;
    at(ctx, w * (tall ? 0.42 : 0.31) * (1 - k) - 20 * u + r() * 40 * u, horizon + (60 + k * 130) * u, (0.7 + k * 0.9) * u, () => (i % 3 === 1 ? WALL_PROPS.forest[2].draw(ctx, r) : tree(ctx, r, 140 + r() * 50, i % 4 === 2 ? ['#c9a13a', '#8fae3f', '#d9843a'] : undefined)));
  }
  // The path.
  const py = tall ? h * 0.74 : h * 0.8;
  shape(ctx, [[hx - 40 * u, horizon + 96 * u], [hx - 170 * u, horizon + 150 * u], [w * 0.52, py - 14 * u], [w * 0.2, py + 60 * u], [-60, py + 70 * u], [-60, h + 40], [w * 0.62, h + 40], [w * 0.8, py + 40 * u], [hx - 60 * u, horizon + 160 * u], [hx - 10 * u, horizon + 100 * u]], '#f0d49a', r, { line: 2.8, shade: '#c07c4a', blooms: 10 });
  for (let i = 0; i < 26; i++) {
    const x = w * (0.1 + r() * 0.6);
    ink(ctx, [[x - 10, py + 50 * u + r() * 60], [x, py + 46 * u + r() * 60], [x + 12, py + 50 * u + r() * 60]], 1.6, r, { a: 0.32 });
  }

  // Four keepers, one light.
  const kx = tall ? w * 0.5 : w * 0.56;
  const ky = py + 26 * u;
  const ks = (tall ? 1.35 : 1.6) * u;
  const line: [Role, number, number][] = [['weaver', -170, 12], ['warden', -78, 26], ['ember', 14, 8], ['moth', 102, 22]];
  for (const [role, dx, dy] of line) {
    trace(ctx, blob(kx + dx * u, ky + dy * u, 34 * u, 9 * u, r, 0.05, 14));
    ctx.fillStyle = rgba('#5a2f38', 0.4);
    ctx.fill();
    at(ctx, kx + dx * u, ky + dy * u, ks, () => drawKeeper(ctx, role, 'side', 0.12 + dx * 0.01));
  }
  const lx = kx + 58 * u;
  const lyy = ky - 34 * u;
  ink(ctx, [[kx + 36 * u, ky - 50 * u], [kx + 47 * u, ky - 72 * u], [lx, ky - 76 * u]], 4 * u, r);
  at(ctx, lx, lyy, 1.05 * u, () => drawLantern(ctx, '#ffcf6b'));

  // Things close enough to touch.
  for (let i = 0; i < 9; i++) at(ctx, w * (i / 8) + (r() - 0.5) * 60, h + 6 + r() * 20, (1.5 + r() * 0.8) * u, () => FLOOR_PROPS.forest[i % 5].draw(ctx, r));
  if (!tall) at(ctx, w * 0.925, h * 0.985, 1.55 * u, () => WALL_PROPS.library[2].draw(ctx, seeded(4)));
  at(ctx, w * (tall ? 0.98 : 1.0), h * 0.93, 1.2 * u, () => WALL_PROPS.mountain[0].draw(ctx, seeded(6)));
  dots(ctx, w * 0.5, h * 0.4, w * 0.5, 70, '#fff3c9', r, 2);
  return { cv, marks: { lantern: [lx, lyy - 16 * u], beacon: [hx + 4 * u, horizon - 470 * u] } };
}

/** The clearing around the unlit campfire. Seats are where the keepers stand. */
export function campVista(w: number, h: number, dpr: number, region: Region, folk: { role: Role; ready: boolean; id: number; hat?: string; tallow?: boolean }[]): Vista {
  const [cv, ctx] = base(w, h, dpr);
  const r = seeded(region.length * 91);
  const pal = PALETTES[region];
  const tall = h > w;
  const u = tall ? Math.min(w / 620, h / 1000) : Math.min(w / 1320, h / 820);
  const night = mix(pal.deep, '#0b1430', 0.25);
  sky(ctx, w, h, [[0, night], [0.4, pal.water], [0.62, pal.sky], [1, pal.ground[0]]], r);
  const hz = h * (tall ? 0.33 : 0.36);
  dots(ctx, w / 2, hz * 0.4, w * 0.6, 90, '#fff6d8', r, 1.8);
  hill(ctx, w, h, hz + 20 * u, 40 * u, mix(pal.wall[0], pal.sky, 0.45), r);
  const set = WALL_PROPS[region];
  for (let i = 0; i < 15; i++) {
    const k = Math.abs(i - 7) / 7;
    at(ctx, (i / 14) * w + (r() - 0.5) * 30, hz + (60 + k * 60 + r() * 20) * u, (0.95 + k * 0.85) * u, () => set[Math.floor(r() * set.length)].draw(ctx, r));
  }
  const cx = w / 2;
  const cy = tall ? h * 0.55 : h * 0.56;
  shape(ctx, blob(cx, cy + 70 * u, w * 0.74, 230 * u, r, 0.04, 26), pal.ground[0], r, { line: 3, shade: mix(pal.ground[1], '#402c40', 0.4), blooms: 18, rim: 0.006 });
  shape(ctx, blob(cx, cy + 16 * u, 128 * u, 44 * u, r, 0.06, 20), mix(pal.ground[0], '#5d3b34', 0.45), r, { line: 2.4 });
  // Ring of stones and crossed logs.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    shape(ctx, blob(cx + Math.cos(a) * 82 * u, cy + 14 * u + Math.sin(a) * 28 * u, 15 * u, 10 * u, r, 0.1, 10), '#b9b3aa', r, { line: 2.2, shade: '#4f4a58' });
  }
  for (const a of [-0.5, 0.35, 1.2, 2.2]) {
    const x = Math.cos(a) * 52 * u;
    const y = Math.sin(a) * 15 * u;
    ink(ctx, [[cx - x, cy + 12 * u - y], [cx, cy - 4 * u], [cx + x, cy + 8 * u + y]], 15 * u, r, { taper: false });
    ink(ctx, [[cx - x, cy + 11 * u - y], [cx, cy - 5 * u], [cx + x, cy + 7 * u + y]], 10 * u, r, { color: '#a5623a', taper: false });
  }
  const marks: Record<string, P> = { fire: [cx, cy - 8 * u] };
  const spots: P[] = tall ? [[-0.29, -46], [0.29, -46], [-0.3, 104], [0.3, 104]] : [[-0.265, 40], [0.265, 40], [-0.135, 104], [0.135, 104]];
  const flip = [false, true, false, true];
  const ks = (tall ? 1.75 : 1.95) * u;
  [0, 1, 2, 3].forEach((slot) => {
    const [fx, dy] = spots[slot];
    const x = cx + fx * w * (tall ? 1 : Math.min(1, 1320 / w + 0.12));
    const y = cy + dy * u;
    marks[`seat${slot}`] = [x, y - 56 * u];
    const who = folk.find((f) => f.id === slot);
    trace(ctx, blob(x, y, 46 * u, 13 * u, r, 0.06, 14));
    ctx.fillStyle = rgba(INK, who ? 0.42 : 0.16);
    ctx.fill();
    if (who?.tallow) at(ctx, x, y + 6 * u, ks * 0.8, () => drawTallow(ctx, 0.1, false), flip[slot]);
    else if (who) {
      at(ctx, x, y, ks, () => {
        drawKeeper(ctx, who.role, slot >= 2 ? 'front' : 'side', 0);
        if (!who.hat || who.hat === 'none') return;
        ctx.translate(0, HAT_AT[who.role]);
        drawHat(ctx, who.hat);
      }, flip[slot]);
    }
    else ink(ctx, blob(x, y - 4 * u, 30 * u, 10 * u, r, 0.08, 14), 2, r, { closed: true, a: 0.5 });
  });
  marks.lantern = [cx, cy - 60 * u];
  for (let i = 0; i < 7; i++) at(ctx, w * (i / 6), h + 8, (1.25 + r() * 0.6) * u, () => FLOOR_PROPS[region][i % FLOOR_PROPS[region].length].draw(ctx, r));
  return { cv, marks };
}

/** The end of a run: the beacon either blazing over a painted land or standing cold. */
export function beaconVista(w: number, h: number, dpr: number, region: Region, folk: { role: Role }[], burning = false): Vista {
  const [cv, ctx] = base(w, h, dpr);
  const r = seeded(region.length * 37);
  const pal = PALETTES[region];
  const tall = h > w;
  const u = tall ? Math.min(w / 560, h / 1000) : Math.min(w / 1320, h / 820);
  sky(ctx, w, h, [[0, pal.water], [0.35, mix(pal.sky, pal.water, 0.3)], [0.62, pal.sky], [1, pal.accent2]], r);
  const bx = tall ? w * 0.5 : w * 0.74;
  const by = tall ? h * 0.36 : h * 0.7;
  hill(ctx, w, h, by - 120 * u, 60 * u, mix(pal.wall[2], pal.sky, 0.5), r);
  hill(ctx, w, h, by - 30 * u, 40 * u, mix(pal.wall[1], pal.sky, 0.25), r);
  const set = WALL_PROPS[region];
  for (let i = 0; i < 12; i++) {
    const x = (i / 11) * w;
    if (Math.abs(x - bx) < 150 * u) continue;
    at(ctx, x, by + (20 + r() * 40) * u, (0.9 + r() * 0.4) * u, () => set[Math.floor(r() * set.length)].draw(ctx, r));
  }
  hill(ctx, w, h, by + 40 * u, 18 * u, pal.ground[0], r, 3);
  if (burning) {
    // Long wet rays across the sky.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + 0.1;
      const L = Math.max(w, h);
      ctx.fillStyle = rgba(i % 2 ? '#fff3c0' : '#ffcf7a', 0.2);
      ctx.beginPath();
      ctx.moveTo(bx, by - 190 * u);
      ctx.lineTo(bx + Math.cos(a - 0.07) * L, by - 190 * u + Math.sin(a - 0.07) * L);
      ctx.lineTo(bx + Math.cos(a + 0.07) * L, by - 190 * u + Math.sin(a + 0.07) * L);
      ctx.fill();
    }
    at(ctx, bx, by - 152 * u, 1.55 * u, () => drawBlaze(ctx, r));
  }
  at(ctx, bx, by + 60 * u, 1.9 * u, () => drawBeacon(ctx, r));
  folk.forEach((f, i) => {
    const x = bx + (i - (folk.length - 1) / 2) * 92 * u + (i % 2 ? 10 : -10) * u;
    at(ctx, x, by + (128 + (i % 2) * 14) * u, 1.45 * u, () => drawKeeper(ctx, f.role, 'front', 0));
  });
  for (let i = 0; i < 8; i++) at(ctx, w * (i / 7), h + 6, (1.3 + r() * 0.6) * u, () => FLOOR_PROPS[region][i % FLOOR_PROPS[region].length].draw(ctx, r));
  return { cv, marks: { beacon: [bx, by - 175 * u] } };
}
