/** Campfires, the places around them, the big gates, small candles, and everything that goes wrong on the way. */
import {
  CAMP_FILL, CAMP_RADIUS, EASE, HOLD, CANDLE_COST, CANDLE_SECONDS, DT, ESCAPE_HEAD, ESCAPE_SPEED, FIRE_SECONDS, FUEL_MAX, PLAN_SECONDS, REACH, ROLE_WEIGHT, SCALE_GOAL, STONE_WEIGHTS, TILE, TORCH_RADIUS,
  TORCH_REACH, angleDiff, clamp, dist, rngNext, tuningFor,
} from './constants';
import { T, isArea, type CampDef, type ObstacleDef, type Pt, type SiteDef } from './level';
import { canPull, inSweet, letGo, pinSeconds, together } from './hold';
import { draftOf, sheltered, slide, tileAt, tileBlocked, within } from './movement';
import { ambientRadius, awake, currentObstacle, fall, finish, inBeam, moveEnv, openVote } from './sim';
import type { GameState, GameView, ObstacleState, PlayerState, ShadowState, SiteState, Surprise } from './state';

const rand = (g: GameState): number => {
  const [v, s] = rngNext(g.rng);
  g.rng = s;
  return v;
};
const bit = (n: number, i: number) => (n & (1 << i)) !== 0;

/** The lantern's own light, which is what makes steps and walls come and go. */
export const lanternGlow = (g: GameView, x: number, y: number): boolean => dist(x, y, g.lantern.x, g.lantern.y) < ambientRadius(g) || inBeam(g, x, y, 22);

/* ---------- where everyone is up to ---------- */

/** The big gate being worked on, if the road has come to one. */
export function areaOf(g: GameView): ObstacleDef | null {
  const d = g.level.obstacles[currentObstacle(g)];
  return d && isArea(d.kind) ? d : null;
}
export const sitesOf = (g: GameView, area: number): SiteDef[] => g.level.sites.filter((s) => s.area === area);
export const undone = (g: GameView): SiteDef[] => {
  const d = areaOf(g);
  return d ? sitesOf(g, d.i).filter((s) => !g.sites[s.i].done) : [];
};
/** Where a keeper has been asked to go: their own choice, or the next place that still needs somebody. */
export function siteFor(g: GameView, p: PlayerState): SiteDef | null {
  const left = undone(g);
  return left.find((s) => s.i === p.site) ?? left[0] ?? null;
}
export function siteAt(g: GameView, x: number, y: number): SiteDef | null {
  return g.level.sites.find((s) => within(s, x, y)) ?? null;
}
export function campNow(g: GameView): CampDef | null {
  const c = currentObstacle(g);
  return g.level.camps.filter((q) => q.from <= c).at(-1) ?? null;
}
/** Places too tight for the big lantern. */
export function lampless(g: GameView, x: number, y: number): boolean {
  if (!g.level.sites.length) return false;
  if (tileAt(g.level, x, y) === T.STEP) return true;
  const s = siteAt(g, x, y);
  if (s?.kind !== 'hall') return false;
  return within(s, x, y)!.v > 3;
}

/* ---------- campfires ---------- */

export function stepCamp(g: GameState): void {
  const camp = campNow(g);
  if (!camp) return;
  const l = g.lantern;
  if (dist(l.x, l.y, camp.x, camp.y) < CAMP_RADIUS && l.mode !== 'taken' && l.fuel < FUEL_MAX) l.fuel = Math.min(FUEL_MAX, l.fuel + CAMP_FILL * DT);
  // The night begins within sight of the first fire, so its map opens at once.
  if (g.camped >= camp.from || dist(l.x, l.y, camp.x, camp.y) > (camp.from ? 230 : 320)) return;
  g.camped = camp.from;
  g.areaAt = g.t;
  g.rev++;
  if (camp.from > 0) openVote(g);
  if (sitesOf(g, camp.from).length) g.plan = { t: PLAN_SECONDS, picks: {} };
  if (g.plan && !g.vote) g.events.push({ k: 'plan' });
}
export function castPlan(g: GameState, player: number, site: number): void {
  const p = g.players.find((q) => q.id === player);
  const d = areaOf(g);
  const s = g.level.sites[site];
  if (!p || !d || !s || s.area !== d.i || g.sites[site].done) return;
  p.site = site;
  if (g.plan) g.plan.picks[player] = site;
}
/** Everyone picks a place. Whoever does not is sent where they are needed. */
export function stepPlan(g: GameState): void {
  const v = g.plan!;
  v.t -= DT;
  const left = undone(g);
  const people = g.players.filter((p) => !p.bot && p.connected);
  if (v.t < PLAN_SECONDS - 1.5) for (const p of g.players) if (p.bot && v.picks[p.id] === undefined) {
    const lead = people.map((q) => v.picks[q.id]).find((x) => x !== undefined);
    if (lead !== undefined) castPlan(g, p.id, lead);
    else if (!people.length && left.length) castPlan(g, p.id, left[0].i);
  }
  const wait = g.players.some((p) => p.connected && !p.bot && v.picks[p.id] === undefined);
  if (v.t > 0 && wait) return;
  if (v.t > PLAN_SECONDS - 1.5) return;
  g.players.forEach((p, i) => {
    if (v.picks[p.id] === undefined) p.site = (g.players.length >= 4 && i >= 2 ? left[1] ?? left[0] : left[0])?.i ?? -1;
  });
  g.plan = null;
}

/** The last fire takes everybody back. Finished places stay finished. */
export function tryAgain(g: GameState): boolean {
  if (!g.level.camps.length || (g.tries <= 0 && g.escape < 0)) return false;
  if (g.escape < 0) g.tries--;
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  const at: Pt = g.escape >= 0 ? { x: g.level.beacon.x - 90, y: g.level.beacon.y + 60 } : !def || isArea(def.kind) ? campNow(g)! : g.level.obstacles[cur - 1]?.far ?? g.level.start;
  g.shadows = g.shadows.filter((s) => s.plan === 'human');
  if (g.hunter) g.hunter.hide = 12;
  g.players.forEach((p, i) => {
    if (p.plank) {
      p.plank = false;
      const k = g.pickups.find((q) => q.kind === 'plank' && q.taken && q.seen === -1 - p.id);
      if (k) Object.assign(k, { taken: false, seen: 0, x: at.x + 40, y: at.y + 34 });
    }
    const a = (i / g.players.length) * 6.283;
    Object.assign(p, { x: at.x + Math.cos(a) * 44, y: at.y + Math.sin(a) * 30, vx: 0, vy: 0, wisp: false, fade: 0, revive: 0, held: 0, free: 0, grab: false, ride: 0, thread: -1, threadT: 0, shield: 4, candle: 0, slip: 0 });
    p.sx = p.x;
    p.sy = p.y;
  });
  Object.assign(g.lantern, { x: at.x, y: at.y, fuel: FUEL_MAX, holder: -1, mode: 'ground', beam: false, to: -1 });
  if (def) {
    const o = g.obstacles[cur];
    Object.assign(o, { progress: 0, fed: false, grabbers: 0, hx: def.heavy?.x ?? 0, hy: def.heavy?.y ?? 0 });
    o.on = o.on.map(() => false);
    o.rung = o.rung.map(() => -9);
  }
  for (const s of g.level.sites) {
    const q = g.sites[s.i];
    if (!q.done) Object.assign(q, fresh(s));
    else if (s.kind === 'raft') Object.assign(q, { x: s.mid.x, y: s.mid.y, step: 0, p: 0 });
  }
  if (g.boss.mode !== 'gone') Object.assign(g.boss, { mode: 'sleep', p: 0, daze: 0, x: g.level.arena.x + 60, y: g.level.arena.y });
  if (g.escape >= 0) g.escape = 0;
  if (g.surprise !== 'none') endSurprise(g);
  Object.assign(g, { wards: [], fires: [], nextShadow: g.t + 16, nextHunt: g.t + 45, warmth: 0 });
  g.rev++;
  g.events.push({ k: 'again', n: g.tries });
  return true;
}

/* ---------- candles and torches ---------- */

/** Lights a hand candle from the lantern, a torch or a campfire. */
export function lightCandle(g: GameState, p: PlayerState): boolean {
  const l = g.lantern;
  if (g.level.tutorial || p.candle > CANDLE_SECONDS - 5) return false;
  const camp = campNow(g);
  const fromFire = (camp && dist(p.x, p.y, camp.x, camp.y) < CAMP_RADIUS * 0.7) || g.level.torches.some((t, i) => g.torches[i] > 0 && dist(t.x, t.y, p.x, p.y) < REACH);
  const fromLamp = l.mode !== 'air' && l.mode !== 'taken' && dist(p.x, p.y, l.x, l.y) < REACH + 14;
  if (!fromFire && !fromLamp) return false;
  if (!fromFire) l.fuel = Math.max(1, l.fuel - CANDLE_COST);
  p.candle = CANDLE_SECONDS;
  g.events.push({ k: 'candle', p: p.id, x: p.x, y: p.y });
  return true;
}
/** An unlit torch close enough to light. */
export function darkTorch(g: GameView, p: Pt): number {
  return g.level.torches.findIndex((t, i) => g.torches[i] <= 0 && dist(t.x, t.y, p.x, p.y) < TORCH_REACH);
}
export function lightTorch(g: GameState, i: number, p: PlayerState): void {
  g.torches[i] = 9999;
  g.rev++;
  p.stats.torches++;
  g.events.push({ k: 'torch', p: p.id, x: g.level.torches[i].x, y: g.level.torches[i].y });
}
export function stepCandles(g: GameState): void {
  for (const p of g.players) {
    const away = !lanternGlow(g, p.x, p.y);
    if (awake(p) && away) p.stats.dark += DT;
    if (p.candle > 0 && away) {
      p.candle -= DT;
      if (p.candle <= 0 || p.wisp) {
        p.candle = 0;
        g.events.push({ k: 'candleout', p: p.id, x: p.x, y: p.y });
      }
    }
  }
  // Without an Ember the lantern itself lights the torches it is carried past.
  if (!g.players.some((p) => p.role === 'ember')) {
    const h = g.players.find((p) => p.id === g.lantern.holder);
    const i = h ? darkTorch(g, h) : -1;
    if (h && i >= 0 && g.surprise !== 'blackout') lightTorch(g, i, h);
  }
}
export const torchLit = (g: GameView, x: number, y: number): boolean => g.level.torches.some((t, i) => g.torches[i] > 0 && dist(t.x, t.y, x, y) < TORCH_RADIUS);

/* ---------- two powers together ---------- */

/** Ember's fuel on the Weaver's thread. */
export function fireOnThread(g: GameState, p: PlayerState): boolean {
  for (const a of g.players) {
    const b = a.thread >= 0 ? g.players.find((q) => q.id === a.thread) : undefined;
    if (!b || (p !== a && p !== b && Math.min(dist(p.x, p.y, a.x, a.y), dist(p.x, p.y, b.x, b.y)) > 130)) continue;
    if (dist(a.x, a.y, b.x, b.y) < 60) continue;
    g.fires.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: FIRE_SECONDS });
    for (const q of new Set([p, a, b])) q.stats.combos++;
    g.events.push({ k: 'combo', n: 0, p: p.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    return true;
  }
  return false;
}
function offLine(f: { x1: number; y1: number; x2: number; y2: number }, x: number, y: number): number {
  const dx = f.x2 - f.x1;
  const dy = f.y2 - f.y1;
  const k = clamp(((x - f.x1) * dx + (y - f.y1) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
  return dist(x, y, f.x1 + dx * k, f.y1 + dy * k);
}
export const fireLit = (g: GameView, x: number, y: number): boolean => g.fires.some((f) => offLine(f, x, y) < 95) || g.wards.some((w) => w.bright && dist(w.x, w.y, x, y) < w.r);
/** Walls of fire and drawn circles: monsters do not cross them. */
export function stepWards(g: GameState): void {
  for (const f of g.fires) f.t -= DT;
  for (const w of g.wards) w.t -= DT;
  g.fires = g.fires.filter((f) => f.t > 0);
  g.wards = g.wards.filter((w) => w.t > 0);
  for (const s of g.shadows) {
    if (s.kind === 'frog' || s.mode === 'drag') continue;
    if (g.fires.some((f) => offLine(f, s.x, s.y) < 34)) {
      s.hp -= s.kind === 'tallow' ? 0.1 : 0.6;
      s.mode = 'stun';
      s.tm = 1.8;
    }
    for (const w of g.wards) {
      const d = dist(s.x, s.y, w.x, w.y);
      if (d >= w.r) continue;
      const a = Math.atan2(s.y - w.y, s.x - w.x);
      s.x = w.x + Math.cos(a) * w.r;
      s.y = w.y + Math.sin(a) * w.r;
      if (w.bright && s.kind !== 'tallow') s.hp -= DT * 0.8;
    }
  }
}

/* ---------- the places ---------- */

export function fresh(s: SiteDef): SiteState {
  return { done: false, on: 0, a: 0, p: 0, step: 0, x: s.kind === 'raft' ? s.mid.x : 0, y: s.kind === 'raft' ? s.mid.y : 0, t: 0 };
}
/** Someone loses their footing and ends up back on solid ground, a little greyer. */
function tumble(g: GameState, p: PlayerState, to: Pt, grey: number, k: 'tumble' | 'splash'): void {
  g.events.push({ k, p: p.id, x: p.x, y: p.y });
  p.x = to.x + (p.id - 1) * 12;
  p.y = to.y;
  p.vx = p.vy = 0;
  p.slip = 0;
  p.fade = Math.min(0.9, p.fade + grey * EASE[g.difficulty].sting);
  p.shield = Math.max(p.shield, 0.8);
}
const onPlate = (g: GameView, p: Pt | undefined, r = 48): boolean => !!p && g.players.some((q) => awake(q) && dist(q.x, q.y, p.x, p.y) < r);

export function stepSites(g: GameState): void {
  const cur = currentObstacle(g);
  const env = moveEnv(g);
  for (const p of g.players) {
    if (!awake(p) || p.ride) continue;
    const t = tileAt(g.level, p.x, p.y);
    if (t === T.STEP && !env.doors[g.level.owner[Math.floor(p.y / TILE) * g.level.w + Math.floor(p.x / TILE)]]) {
      p.slip = lanternGlow(g, p.x, p.y) ? Math.max(0, p.slip - DT * 2) : p.slip + DT;
      const s = siteAt(g, p.x, p.y);
      if (p.slip > 0.9 && s) tumble(g, p, s.post, 0.2, 'tumble');
    } else if (t !== T.DOOR && t !== T.FLOOD && t !== T.PALE && t !== T.DARK && t !== T.DEEP && t !== T.CRUMBLE && !tileBlocked(env, Math.floor(p.x / TILE), Math.floor(p.y / TILE), 'walk')) {
      p.slip = 0;
      p.sx = p.x;
      p.sy = p.y;
    } else if (t === T.DEEP) {
      p.x = p.sx;
      p.y = p.sy;
    }
  }
  for (const s of g.level.sites) {
    const q = g.sites[s.i];
    if (s.area !== cur || (q.done && s.kind !== 'raft')) continue;
    if (!g.players.some((p) => dist(p.x, p.y, s.mid.x, s.mid.y) < 900)) continue;
    STEP[s.kind]?.(g, s, q);
  }
  // Levers that open a store somewhere else.
  for (const k of g.level.links) {
    if (g.doors[k.door]) continue;
    const p = g.players.find((o) => awake(o) && o.actAt === g.t && dist(o.x, o.y, k.lever.x, k.lever.y) < 46);
    if (!p) continue;
    setDoor(g, k.door, true);
    g.events.push({ k: 'lever', p: p.id, x: k.lever.x, y: k.lever.y, n: 1 }, { k: 'door', p: -1, x: k.store.x, y: k.store.y, n: 1 });
  }
}
function setDoor(g: GameState, i: number, open: boolean, at?: Pt): void {
  if (i === undefined || i < 0 || g.doors[i] === open) return;
  g.doors[i] = open;
  g.rev++;
  if (at) g.events.push({ k: 'door', p: -1, x: at.x, y: at.y, n: open ? 1 : 0 });
}
const depth = (s: SiteDef, p: Pt): number => within(s, p.x, p.y)?.v ?? -1;
const inside = (g: GameView, s: SiteDef): { p: PlayerState; u: number; v: number }[] => g.players.filter((p) => awake(p)).flatMap((p) => { const w = within(s, p.x, p.y); return w ? [{ p, ...w }] : []; });

/** split: which plate opens which door, in the order the two of them will need it. */
export const SPLIT = [
  { door: 1, plate: 0, right: true, v: 6 }, { door: 0, plate: 1, right: false, v: 7 }, { door: 3, plate: 2, right: true, v: 10 }, { door: 2, plate: 3, right: false, v: 12 },
];

const STEP: Partial<Record<SiteDef['kind'], (g: GameState, s: SiteDef, q: SiteState) => void>> = {
  hall(g, s, q) {
    const reads = g.players.some((p) => awake(p) && p.acting && dist(p.x, p.y, s.post.x, s.post.y) < 62);
    if (reads !== bit(q.on, 0)) {
      q.on = reads ? 1 : 0;
      g.rev++;
    }
    for (const { p } of inside(g, s)) {
      const k = s.stations.findIndex((d) => dist(p.x, p.y, d.x, d.y) < 27);
      if (k < 0) continue;
      const row = Math.floor(k / 3);
      if (s.code[row] === k % 3) {
        if (row < q.step) continue;
        q.step = row + 1;
        g.rev++;
        g.events.push({ k: 'press', p: p.id, x: p.x, y: p.y, n: 1 });
      } else {
        g.events.push({ k: 'wrong', p: p.id, x: p.x, y: p.y, n: 0 });
        tumble(g, p, s.mid, 0.16, 'tumble');
      }
    }
  },
  mill(g, s, q) {
    const held = g.players.find((p) => awake(p) && p.acting && dist(p.x, p.y, s.post.x, s.post.y) < 62);
    if (!!held !== bit(q.on, 0)) {
      q.on = held ? 1 : 0;
      setDoor(g, s.doors[0], !!held, s.mid);
      g.events.push({ k: 'wheel', p: held?.id ?? -1, x: s.mid.x, y: s.mid.y, n: held ? 1 : 0 });
    }
    if (held) {
      q.t += DT;
      // The noise brings Snuffers, one after another.
      if (q.t > 7 && g.shadows.filter((x) => x.kind === 'snuffer').length < (g.players.length > 2 ? 3 : 2)) {
        q.t = 0;
        spawn(g, 'snuffer', g.lantern, 470, 2.5);
      }
      return;
    }
    q.a += 1.25 * DT;
    for (const { p } of inside(g, s)) {
      const d = dist(p.x, p.y, s.mid.x, s.mid.y);
      if (d > 215 || d < 12 || p.shield > 0) continue;
      const a = Math.atan2(p.y - s.mid.y, p.x - s.mid.x);
      for (let k = 0; k < 3; k++) {
        const off = angleDiff(a, q.a + k * 2.094);
        if (Math.abs(Math.sin(off)) * d > 20 || Math.cos(off) < 0) continue;
        slide(moveEnv(g), p, Math.cos(a + 1.57) * 46, Math.sin(a + 1.57) * 46, 14, 'walk');
        p.vx = Math.cos(a + 1.57) * 330;
        p.vy = Math.sin(a + 1.57) * 330;
        p.fade = Math.min(0.92, p.fade + 0.2 * EASE[g.difficulty].sting);
        p.shield = 1;
        g.events.push({ k: 'tumble', p: p.id, x: p.x, y: p.y });
        break;
      }
    }
  },
  split(g, s, q) {
    const here = inside(g, s);
    SPLIT.forEach((r, i) => {
      if (bit(q.on, i)) return setDoor(g, s.doors[r.door], true);
      const plate = s.stations[r.plate];
      setDoor(g, s.doors[r.door], onPlate(g, plate), plate);
      // Once somebody is through, it stays open.
      if (here.some((h) => (h.u > SITE_MID) === r.right && Math.abs(h.u - SITE_MID) > 1.5 && h.v > r.v)) {
        q.on |= 1 << i;
        g.rev++;
      }
    });
  },
  climb(g, s, q) {
    setDoor(g, s.doors[0], onPlate(g, s.stations[0]) || onPlate(g, s.stations[1]), s.stations[0]);
    setDoor(g, s.doors[1], onPlate(g, s.stations[2]) || onPlate(g, s.stations[3]), s.stations[2]);
    const up = inside(g, s).filter((h) => h.v > 3);
    if (!up.length) {
      if (q.a) g.rev++;
      q.t = 0;
      q.a = 0;
      return;
    }
    if (g.doors[s.doors[0]] || q.t > 0) q.t += DT;
    q.a = clamp((q.t - 5) * 0.3 + 2, 0, 11);
    if (q.t < 5) q.a = 0;
    for (const h of up) if (h.v < q.a) tumble(g, h.p, s.door, 0.15, 'splash');
  },
  raft: stepRaft,
  wind(g, s, q) {
    const w = draftOf(s, g.level.seed, g.t);
    const l = g.lantern;
    const v = depth(s, l);
    if (w.s > 0.35 && v > 2.5 && v < 12.4 && (l.mode === 'held' || l.mode === 'ground') && !sheltered(g.level, l.x, l.y, w.a)) {
      // Somebody standing upwind takes the worst of it.
      const cover = g.players.some((p) => awake(p) && p.id !== l.holder && Math.abs(p.y - l.y) < 44 && (l.x - p.x) * Math.cos(w.a) > 8 && Math.abs(l.x - p.x) < 105);
      const h = g.players.find((p) => p.id === l.holder);
      if (!cover && !(h && h.shield > 0)) {
        l.fuel = Math.max(2, l.fuel - 9 * w.s * DT);
        q.t += DT;
        if (q.t > 0.7) {
          q.t = 0;
          g.events.push({ k: 'gutter', p: l.holder, x: l.x, y: l.y });
        }
      }
    }
    if (dist(l.x, l.y, s.mid.x, s.mid.y) < 92 && l.mode === 'held') q.p += DT / 1.4;
    else q.p = q.on ? 1 : Math.max(0, q.p - DT / 4);
    if (q.p >= 1 && !q.on) {
      q.on = 1;
      g.rev++;
      g.events.push({ k: 'brazier', p: l.holder, x: s.mid.x, y: s.mid.y });
    }
  },
  locks(g, s, q) {
    for (const p of g.players) {
      if (!awake(p) || p.actAt !== g.t) continue;
      const k = s.stations.findIndex((d) => dist(p.x, p.y, d.x, d.y) < 54);
      if (k < 0) continue;
      q.on ^= k === 0 ? 1 : 2;
      g.rev++;
      g.events.push({ k: 'lever', p: p.id, x: s.stations[k].x, y: s.stations[k].y, n: 0 });
    }
    const a = bit(q.on, 0);
    const b = bit(q.on, 1);
    [a, !a && b, a && !b].forEach((open, i) => setDoor(g, s.doors[i], open));
    for (const p of g.players) {
      if (!awake(p) || tileAt(g.level, p.x, p.y) !== T.FLOOD || !within(s, p.x, p.y)) continue;
      const k = Math.floor(p.y / TILE) * g.level.w + Math.floor(p.x / TILE);
      if (!g.doors[g.level.owner[k]]) tumble(g, p, { x: p.sx, y: p.sy }, 0.12, 'splash');
    }
  },
};
const SITE_MID = 11.5;
/** The basins of the locks, first to last: is each one dry? */
export const basins = (on: number): boolean[] => { const a = bit(on, 0); const b = bit(on, 1); return [a, !a && b, a && !b]; };

function stepRaft(g: GameState, s: SiteDef, q: SiteState): void {
  const crew = g.players.filter((p) => p.ride === s.i + 1);
  for (const p of crew) if (!awake(p)) p.ride = 0;
  const aboard = crew.filter((p) => p.ride);
  if (!aboard.length) return;
  // Hands come up and hold the raft. Everyone aboard shakes them off together.
  if (q.step === 0 && g.t > q.t) {
    const k = s.hands.findIndex((h) => dist(h.x, h.y, q.x, q.y) < 62);
    if (k >= 0) {
      q.step = k + 1;
      q.p = 0;
      g.rev++;
      g.events.push({ k: 'grip', p: -1, x: s.hands[k].x, y: s.hands[k].y });
    }
  }
  if (q.step > 0) {
    const h = s.hands[q.step - 1];
    for (const p of aboard) if (p.actAt === g.t) q.p += 0.17;
    if (inBeam(g, h.x, h.y, 20)) q.p += DT / 1.2;
    q.p = Math.max(0, q.p - DT * 0.1);
    if (q.p >= 1) {
      q.step = 0;
      q.p = 0;
      q.t = g.t + 6;
      g.rev++;
      g.events.push({ k: 'freed', p: aboard[0].id, x: h.x, y: h.y, n: 1 });
    }
  } else if (aboard.length >= Math.min(2, g.players.filter(awake).length)) {
    let mx = 0;
    let my = 0;
    for (const p of aboard) {
      mx += p.vx;
      my += p.vy;
    }
    mx /= aboard.length;
    my /= aboard.length;
    const bx = q.x;
    const by = q.y;
    slide(moveEnv(g), q, mx * 112 * DT, my * 112 * DT, 26, 'raft');
    if (dist(bx, by, q.x, q.y) > 0.5 && g.tick % 16 === 0) g.events.push({ k: 'row', p: aboard[0].id, x: q.x, y: q.y });
  }
  aboard.forEach((p, i) => {
    p.x = q.x + [-20, 20, -20, 20][i];
    p.y = q.y + [-9, -5, 13, 17][i];
    if (g.lantern.holder === p.id) Object.assign(g.lantern, { x: p.x, y: p.y });
  });
}
/** Steps on or off a raft. Returns true when the press was used for that. */
export function boardRaft(g: GameState, p: PlayerState): boolean {
  if (p.ride) {
    const q = g.sites[p.ride - 1];
    if (q.step > 0) return true;
    let best: Pt | null = null;
    let bd = 118;
    for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) {
      const x = (Math.floor(q.x / TILE) + c + 0.5) * TILE;
      const y = (Math.floor(q.y / TILE) + r + 0.5) * TILE;
      const d = dist(x, y, q.x, q.y);
      if (d < bd && tileAt(g.level, x, y) === T.FLOOR) {
        bd = d;
        best = { x, y };
      }
    }
    if (!best) return true;
    Object.assign(p, { ride: 0, x: best.x, y: best.y, vx: 0, vy: 0, sx: best.x, sy: best.y });
    return true;
  }
  if (p.held || p.grab) return false;
  const cur = currentObstacle(g);
  const s = g.level.sites.find((d) => d.kind === 'raft' && d.area === cur && dist(p.x, p.y, g.sites[d.i].x, g.sites[d.i].y) < 84);
  if (!s) return false;
  p.ride = s.i + 1;
  p.vx = p.vy = 0;
  g.events.push({ k: 'row', p: p.id, x: p.x, y: p.y });
  return true;
}

/** A piece has been lifted: the place gives way, and something hears it. */
export function takePiece(g: GameState, site: number, p: PlayerState): void {
  const s = g.level.sites[site];
  const q = g.sites[site];
  g.events.push({ k: 'piece', p: p.id, x: p.x, y: p.y, n: site });
  if (q.done) return;
  q.done = true;
  p.stats.fetched++;
  for (const o of g.players) if (o !== p && awake(o) && dist(o.x, o.y, s.mid.x, s.mid.y) < 620) o.stats.helped++;
  for (const d of [...s.doors, s.perm]) setDoor(g, d, true);
  setDoor(g, s.short, true);
  q.a = s.kind === 'mill' ? q.a : 0;
  const left = undone(g);
  for (const o of g.players) if (o.site === site || !left.some((x) => x.i === o.site)) o.site = left[0]?.i ?? -1;
  g.rev++;
  if (s.kind === 'tower' && !g.hunter && !g.shadows.some((x) => x.kind === 'tallow')) {
    // Something comes up the steps behind them.
    const y = s.prize.y + s.dir * 30;
    g.shadows.push({ id: g.nextId++, kind: 'tallow', x: s.prize.x + (s.flip ? 130 : -130), y, hp: 1, mode: 'windup', tm: 1.4, a: 0, cool: 18, skin: -1, plan: 'watch' });
    g.events.push({ k: 'hush', x: s.prize.x, y });
  } else if (s.kind === 'hall') {
    const pool = g.players.filter((o) => o !== p);
    spawn(g, 'mimic', p, 330, 1.5, pool[Math.floor(rand(g) * pool.length)]?.id ?? -1);
  } else {
    spawn(g, 'snuffer', g.lantern, 520, 3);
    if (g.players.length > 2 || currentObstacle(g) > 0) spawn(g, 'stalker', p, 480, 3);
  }
}
export function pieceLocked(g: GameView, site: number): boolean {
  return g.level.sites[site]?.kind === 'wind' && !g.sites[site].on && !g.sites[site].done;
}
function spawn(g: GameState, kind: ShadowState['kind'], near: Pt, d: number, cool: number, skin = -1): void {
  for (let k = 0; k < 8; k++) {
    const a = rand(g) * 6.283;
    const x = clamp(near.x + Math.cos(a) * d, TILE, (g.level.w - 1) * TILE);
    const y = clamp(near.y + Math.sin(a) * d, TILE, (g.level.h - 1) * TILE);
    if (lanternGlow(g, x, y) && k < 7) continue;
    g.shadows.push({ id: g.nextId++, kind, x, y, hp: 1, mode: 'prowl', tm: 0, a, cool, skin, plan: 'none' });
    return;
  }
}

/* ---------- the big gates ---------- */

export const scaleWeight = (g: GameView, def: ObstacleDef, o: ObstacleState): { stones: number; keepers: PlayerState[]; total: number } => {
  const pan = def.stations[0];
  const keepers = g.players.filter((p) => awake(p) && dist(p.x, p.y, pan.x, pan.y) < 72);
  const stones = STONE_WEIGHTS.reduce((a, w, i) => a + (o.on[i + 1] ? w : 0), 0);
  return { stones, keepers, total: stones + keepers.reduce((a, p) => a + ROLE_WEIGHT[p.role], 0) };
};
/** Where on the wall a keeper's shadow falls, or null when it does not reach it. */
export function shadowOn(g: GameView, p: PlayerState, wallX: number): { y: number; size: number } | null {
  const l = g.lantern;
  if (!awake(p) || l.mode === 'air' || l.holder === p.id || p.x - l.x < 34 || p.x > wallX - 10 || dist(p.x, p.y, l.x, l.y) > ambientRadius(g)) return null;
  const t = (wallX - l.x) / (p.x - l.x);
  return t > 6 ? null : { y: l.y + (p.y - l.y) * t, size: t };
}
/** Who sees what on the torn map: columns for some, rows for the others. */
export const sees = (g: GameView, id: number): 'column' | 'row' => (g.players.findIndex((p) => p.id === id) % 2 === 0 ? 'column' : 'row');
export const GUARD_PINS = 3;
/** Far enough round it that it cannot see them. */
export const awayFromGuard = (p: Pt, o: ObstacleState): boolean => Math.abs(angleDiff(Math.atan2(p.y - o.hy, p.x - o.hx), o.ma)) > 1.75;

/** Something within reach that answers to a press, so the same press does not also feed or lift the lantern. */
export function handleNear(g: GameView, p: Pt): boolean {
  const near = (q: Pt, r: number) => dist(q.x, q.y, p.x, p.y) < r;
  if (g.level.links.some((k) => !g.doors[k.door] && near(k.lever, 46))) return true;
  const d = areaOf(g);
  if (!d) return false;
  if (g.level.sites.some((s) => s.area === d.i && s.kind === 'locks' && !g.sites[s.i].done && s.stations.some((q) => near(q, 54)))) return true;
  if (g.obstacles[d.i].planks < d.planks) return false;
  return d.kind === 'map' ? d.stations.some((q) => near(q, 46)) : d.kind === 'scale' && d.stations.some((q, i) => i > 0 && near(q, 50));
}
/** One step of a big gate's own puzzle. */
export function stepGate(g: GameState, def: ObstacleDef, o: ObstacleState): void {
  switch (def.kind) {
    case 'map': {
      const round = Math.min(2, Math.round(o.progress * 3));
      for (const p of g.players) {
        if (!awake(p) || p.actAt !== g.t || g.lantern.holder === p.id) continue;
        const k = def.stations.findIndex((s) => dist(s.x, s.y, p.x, p.y) < 46);
        if (k < 0) continue;
        if (def.code[round] === k) {
          o.on[k] = true;
          o.progress = (round + 1) / 3;
          g.events.push({ k: 'press', p: p.id, x: p.x, y: p.y, n: 1 });
        } else {
          p.fade = Math.min(0.9, p.fade + 0.2 * EASE[g.difficulty].sting);
          g.events.push({ k: 'wrong', p: p.id, x: p.x, y: p.y, n: 0 });
          if (g.shadows.length < 4) spawn(g, 'snuffer', p, 420, 2);
        }
        g.rev++;
        break;
      }
      break;
    }
    case 'scale': {
      for (const p of g.players) {
        if (!awake(p) || p.actAt !== g.t) continue;
        const k = def.stations.findIndex((s, i) => i > 0 && dist(s.x, s.y, p.x, p.y) < 50);
        if (k < 0) continue;
        o.on[k] = !o.on[k];
        o.progress = 0;
        g.rev++;
        g.events.push({ k: 'lever', p: p.id, x: def.stations[k].x, y: def.stations[k].y, n: 2 });
      }
      const w = scaleWeight(g, def, o);
      o.on[0] = w.keepers.length >= 2;
      if (o.hx !== w.total) g.rev++;
      o.hx = w.total;
      o.progress = clamp(o.progress + (w.total === SCALE_GOAL && w.keepers.length >= 2 ? DT / 1.8 : -DT / 4), 0, 1);
      break;
    }
    case 'shadow': {
      // A shadow that slips costs a little, not everything: with three keepers somebody always moves.
      const marks = def.seals.map((s) => g.players.some((p) => { const q = shadowOn(g, p, s.x); return q && Math.abs(q.y - s.y) < 34; }));
      o.on = o.on.map((_, i) => marks[i] ?? false);
      o.grabbers = marks.reduce((a, m, i) => a | (m ? 1 << i : 0), 0);
      o.progress = clamp(o.progress + (marks.every(Boolean) ? DT / 2.4 : -DT / 9), 0, 1);
      break;
    }
    case 'guard':
      stepGuard(g, def, o);
      break;
  }
}
/** The Gatekeeper cannot take its eyes off the light. The pins that hold it are in its back. */
function stepGuard(g: GameState, def: ObstacleDef, o: ObstacleState): void {
  const l = g.lantern;
  if (!o.fed) {
    Object.assign(o, { fed: true, hx: def.stations[0].x, hy: def.stations[0].y, ma: Math.PI });
    o.rung[0] = g.t + 2.4;
    g.rev++;
    g.events.push({ k: 'guardwake', x: o.hx, y: o.hy });
  }
  if (g.t < (o.rung[0] ?? 0)) return;
  const pins = Math.round(o.progress * GUARD_PINS);
  const face = Math.atan2(l.y - o.hy, l.x - o.hx);
  const pulled = o.on[0];
  // With hands on its back it writhes, and hardly gets anywhere.
  // After a blow it shakes its head for a moment, which is the time to get away or to get behind it.
  const dizzy = g.t < (o.rung[2] ?? 0);
  const rage = dizzy ? 0 : (1 + pins * 0.18) * (pulled ? 0.4 : 1) * EASE[g.difficulty].pace;
  o.ma += clamp(angleDiff(face, o.ma), -1.15 * rage * DT, 1.15 * rage * DT);
  const d = dist(l.x, l.y, o.hx, o.hy);
  const cx = def.limitX - 7.5 * TILE;
  if (d > 74) {
    const v = 72 * rage * DT;
    const nx = clamp(o.hx + Math.cos(o.ma) * v, cx - 5.6 * TILE, def.limitX - 2 * TILE);
    const ny = clamp(o.hy + Math.sin(o.ma) * v, def.y - 4 * TILE, def.y + 4 * TILE);
    if (!tileBlocked(moveEnv(g), Math.floor(nx / TILE), Math.floor(ny / TILE), 'walk')) Object.assign(o, { hx: nx, hy: ny });
  }
  for (const p of g.players) {
    if (dizzy || !awake(p) || p.shield > 0) continue;
    const pd = dist(p.x, p.y, o.hx, o.hy);
    const a = Math.atan2(p.y - o.hy, p.x - o.hx);
    if (pd < 74 && Math.abs(angleDiff(a, o.ma)) < 1.1) {
      slide(moveEnv(g), p, Math.cos(a) * 40, Math.sin(a) * 40, 14, l.holder === p.id ? 'hold' : 'walk');
      p.vx = Math.cos(a) * 440;
      p.vy = Math.sin(a) * 440;
      p.shield = 1.8;
      p.fade = Math.min(0.9, p.fade + 0.24 * EASE[g.difficulty].sting);
      o.rung[2] = g.t + 1.1;
      if (l.holder === p.id) l.fuel = Math.max(1, l.fuel - 4);
      g.events.push({ k: 'guardroar', x: o.hx, y: o.hy });
    }
  }
  // Pulling a pin takes a moment, and friends can pull together. Letting go loses a little, not everything.
  const back = g.players.filter((p) => canPull(g, p, o));
  const hands = back.filter((p) => p.acting);
  const pull = Math.max(0, o.rung[1] ?? 0);
  const eased = inSweet(pull) ? back.find((p) => letGo(g, p)) : undefined;
  const thief = eased ?? hands[0];
  o.on[0] = hands.length > 0;
  o.rung[1] = clamp(pull + (hands.length ? (DT / pinSeconds(g)) * together(hands.length) : -DT / 5), 0, 1);
  if (thief && (eased || o.rung[1] >= 1)) {
    o.rung[1] = 0;
    o.progress = (pins + 1) / GUARD_PINS;
    o.rung[0] = g.t + 1.6;
    // A clean pull leaves it reeling for longer, and nobody hears.
    o.rung[2] = o.rung[0] + EASE[g.difficulty].reel + (eased ? 2.4 : 0);
    if (eased) {
      g.events.push({ k: 'sweet', what: 'pin', p: eased.id, x: o.hx, y: o.hy });
    }
    g.events.push({ k: 'guardhit', x: o.hx, y: o.hy, n: pins + 1 });
    const a = Math.atan2(thief.y - o.hy, thief.x - o.hx);
    thief.vx = Math.cos(a) * 380;
    thief.vy = Math.sin(a) * 380;
    if (pins === 1 && !eased && g.shadows.length < tuningFor(g.players.length).shadowCap) spawn(g, 'snuffer', l, 460, 4);
  }
}

/* ---------- one surprise a night ---------- */

export const surpriseOf = (seed: number): Surprise => (['storm', 'thief', 'blackout'] as Surprise[])[(Math.imul(seed + 5, 1597334677) >>> 11) % 3];
export function stepSurprise(g: GameState): void {
  const d = areaOf(g);
  if (g.surprise === 'none') {
    // It comes in the second area, once everybody has settled in.
    if (g.surprised || !d || d.kind !== 'guard' || g.camped !== d.i || g.t < g.areaAt + 26 || g.obstacles[d.i].fed || !undone(g).length) return;
    if (g.lantern.mode !== 'held' || g.shadows.some((s) => s.kind === 'tallow') || g.players.some((p) => p.held || p.wisp || p.ride)) return;
    const kind = surpriseOf(g.level.seed);
    const l = g.lantern;
    // He only takes it on open ground, where it can be won back.
    if (kind === 'thief' && (siteAt(g, l.x, l.y) || g.hunter)) return;
    g.surprised = true;
    g.surprise = kind;
    g.surpriseT = kind === 'storm' ? 38 : kind === 'blackout' ? 26 : 32;
    g.rev++;
    if (kind === 'blackout') g.torches = g.torches.map(() => 0);
    if (kind === 'thief') {
      const id = g.nextId++;
      g.events.push({ k: 'stolen', p: l.holder, x: l.x, y: l.y });
      Object.assign(l, { mode: 'taken', holder: -1, beam: false, by: id });
      g.shadows = g.shadows.filter((s) => s.kind !== 'tallow');
      g.shadows.push({ id, kind: 'tallow', x: l.x, y: l.y - 8, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 40, skin: -1, plan: 'thief' });
    } else g.events.push({ k: kind as 'storm' | 'blackout' });
    return;
  }
  g.surpriseT -= DT;
  if (g.surprise === 'storm' && g.tick % 130 === 60) {
    // Lightning: for a heartbeat everything can be seen, and nothing likes it.
    for (const s of g.shadows) if (s.kind !== 'frog' && s.mode !== 'drag') Object.assign(s, { mode: 'stun', tm: 1.6 });
    g.events.push({ k: 'flash', x: -1, y: -1 });
  }
  if (g.surprise === 'thief') stepThief(g);
  if (g.surpriseT <= 0) endSurprise(g);
}
function endSurprise(g: GameState): void {
  if (g.surprise === 'thief') {
    const s = g.shadows.find((q) => q.plan === 'thief');
    g.shadows = g.shadows.filter((q) => q !== s);
    if (g.lantern.mode === 'taken') {
      g.lantern.mode = 'ground';
      const camp = campNow(g);
      if (camp && tileBlocked(moveEnv(g), Math.floor(g.lantern.x / TILE), Math.floor(g.lantern.y / TILE), 'hold')) Object.assign(g.lantern, { x: camp.x + 50, y: camp.y + 40 });
    }
    g.nextHunt = g.t + 40;
    g.events.push({ k: 'wonback', p: -1, x: g.lantern.x, y: g.lantern.y });
  } else g.events.push({ k: 'calm' });
  g.surprise = 'none';
  g.rev++;
}
/** He walks round and round the fire with it, holding it to his chest. */
function stepThief(g: GameState): void {
  const s = g.shadows.find((q) => q.plan === 'thief');
  const camp = campNow(g);
  if (!s || !camp) return endSurprise(g);
  if (s.mode === 'stun') {
    s.tm -= DT;
    if (s.tm <= 0) s.mode = 'prowl';
  } else {
    const a = Math.atan2(s.y - camp.y, s.x - camp.x);
    const dir = s.id % 2 ? 1 : -1;
    const tx = camp.x + Math.cos(a + dir * 0.5) * 215;
    const ty = camp.y + Math.sin(a + dir * 0.5) * 215;
    const b = Math.atan2(ty - s.y, tx - s.x);
    s.x += Math.cos(b) * 112 * DT;
    s.y += Math.sin(b) * 112 * DT;
    s.a = b;
  }
  g.lantern.x = s.x;
  g.lantern.y = s.y + 6;
  const hands = g.players.filter((p) => awake(p) && p.acting && dist(p.x, p.y, s.x, s.y) < 82);
  const eased = inSweet(1 - s.hp) ? g.players.find((p) => awake(p) && letGo(g, p) && dist(p.x, p.y, s.x, s.y) < 82) : undefined;
  s.hp = clamp(s.hp - (hands.length * DT) / HOLD.thief + (hands.length ? 0 : DT / 14), 0, 1);
  if (s.hp <= 0 || eased) {
    for (const p of new Set([...hands, ...(eased ? [eased] : [])])) p.stats.freed++;
    if (eased) {
      // It slips out of his hands so smoothly that the flame stands up straight.
      g.lantern.fuel = Math.min(FUEL_MAX, g.lantern.fuel + 15);
      g.events.push({ k: 'sweet', what: 'thief', p: eased.id, x: s.x, y: s.y });
    }
    endSurprise(g);
  }
}

/* ---------- the last run ---------- */

export function beginEscape(g: GameState): void {
  const e = g.level.escape!;
  g.escape = 0;
  setDoor(g, e.door, true);
  g.shadows = g.shadows.filter((s) => s.plan === 'human');
  for (const p of g.players) if (p.wisp) Object.assign(p, { wisp: false, fade: 0.2, x: g.level.beacon.x - 70, y: g.level.beacon.y + 60 });
  g.lantern.fuel = FUEL_MAX;
  g.rev++;
  g.events.push({ k: 'escape' });
}
export const escapeFront = (g: GameView): number => (g.escape < 0 || !g.level.escape ? -1 : g.level.escape.x0 - 2 * TILE + Math.max(0, g.escape - ESCAPE_HEAD) * ESCAPE_SPEED * EASE[g.difficulty].pace);
export function stepEscape(g: GameState): void {
  const e = g.level.escape;
  if (!e || g.escape < 0) return;
  g.escape += DT;
  const front = escapeFront(g);
  const l = g.lantern;
  for (const p of g.players) {
    if (!awake(p) || g.escape < ESCAPE_HEAD || p.x > front - 14) continue;
    fall(g, p);
    g.events.push({ k: 'tumble', p: p.id, x: p.x, y: p.y });
  }
  const up = g.players.filter(awake);
  if (l.mode === 'ground' && l.x < front) {
    // The light never falls: it leaps to whoever is still running.
    const n = [...up].sort((a, b) => dist(a.x, a.y, l.x, l.y) - dist(b.x, b.y, l.x, l.y))[0];
    if (n) {
      Object.assign(l, { mode: 'held', holder: n.id, x: n.x, y: n.y });
      g.events.push({ k: 'catch', p: n.id, x: n.x, y: n.y });
    }
  }
  if (up.length && l.x > e.exit.x - 4 * TILE && up.every((p) => p.x > e.exit.x - 4.5 * TILE)) finish(g, '');
}
