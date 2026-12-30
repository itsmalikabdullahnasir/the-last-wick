/** How an echo behaves at the campfires, in the places and at the big gates. */
import { BTN, REACH, ROLE_WEIGHT, SCALE_GOAL, STONE_WEIGHTS, TILE, THROW_RANGE, angleDiff, clamp, dist } from './constants';
import type { ObstacleDef, Pt, SiteDef } from './level';
import { draftOf, tileBlocked, within, type MoveEnv } from './movement';
import { areaOf, siteFor } from './places';
import { ambientRadius, awake, moveEnv } from './sim';
import type { GameView, PlayerState } from './state';
import type { Move } from './bot';

type Path = (env: MoveEnv, from: Pt, to: Pt, mode: 'walk') => Pt[] | null;
export interface Crew { helpers: PlayerState[]; rank: number; holding: boolean; path: Path }

const at = (s: SiteDef, u: number, v: number): Pt => ({ x: (s.c0 + (s.flip ? 22 - u : u) + 0.5) * TILE, y: (s.row0 + s.dir * v + 0.5) * TILE });
const depth = (s: SiteDef, p: Pt) => within(s, p.x, p.y)?.v ?? -1;
const near = (a: Pt, b: Pt, d: number) => dist(a.x, a.y, b.x, b.y) < d;

/** Everyone goes where the first real person goes. */
export function focus(g: GameView): SiteDef | null {
  const lead = g.players.find((p) => p.connected && !p.bot) ?? g.players[0];
  return siteFor(g, lead);
}

export function placePlan(g: GameView, me: PlayerState, base: Move, crew: Crew): Move | null {
  const def = areaOf(g);
  if (!def) return null;
  const o = g.obstacles[def.i];
  const l = g.lantern;
  if (o.planks >= def.planks) return gatePlan(g, me, base, def, crew);
  if (g.camped < def.i) {
    // First the fire, together.
    const camp = g.level.camps.find((c) => c.from === def.i)!;
    return crew.holding ? { ...base, goal: camp, stop: 40 } : null;
  }

  const carrier = g.players.find((p) => p.plank && awake(p));
  const home = g.level.sites.find((s) => s.kind === 'raft' && s.area === def.i && depth(s, me) > 10.8);
  if (home && g.sites[home.i].done) return aboard(g, me, base, home);
  if (carrier) {
    const cd = dist(carrier.x, carrier.y, l.x, l.y);
    if (carrier.id === me.id) {
      if (me.fade > 0.3 && !me.lit) return { ...base, goal: l, stop: 40 };
      return cd > 330 && me.candle < 8 ? { ...base, goal: l, stop: 100 } : { ...base, goal: def.near, stop: 40 };
    }
    if (crew.holding) return cd > 150 ? { ...base, goal: carrier, stop: 60 } : { ...base, goal: def.near, stop: 60 };
    return null;
  }
  const loose = g.pickups.find((k) => !k.taken && k.kind === 'plank' && g.level.pickups[k.i].note >= 0 && g.sites[g.level.pickups[k.i].note]?.done);
  if (loose) {
    if (crew.holding) return { ...base, goal: loose, stop: 90 };
    if (crew.rank === 0) return near(loose, l, ambientRadius(g) + 200) ? { ...base, goal: loose, stop: 4 } : null;
    return null;
  }
  const s = focus(g);
  if (!s) return crew.holding ? { ...base, goal: def.near, stop: 60 } : null;
  if (crew.holding) {
    const mate = crew.helpers.find((p) => dist(p.x, p.y, me.x, me.y) > 420 && !p.lit);
    if (depth(s, me) < 0 && !near(me, s.post, 90)) return mate ? { ...base, goal: mate, stop: 80 } : { ...base, goal: s.post, stop: 20 };
  } else if (depth(s, me) < 0 && !near(l, s.post, 260) && !near(l, s.back, 120)) return null;
  const move = SITE[s.kind](g, me, base, s, crew);
  return move?.goal && !move.mode ? { ...move, ...advance(g, me, move.goal, move.stop, crew) } : move;
}
/** As far along the way as is open right now: doors, steps and walls of light come and go. */
function advance(g: GameView, me: PlayerState, goal: Pt, stop: number, { path, holding }: Crew): { goal: Pt | null; stop: number } {
  const env = moveEnv(g);
  const mode = holding ? 'hold' : 'walk';
  if (path(env, me, goal, mode as 'walk')) return { goal, stop };
  const way = path({ ...env, doors: env.doors.map(() => true), glow: () => true }, me, goal, 'walk');
  let far: Pt | null = null;
  for (const p of (way ?? []).slice(0, 40)) {
    if (tileBlocked(env, Math.floor(p.x / TILE), Math.floor(p.y / TILE), mode)) break;
    far = p;
  }
  return { goal: far, stop: 4 };
}

type Do = (g: GameView, me: PlayerState, base: Move, s: SiteDef, crew: Crew) => Move | null;

/** Light a candle before going in. */
function candle(g: GameView, me: PlayerState, base: Move): Move | null {
  if (me.candle > 24) return null;
  const l = g.lantern;
  if (near(me, l, REACH)) return { ...base, tap: BTN.THROW };
  return me.candle > 8 && !near(me, l, 260) ? null : { ...base, goal: l, stop: 50 };
}
const hold = (me: PlayerState, base: Move, p: Pt, stop = 16): Move => ({ ...base, goal: p, stop, btn: near(me, p, 46) ? base.btn | BTN.ACT : base.btn });

const SITE: Record<SiteDef['kind'], Do> = {
  tower(g, me, base, s, { helpers, rank, holding, path }) {
    const f = helpers[0];
    const solid: MoveEnv = { ...moveEnv(g), glow: () => true };
    if (holding) {
      const plan: Move = { ...base, goal: s.post, stop: 14 };
      if (!f || !near(me, s.post, 70)) return plan;
      const way = path(solid, f, s.prize, 'walk');
      const a = way?.[0] ?? s.prize;
      const b = way?.[1] ?? a;
      const to = depth(s, f) > 1.5 ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : at(s, 11, 4);
      plan.aim = Math.atan2(to.y - me.y, to.x - me.x);
      if (depth(s, f) > 1.2) plan.btn |= BTN.BEAM;
      return plan;
    }
    if (rank !== 0) return null;
    if (!near(g.lantern, s.post, 60)) return depth(s, me) > 2.8 ? { ...base, goal: at(s, 11, 2), stop: 20 } : null;
    return { ...base, goal: s.prize, stop: 4 };
  },
  hall(g, me, base, s, { rank, holding }) {
    if (holding) return hold(me, base, s.post);
    if (rank !== 0) return null;
    const c = candle(g, me, base);
    if (c && depth(s, me) < 3) return c;
    const v = depth(s, me);
    const row = [5, 8, 11].findIndex((r) => v < r + 0.45);
    return { ...base, goal: row < 0 ? s.prize : v < 3.9 ? s.mid : s.stations[row * 3 + s.code[row]], stop: 4 };
  },
  mill(g, me, base, s, { rank, holding }) {
    if (holding) return hold(me, base, s.post);
    if (rank !== 0) return null;
    const c = candle(g, me, base);
    if (c && depth(s, me) < 4) return c;
    if (!g.doors[s.doors[0]]) return depth(s, me) > 4 ? { ...base, goal: s.prize, stop: 4 } : { ...base, goal: at(s, 11, 3), stop: 14 };
    return { ...base, goal: s.prize, stop: 4 };
  },
  split(g, me, base, s, { rank, holding }) {
    const left = holding;
    if (!holding && rank !== 0) return null;
    const c = holding ? null : candle(g, me, base);
    if (c && depth(s, me) < 3) return c;
    const n = [0, 1, 2, 3].findIndex((i) => !(g.sites[s.i].on & (1 << i)));
    const top = s.prize;
    // Each opens for the other: left stands on 1 and 3, right on 2 and 4.
    if (left) return { ...base, goal: n <= 0 ? s.stations[0] : n <= 2 ? (g.doors[s.doors[0]] || depth(s, me) > 6.4 ? s.stations[2] : s.stations[0]) : top, stop: n < 0 ? 40 : 10 };
    if (n === 0) return { ...base, goal: g.doors[s.doors[1]] || depth(s, me) > 5.4 ? s.stations[1] : at(s, 14, 3), stop: 10 };
    if (n === 1) return { ...base, goal: s.stations[1], stop: 10 };
    return { ...base, goal: n === 2 ? (g.doors[s.doors[3]] || depth(s, me) > 9.4 ? s.stations[3] : s.stations[1]) : n === 3 ? s.stations[3] : top, stop: n < 0 ? 4 : 10 };
  },
  climb(g, me, base, s, { helpers, rank, holding }) {
    const c = holding ? null : candle(g, me, base);
    if (c && depth(s, me) < 3) return c;
    const v = depth(s, me);
    const party = g.players.filter((p) => awake(p) && depth(s, p) > -1);
    if (holding) {
      if (v < 5.9) return { ...base, goal: helpers.length && helpers.every((p) => depth(s, p) > 6.1) && g.doors[s.doors[0]] ? at(s, 11, 7) : helpers.every((p) => depth(s, p) > 0 && (p.candle > 5 || p.id !== helpers[0].id)) ? s.stations[0] : s.post, stop: 10 };
      if (v < 10.9) return { ...base, goal: helpers.every((p) => depth(s, p) > 11.1) && g.doors[s.doors[1]] ? at(s, 11, 12) : s.stations[2], stop: 10 };
      return { ...base, goal: at(s, 11, 12), stop: 20 };
    }
    const every = (d: number) => party.every((p) => p.id === me.id || depth(s, p) > d);
    if (v < 5.9) return { ...base, goal: g.doors[s.doors[0]] ? (rank === 0 ? s.stations[1] : at(s, 9, 7)) : at(s, 10 + rank, 4), stop: 10 };
    if (v < 10.9) return { ...base, goal: every(6.1) && g.doors[s.doors[1]] ? (rank === 0 ? s.stations[3] : at(s, 12, 12)) : rank === 0 ? (every(6.1) ? at(s, 10, 9) : s.stations[1]) : at(s, 9, 7 + rank), stop: 10 };
    return { ...base, goal: rank === 0 ? (every(11.1) ? s.prize : s.stations[3]) : at(s, 12, 12), stop: rank === 0 ? 4 : 10 };
  },
  raft: aboard,
  wind(g, me, base, s, { helpers, rank, holding }) {
    const q = g.sites[s.i];
    const l = g.lantern;
    const f = helpers[0];
    if (holding) {
      if (q.on) return { ...base, goal: s.mid, stop: 60 };
      const ready = !f || near(f, me, 105) || depth(s, me) < 2;
      return { ...base, goal: ready ? s.mid : null, stop: 44 };
    }
    if (rank !== 0) return null;
    if (q.on) return { ...base, goal: s.prize, stop: 4 };
    const gust = draftOf(s, g.level.seed, Math.floor(g.t / 6.5) * 6.5 + 4);
    return { ...base, goal: { x: l.x - Math.cos(gust.a) * 48, y: l.y + s.dir * 6 }, stop: 7 };
  },
  maze(g, me, base, s, { helpers, rank, holding }) {
    const f = helpers[0];
    if (holding) {
      const v = f ? depth(s, f) : -1;
      if (v > 4.7 && v < 7) return { ...base, goal: s.back, stop: 14 };
      const plan: Move = { ...base, goal: s.post, stop: 16 };
      if (f && v >= 7 && v < 8.8 && near(me, s.post, 110)) {
        plan.aim = Math.atan2(at(s, 11, 8).y - me.y, f.x - me.x);
        plan.btn |= BTN.BEAM;
      }
      return plan;
    }
    if (rank !== 0) return null;
    const c = candle(g, me, base);
    if (c && depth(s, me) < 4) return c;
    return { ...base, goal: s.prize, stop: 4 };
  },
  locks(g, me, base, s, { helpers, rank, holding }) {
    const q = g.sites[s.i];
    const a = (q.on & 1) !== 0;
    const b = (q.on & 2) !== 0;
    if (holding) {
      const f = helpers[0];
      const v = f ? depth(s, f) : -1;
      const want = v < 6 ? true : v < 8.95 ? false : true;
      const plan: Move = { ...base, goal: s.stations[0], stop: 14 };
      if (near(me, s.stations[0], 44) && a !== want && (v < 4 || (v > 6 && v < 7) || (v > 9 && v < 10))) plan.tap = BTN.ACT;
      return plan;
    }
    if (rank !== 0) return null;
    const c = candle(g, me, base);
    const v = depth(s, me);
    if (c && v < 4) return c;
    if (v < 4) return { ...base, goal: g.doors[s.doors[0]] ? s.stations[1] : at(s, 11, 3), stop: 8 };
    if (v < 7) return !b && v > 6 && near(me, s.stations[1], 48) ? { ...base, tap: BTN.ACT } : { ...base, goal: g.doors[s.doors[1]] ? s.stations[2] : s.stations[1], stop: 8 };
    if (v < 10) return b && v > 9 && near(me, s.stations[2], 48) ? { ...base, tap: BTN.ACT } : { ...base, goal: g.doors[s.doors[2]] ? s.prize : s.stations[2], stop: 8 };
    return { ...base, goal: s.prize, stop: 4 };
  },
};

/** Everyone gets on, rows the same way, and one of them jumps off for the piece. */
export function aboard(g: GameView, me: PlayerState, base: Move, s: SiteDef): Move | null {
  const q = g.sites[s.i];
  const up = g.players.filter(awake);
  const island = at(s, 11, 10);
  const ashore = up.filter((p) => !p.ride && depth(s, p) > 10.8);
  if (me.ride) {
    if (q.step > 0) return { ...base, tap: BTN.ACT };
    const to = q.done && !ashore.length ? s.mid : island;
    const there = near(q, to, 30);
    if (there) {
      const first = up.filter((p) => p.ride && p.id !== g.lantern.holder)[0];
      if (to === s.mid || (!ashore.length && !q.done && first?.id === me.id)) return { ...base, tap: BTN.ACT };
      return base;
    }
    if (up.some((p) => !p.ride && depth(s, p) <= 10.8 && dist(p.x, p.y, q.x, q.y) < 420) && near(q, s.mid, 60)) return base;
    return { ...base, goal: { x: me.x + to.x - q.x, y: me.y + to.y - q.y }, mode: 'push' };
  }
  if (depth(s, me) > 10.8) {
    if (!q.done) return { ...base, goal: s.prize, stop: 4 };
    if (near(me, q, 78)) return { ...base, tap: BTN.ACT };
    return { ...base, goal: at(s, 11, 11), stop: 6 };
  }
  if (q.done) return null;
  if (near(me, q, 78)) return { ...base, tap: BTN.ACT };
  const dock = at(s, 11, 2);
  return { ...base, goal: { x: dock.x + (me.id - 1) * 14, y: dock.y }, stop: 8 };
}

/* ---------- big gates ---------- */

/** Stones that bring two keepers to the right weight. */
export function stonesFor(a: PlayerState, b: PlayerState): boolean[] {
  const need = SCALE_GOAL - ROLE_WEIGHT[a.role] - ROLE_WEIGHT[b.role];
  for (let m = 0; m < 16; m++) {
    const pick = STONE_WEIGHTS.map((_, i) => (m & (1 << i)) !== 0);
    if (pick.reduce((s, on, i) => s + (on ? STONE_WEIGHTS[i] : 0), 0) === need) return pick;
  }
  return [false, false, false, false];
}

function gatePlan(g: GameView, me: PlayerState, base: Move, def: ObstacleDef, { helpers, rank, holding }: Crew): Move | null {
  const o = g.obstacles[def.i];
  const l = g.lantern;
  const cx = def.limitX - 7.5 * TILE;
  switch (def.kind) {
    case 'map': {
      if (holding) return { ...base, goal: { x: cx, y: def.y + 1.5 * TILE }, stop: 40 };
      if (rank !== 0) return null;
      const to = def.stations[def.code[Math.min(2, Math.round(o.progress * 3))]];
      return { ...base, goal: to, stop: 10, tap: near(me, to, 32) ? BTN.ACT : 0 };
    }
    case 'scale': {
      const pan = def.stations[0];
      const up = g.players.filter(awake);
      const pair = [g.players.find((p) => p.id === l.holder) ?? up[0], helpers.find((p) => p.id !== l.holder) ?? up[1]];
      if (!pair[1]) return null;
      const want = stonesFor(pair[0], pair[1]);
      if (me.id === pair[0].id) return { ...base, goal: { x: pan.x - 26, y: pan.y }, stop: 12 };
      if (me.id !== pair[1].id) return { ...base, goal: { x: pan.x - 170, y: pan.y + rank * 40 }, stop: 24 };
      const k = want.findIndex((w, i) => w !== o.on[i + 1]);
      if (k >= 0) return { ...base, goal: def.stations[k + 1], stop: 12, tap: near(me, def.stations[k + 1], 34) ? BTN.ACT : 0 };
      return { ...base, goal: { x: pan.x + 26, y: pan.y }, stop: 12 };
    }
    case 'shadow': {
      const spot = def.stations[0];
      const up = g.players.filter(awake);
      if (holding) {
        const plan: Move = { ...base, goal: spot, stop: 8 };
        if (up.length === 2 && near(me, spot, 20)) plan.tap = BTN.DROP;
        return plan;
      }
      const seal = def.seals[rank];
      if (!seal || l.mode === 'air') return null;
      return { ...base, goal: { x: l.x + (seal.x - l.x) * 0.36, y: l.y + (seal.y - l.y) * 0.36 }, stop: 4 };
    }
    case 'guard': {
      const it = { x: o.hx || def.stations[0].x, y: o.hy || def.stations[0].y };
      const room = (p: Pt): Pt => ({ x: clamp(p.x, cx - 5 * TILE, def.limitX - 2.2 * TILE), y: clamp(p.y, def.y - 3.6 * TILE, def.y + 3.6 * TILE) });
      if (holding) {
        const f = helpers[0];
        const d = dist(me.x, me.y, it.x, it.y);
        const a = f ? Math.atan2(it.y - f.y, it.x - f.x) : Math.atan2(me.y - it.y, me.x - it.x);
        // Walk round it at arm's length, so that its back turns to the friend.
        const now = Math.atan2(me.y - it.y, me.x - it.x);
        const turn = clamp(angleDiff(a, now), -0.7, 0.7);
        const goal = room({ x: it.x + Math.cos(now + turn) * 175, y: it.y + Math.sin(now + turn) * 175 });
        const run = d < 105 && dist(goal.x, goal.y, me.x, me.y) < 30 ? room({ x: me.x + Math.cos(now + 1.4) * 130, y: me.y + Math.sin(now + 1.4) * 130 }) : goal;
        const mate = f && !f.lit && f.fade > 0.5;
        return { ...base, goal: mate ? f : run, stop: 10, aim: Math.atan2(it.y - me.y, it.x - me.x) };
      }
      if (rank !== 0) return { ...base, goal: room({ x: cx - 4.5 * TILE, y: def.y + (rank % 2 ? 1 : -1) * 2.6 * TILE }), stop: 20 };
      const back = room({ x: it.x - Math.cos(o.ma) * 66, y: it.y - Math.sin(o.ma) * 66 });
      const mine = Math.atan2(me.y - it.y, me.x - it.x);
      const behind = Math.abs(angleDiff(mine, o.ma)) > 1.85;
      const d = dist(me.x, me.y, it.x, it.y);
      if (behind && d < 84) return { ...base, btn: base.btn | BTN.ACT, goal: back, stop: 14 };
      if (!behind && d < 200) {
        // Round the side, never through the front.
        const side = angleDiff(mine, o.ma) >= 0 ? 1 : -1;
        return { ...base, goal: room({ x: it.x + Math.cos(mine + side * 0.8) * 135, y: it.y + Math.sin(mine + side * 0.8) * 135 }), stop: 6 };
      }
      return { ...base, goal: back, stop: 12 };
    }
  }
  return null;
}

/** The last run: forward, with the light flying from hand to hand. */
export function escapePlan(g: GameView, me: PlayerState, base: Move, holding: boolean): Move {
  const e = g.level.escape!;
  const l = g.lantern;
  const others = g.players.filter((p) => p.id !== me.id && awake(p));
  const plan: Move = { ...base, goal: { x: e.exit.x, y: e.exit.y + (me.id - 1) * 22 }, stop: 30 };
  if (holding) {
    const ahead = others.filter((p) => p.x > me.x + 70 && dist(p.x, p.y, me.x, me.y) < THROW_RANGE - 30).sort((a, b) => b.x - a.x)[0];
    if (ahead && me.dash <= 0.2 && me.x < e.exit.x - 5 * TILE) return { ...plan, aim: Math.atan2(ahead.y - me.y, ahead.x - me.x), tap: BTN.THROW };
    return plan;
  }
  if (l.mode === 'ground') {
    const first = [me, ...others].sort((a, b) => dist(a.x, a.y, l.x, l.y) - dist(b.x, b.y, l.x, l.y))[0];
    if (first.id === me.id) return { ...plan, goal: l, stop: 40, tap: near(me, l, REACH - 6) ? BTN.ACT : 0 };
  }
  if (me.x - l.x > 290 && l.x < e.exit.x - 330) plan.goal = null;
  return plan;
}
