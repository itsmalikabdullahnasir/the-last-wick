import { PLAYER_HALF, TILE, beltAt, gustAt, lightRadius, tideAt } from './constants';
import { T, type Level } from './level';

export interface Body { x: number; y: number; vx: number; vy: number }
export interface MoveEnv {
  level: Level;
  /** solved[i] opens the way through obstacle i. */
  solved: boolean[];
  lx: number;
  ly: number;
  fuel: number;
  t: number;
}
export type Mode = 'walk' | 'hold' | 'wisp' | 'heavy';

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
  switch (lv.tiles[k]) {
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

/** Moves a body with sliding collisions. Returns true if it moved freely. */
export function slide(env: MoveEnv, b: { x: number; y: number }, dx: number, dy: number, half: number, mode: Mode): boolean {
  // Thorns can close around someone; they may always push their way out.
  const stuck = hits(env, b.x, b.y, half, mode);
  if (stuck) {
    const lv = env.level;
    if (tileAt(lv, b.x, b.y) === T.BRAMBLE || tileAt(lv, b.x, b.y) === T.STONES || touchesBramble(lv, b.x, b.y, half)) {
      const soft: MoveEnv = { ...env, lx: b.x, ly: b.y, fuel: 100, solved: env.solved.map(() => true) };
      if (!hits(soft, b.x + dx * 0.45, b.y, half, mode)) b.x += dx * 0.45;
      if (!hits(soft, b.x, b.y + dy * 0.45, half, mode)) b.y += dy * 0.45;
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
function touchesBramble(lv: Level, x: number, y: number, h: number): boolean {
  return [[-h, -h], [h, -h], [-h, h], [h, h]].some(([a, b]) => tileAt(lv, x + a, y + b) === T.BRAMBLE);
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
  }
  const px = b.x;
  const py = b.y;
  slide(env, b, dx, dy, PLAYER_HALF, mode);
  if (b.x === px && dx !== 0) b.vx = 0;
  if (b.y === py && dy !== 0) b.vy = 0;
}
