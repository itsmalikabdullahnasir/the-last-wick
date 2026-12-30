import { PLAYER_HALF, TILE, beltAt, clamp, gustAt, lightRadius, rngNext, tideAt } from './constants';
import { T, type Level, type SiteDef } from './level';
import { SITE_D, SITE_W } from './sites';

export interface Body { x: number; y: number; vx: number; vy: number }
export interface MoveEnv {
  level: Level;
  /** solved[i] opens the way through obstacle i. */
  solved: boolean[];
  lx: number;
  ly: number;
  fuel: number;
  t: number;
  doors: boolean[];
  /** Is this spot in the lantern's own light? Candles and torches do not count. */
  glow: (x: number, y: number) => boolean;
  /** Everything left of this has fallen away in the last run. */
  front: number;
}
export type Mode = 'walk' | 'hold' | 'wisp' | 'heavy' | 'raft';

export function tileAt(lv: Level, x: number, y: number): number {
  const c = Math.floor(x / TILE);
  const r = Math.floor(y / TILE);
  return c < 0 || r < 0 || c >= lv.w || r >= lv.h ? T.WALL : lv.tiles[r * lv.w + c];
}

export function tileBlocked(env: MoveEnv, c: number, r: number, mode: Mode): boolean {
  const lv = env.level;
  if (c < 0 || r < 0 || c >= lv.w || r >= lv.h) return true;
  if (mode === 'wisp') return false;
  const k = r * lv.w + c;
  if (mode === 'raft') return lv.tiles[k] !== T.DEEP;
  const lit = () => env.glow((c + 0.5) * TILE, (r + 0.5) * TILE);
  switch (lv.tiles[k]) {
    case T.DOOR:
    case T.FLOOD:
      return !env.doors[lv.owner[k]];
    case T.STEP:
      return !env.doors[lv.owner[k]] && (mode !== 'walk' || !lit());
    case T.PALE:
      return !env.doors[lv.owner[k]] && lit();
    case T.DARK:
      return !env.doors[lv.owner[k]] && !lit();
    case T.SILL:
      return mode !== 'walk';
    case T.CRUMBLE:
      return (c + 1) * TILE < env.front;
    case T.DEEP:
      return true;
    case T.WALL:
    case T.BLOCK:
    case T.CHASM:
      return true;
    case T.GATE:
    case T.BRIDGE:
      return !env.solved[lv.owner[k]];
    case T.STONES:
      return mode !== 'walk' && !env.solved[lv.owner[k]];
    default:
      return false;
  }
}

function hits(env: MoveEnv, x: number, y: number, half: number, mode: Mode): boolean {
  const c0 = Math.floor((x - half) / TILE);
  const c1 = Math.floor((x + half) / TILE);
  const r0 = Math.floor((y - half) / TILE);
  const r1 = Math.floor((y + half) / TILE);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (tileBlocked(env, c, r, mode)) return true;
  return false;
}

/** The middle of the nearest tile that can be stood on. */
function openTile(env: MoveEnv, b: { x: number; y: number }, mode: Mode): { x: number; y: number } | null {
  const c0 = Math.floor(b.x / TILE);
  const r0 = Math.floor(b.y / TILE);
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (let r = r0 - 2; r <= r0 + 2; r++) for (let c = c0 - 2; c <= c0 + 2; c++) {
    if (tileBlocked(env, c, r, mode)) continue;
    const x = (c + 0.5) * TILE;
    const y = (r + 0.5) * TILE;
    const d = Math.hypot(x - b.x, y - b.y);
    if (d < bd) {
      bd = d;
      best = { x, y };
    }
  }
  return best;
}

/** Moves a body with sliding collisions. Returns true if it moved freely. */
export function slide(env: MoveEnv, b: { x: number; y: number }, dx: number, dy: number, half: number, mode: Mode): boolean {
  // Thorns can close around someone; they may always push their way out.
  const stuck = hits(env, b.x, b.y, half, mode);
  if (stuck) {
    const lv = env.level;
    const under = tileAt(lv, b.x, b.y);
    if (under === T.BRAMBLE || under === T.STONES || (under >= T.DOOR && under !== T.DEEP) || [[-half, -half], [half, -half], [-half, half], [half, half]].some(([x, y]) => { const t = tileAt(lv, b.x + x, b.y + y); return t === T.BRAMBLE || t >= T.DOOR; })) {
      const soft: MoveEnv = { ...env, lx: b.x, ly: b.y, fuel: 100, solved: env.solved.map(() => true), doors: env.doors.map(() => true), front: -1 };
      if (!hits(soft, b.x + dx * 0.45, b.y, half, mode)) b.x += dx * 0.45;
      if (!hits(soft, b.x, b.y + dy * 0.45, half, mode)) b.y += dy * 0.45;
      return false;
    }
    // Someone who woke up touching a wall is eased to the nearest open tile, whatever they press.
    const out = openTile(env, b, mode);
    if (out) {
      const d = Math.hypot(out.x - b.x, out.y - b.y) || 1;
      const s = Math.min(d, 3.5);
      b.x += ((out.x - b.x) / d) * s;
      b.y += ((out.y - b.y) / d) * s;
      return false;
    }
  }
  let free = true;
  if (dx !== 0) {
    if (!hits(env, b.x + dx, b.y, half, mode)) b.x += dx;
    else free = false;
  }
  if (dy !== 0) {
    if (!hits(env, b.x, b.y + dy, half, mode)) b.y += dy;
    else free = false;
  }
  return free;
}

/** How far into a place a spot lies, in tiles from its porch, and how far across. */
export function within(s: SiteDef, x: number, y: number): { u: number; v: number } | null {
  const u = x / TILE - s.c0;
  const v = s.dir < 0 ? s.row0 + 1 - y / TILE : y / TILE - s.row0;
  return u >= 0 && u < SITE_W && v >= 0 && v < SITE_D ? { u: s.flip ? SITE_W - u : u, v } : null;
}
/** The wind in a windy place: calm, then hard from one side, then calm, then from the other. */
export function draftAt(lv: Level, doors: boolean[], x: number, y: number, t: number): { s: number; a: number } {
  for (const q of lv.sites) {
    if (q.kind !== 'wind' || doors[q.perm]) continue;
    const w = within(q, x, y);
    if (!w || w.v < 2.5 || w.v > 12.4) continue;
    return draftOf(q, lv.seed, t);
  }
  return { s: 0, a: 0 };
}
export function draftOf(q: SiteDef, seed: number, t: number): { s: number; a: number } {
  const k = Math.floor(t / 6.5);
  const p = t - k * 6.5;
  const [r] = rngNext(seed + k * 131 + q.i * 977);
  return { s: p < 2.6 ? 0 : clamp(Math.min(p - 2.6, 6.5 - p) / 0.5, 0, 1), a: r < 0.5 ? 0 : Math.PI };
}

/** True when a wall stands close upwind, breaking the gust. */
export function sheltered(lv: Level, x: number, y: number, a: number): boolean {
  for (const d of [0.9, 1.7]) if (tileAt(lv, x - Math.cos(a) * TILE * d, y - Math.sin(a) * TILE * d) === T.WALL) return true;
  return false;
}

/** One fixed step of keeper movement. Runs identically on the server and in client prediction. */
export function stepBody(env: MoveEnv, b: Body, mx: number, my: number, speed: number, mode: Mode, dt: number, shielded = false): void {
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  let grip = 16;
  let sp = speed;
  if (mode !== 'wisp') {
    const t = tileAt(env.level, b.x, b.y);
    if (t === T.SHALLOW) sp *= 1 - 0.42 * tideAt(env.level.region, env.t);
    else if (t === T.ICE) grip = 2.4;
    // Thorns curl away from the light. In the dark they can still be pushed through, slowly.
    else if (t === T.BRAMBLE) sp *= Math.hypot(b.x - env.lx, b.y - env.ly) > lightRadius(env.fuel) * 0.95 ? 0.3 : 0.85;
    else if (t === T.WAX && Math.hypot(b.x - env.lx, b.y - env.ly) > lightRadius(env.fuel) * 0.8) sp *= 0.5;
  }
  const k = 1 - Math.exp(-grip * dt);
  b.vx += (mx * sp - b.vx) * k;
  b.vy += (my * sp - b.vy) * k;
  if (Math.abs(b.vx) < 0.5 && mx === 0) b.vx = 0;
  if (Math.abs(b.vy) < 0.5 && my === 0) b.vy = 0;
  let dx = b.vx * dt;
  let dy = b.vy * dt;
  if (mode !== 'wisp' && tileAt(env.level, b.x, b.y) === T.BELT) dx += beltAt(env.t, Math.floor(b.y / TILE)) * 62 * dt;
  if (mode !== 'wisp' && !shielded) {
    const g = gustAt(env.level.region, env.level.seed, env.t);
    if (g.s > 0.05 && !sheltered(env.level, b.x, b.y, g.a)) {
      dx += Math.cos(g.a) * g.s * 62 * dt;
      dy += Math.sin(g.a) * g.s * 62 * dt;
    }
    const d = env.level.sites.length ? draftAt(env.level, env.doors, b.x, b.y, env.t) : { s: 0, a: 0 };
    if (d.s > 0.05 && !sheltered(env.level, b.x, b.y, d.a)) dx += Math.cos(d.a) * d.s * 54 * dt;
  }
  const px = b.x;
  const py = b.y;
  slide(env, b, dx, dy, PLAYER_HALF, mode);
  if (b.x === px && dx !== 0) b.vx = 0;
  if (b.y === py && dy !== 0) b.vy = 0;
}
