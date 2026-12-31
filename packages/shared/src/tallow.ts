/** Tallow, in all his moods: watched, following, chasing, dragging, or played by a friend. */
import {
  BTN, EASE, DRAG_SECONDS, DRAG_SPEED, DT, FOLLOW_SECONDS, FUEL_MAX, HUNT_SECONDS, PLAYER_HALF, TILE, WATCH_HALF, WATCH_RANGE, angleDiff, clamp, dist, rngNext,
} from './constants';
import type { Pt } from './level';
import { slide, stepBody } from './movement';
import { ambientRadius, awake, currentObstacle, dropLantern, fall, hasBoon, inBeam, moveEnv, opening, type Inputs } from './sim';
import type { GameState, GameView, HunterState, PlayerState, ShadowState } from './state';

const rand = (g: GameState): number => {
  const [v, s] = rngNext(g.rng);
  g.rng = s;
  return v;
};
export function hunter(g: GameView): ShadowState | undefined {
  return g.shadows.find((s) => s.kind === 'tallow');
}
/** Does this keeper have eyes on that spot? */
export function watches(p: PlayerState, s: Pt): boolean {
  return awake(p) && !p.held && dist(p.x, p.y, s.x, s.y) < WATCH_RANGE && Math.abs(angleDiff(Math.atan2(s.y - p.y, s.x - p.x), p.aim)) < WATCH_HALF;
}
export function chasing(g: GameView): boolean {
  const c = currentObstacle(g);
  return g.level.obstacles[c]?.kind === 'chase' && g.obstacles[c].fed;
}
/** Only the keeper he follows cannot see him. */
export const unseenBy = (s: ShadowState, id: number): boolean => s.kind === 'tallow' && s.mode === 'follow' && s.skin === id;

function push(g: GameState, s: Partial<ShadowState> & Pick<ShadowState, 'x' | 'y' | 'plan' | 'mode'>): ShadowState {
  const out: ShadowState = { id: g.nextId++, kind: 'tallow', hp: 1, tm: 0, a: 0, cool: HUNT_SECONDS, skin: -1, ...s };
  g.shadows.push(out);
  return out;
}
function go(s: ShadowState, a: number, v: number): void {
  s.x += Math.cos(a) * v * DT;
  s.y += Math.sin(a) * v * DT;
  s.a = a;
}
function leave(g: GameState, s: ShadowState, k: 'hushend' | 'sent' | 'spotted' | 'escaped' | 'slip'): void {
  g.shadows = g.shadows.filter((q) => q !== s);
  g.nextHunt = g.t + (52 + rand(g) * 30) * g.level.omen.hunt * EASE[g.difficulty].hunt;
  g.events.push({ k, x: s.x, y: s.y });
}

/** He has somebody. Friends have a few seconds to pull them back. */
function seize(g: GameState, s: ShadowState, p: PlayerState): void {
  if (hasBoon(g, 'luck') && !g.luckUsed) {
    g.luckUsed = true;
    p.shield = Math.max(p.shield, 2.5);
    if (s.plan === 'chase' || s.plan === 'human') {
      s.mode = 'stun';
      s.tm = 3;
      g.events.push({ k: 'slip', x: p.x, y: p.y });
    } else leave(g, s, 'slip');
    return;
  }
  if (g.lantern.holder === p.id) dropLantern(g);
  p.held = s.id;
  p.free = 0;
  p.grab = false;
  s.mode = 'drag';
  s.tm = DRAG_SECONDS;
  p.ride = 0;
  p.stats.dragged++;
  g.events.push({ k: 'dragged', p: p.id, x: p.x, y: p.y });
  if (s.plan === 'human' && g.hunter) g.hunter.caught++;
}

function drag(g: GameState, s: ShadowState, steer: number | null): void {
  const p = g.players.find((q) => q.held === s.id);
  if (!p) {
    // Pulled loose. He needs a moment.
    s.mode = 'stun';
    s.tm = 2.6;
    if (s.plan === 'watch' || s.plan === 'follow') leave(g, s, 'hushend');
    return;
  }
  let a = steer;
  if (a === null) a = s.plan === 'chase' ? Math.PI : Math.atan2(s.y - g.lantern.y, s.x - g.lantern.x);
  const env = moveEnv(g);
  if (!slide(env, p, Math.cos(a) * DRAG_SPEED * DT, Math.sin(a) * DRAG_SPEED * DT, PLAYER_HALF, 'walk') && steer === null) {
    // Against a wall he feels his way along it.
    const b = a + (g.tick % 60 < 30 ? 1.3 : -1.3);
    slide(env, p, Math.cos(b) * DRAG_SPEED * DT, Math.sin(b) * DRAG_SPEED * DT, PLAYER_HALF, 'walk');
  }
  s.x = p.x + Math.cos(a) * 30;
  s.y = p.y + Math.sin(a) * 30;
  s.a = a;
  if (s.tm > 0) return;
  if (s.plan !== 'human' && !g.players.some((q) => q !== p && awake(q) && !q.held)) {
    // He never takes the last one. He looks at the light for a moment, and lets go.
    p.held = 0;
    p.free = 0;
    p.fade = Math.min(p.fade, 0.4);
    p.shield = Math.max(p.shield, 3);
    g.events.push({ k: 'letgo', p: p.id, x: p.x, y: p.y });
    if (s.plan === 'chase') {
      s.mode = 'stun';
      s.tm = 3.5;
    } else leave(g, s, 'hushend');
    return;
  }
  g.events.push({ k: 'taken', p: p.id, x: p.x, y: p.y });
  fall(g, p);
  if (s.plan === 'chase') s.mode = 'chase';
  else if (s.plan === 'human' && g.hunter) {
    g.hunter.hide = 9;
    g.shadows = g.shadows.filter((q) => q !== s);
  } else leave(g, s, 'hushend');
}

export function stepHunt(g: GameState, input: Inputs): void {
  const alive = g.players.filter(awake);
  if (g.hunter) stepHuman(g, g.hunter, alive, input);
  let s = hunter(g);
  if (stepChaseStart(g, alive, s)) s = hunter(g);
  if (!s) {
    if (!g.hunter) summon(g, alive);
    return;
  }
  if (s.plan === 'human' || s.plan === 'thief') return;
  s.tm -= DT;
  if (s.mode === 'drag') return drag(g, s, null);
  if (s.plan === 'chase') return stepChase(g, s, alive);
  s.cool -= DT;
  if (s.cool <= 0) return leave(g, s, 'hushend');
  if (s.mode === 'stun' && s.tm > 0) return;
  if (s.plan === 'follow') return stepFollow(g, s);
  if (s.mode === 'windup' && s.tm > 0) return;

  const beamed = inBeam(g, s.x, s.y, 22);
  if (beamed || alive.some((p) => watches(p, s))) {
    s.mode = 'watched';
    for (const p of alive) if (watches(p, s)) p.stats.watched += DT;
    if (beamed) s.hp -= DT / 5;
    if (s.hp <= 0) {
      g.lantern.fuel = Math.min(FUEL_MAX, g.lantern.fuel + 12);
      return leave(g, s, 'sent');
    }
    // Once a night the flame dips, and he is suddenly much nearer.
    if (!g.blinked && g.hunts >= 2 && s.cool < HUNT_SECONDS - 9) {
      const near = closest(s, alive);
      if (near && dist(near.x, near.y, s.x, s.y) > 250) {
        g.blinked = true;
        const a = Math.atan2(s.y - near.y, s.x - near.x);
        s.x = near.x + Math.cos(a) * 165;
        s.y = near.y + Math.sin(a) * 165;
        s.mode = 'stun';
        s.tm = 1.1;
        g.events.push({ k: 'blink', x: s.x, y: s.y });
      }
    }
    return;
  }
  s.mode = 'prowl';
  const prey = closest(s, alive);
  if (!prey) return leave(g, s, 'hushend');
  const lit = dist(s.x, s.y, g.lantern.x, g.lantern.y) < ambientRadius(g);
  const pace = [138, 138, 138, 156, 172][Math.min(4, g.players.length)] + Math.min(4, g.hunts) * 6;
  go(s, Math.atan2(prey.y - s.y, prey.x - s.x), lit ? pace * 0.6 : pace);
  if (dist(prey.x, prey.y, s.x, s.y) < 32 && prey.shield <= 0) seize(g, s, prey);
}
const closest = (s: Pt, alive: PlayerState[]): PlayerState | undefined => [...alive].filter((p) => !p.held).sort((p, q) => dist(p.x, p.y, s.x, s.y) - dist(q.x, q.y, s.x, s.y))[0];

function summon(g: GameState, alive: PlayerState[]): void {
  if (g.t < g.nextHunt || g.shadows.some((s) => s.kind === 'frog')) return;
  if (alive.length < 2 || g.boss.mode !== 'sleep' || opening(g) || currentObstacle(g) >= g.obstacles.length || g.level.obstacles[currentObstacle(g)].kind === 'chase') {
    g.nextHunt = g.t + 10;
    return;
  }
  const near = alive[Math.floor(rand(g) * alive.length)];
  const spot = (a: number, d: number): Pt => ({ x: clamp(near.x + Math.cos(a) * d, TILE * 2, (g.level.w - 2) * TILE), y: clamp(near.y + Math.sin(a) * d, TILE * 2, (g.level.h - 2) * TILE) });
  // Once a night, all that dread is about a frog.
  if (g.hunts >= 1 && !g.frogDone && rand(g) < 0.55) {
    g.frogDone = true;
    g.nextHunt = g.t + 34;
    push(g, { ...spot(rand(g) * 6.283, 250), kind: 'frog', plan: 'none', mode: 'windup', tm: 3.6, cool: 11 });
    g.events.push({ k: 'hush', x: near.x, y: near.y });
    return;
  }
  g.hunts++;
  // He takes turns: one night he is behind somebody first, another night he waits in the open.
  if ((g.hunts + g.seed) % 2 === 0) {
    push(g, { ...spot(near.aim + Math.PI, 430), plan: 'follow', mode: 'follow', skin: near.id, cool: FOLLOW_SECONDS });
    return;
  }
  const a = rand(g) * Math.PI * 2;
  const s = push(g, { ...spot(a, 520), plan: 'watch', mode: 'windup', tm: 3.6, a: a + Math.PI });
  g.events.push({ k: 'hush', x: s.x, y: s.y });
}

/** He walks behind one keeper, closer and closer. Everyone else can see him. */
function stepFollow(g: GameState, s: ShadowState): void {
  const p = g.players.find((q) => q.id === s.skin);
  if (!p || !awake(p)) return leave(g, s, 'hushend');
  s.mode = 'follow';
  const d = dist(p.x, p.y, s.x, s.y);
  const seen = d < 460 && Math.abs(angleDiff(Math.atan2(s.y - p.y, s.x - p.x), p.aim)) < 0.55;
  s.hp = seen ? s.hp - DT / 0.32 : Math.min(1, s.hp + DT);
  if (s.hp <= 0) {
    g.lantern.fuel = Math.min(FUEL_MAX, g.lantern.fuel + 8);
    return leave(g, s, 'spotted');
  }
  const gap = clamp((s.cool / FOLLOW_SECONDS) * 330 - 24, 0, 330);
  const x = p.x - Math.cos(p.aim) * gap;
  const y = p.y - Math.sin(p.aim) * gap;
  const e = dist(x, y, s.x, s.y);
  if (e > 3) go(s, Math.atan2(y - s.y, x - s.x), Math.min(e / DT, 205));
  s.a = Math.atan2(p.y - s.y, p.x - s.x);
  if (d < 32 && p.shield <= 0 && s.cool < FOLLOW_SECONDS - 5) {
    s.cool = 60;
    seize(g, s, p);
  }
}

/* ---------- the chase ---------- */

function stepChaseStart(g: GameState, alive: PlayerState[], s: ShadowState | undefined): boolean {
  const c = currentObstacle(g);
  const def = g.level.obstacles[c];
  const o = g.obstacles[c];
  if (def?.kind !== 'chase' || o.fed || !alive.some((p) => p.x > def.startX)) return false;
  o.fed = true;
  g.rev++;
  const last = Math.min(...alive.map((p) => p.x));
  const at = { x: Math.max(TILE * 2, last - 340), y: alive[0].y };
  g.shadows = g.shadows.filter((q) => q.kind !== 'mimic' && (q.plan === 'human' || q.kind !== 'tallow'));
  for (const p of g.players) if (p.held > 0) p.held = 0;
  if (!g.hunter) push(g, { ...at, plan: 'chase', mode: 'windup', tm: 2.1, cool: 1e6 });
  else if (s) {
    Object.assign(s, { ...at, mode: 'windup', tm: 2.1 });
    Object.assign(g.hunter, { ...at, vx: 0, vy: 0 });
  }
  g.events.push({ k: 'chase', ...at });
  return true;
}
/** Everyone still on their feet, and the lantern, inside the last lamp's reach. */
export function safeHome(g: GameView): boolean {
  const def = g.level.obstacles[currentObstacle(g)];
  if (def?.kind !== 'chase') return false;
  const line = def.near.x - 4.4 * TILE;
  return g.lantern.x > line && g.players.filter(awake).every((p) => p.x > line && !p.held);
}
function stepChase(g: GameState, s: ShadowState, alive: PlayerState[]): void {
  const c = currentObstacle(g);
  if (g.level.obstacles[c]?.kind !== 'chase') return leave(g, s, 'escaped');
  if ((s.mode === 'windup' || s.mode === 'stun') && s.tm > 0) return;
  s.mode = 'chase';
  const prey = closest(s, alive);
  if (!prey) return;
  const d = dist(prey.x, prey.y, s.x, s.y);
  // He is always just behind: quick when far, and never slower than somebody carrying the lantern alone.
  let pace = clamp(96 + d * 0.5, 136, 330) + (g.players.length > 2 ? 6 : 0);
  if (inBeam(g, s.x, s.y, 22)) pace *= 0.45;
  go(s, Math.atan2(prey.y - s.y, prey.x - s.x), pace);
  if (d < 32 && prey.shield <= 0) seize(g, s, prey);
}

/* ---------- a friend as Tallow ---------- */

export const HUNTER_SPEED = 160;
/** While they rest round the fire he may walk where he likes, out of sight. */
export function wait(g: GameState, h: HunterState, input: Inputs): void {
  h.hide = Math.max(h.hide, 0.3);
  stepHuman(g, h, [], input);
}
function stepHuman(g: GameState, h: HunterState, alive: PlayerState[], input: Inputs): void {
  const cmd = h.connected ? input(h) : null;
  h.grabCd = Math.max(0, h.grabCd - DT);
  h.shadeCd = Math.max(0, h.shadeCd - DT);
  h.blinkCd = Math.max(0, h.blinkCd - DT);
  const calm = opening(g) && g.t < 35;
  if (calm) h.hide = Math.max(h.hide, 0.2);
  h.hide = Math.max(0, h.hide - DT);
  const pressed = cmd ? cmd.btn & ~h.lastBtn : 0;
  if (cmd) {
    h.seq = cmd.seq;
    h.aim = cmd.aim;
    h.lastBtn = cmd.btn;
  }
  let s = g.shadows.find((q) => q.plan === 'human');
  const over = g.boss.mode === 'gone' || !h.connected;
  if (h.hide > 0 || over) {
    // Out of sight he may go where he likes.
    if (s) g.shadows = g.shadows.filter((q) => q !== s);
    if (cmd) stepBody(moveEnv(g), h, cmd.mx, cmd.my, HUNTER_SPEED * 1.7, 'wisp', DT);
    return;
  }
  if (!s) {
    // He never steps out on top of somebody.
    const near = closest(h, alive);
    if (near && dist(near.x, near.y, h.x, h.y) < 330) {
      const a = Math.atan2(h.y - near.y, h.x - near.x) || Math.PI;
      h.x = clamp(near.x + Math.cos(a) * 340, TILE, (g.level.w - 1) * TILE);
      h.y = clamp(near.y + Math.sin(a) * 340, TILE, (g.level.h - 1) * TILE);
    }
    s = push(g, { x: h.x, y: h.y, plan: 'human', mode: 'prowl', cool: 1e6 });
    g.events.push({ k: 'hush', x: h.x, y: h.y });
  }
  s.tm -= DT;
  if (s.mode === 'drag') {
    const steer = cmd && (cmd.mx || cmd.my) ? Math.atan2(cmd.my, cmd.mx) : h.aim + Math.PI;
    drag(g, s, steer);
    h.x = s.x;
    h.y = s.y;
    if ((s.mode as string) === 'stun') h.grabCd = 7;
    return;
  }
  if ((s.mode === 'stun' || s.mode === 'windup') && s.tm > 0) {
    s.x = h.x;
    s.y = h.y;
    return;
  }
  const beamed = inBeam(g, s.x, s.y, 22);
  const run = chasing(g);
  if (beamed) s.hp -= DT / 5;
  else s.hp = Math.min(1, s.hp + DT / 20);
  if (s.hp <= 0) {
    g.lantern.fuel = Math.min(FUEL_MAX, g.lantern.fuel + 12);
    h.hide = 12;
    g.events.push({ k: 'sent', x: s.x, y: s.y });
    g.shadows = g.shadows.filter((q) => q !== s);
    return;
  }
  if (pressed & BTN.THROW && h.blinkCd <= 0) {
    h.blinkCd = 11;
    h.x = clamp(h.x + Math.cos(h.aim) * 230, TILE, (g.level.w - 1) * TILE);
    h.y = clamp(h.y + Math.sin(h.aim) * 230, TILE, (g.level.h - 1) * TILE);
    s.x = h.x;
    s.y = h.y;
    g.events.push({ k: 'blink', x: h.x, y: h.y });
  }
  h.loose = Math.max(0, h.loose - DT);
  const held = alive.some((p) => watches(p, s!));
  if (!run && (beamed || held) && h.loose <= 0) {
    // Nobody can stare for ever. After three seconds he can shuffle a little.
    h.nerve += DT;
    if (h.nerve >= 3 && !beamed) {
      h.nerve = 0;
      h.loose = 2.4;
    }
    s.mode = 'watched';
    h.vx = h.vy = 0;
    return;
  }
  if (!held) h.nerve = Math.max(0, h.nerve - DT * 2);
  s.mode = run ? 'chase' : 'prowl';
  if (!cmd) return;
  const lit = dist(s.x, s.y, g.lantern.x, g.lantern.y) < ambientRadius(g);
  stepBody(moveEnv(g), h, cmd.mx, cmd.my, HUNTER_SPEED * (beamed ? 0.45 : h.loose > 0 && held ? 0.75 : lit ? 0.8 : 1), 'wisp', DT);
  h.x = clamp(h.x, TILE, (g.level.w - 1) * TILE);
  h.y = clamp(h.y, TILE, (g.level.h - 1) * TILE);
  if (pressed & BTN.ABILITY && h.shadeCd <= 0 && g.shadows.length < 6) {
    h.shadeCd = 13;
    push(g, { x: h.x, y: h.y, kind: rand(g) < 0.5 ? 'snuffer' : 'stalker', plan: 'none', mode: 'prowl', cool: 3 });
    g.events.push({ k: 'lunge', x: h.x, y: h.y });
  }
  if (h.vx || h.vy) s.a = Math.atan2(h.vy, h.vx);
  s.x = h.x;
  s.y = h.y;
  if (pressed & BTN.ACT && h.grabCd <= 0) {
    const prey = closest(s, alive);
    if (prey && prey.shield <= 0 && dist(prey.x, prey.y, s.x, s.y) < 58) {
      h.grabCd = 6;
      seize(g, s, prey);
    } else h.grabCd = 1.1;
  }
}

/** Frogs mean no harm. */
export function stepFrog(g: GameState, s: ShadowState): boolean {
  s.tm -= DT;
  s.cool -= DT;
  if (s.mode === 'windup') {
    if (s.tm <= 0) {
      s.mode = 'prowl';
      s.tm = 0.7;
      s.a = rand(g) * 6.283;
      g.events.push({ k: 'frog', x: s.x, y: s.y });
    }
    return true;
  }
  if (s.tm <= 0) {
    s.tm = 0.55 + rand(g) * 0.7;
    s.a += (rand(g) - 0.5) * 2.4;
  }
  if (s.tm > 0.35) go(s, s.a, 150);
  return s.cool > 0;
}
