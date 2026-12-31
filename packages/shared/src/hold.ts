/**
 * Everything a keeper can do with the act button that takes time, described in one place.
 * The rules use the same numbers, the prompt fills its circle from it, and friends see the same circle on the thing itself.
 */
import { DT, HOLD, REACH, SWEET, angleDiff, clamp, dist, echoesFor, type Need } from './constants';
import type { ObstacleDef, Pt } from './level';
import { areaOf, awayFromGuard, siteAt } from './places';
import { ambientRadius, awake, currentObstacle, inBeam } from './sim';
import type { GameState, GameView, ObstacleState, PlayerState } from './state';

export type HoldKind = 'free' | 'thief' | 'shake' | 'board' | 'crank' | 'pin' | 'beacon' | 'rope' | 'tablet' | 'mirror' | 'stag' | 'bell' | 'wing';
/** Why holding does not get anywhere yet. */
export type Wait = '' | 'friend' | 'light' | 'beam' | 'aim' | 'rest';
export interface Hold {
  id: string;
  kind: HoldKind;
  /** Where the circle is drawn, and how big. */
  x: number; y: number; r: number;
  /** 0..1, and how much of it is gained each second as things stand now. */
  v: number;
  rate: number;
  /** What one pair of hands alone would gain each second. */
  solo: number;
  /** It never finishes: it works for as long as it is held. */
  endless: boolean;
  /** Presses count, not holding. */
  tap: boolean;
  /** Letting go in the bright part finishes it at once, with a bonus. */
  sweet: boolean;
  /** Who is at it now, and who could be. */
  hands: number[];
  near: number[];
  wait: Wait;
}

/** More hands on one thing are quicker, but never twice as quick. */
export const together = (hands: number, need = 1): number => (hands < need ? 0 : 1 + 0.6 * (hands - need));
export const inSweet = (v: number): boolean => v >= SWEET[0] && v <= SWEET[1];
/** True on the step in which a keeper lets go after really holding, so a lucky tap does not count. */
export const letGo = (g: GameState, p: PlayerState): boolean => p.offAt === g.t && g.t - p.actAt > 0.24;

export const pinSeconds = (g: GameView): number => (g.players.length === 2 ? HOLD.pinPair : HOLD.pin);
/** Close behind the Gatekeeper, with a hand free. */
export const canPull = (g: GameView, p: PlayerState, o: ObstacleState): boolean => awake(p) && g.lantern.holder !== p.id && dist(p.x, p.y, o.hx, o.hy) < 88 && awayFromGuard(p, o);
export const atAny = (p: Pt, spots: Pt[], r: number): boolean => spots.some((s) => dist(p.x, p.y, s.x, s.y) < r);
export const freeSpeed = (g: GameView, helpers: number, strong: boolean, dragged: boolean): number => (helpers / HOLD.free) * (strong ? 2 : 1) * (dragged ? 0.8 : 1);

const ids = (list: PlayerState[]): number[] => list.map((p) => p.id);

/** Every such thing in the world right now, the most pressing first. */
export function holdsOf(g: GameView): Hold[] {
  const out: Hold[] = [];
  const up = g.players.filter(awake);
  const l = g.lantern;
  const add = (kind: HoldKind, id: string, at: Pt, r: number, v: number, near: PlayerState[], more: Partial<Hold> = {}) => {
    const hands = near.filter((p) => p.acting);
    out.push({ id: `${kind}:${id}`, kind, x: at.x, y: at.y, r, v: clamp(v, 0, 1), rate: 0, solo: 0, endless: false, tap: false, sweet: false, near: ids(near), hands: ids(hands), wait: '', ...more });
  };
  if (g.phase !== 'play') return out;

  for (const p of g.players) {
    if (!p.held || p.wisp) continue;
    const near = up.filter((q) => q !== p && !q.held && dist(q.x, q.y, p.x, p.y) < REACH + 8);
    const by = p.held > 0 ? g.shadows.find((s) => s.id === p.held) : undefined;
    add('free', String(p.id), { x: p.x, y: p.y - 24 }, 44, p.free, near, { near: [p.id, ...ids(near)], rate: freeSpeed(g, near.filter((q) => q.acting).length, false, by?.kind === 'tallow'), solo: freeSpeed(g, 1, false, by?.kind === 'tallow'), sweet: true });
  }
  if (g.escape >= 0) return out;
  if (l.mode === 'taken') {
    const s = g.shadows.find((q) => q.plan === 'thief');
    const near = up.filter((p) => dist(p.x, p.y, l.x, l.y) < 82);
    if (s) add('thief', '', { x: l.x, y: l.y - 40 }, 62, 1 - s.hp, near, { rate: near.filter((p) => p.acting).length / HOLD.thief, solo: 1 / HOLD.thief, sweet: true });
  }

  const cur = currentObstacle(g);
  const def: ObstacleDef | undefined = g.level.obstacles[cur];
  const area = areaOf(g);
  if (area) {
    for (const s of g.level.sites) {
      const q = g.sites[s.i];
      if (s.area !== area.i) continue;
      if (s.kind === 'raft' && q.step > 0) {
        const crew = up.filter((p) => p.ride === s.i + 1);
        add('shake', String(s.i), { x: q.x, y: q.y - 30 }, 64, q.p, crew, { tap: true });
      }
      if (q.done || (s.kind !== 'hall' && s.kind !== 'mill')) continue;
      const near = up.filter((p) => !p.ride && dist(p.x, p.y, s.post.x, s.post.y) < 62);
      add(s.kind === 'hall' ? 'board' : 'crank', String(s.i), { x: s.post.x, y: s.post.y + 4 }, 38, 0, near, { endless: true });
    }
  }
  if (def && g.obstacles[cur].planks >= def.planks) gate(g, def, g.obstacles[cur], up, add);
  if (!def) finale(g, up, add);
  return out;
}

type Add = (kind: HoldKind, id: string, at: Pt, r: number, v: number, near: PlayerState[], more?: Partial<Hold>) => void;

function gate(g: GameView, d: ObstacleDef, o: ObstacleState, up: PlayerState[], add: Add): void {
  const l = g.lantern;
  const busy = (near: PlayerState[]) => near.filter((p) => p.acting).length;
  if (d.kind === 'guard' && o.fed) {
    const near = up.filter((p) => canPull(g, p, o));
    const rest = g.t < (o.rung[0] ?? 0);
    add('pin', `${d.i}.${Math.round(o.progress * 3)}`, { x: o.hx, y: o.hy - 44 }, 58, rest ? 0 : o.rung[1] ?? 0, near, { wait: rest ? 'rest' : '', rate: rest ? 0 : together(busy(near)) / pinSeconds(g), solo: rest ? 0 : 1 / pinSeconds(g), sweet: true });
  } else if (d.kind === 'bridge') {
    const near = up.filter((p) => atAny(p, d.stations, 58));
    const both = o.on.every(Boolean);
    const at = { x: (d.stations[0].x + d.stations[1].x) / 2, y: (d.stations[0].y + d.stations[1].y) / 2 - 46 };
    add('rope', String(d.i), at, 46, o.progress, near, { wait: both ? '' : 'friend', rate: both ? together(busy(near), 2) * ropeSpeed(g, d) : 0, sweet: true });
  } else if (d.kind === 'code') {
    const t = d.stations[0];
    add('tablet', String(d.i), { x: t.x, y: t.y + 4 }, 42, 0, up.filter((p) => dist(p.x, p.y, t.x, t.y) < 62), { endless: true });
  } else if (d.kind === 'mirrors') {
    const m = d.stations[0];
    const near = up.filter((p) => l.holder !== p.id && dist(p.x, p.y, m.x, m.y) < REACH + 10);
    const lit = inBeam(g, m.x, m.y, 26);
    const straight = Math.abs(angleDiff(o.ma, d.sealAngle)) < 0.17;
    const hands = ids(near.filter((p) => p.acting));
    if (hands.length && lit && l.holder >= 0) hands.push(l.holder);
    add('mirror', String(d.i), { x: m.x, y: m.y - 30 }, 52, o.progress, near, { hands, wait: !lit ? 'beam' : !straight ? 'aim' : '', rate: lit && straight && busy(near) ? together(busy(near)) / HOLD.mirror : 0, solo: 1 / HOLD.mirror });
  }
}
/** The Weaver knows ropes. */
export function ropeSpeed(g: GameView, d: ObstacleDef): number {
  const weaver = g.players.some((p) => awake(p) && p.acting && p.role === 'weaver' && atAny(p, d.stations, 58));
  return (weaver ? 2.2 : echoesFor(g.players.map((p) => p.role)).crankBoost) / HOLD.rope;
}

export const beaconReady = (g: GameView): boolean => (g.level.tutorial ? currentObstacle(g) >= g.obstacles.length : g.boss.mode === 'gone');
/** How many keepers a beacon wants: two, unless only one is left. */
export const beaconNeeds = (g: GameView): number => Math.min(2, g.players.filter((p) => p.connected).length);

function finale(g: GameView, up: PlayerState[], add: Add): void {
  const b = g.boss;
  const l = g.lantern;
  const busy = (near: PlayerState[]) => near.filter((p) => p.acting).length;
  if (beaconReady(g)) {
    const bc = g.level.beacon;
    const near = up.filter((p) => dist(p.x, p.y, bc.x, bc.y) < 135);
    const lamp = dist(l.x, l.y, bc.x, bc.y) < 150;
    const need = beaconNeeds(g);
    const wait: Wait = !lamp ? 'light' : busy(near) < need ? 'friend' : '';
    add('beacon', '', { x: bc.x, y: bc.y - 60 }, 70, g.beacon, near, { wait, rate: wait ? 0 : together(busy(near), need) / HOLD.beacon });
    return;
  }
  if (g.level.tutorial || b.mode === 'sleep' || b.mode === 'gone') return;
  if (g.level.boss === 'stag' && b.mode === 'dazed') {
    const near = up.filter((p) => l.holder !== p.id && dist(p.x, p.y, b.x, b.y) < 96);
    add('stag', String(b.round), { x: b.x, y: b.y - 10 }, 78, b.p, near, { rate: busy(near) / stagSeconds(g), solo: 1 / stagSeconds(g) });
  } else if (g.level.boss === 'eel' && b.mode === 'under') {
    const near = up.filter((p) => atAny(p, g.level.bossStations, 60));
    const both = b.on.every(Boolean);
    const [p, q] = g.level.bossStations;
    const at = near.length ? g.level.bossStations.find((s) => dist(s.x, s.y, near[0].x, near[0].y) < 60)! : p ?? q;
    add('bell', String(b.round), { x: at.x, y: at.y - 40 }, 40, b.p, near, { wait: both ? '' : 'friend', rate: both ? together(busy(near), 2) / HOLD.bell : 0, sweet: true });
  } else if (g.level.boss === 'moth') {
    const near = up.filter((p) => l.holder !== p.id && atAny(p, g.level.bossStations, REACH + 10));
    const lit = b.fed.some(Boolean);
    const hands = ids(near.filter((p) => p.acting));
    if (hands.length && lit && l.holder >= 0) hands.push(l.holder);
    add('wing', String(b.round), { x: b.x, y: b.y - 10 }, 78, b.p, near, { hands, wait: lit ? '' : 'beam', rate: 0 });
  }
}
export const stagSeconds = (g: GameView): number => (g.players.length >= 4 ? 10 : g.players.length === 3 ? 8 : 5);

/** What this keeper is doing, or would be doing if they held the button. */
export function holdFor(g: GameView, me: PlayerState): Hold | null {
  if (me.wisp) return null;
  const h = holdsOf(g).find((q) => q.near.includes(me.id));
  // Whoever is caught kicks. Their friends pull.
  return h && h.kind === 'free' && me.held ? { ...h, tap: true } : h ?? null;
}

/* ---------- asking for help ---------- */

/** What a keeper most likely needs, read from where they stand, so one key is enough. */
export function needOf(g: GameView, p: PlayerState): Need {
  const l = g.lantern;
  const holding = l.holder === p.id;
  const near = (q: Pt, r: number) => dist(q.x, q.y, p.x, p.y) < r;
  if (p.wisp) return 'revive';
  if (p.held) return 'loose';
  const tallow = g.shadows.find((s) => s.kind === 'tallow' && (s.mode === 'prowl' || s.mode === 'watched' || s.mode === 'chase'));
  if (tallow && near(tallow, 420)) return 'look';
  if (holding && l.fuel < 40 && p.flasks === 0) return 'fuel';
  const cur = currentObstacle(g);
  const d: ObstacleDef | undefined = g.level.obstacles[cur];
  const o = g.obstacles[cur];
  if (d?.kind === 'guard' && o.fed && dist(p.x, p.y, o.hx, o.hy) < 420) return holding ? 'behind' : 'turn';
  const dark = !holding && (l.mode === 'taken' || dist(p.x, p.y, l.x, l.y) > ambientRadius(g));
  if (dark && p.fade > 0.3) return 'light';
  const at = siteAt(g, p.x, p.y);
  if (at?.kind === 'wind' && !g.sites[at.i].on && dark) return 'light';
  const h = holdFor(g, p);
  if (h?.wait === 'light' || h?.wait === 'beam') return 'light';
  if (h?.wait === 'friend') return 'friend';
  if (dark && (p.fade > 0.15 || !p.lit)) return 'light';
  return 'friend';
}
/** Is it answered? Then the mark goes away by itself. */
function answered(g: GameState, p: PlayerState): boolean {
  switch (p.need) {
    case 'loose': return !p.held;
    case 'revive': return !p.wisp;
    case 'fuel': return g.lantern.fuel > 60;
    case 'light': return g.lantern.mode !== 'taken' && dist(p.x, p.y, g.lantern.x, g.lantern.y) < ambientRadius(g) * 0.8;
    default: return false;
  }
}
export function askHelp(g: GameState, player: number): void {
  const p = g.players.find((q) => q.id === player);
  if (!p || g.phase !== 'play' || (p.needT > 0 && p.needT > HOLD.need - 1)) return;
  p.need = needOf(g, p);
  p.needT = HOLD.need;
  g.events.push({ k: 'need', p: p.id, need: p.need, x: p.x, y: p.y });
}
export function stepNeeds(g: GameState): void {
  for (const p of g.players) if (p.needT > 0) p.needT = answered(g, p) ? 0 : Math.max(0, p.needT - DT);
}

