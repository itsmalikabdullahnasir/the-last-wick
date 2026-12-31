import {
  ABILITY_COOLDOWN, CAMP_RADIUS, CANDLE_RADIUS, PIECE_SPEED, SIGN_SECONDS, EASE, HOLD, WARD_SECONDS, WARD_WALL, BEAM_AMBIENT, BEAM_BURN, BEAM_HALF_ANGLE, BEAM_LENGTH, BTN, DT, EMBER_THROW_RANGE, FADE_SECONDS, FLASK_FUEL,
  FUEL_MAX, FUEL_SECONDS, HOLDER_IDLE_SECONDS, HOLDER_SPEED, LAMP_RADIUS, MOTH_FADE_SECONDS, PICKUP_RANGE, PLAYER_SPEED, REACH,
  RECOVER_SECONDS, REVEAL_RADIUS, REVEAL_SECONDS, REVIVE_SECONDS, SHIELD_SECONDS, THREAD_BREAK, THREAD_RANGE, THREAD_SECONDS, THROW_RANGE,
  THROW_CONE, THROW_NEAR, THROW_SPEED, TILE, WARD_RADIUS, FIRST_BURN, FIRST_CALM_SECONDS, FIRST_FADE, FREE_PRESS, TRAP_REACH, WARMTH_MAX, WARMTH_SECONDS, CHAIN_REACH, DASH_HOLDER, DASH_SECONDS, DASH_SPEED, FLASH_COOLDOWN, FLASH_COST, FLASH_RADIUS, PAINT_SECONDS, STRIKE_REACH, VOTE_SECONDS, WISP_COOLDOWN, WISP_HAUNT, WISP_SPEED, angleDiff, clamp, dist, echoesFor, flaskCapacity, lightRadius, rngNext, tideAt, tuningFor, gustAt,
  type Difficulty, type Region, type Role,
} from './constants';
import { BOONS, boonIndex } from './boons';
import { atAny, beaconNeeds, beaconReady, freeSpeed, inSweet, letGo, ropeSpeed, stagSeconds, stepNeeds, together } from './hold';
import { T, isArea, levelFor, tutorialLevel, type Level, type Pt } from './level';
import { slide, stepBody, tileAt, tileBlocked, type MoveEnv } from './movement';
import {
  beginEscape, boardRaft, darkTorch, escapeFront, fireLit, fireOnThread, fresh, handleNear, lampless, lanternGlow, lightCandle, lightTorch, pieceLocked, siteAt, stepCamp, stepCandles, stepEscape, stepGate, stepPlan, stepSites,
  stepSurprise, stepWards, takePiece, torchLit, tryAgain,
} from './places';
import { GOAL_BONUS, goalsMet } from './goals';
import { freshStats } from './state';
import type { BossState, Cmd, GameState, GameView, HunterState, LossReason, PlayerState, ShadowState } from './state';
import { safeHome, stepFrog, stepHunt, watches, wait } from './tallow';

export interface Seat { id: number; name: string; role: Role; skin: string; hat?: string; bot?: boolean }
export interface HunterSeat { id: number; name: string; bot?: boolean }

export function createGame(region: Region, seed: number, seats: Seat[], level?: Level, hunter?: HunterSeat | null, difficulty: Difficulty = 'nightmare'): GameState {
  const lv = level ?? levelFor(region, seed, seats.length, difficulty);
  const ease = EASE[difficulty];
  const players: PlayerState[] = seats.map((s, i) => ({
    id: s.id, name: s.name, role: s.role, skin: s.skin, hat: s.hat ?? 'none',
    x: lv.start.x + Math.cos((i / seats.length) * 6.28) * 60, y: lv.start.y + Math.sin((i / seats.length) * 6.28) * 60,
    vx: 0, vy: 0, aim: 0, fade: 0, wisp: false, hx: 0, hy: 0, revive: 0, shield: 0, dash: 0, thread: -1, threadT: 0, cd: 0,
    flasks: s.role === 'ember' ? 1 : 0, plank: false, grab: false, lit: true, held: 0, free: 0, actAt: -9, offAt: -9, acting: false, connected: true, bot: !!s.bot, idle: 0, seq: 0, lastBtn: 0,
    candle: 0, site: -1, ride: 0, slip: 0, sx: lv.start.x, sy: lv.start.y, need: 'friend', needT: 0, stats: freshStats(),
  }));
  return {
    region, seed, difficulty, level: lv, t: 0, tick: 0, phase: 'play', loss: '', players,
    lantern: { x: lv.start.x, y: lv.start.y, fuel: FUEL_MAX, holder: -1, mode: 'ground', beam: false, aim: 0, tx: 0, ty: 0, to: -1, fromX: 0, fromY: 0, by: -1, hit: [] },
    shadows: [],
    obstacles: lv.obstacles.map((o) => ({
      solved: false, progress: 0, planks: 0, on: o.stations.map(() => false), hx: o.heavy?.x ?? 0, hy: o.heavy?.y ?? 0, grabbers: 0, ma: o.sealAngle + 1.9, fed: false, rung: o.stations.map(() => -9),
    })),
    pickups: lv.pickups.map((p, i) => ({ i, kind: p.kind, x: p.x, y: p.y, taken: false, hidden: p.hidden, seen: 0 })),
    boss: { mode: 'sleep', x: lv.arena.x + 60, y: lv.arena.y, a: Math.PI, round: 0, p: 0, daze: 0, tm: 0, on: [false, false], ma: [0.4, -0.4], fed: [false, false] },
    traps: lv.traps.map((t) => ({ x: t.x, y: t.y, cool: 0, seen: 0 })), warmth: 0, flame: 'gold', boons: [], vote: null, flashCd: 0, bowls: lv.rooms.map((q) => q.flame), paint: [],
    plan: null, sites: lv.sites.map(fresh), doors: Array.from({ length: lv.doors }, () => false), torches: lv.torches.map(() => 0), camped: -1, tries: lv.camps.length ? ease.tries : 0, wards: [], fires: [], sign: 0,
    surprise: 'none', surpriseT: 0, surprised: false, areaAt: 0, escape: -1, luckUsed: false, frogDone: false, blinked: false,
    hunter: hunter ? { id: hunter.id, name: hunter.name, x: lv.start.x + 900, y: lv.start.y, vx: 0, vy: 0, aim: Math.PI, seq: 0, lastBtn: 0, connected: true, bot: !!hunter.bot, grabCd: 0, shadeCd: 4, blinkCd: 4, hide: 6, caught: 0, nerve: 0, loose: 0 } : null,
    warmT: 0, perfectAt: 0, hunts: 0, nextHunt: lv.tutorial ? 1e9 : 55 * lv.omen.hunt * ease.hunt + ((seed * 37) % 22),
    beacon: 0, memories: 0, rng: (seed * 7 + 13) | 0, nextShadow: lv.tutorial ? 1e9 : 22, nextId: 1, events: [], rev: 1,
  };
}
export const createTutorial = (seats: Seat[]) => createGame('forest', 7, seats, tutorialLevel(), null, 'normal');

const rand = (g: GameState): number => {
  const [v, s] = rngNext(g.rng);
  g.rng = s;
  return v;
};

export const hasBoon = (g: GameView, id: string): boolean => g.boons.includes(boonIndex(id));
export const beamLength = (g: GameView): number => BEAM_LENGTH * (hasBoon(g, 'beam') ? 1.35 : 1);
/** The room the lantern is in, if it is one of the smothering side rooms. */
export const smothered = (g: GameView): boolean => g.level.rooms.some((q) => dist(q.x, q.y, g.lantern.x, g.lantern.y) < q.r);

export function currentObstacle(g: GameView): number {
  const i = g.obstacles.findIndex((o) => !o.solved);
  return i < 0 ? g.obstacles.length : i;
}
export function moveEnv(g: GameView): MoveEnv {
  return { level: g.level, solved: g.obstacles.map((o) => o.solved), lx: g.lantern.x, ly: g.lantern.y, fuel: g.lantern.fuel, t: g.t, doors: g.doors, glow: (x, y) => lanternGlow(g, x, y), front: escapeFront(g) };
}
/** The first stretch of a run, where everyone is still finding their feet. */
export const opening = (g: GameView): boolean => !g.level.tutorial && g.obstacles.length > 0 && !g.obstacles[0].solved && !g.sites.some((s) => s.done);
/** Keepers who can still act: present and not a wisp. */
export const awake = (p: PlayerState) => p.connected && !p.wisp;

export function ambientRadius(g: GameView): number {
  return lightRadius(g.lantern.fuel) * g.level.omen.light * (1 + 0.03 * g.warmth) * (hasBoon(g, 'glow') ? 1.12 : 1) * (smothered(g) ? 0.62 : 1) * (g.surprise === 'blackout' ? 0.68 : g.surprise === 'thief' ? 0.75 : 1) * (g.lantern.beam ? BEAM_AMBIENT : 1);
}
export function inBeam(g: GameView, x: number, y: number, pad = 0): boolean {
  const l = g.lantern;
  if (!l.beam || l.mode !== 'held') return false;
  const d = dist(x, y, l.x, l.y);
  if (d > beamLength(g) + pad || d < 1) return false;
  return Math.abs(angleDiff(Math.atan2(y - l.y, x - l.x), l.aim)) < BEAM_HALF_ANGLE + pad / d;
}
/** Lamps left behind by solved obstacles. */
export function nearLamp(g: GameView, x: number, y: number): boolean {
  if (dist(x, y, g.level.start.x, g.level.start.y) < LAMP_RADIUS) return true;
  for (const c of g.level.camps) if (c.from <= g.camped && dist(x, y, c.x, c.y) < CAMP_RADIUS) return true;
  for (let i = 0; i < g.obstacles.length; i++) {
    if (g.obstacles[i].solved) {
      const f = g.level.obstacles[i].far;
      if (dist(x, y, f.x, f.y) < LAMP_RADIUS) return true;
    }
  }
  return false;
}
export function isLit(g: GameView, x: number, y: number): boolean {
  return dist(x, y, g.lantern.x, g.lantern.y) < ambientRadius(g) || inBeam(g, x, y, 14) || nearLamp(g, x, y) || torchLit(g, x, y) || fireLit(g, x, y) || g.paint.some((p) => dist(x, y, p.x, p.y) < p.r)
    || g.players.some((p) => p.candle > 0 && !p.wisp && dist(x, y, p.x, p.y) < CANDLE_RADIUS);
}

export function playerMode(g: GameView, p: PlayerState): 'walk' | 'hold' | 'wisp' {
  return p.wisp ? 'wisp' : g.lantern.holder === p.id ? 'hold' : 'walk';
}
export function playerSpeed(g: GameView, p: PlayerState): number {
  let s = PLAYER_SPEED;
  if (p.wisp) return s * WISP_SPEED;
  if (p.role === 'moth') s *= 1.18;
  if (hasBoon(g, 'soft')) s *= 1.07;
  if (g.lantern.holder === p.id) s *= (p.dash > 0 ? DASH_HOLDER : HOLDER_SPEED) * (g.lantern.beam ? 0.6 : 1);
  else if (p.dash > 0) s *= DASH_SPEED;
  if (p.plank) s *= g.level.sites.length ? PIECE_SPEED : 0.9;
  return s;
}

export function dropLantern(g: GameState): void {
  const l = g.lantern;
  if (l.mode !== 'held') return;
  const h = g.players.find((p) => p.id === l.holder);
  if (h?.ride) Object.assign(l, { x: h.sx, y: h.sy });
  g.events.push({ k: 'drop', p: l.holder, x: l.x, y: l.y });
  l.holder = -1;
  l.mode = 'ground';
  l.beam = false;
}

export type Inputs = (p: PlayerState | HunterState) => Cmd | null;

/** Advances the world by one fixed step. This is the only place where rules are applied. */
export function step(g: GameState, input: Inputs): void {
  if (g.phase !== 'play') return;
  g.tick++;
  g.t = g.tick * DT;
  const omen = g.level.omen;
  const roles = g.players.map((p) => p.role);
  const echo = echoesFor(roles);
  echo.flaskBonus += omen.flask;
  const tune = tuningFor(g.players.length);
  const ease = EASE[g.difficulty];
  const env = moveEnv(g);
  const l = g.lantern;
  /** While a campfire vote is open the night holds its breath. */
  const calm = g.vote !== null || g.plan !== null;
  g.flashCd = Math.max(0, g.flashCd - DT);

  // The light is decided first, so that everyone who walks by it this step sees the same thing.
  const bearer = g.players.find((p) => p.id === l.holder);
  const light = bearer?.connected ? input(bearer) : null;
  l.beam = !!light && !bearer!.held && (light.btn & BTN.BEAM) !== 0 && l.fuel > 0;
  if (light) l.aim = light.aim;
  for (const p of g.players) {
    const cmd = p.connected ? input(p) : null;
    p.cd = Math.max(0, p.cd - DT);
    p.shield = Math.max(0, p.shield - DT);
    p.dash = Math.max(0, p.dash - DT);
    p.acting = false;
    if (!cmd) {
      p.vx = p.vy = 0;
      p.idle += DT;
      if (l.holder === p.id && !p.connected) dropLantern(g);
      if (p.grab) p.grab = false;
      continue;
    }
    p.seq = cmd.seq;
    if (cmd.mx || cmd.my || cmd.btn !== p.lastBtn || Math.abs(angleDiff(cmd.aim, p.aim)) > 0.02) p.idle = 0;
    else p.idle += DT;
    p.aim = cmd.aim;
    const pressed = cmd.btn & ~p.lastBtn;
    if (p.lastBtn & ~cmd.btn & BTN.ACT) p.offAt = g.t;
    p.lastBtn = cmd.btn;
    if (pressed & BTN.ACT) {
      p.actAt = g.t;
      if (p.held) p.free += FREE_PRESS;
    }
    if (p.held) p.vx = p.vy = 0;
    else if (p.ride) Object.assign(p, { vx: cmd.mx, vy: cmd.my });
    else if (!p.grab) stepBody(env, p, cmd.mx, cmd.my, playerSpeed(g, p), playerMode(g, p), DT, p.shield > 0);
    if (p.wisp) {
      haunt(g, p, pressed);
      continue;
    }
    p.acting = (cmd.btn & BTN.ACT) !== 0;
    if (pressed & BTN.ACT && !calm && boardRaft(g, p)) continue;
    const handle = pressed & BTN.ACT && handleNear(g, p);
    if (l.holder === p.id) {
      l.x = p.x;
      l.y = p.y;
      l.aim = p.aim;
      l.beam = (cmd.btn & BTN.BEAM) !== 0 && l.fuel > 0;
      if (pressed & BTN.THROW) throwLantern(g, p);
      else if (pressed & BTN.DROP) dropLantern(g);
      else if (p.idle > HOLDER_IDLE_SECONDS && !p.bot) dropLantern(g);
      else if (pressed & BTN.ABILITY) flash(g, p);
      else if (pressed & BTN.ACT && dip(g, p)) continue;
      else if (pressed & BTN.ACT && !handle && p.flasks > 0 && l.fuel < FUEL_MAX - 6) feed(g, p, echo.flaskBonus);
    } else if (!p.held) {
      if (pressed & BTN.ACT && !handle) interact(g, p, echo.flaskBonus);
      if (pressed & BTN.THROW && !lightCandle(g, p) && !g.level.tutorial) g.events.push({ k: 'refuse', p: p.id, x: p.x, y: p.y });
      if (pressed & BTN.ABILITY) ability(g, p, echo.flaskBonus);
    }
  }
  moveHeavy(g, input, env);
  stepLantern(g, tune.burn * ease.burn * omen.burn * (1 - 0.03 * g.warmth) * (opening(g) ? FIRST_BURN : 1) * (hasBoon(g, 'thrift') ? 0.8 : 1) * (g.flame === 'red' ? 1.15 : g.flame === 'gold' ? 0.94 : 1) * (g.surprise === 'storm' ? 1.45 : 1) * (calm || g.escape >= 0 || l.mode === 'taken' ? 0 : 1));
  collect(g);
  dab(g);
  stepNeeds(g);
  g.sign = Math.max(0, g.sign - DT);
  if (!calm) stepCamp(g);
  if (calm) {
    if (g.hunter) wait(g, g.hunter, input);
    if (g.vote) {
      stepVote(g);
      if (!g.vote && g.plan) g.events.push({ k: 'plan' });
    } else stepPlan(g);
    for (const p of g.players) if (!p.wisp) p.fade = Math.max(0, p.fade - DT / RECOVER_SECONDS);
    return;
  }
  stepLight(g);
  stepCandles(g);
  if (g.escape >= 0) {
    stepEscape(g);
    if (g.phase === 'play' && g.players.every((p) => p.wisp || !p.connected) && g.players.some((p) => p.connected)) tryAgain(g);
    return;
  }
  if (g.level.sites.length) stepSites(g);
  stepObstacles(g);
  stepShadows(g, Math.max(1, Math.round(tune.shadowCap * ease.cap)), tune.spawnEvery * ease.every * omen.spawn, echo.fearBonus);
  stepHunt(g, input);
  stepWards(g);
  if (g.level.sites.length) stepSurprise(g);
  stepTraps(g);
  stepHeld(g);
  if (g.warmth > 0 && (g.warmT -= DT) <= 0) {
    g.warmth--;
    g.warmT = 8;
  }
  if (!g.level.tutorial) stepBoss(g);
  stepBeacon(g);
  for (const k of g.pickups) {
    if (k.seen > 0) {
      k.seen = Math.max(0, k.seen - DT);
      if (k.seen === 0) g.rev++;
    }
    if (k.hidden && !k.taken && (echo.glimmer || g.flame === 'blue') && k.seen === 0 && dist(k.x, k.y, l.x, l.y) < ambientRadius(g) * 0.95) {
      k.seen = 2;
      g.rev++;
    }
  }

  if (g.flame === 'blue') for (const t of g.traps) if (t.seen <= 0.1 && dist(t.x, t.y, l.x, l.y) < ambientRadius(g) * 1.6) {
    if (t.seen === 0) g.rev++;
    t.seen = 1.5;
  }

  if (l.fuel <= 0) lose(g, 'dark');
  else if (g.players.every((p) => p.wisp || !p.connected) && g.players.some((p) => p.connected)) lose(g, 'faded');
}

/** The last campfire remembers them, as long as it has a light left to give. */
function lose(g: GameState, why: LossReason): void {
  if (g.phase === 'play' && !tryAgain(g)) finish(g, why);
}
export function finish(g: GameState, why: LossReason): void {
  if (g.phase !== 'play') return;
  g.phase = why ? 'lost' : 'won';
  g.loss = why;
  g.events.push({ k: why ? 'lost' : 'won', why });
}

/* ---------- campfires ---------- */

export function openVote(g: GameState): void {
  const pool = BOONS.map((_, i) => i).filter((i) => !g.boons.includes(i));
  if (pool.length < 3) return;
  const opts: number[] = [];
  while (opts.length < 3) opts.push(pool.splice(Math.floor(rand(g) * pool.length), 1)[0]);
  g.vote = { opts, t: VOTE_SECONDS, picks: {} };
  g.shadows = g.shadows.filter((s) => s.plan === 'human');
  g.events.push({ k: 'campfire' });
}
export function castVote(g: GameState, player: number, option: number): void {
  if (g.vote && option >= 0 && option < 3 && g.players.some((p) => p.id === player)) g.vote.picks[player] = option;
}
function stepVote(g: GameState): void {
  const v = g.vote!;
  v.t -= DT;
  // Echoes choose after a polite pause.
  if (v.t < VOTE_SECONDS - 2) for (const p of g.players) if (p.bot && v.picks[p.id] === undefined) v.picks[p.id] = (p.id * 7 + g.seed + g.boons.length) % 3;
  const voters = g.players.filter((p) => p.connected);
  if (v.t > 0 && voters.some((p) => v.picks[p.id] === undefined)) return;
  const count = [0, 1, 2].map((i) => Object.values(v.picks).filter((x) => x === i).length);
  const best = Math.max(...count);
  const tied = [0, 1, 2].filter((i) => count[i] === best);
  g.vote = null;
  takeBoon(g, v.opts[tied[Math.floor(rand(g) * tied.length)]], 'vote');
}
function takeBoon(g: GameState, i: number, from: 'vote' | 'relic'): void {
  g.boons.push(i);
  g.rev++;
  if (BOONS[i].id === 'pockets') for (const p of g.players) p.flasks++;
  g.events.push({ k: 'boon', n: i, from });
}

/* ---------- tricks of the light ---------- */

/** The lantern leaves wet paint behind, and wet paint keeps people safe for a moment. */
function dab(g: GameState): void {
  const life = PAINT_SECONDS * (g.flame === 'green' ? 1.7 : 1);
  g.paint = g.paint.filter((p) => g.t - p.t < life);
  const last = g.paint.at(-1);
  const l = g.lantern;
  if (!last || dist(last.x, last.y, l.x, l.y) > 44 || g.t - last.t > 0.8) g.paint.push({ x: l.x, y: l.y, r: ambientRadius(g) * 0.72, t: g.t });
  if (g.paint.length > 26) g.paint.shift();
}

export const flashCost = (g: GameView): number => FLASH_COST * (hasBoon(g, 'spark') ? 0.5 : 1);
/** One great burst of light. It stuns everything near and frees whoever is held. */
function flash(g: GameState, p: PlayerState): void {
  const l = g.lantern;
  const cost = flashCost(g);
  if (g.flashCd > 0 || l.fuel < cost + 4) {
    g.events.push({ k: 'refuse', p: p.id, x: p.x, y: p.y });
    return;
  }
  if (!g.level.tutorial) l.fuel -= cost;
  g.flashCd = FLASH_COOLDOWN;
  for (const s of g.shadows) {
    if (s.kind === 'frog' || dist(s.x, s.y, l.x, l.y) > FLASH_RADIUS) continue;
    if (s.mode !== 'drag') {
      s.mode = 'stun';
      s.tm = s.plan === 'chase' ? 2 : 2.8;
    }
    s.hp -= s.kind === 'tallow' ? 0.15 : 0.7;
  }
  for (const q of g.players) if (q.held && dist(q.x, q.y, l.x, l.y) < FLASH_RADIUS) q.free = 1;
  // The Warden's circle catches the flash and keeps it: a dome of light.
  const w = g.wards.find((o) => !o.bright && dist(o.x, o.y, l.x, l.y) < 240);
  if (w) {
    Object.assign(w, { bright: true, t: 9, r: 185 });
    p.stats.combos++;
    for (const q of g.players) if (q.role === 'warden' && q !== p) q.stats.combos++;
    g.events.push({ k: 'combo', n: 1, p: p.id, x: w.x, y: w.y });
  }
  g.events.push({ k: 'flash', x: l.x, y: l.y });
}

/** Swaps the lantern's flame with the one in a bowl. */
function dip(g: GameState, p: PlayerState): boolean {
  const i = g.level.rooms.findIndex((q) => q.kind === 'bowl' && dist(q.x, q.y, p.x, p.y) < REACH + 6);
  if (i < 0) return false;
  [g.flame, g.bowls[i]] = [g.bowls[i], g.flame];
  g.rev++;
  g.events.push({ k: 'flame', p: p.id, x: p.x, y: p.y });
  return true;
}

/** A lantern in flight goes straight through whatever is in the way, and it burns. */
function burnThrough(g: GameState): void {
  const l = g.lantern;
  const comet = hasBoon(g, 'comet');
  const reach = STRIKE_REACH * (comet ? 1.7 : 1);
  for (const s of g.shadows) {
    if (s.kind === 'frog' || l.hit.includes(s.id) || dist(s.x, s.y, l.x, l.y) > reach) continue;
    l.hit.push(s.id);
    s.hp -= s.kind === 'tallow' ? 0.25 : 1;
    if (s.mode !== 'drag') {
      s.mode = 'stun';
      s.tm = (s.kind === 'tallow' ? 1.8 : 2.5) * (comet ? 1.6 : 1);
    } else for (const p of g.players) if (p.held === s.id) p.free = 1;
    g.events.push({ k: 'strike', x: s.x, y: s.y });
  }
  const b = g.boss;
  if (g.level.boss === 'tallow' && b.mode === 'roam' && !l.hit.includes(-1) && dist(b.x, b.y, l.x, l.y) < 92) {
    // He reaches for the light as it goes by, and remembers.
    l.hit.push(-1);
    b.p = Math.min(1, b.p + 0.34);
    b.daze = 1.7;
    g.events.push({ k: 'bossdaze', x: b.x, y: b.y });
    if (b.p >= 1) wound(g, b);
  }
}

/** Wisps are not helpless: they can get in a monster's way, and they can see what is hidden. */
function haunt(g: GameState, p: PlayerState, pressed: number): void {
  if (p.cd > 0) return;
  if (pressed & BTN.ACT) {
    const s = g.shadows.filter((q) => q.kind !== 'frog' && dist(q.x, q.y, p.x, p.y) < WISP_HAUNT).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
    if (!s) return;
    if (s.mode !== 'drag') {
      s.mode = 'stun';
      s.tm = s.kind === 'tallow' ? 1.6 : 2.4;
    } else for (const q of g.players) if (q.held === s.id) q.free += 0.45;
    p.cd = WISP_COOLDOWN;
    g.events.push({ k: 'haunt', p: p.id, x: s.x, y: s.y });
  } else if (pressed & BTN.ABILITY) {
    for (const k of g.pickups) if (!k.taken && dist(k.x, k.y, p.x, p.y) < 440) k.seen = 7;
    for (const t of g.traps) if (dist(t.x, t.y, p.x, p.y) < 440) t.seen = 7;
    g.rev++;
    p.cd = WISP_COOLDOWN;
    g.events.push({ k: 'chime', p: p.id, x: p.x, y: p.y });
  }
}

/* ---------- lantern ---------- */

export function throwTarget(g: GameView, p: PlayerState, aim: number): PlayerState | null {
  let best: PlayerState | null = null;
  let score = Infinity;
  for (const q of g.players) {
    if (q.id === p.id || !awake(q) || q.grab || lampless(g, q.x, q.y)) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    const off = Math.abs(angleDiff(Math.atan2(q.y - p.y, q.x - p.x), aim));
    if (d < THROW_RANGE && (off < THROW_CONE || d < THROW_NEAR)) {
      const s = d * 0.4 + off * 260;
      if (s < score) {
        score = s;
        best = q;
      }
    }
  }
  return best;
}

function throwLantern(g: GameState, p: PlayerState): void {
  const l = g.lantern;
  const target = throwTarget(g, p, p.aim);
  if (target) p.stats.throws++;
  l.mode = 'air';
  l.holder = -1;
  l.beam = false;
  l.by = p.id;
  l.hit = [];
  l.fromX = p.x;
  l.fromY = p.y;
  l.to = target ? target.id : -1;
  l.tx = target ? target.x : p.x + Math.cos(p.aim) * 280;
  l.ty = target ? target.y : p.y + Math.sin(p.aim) * 280;
  g.events.push({ k: 'throw', p: p.id, x: p.x, y: p.y });
}

function giveLantern(g: GameState, p: PlayerState): void {
  const l = g.lantern;
  l.mode = 'held';
  l.holder = p.id;
  l.to = -1;
  l.x = p.x;
  l.y = p.y;
  p.idle = 0;
  p.grab = false;
  if (p.plank) dropPlank(g, p);
}

function stepLantern(g: GameState, burn: number): void {
  const l = g.lantern;
  if (l.mode === 'air') {
    burnThrough(g);
    const to = l.to >= 0 ? g.players.find((q) => q.id === l.to) : undefined;
    if (to && awake(to)) {
      l.tx = to.x;
      l.ty = to.y;
    }
    const d = dist(l.x, l.y, l.tx, l.ty);
    const s = THROW_SPEED * DT;
    if (d <= s) {
      l.x = l.tx;
      l.y = l.ty;
      const catcher = to && awake(to) ? to : g.players.find((q) => awake(q) && !q.grab && !lampless(g, q.x, q.y) && dist(q.x, q.y, l.x, l.y) < 46);
      if (catcher) {
        giveLantern(g, catcher);
        if (catcher.id !== l.by) {
          catcher.stats.catches++;
          catcher.dash = DASH_SECONDS + (hasBoon(g, 'spring') ? 1.8 : 0);
          g.warmth = Math.min(WARMTH_MAX, g.warmth + 1);
          g.warmT = WARMTH_SECONDS;
          // Reaching for it at the right moment steadies the flame.
          if (g.t - catcher.actAt < 0.32 && g.t >= g.perfectAt) {
            g.perfectAt = g.t + 8;
            l.fuel = Math.min(FUEL_MAX, l.fuel + 2);
            g.events.push({ k: 'perfect', p: catcher.id, x: l.x, y: l.y });
          }
        }
        g.events.push({ k: 'catch', p: catcher.id, x: l.x, y: l.y });
      } else {
        l.mode = 'ground';
        const env = moveEnv(g);
        const cur = g.level.obstacles[currentObstacle(g)];
        const blocked = tileBlocked(env, Math.floor(l.x / TILE), Math.floor(l.y / TILE), 'hold');
        if (blocked || (cur && l.x > cur.limitX) || lampless(g, l.x, l.y)) {
          // An uncaught lantern never strands the team: it drifts back, a little dimmer.
          l.x = l.fromX;
          l.y = l.fromY;
          l.fuel = Math.max(1, l.fuel - 4);
          g.events.push({ k: 'drift', x: l.x, y: l.y });
        }
      }
    } else {
      l.x += ((l.tx - l.x) / d) * s;
      l.y += ((l.ty - l.y) / d) * s;
    }
  }
  if (g.level.tutorial) {
    l.fuel = Math.max(22, l.fuel - (FUEL_MAX / FUEL_SECONDS) * DT * 0.8);
    return;
  }
  let rate = (FUEL_MAX / FUEL_SECONDS) * burn;
  if (l.beam) rate *= BEAM_BURN;
  if (l.mode === 'ground') rate *= 0.75;
  if (g.region === 'library' && l.mode === 'ground' && tileAt(g.level, l.x, l.y) === T.SHALLOW) rate *= 1 + 1.2 * tideAt(g.region, g.t);
  if (g.region === 'mountain') {
    const holder = g.players.find((p) => p.id === l.holder);
    if (!(holder && holder.shield > 0)) rate *= 1 + 0.5 * gustAt(g.region, g.level.seed, g.t).s;
  }
  l.fuel = Math.max(0, l.fuel - rate * DT);
}

function feed(g: GameState, p: PlayerState, bonus: number): void {
  p.flasks--;
  p.stats.fuel++;
  g.lantern.fuel = Math.min(FUEL_MAX, g.lantern.fuel + FLASK_FUEL + bonus);
  g.events.push({ k: 'feed', p: p.id, x: g.lantern.x, y: g.lantern.y });
}

/* ---------- keepers ---------- */

function interact(g: GameState, p: PlayerState, bonus: number): void {
  const l = g.lantern;
  if (p.grab) {
    p.grab = false;
    return;
  }
  const dl = dist(p.x, p.y, l.x, l.y);
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  const dh = def?.kind === 'heavy' ? dist(p.x, p.y, g.obstacles[cur].hx, g.obstacles[cur].hy) - 24 : Infinity;
  // The stones cannot carry both a keeper and the lantern, so it is never lifted from there.
  if (def?.kind === 'relay' && !g.obstacles[cur].solved && tileAt(g.level, p.x, p.y) === T.STONES) {
    if (l.mode === 'ground' && dl < REACH) g.events.push({ k: 'refuse', p: p.id, x: p.x, y: p.y });
    return;
  }
  // Whatever is closest to hand comes first.
  if (l.mode === 'ground' && dl < REACH && dl < dh) {
    // With flasks in hand and a hungry lantern on the ground, feeding comes first.
    if (p.flasks > 0 && l.fuel < 60) return feed(g, p, bonus);
    giveLantern(g, p);
    g.events.push({ k: 'pickup', p: p.id, x: l.x, y: l.y });
    return;
  }
  if (dh < REACH - 10) {
    p.grab = true;
    p.vx = p.vy = 0;
    if (p.plank) dropPlank(g, p);
    g.events.push({ k: 'grab', p: p.id, x: p.x, y: p.y });
    return;
  }
  if (p.flasks > 0 && dl < REACH + 10 && l.mode !== 'air') {
    if (l.fuel < FUEL_MAX - 6) feed(g, p, bonus);
    else g.events.push({ k: 'refuse', p: p.id, x: p.x, y: p.y });
  }
}

function dropPlank(g: GameState, p: PlayerState): void {
  const k = g.pickups.find((q) => q.kind === 'plank' && q.taken && q.seen === -1 - p.id);
  p.plank = false;
  if (k) {
    // Inside a place it might lie where nobody can get back to, such as over the water: it turns up at the door.
    const s = siteAt(g, p.x, p.y);
    const [x, y] = s ? [s.door.x, s.door.y] : footing(g, p);
    k.taken = false;
    k.seen = 0;
    k.x = x;
    k.y = y;
  }
  g.rev++;
}

/** Solid ground for whatever a keeper lets go of. */
function footing(g: GameState, p: PlayerState): [number, number] {
  const t = tileAt(g.level, p.x, p.y);
  if (lampless(g, p.x, p.y)) {
    // Where the lantern cannot follow, whatever is lost turns up at the door.
    const s = siteAt(g, p.x, p.y);
    if (s) return [s.door.x, s.door.y];
  }
  return p.ride || t >= T.DOOR ? [p.sx, p.sy] : [p.x, p.y];
}

/** The Weaver hauls on the thread and the friend at the other end comes flying back. */
function yank(g: GameState, p: PlayerState, mate: PlayerState): void {
  const a = Math.atan2(p.y - mate.y, p.x - mate.x);
  const env = moveEnv(g);
  let best: [number, number] = [mate.x, mate.y];
  for (let d = 12; d < Math.min(300, dist(p.x, p.y, mate.x, mate.y) - 30); d += 12) {
    const x = mate.x + Math.cos(a) * d;
    const y = mate.y + Math.sin(a) * d;
    const t = tileAt(g.level, x, y);
    const over = t === T.CHASM || t === T.DEEP || t === T.STEP || t === T.STONES;
    const shut = tileBlocked(env, Math.floor(x / TILE), Math.floor(y / TILE), 'walk');
    if (shut && !over) break;
    if (!shut) best = [x, y];
  }
  if (mate.held) mate.free = 1;
  Object.assign(mate, { x: best[0], y: best[1], ride: 0, slip: 0, shield: Math.max(mate.shield, 1.2), vx: Math.cos(a) * 160, vy: Math.sin(a) * 160 });
  p.thread = -1;
  p.threadT = 0;
  p.cd = ABILITY_COOLDOWN.weaver;
  g.events.push({ k: 'yank', p: p.id, x: mate.x, y: mate.y, n: mate.id });
}

function ability(g: GameState, p: PlayerState, bonus: number): void {
  if (p.role === 'weaver' && p.thread >= 0 && p.threadT < THREAD_SECONDS - 0.4) {
    const mate = g.players.find((q) => q.id === p.thread);
    if (mate && awake(mate)) return yank(g, p, mate);
  }
  if (p.cd > 0) return;
  const l = g.lantern;
  if (p.role === 'ember') {
    const torch = darkTorch(g, p);
    if (torch >= 0 && g.surprise !== 'blackout') {
      lightTorch(g, torch, p);
      p.cd = ABILITY_COOLDOWN.ember;
      return;
    }
    if (fireOnThread(g, p)) {
      p.cd = 9;
      return;
    }
    if (p.flasks > 0 && l.mode !== 'air' && dist(p.x, p.y, l.x, l.y) < EMBER_THROW_RANGE && l.fuel < FUEL_MAX - 6) feed(g, p, bonus);
    else {
      g.events.push({ k: 'refuse', p: p.id, x: p.x, y: p.y });
      return;
    }
  } else if (p.role === 'weaver') {
    const mate = nearestMate(g, p, THREAD_RANGE);
    if (!mate) {
      g.events.push({ k: 'refuse', p: p.id, x: p.x, y: p.y });
      return;
    }
    p.thread = mate.id;
    p.threadT = THREAD_SECONDS;
    p.cd = 0;
    g.events.push({ k: 'ability', p: p.id, x: p.x, y: p.y });
    return;
  } else if (p.role === 'warden') {
    for (const s of g.shadows) {
      if (dist(s.x, s.y, p.x, p.y) < WARD_RADIUS) {
        if (s.kind === 'frog') continue;
        if (s.mode === 'drag') {
          for (const q of g.players) if (q.held === s.id) q.free = 1;
          continue;
        }
        s.mode = 'stun';
        s.tm = 2.2;
        s.hp -= s.kind === 'tallow' ? 0.12 : 0.45;
        if (s.plan === 'human') continue;
        const a = Math.atan2(s.y - p.y, s.x - p.x);
        s.x += Math.cos(a) * 150;
        s.y += Math.sin(a) * 150;
      }
    }
    p.shield = SHIELD_SECONDS * 0.6;
    g.wards.push({ x: p.x, y: p.y, r: WARD_WALL, t: WARD_SECONDS, bright: false });
    const mate = nearestMate(g, p, WARD_RADIUS);
    if (mate) mate.shield = SHIELD_SECONDS;
  } else {
    for (const k of g.pickups) {
      if (!k.taken && dist(k.x, k.y, p.x, p.y) < REVEAL_RADIUS) k.seen = REVEAL_SECONDS;
    }
    for (const t of g.traps) if (dist(t.x, t.y, p.x, p.y) < REVEAL_RADIUS) t.seen = REVEAL_SECONDS;
    g.rev++;
    g.sign = SIGN_SECONDS;
    g.events.push({ k: 'sign', p: p.id, x: p.x, y: p.y });
    // Dust on a thread: both ends are suddenly light on their feet.
    for (const a of g.players) {
      const b = a.thread >= 0 ? g.players.find((q) => q.id === a.thread) : undefined;
      if (!b || (p !== a && p !== b && dist(p.x, p.y, a.x, a.y) > 200)) continue;
      for (const q of new Set([p, a, b])) {
        q.dash = 4;
        q.stats.combos++;
      }
      g.events.push({ k: 'combo', n: 2, p: p.id, x: p.x, y: p.y });
    }
  }
  p.cd = ABILITY_COOLDOWN[p.role];
  g.events.push({ k: 'ability', p: p.id, x: p.x, y: p.y });
}

function nearestMate(g: GameView, p: PlayerState, range: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bd = range;
  for (const q of g.players) {
    if (q.id === p.id || !awake(q)) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

function collect(g: GameState): void {
  const cur = currentObstacle(g);
  for (const p of g.players) {
    if (!awake(p) || g.lantern.holder === p.id || p.grab || p.held) continue;
    for (const k of g.pickups) {
      if (k.taken || Math.abs(k.x - p.x) > PICKUP_RANGE || Math.abs(k.y - p.y) > PICKUP_RANGE) continue;
      if (k.kind === 'flask') {
        if (p.flasks >= flaskCapacity(p.role, g.players.length) + (hasBoon(g, 'pockets') ? 1 : 0)) continue;
        p.flasks++;
        g.events.push({ k: 'flask', p: p.id, x: k.x, y: k.y });
      } else if (k.kind === 'plank') {
        const site = g.level.pickups[k.i].note;
        if (p.plank || (site >= 0 && pieceLocked(g, site))) continue;
        p.plank = true;
        k.seen = -1 - p.id;
        if (site >= 0) {
          k.taken = true;
          takePiece(g, site, p);
          continue;
        }
        g.events.push({ k: 'plank', p: p.id, x: k.x, y: k.y });
      } else if (k.kind === 'relic') {
        const pool = BOONS.map((_, i) => i).filter((i) => !g.boons.includes(i));
        if (pool.length) takeBoon(g, pool[Math.floor(rand(g) * pool.length)], 'relic');
      } else {
        g.memories++;
        p.stats.memories++;
        g.events.push({ k: 'memory', p: p.id, x: k.x, y: k.y, n: g.level.pickups[k.i].note });
      }
      k.taken = true;
      g.rev++;
    }
    const def = g.level.obstacles[cur];
    if (p.plank && def && dist(p.x, p.y, def.near.x, def.near.y) < 130 && g.obstacles[cur].planks < def.planks) {
      p.plank = false;
      const k = g.pickups.find((q) => q.kind === 'plank' && q.seen === -1 - p.id);
      if (k) k.seen = -100;
      g.obstacles[cur].planks++;
      g.rev++;
      g.events.push({ k: 'plank', p: p.id, x: def.near.x, y: def.near.y, n: g.obstacles[cur].planks });
    }
  }
}

function stepLight(g: GameState): void {
  const base = g.players.map((p) => isLit(g, p.x, p.y));
  g.players.forEach((p, i) => {
    p.lit = base[i] || p.shield > 0;
  });
  for (const p of g.players) {
    if (p.thread < 0) continue;
    const q = g.players.find((o) => o.id === p.thread);
    p.threadT -= DT;
    if (!q || !awake(q) || p.wisp || p.threadT <= 0 || dist(p.x, p.y, q.x, q.y) > THREAD_BREAK) {
      p.thread = -1;
      p.threadT = 0;
      p.cd = Math.max(p.cd, 3);
      continue;
    }
    if (p.lit || q.lit) p.lit = q.lit = true;
  }
  for (const p of g.players) {
    if (!p.connected) continue;
    if (p.wisp) {
      if (dist(p.hx, p.hy, g.lantern.x, g.lantern.y) < ambientRadius(g) || inBeam(g, p.hx, p.hy, 10)) {
        p.revive += (DT / REVIVE_SECONDS) * (g.flame === 'green' ? 2 : 1) * (hasBoon(g, 'strong') ? 2 : 1);
        if (p.revive >= 1) {
          p.wisp = false;
          p.revive = 0;
          p.fade = 0.35;
          p.x = p.hx;
          p.y = p.hy;
          p.vx = p.vy = 0;
          p.shield = 1.5;
          p.sx = p.x;
          p.sy = p.y;
          const h = g.players.find((q) => q.id === g.lantern.holder);
          if (h) h.stats.revives++;
          g.events.push({ k: 'revive', p: p.id, x: p.x, y: p.y });
        }
      } else p.revive = Math.max(0, p.revive - DT / 6);
      continue;
    }
    if (p.lit) p.fade = Math.max(0, p.fade - (DT / RECOVER_SECONDS) * (g.flame === 'green' ? 2 : 1));
    else p.fade += DT / ((p.role === 'moth' ? MOTH_FADE_SECONDS : FADE_SECONDS) * (opening(g) ? FIRST_FADE : 1) * EASE[g.difficulty].fade);
    if (p.fade >= 1) {
      if (g.level.tutorial) {
        p.fade = 0.97;
        continue;
      }
      fall(g, p);
    }
  }
}

/** A keeper loses the last of their colour and becomes a wisp. */
export function fall(g: GameState, p: PlayerState): void {
  p.fade = 1;
  p.wisp = true;
  [p.hx, p.hy] = footing(g, p);
  p.ride = 0;
  p.candle = 0;
  p.revive = 0;
  p.grab = false;
  p.held = 0;
  p.free = 0;
  p.thread = -1;
  if (g.lantern.holder === p.id) dropLantern(g);
  if (p.plank) dropPlank(g, p);
  g.events.push({ k: 'wisp', p: p.id, x: p.x, y: p.y });
}

/* ---------- obstacles ---------- */

function solve(g: GameState, i: number): void {
  const o = g.obstacles[i];
  o.solved = true;
  o.progress = 1;
  g.rev++;
  for (const p of g.players) p.grab = false;
  const d = g.level.obstacles[i];
  g.events.push({ k: 'solved', o: i, x: d.x, y: d.y });
  if (d.kind === 'chase') {
    // The gate slams between him and them.
    g.shadows = g.shadows.filter((s) => s.kind !== 'tallow');
    if (g.hunter) g.hunter.hide = 14;
    g.nextHunt = g.t + 75;
    // Whoever fell on the way finds the others at the lamp.
    for (const p of g.players) if (p.wisp && p.connected) {
      Object.assign(p, { wisp: false, revive: 0, fade: 0.35, shield: 2, vx: 0, vy: 0, x: d.near.x - 2 * TILE + p.id * 14, y: d.near.y + 16 });
      g.events.push({ k: 'revive', p: p.id, x: p.x, y: p.y });
    }
    g.events.push({ k: 'escaped', x: d.x, y: d.y });
  }
  // Every other gate has a campfire behind it.
  const done = g.obstacles.filter((q) => q.solved).length;
  if (!g.level.tutorial && !g.level.camps.length && done % 2 === 0 && done < g.obstacles.length) openVote(g);
}

/** The heavy object only budges when two keepers lift together. */
function moveHeavy(g: GameState, input: Inputs, env: MoveEnv): void {
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  if (def?.kind !== 'heavy') return;
  const o = g.obstacles[cur];
  const gr = g.players.filter((p) => p.grab && awake(p));
  if (o.grabbers !== gr.length) g.rev++;
  o.grabbers = gr.length;
  if (!gr.length) return;
  if (gr.length >= 2) {
    let mx = 0;
    let my = 0;
    for (const p of gr) {
      const c = input(p);
      if (c) {
        mx += clamp(c.mx, -1, 1);
        my += clamp(c.my, -1, 1);
      }
    }
    mx /= gr.length;
    my /= gr.length;
    const sp = 62 + 12 * (gr.length - 2);
    slide(env, { get x() { return o.hx; }, set x(v) { o.hx = v; }, get y() { return o.hy; }, set y(v) { o.hy = v; } }, mx * sp * DT, my * sp * DT, 30, 'heavy');
    if (mx || my) g.rev++;
  }
  gr.forEach((p, i) => {
    const a = Math.PI / 2 + (i / gr.length) * Math.PI * 2;
    const nx = o.hx + Math.cos(a) * 44;
    const ny = o.hy + Math.sin(a) * 44;
    p.x += (nx - p.x) * 0.4;
    p.y += (ny - p.y) * 0.4;
  });
}

/** Counts stations filled by *different* keepers. */
function fill(g: GameView, st: Pt[], range: number, act: boolean): boolean[] {
  const used = new Set<number>();
  return st.map((s) => {
    for (const p of g.players) {
      if (!used.has(p.id) && awake(p) && dist(p.x, p.y, s.x, s.y) < range && (!act || p.acting)) {
        used.add(p.id);
        return true;
      }
    }
    return false;
  });
}

export function turnToward(a: number, target: number, max: number): number {
  return a + clamp(angleDiff(target, a), -max, max);
}

function stepObstacles(g: GameState): void {
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  if (!def || (isArea(def.kind) && g.obstacles[cur].planks < def.planks)) return;
  const o = g.obstacles[cur];
  const before = o.progress;
  const on = o.on.join();
  if (o.planks < def.planks) {
    // Missing planks or rune shards: the mechanism sleeps.
    o.on = fill(g, def.stations, 58, false);
    if (on !== o.on.join()) g.rev++;
    return;
  }
  if (isArea(def.kind)) stepGate(g, def, o);
  switch (def.kind) {
    case 'plates': {
      o.on = fill(g, def.stations, 46, false);
      o.progress = clamp(o.progress + (o.on.every(Boolean) ? DT / (g.players.length === 2 ? 3 : 5) : -DT / 8), 0, 1);
      break;
    }
    case 'bridge': {
      o.on = fill(g, def.stations, 58, true);
      const hauling = g.players.filter((p) => awake(p) && p.acting && atAny(p, def.stations, 58)).length;
      const eased = inSweet(o.progress) ? g.players.find((p) => awake(p) && letGo(g, p) && atAny(p, def.stations, 58)) : undefined;
      o.progress = clamp(o.progress + (o.on.every(Boolean) ? DT * ropeSpeed(g, def) * together(hauling, 2) : -DT / 16), 0, 1);
      if (eased) {
        // Set down gently: nothing in the dark hears it.
        o.progress = 1;
        g.nextShadow = Math.max(g.nextShadow, g.t) + 16;
        g.events.push({ k: 'sweet', what: 'rope', p: eased.id, x: eased.x, y: eased.y });
      }
      break;
    }
    case 'relay': {
      const l = g.lantern;
      // Any catch past the middle counts: the light itself anchors the crossing.
      if (l.mode === 'held' && l.x > def.limitX + 2.5 * TILE) o.progress = 1;
      break;
    }
    case 'heavy': {
      const s = def.stations[0];
      if (dist(o.hx, o.hy, s.x, s.y) < 44) o.progress = 1;
      break;
    }
    case 'mirrors': {
      const m = def.stations[0];
      const hands = g.players.filter((q) => awake(q) && q.acting && g.lantern.holder !== q.id && dist(q.x, q.y, m.x, m.y) < REACH + 10);
      const p = hands[0];
      o.on = [!!p];
      if (p) o.ma = turnToward(o.ma, p.aim, 1.9 * DT);
      o.fed = !!p && inBeam(g, m.x, m.y, 26);
      const aligned = Math.abs(angleDiff(o.ma, def.sealAngle)) < 0.17;
      o.progress = clamp(o.progress + (o.fed && aligned ? (DT / HOLD.mirror) * together(hands.length) : -DT / 12), 0, 1);
      if (p) g.rev++;
      break;
    }
    case 'code': {
      // The stones only answer while somebody else is reading the tablet aloud.
      const reader = g.players.find((q) => awake(q) && q.acting && dist(q.x, q.y, def.stations[0].x, def.stations[0].y) < 62);
      const was = o.fed;
      o.fed = !!reader;
      if (was !== o.fed) g.rev++;
      o.on = o.on.map((v, i) => (i === 0 ? !!reader : v));
      if (!reader) break;
      const step = Math.round(o.progress * def.code.length);
      for (const p of g.players) {
        if (p === reader || !awake(p) || p.actAt !== g.t) continue;
        const i = def.stations.findIndex((s, k) => k > 0 && dist(p.x, p.y, s.x, s.y) < 46);
        if (i < 0) continue;
        if (def.code[step] === i - 1) {
          o.on[i] = true;
          o.progress = (step + 1) / def.code.length;
          g.events.push({ k: 'press', p: p.id, x: p.x, y: p.y, n: i });
        } else {
          o.on = o.on.map(() => false);
          o.progress = 0;
          g.events.push({ k: 'wrong', p: p.id, x: p.x, y: p.y, n: i });
        }
        g.rev++;
        break;
      }
      break;
    }
    case 'chain': {
      const font = def.stations[0];
      const l = g.lantern;
      const ready = l.mode === 'held' && dist(l.x, l.y, font.x, font.y) < 58;
      o.on = [ready];
      const links = ready ? chainFrom(g, l.holder) : [];
      const last = links.length ? g.players.find((p) => p.id === links[links.length - 1])! : null;
      const whole = !!last && links.some((id) => { const p = g.players.find((q) => q.id === id)!; return dist(p.x, p.y, def.seals[0].x, def.seals[0].y) < CHAIN_REACH; });
      o.fed = whole;
      o.progress = clamp(o.progress + (whole ? DT / 3.5 : -DT / 9), 0, 1);
      break;
    }
    case 'chimes': {
      const window = 0.85;
      def.stations.forEach((s, i) => {
        const p = g.players.find((q) => awake(q) && q.actAt === g.t && dist(q.x, q.y, s.x, s.y) < 58);
        if (!p) return;
        o.rung[i] = g.t;
        g.events.push({ k: 'press', p: p.id, x: s.x, y: s.y, n: i });
      });
      o.on = o.rung.map((t) => g.t - t < window);
      if (o.on.every(Boolean)) {
        o.rung = o.rung.map(() => -9);
        o.progress = Math.min(1, o.progress + 0.334);
        g.events.push({ k: 'chime', p: -1, x: def.x, y: def.y });
      }
      break;
    }
    case 'chase':
      if (o.fed && safeHome(g)) o.progress += DT / 0.5;
      break;
  }
  if (o.progress >= 0.999) solve(g, cur);
  else if (def.kind !== 'guard' && o.progress !== before || on !== o.on.join()) g.rev++;
}

/** Everyone the light can reach by passing from hand to hand, starting with the holder. */
export function chainFrom(g: GameView, start: number): number[] {
  const out = [start];
  for (let i = 0; i < out.length; i++) {
    const a = g.players.find((p) => p.id === out[i]);
    if (!a) continue;
    for (const p of g.players) if (awake(p) && !p.held && !out.includes(p.id) && dist(a.x, a.y, p.x, p.y) < CHAIN_REACH) out.push(p.id);
  }
  return out;
}

/* ---------- shadows ---------- */

function stepShadows(g: GameState, cap: number, every: number, fear: number): void {
  const l = g.lantern;
  const alive = g.players.filter(awake);
  const progress = currentObstacle(g) / Math.max(1, g.obstacles.length);
  if (g.t >= g.nextShadow && alive.length && !(opening(g) && g.t < FIRST_CALM_SECONDS)) {
    g.nextShadow = g.t + every * (1.15 - 0.4 * progress) * (0.8 + rand(g) * 0.5);
    if (g.shadows.filter((s) => s.kind !== 'tallow').length < cap && !(g.level.obstacles[currentObstacle(g)]?.kind === 'chase')) {
      const near = alive[Math.floor(rand(g) * alive.length)];
      for (let k = 0; k < 8; k++) {
        const a = rand(g) * Math.PI * 2;
        const x = clamp(near.x + Math.cos(a) * 560, TILE, (g.level.w - 1) * TILE);
        const y = clamp(near.y + Math.sin(a) * 560, TILE, (g.level.h - 1) * TILE);
        if (isLit(g, x, y)) continue;
        const mask = !opening(g) && !g.shadows.some((s) => s.kind === 'mimic') && rand(g) < 0.17 * g.level.omen.mimic;
        const kind = mask ? 'mimic' : rand(g) < 0.45 + (l.mode === 'ground' ? 0.2 : 0) ? 'snuffer' : 'stalker';
        g.shadows.push({ id: g.nextId++, kind, x, y, hp: 1, mode: 'prowl', tm: 0, a, cool: mask ? 2 : 5 + rand(g) * 5, skin: mask ? disguise(g, near) : -1, plan: 'none' });
        break;
      }
    }
  }
  const r = ambientRadius(g) * fear;
  for (const s of g.shadows) {
    if (s.kind === 'tallow') continue;
    if (s.kind === 'frog') {
      if (!stepFrog(g, s)) s.hp = -9;
      continue;
    }
    if (g.flame === 'red' && dist(s.x, s.y, l.x, l.y) < ambientRadius(g) * 1.05) s.hp -= DT * 0.32;
    s.tm -= DT;
    s.cool -= DT;
    if (inBeam(g, s.x, s.y, 20)) {
      s.hp -= DT * 1.5;
      if (s.mode !== 'lunge') s.mode = 'flee';
      s.tm = 1.2;
    }
    if (s.mode === 'stun') {
      if (s.tm <= 0) {
        s.mode = 'flee';
        s.tm = 1.5;
      }
      continue;
    }
    const dl = dist(s.x, s.y, l.x, l.y);
    const away = Math.atan2(s.y - l.y, s.x - l.x);
    if (s.mode === 'flee') {
      go(s, away, 230);
      if (s.tm <= 0) s.mode = 'prowl';
      continue;
    }
    if (s.kind === 'mimic') stepMimic(g, s, dl, away, r, alive);
    else if (s.kind === 'snuffer') stepSnuffer(g, s, dl, away, r);
    else stepStalker(g, s, dl, away, r, alive);
  }
  const before = g.shadows.length;
  g.shadows = g.shadows.filter((s) => {
    if (s.kind === 'tallow') return true;
    if (s.kind === 'frog' && s.hp <= 0) return false;
    if (s.hp <= 0) {
      const h = g.players.find((p) => p.id === l.holder);
      if (h) h.stats.banished++;
      g.events.push({ k: 'banish', x: s.x, y: s.y });
      return false;
    }
    return alive.length === 0 || alive.some((p) => dist(p.x, p.y, s.x, s.y) < 1300);
  });
  if (before !== g.shadows.length) g.nextShadow = Math.max(g.nextShadow, g.t + 4);
}
/** A false friend never copies the keeper it means to fool. */
function disguise(g: GameState, prey: PlayerState): number {
  const pool = g.players.filter((p) => p.id !== prey.id);
  return pool.length ? pool[Math.floor(rand(g) * pool.length)].id : prey.id;
}
function stepMimic(g: GameState, s: ShadowState, dl: number, away: number, r: number, alive: PlayerState[]): void {
  s.hp -= DT * 0.012;
  if (g.players.some((p) => p.held === s.id)) return;
  if (s.cool > 0) return orbit(s, dl, away, r * 1.3, 90);
  let prey: PlayerState | null = null;
  let bd = Infinity;
  for (const p of alive) {
    if (p.id === s.skin || p.held) continue;
    const d = dist(p.x, p.y, s.x, s.y);
    if (d < bd) {
      bd = d;
      prey = p;
    }
  }
  if (!prey) return orbit(s, dl, away, r * 1.3, 90);
  if (s.mode === 'windup') {
    // The face opens. There is just time to jump away.
    if (s.tm > 0) return;
    if (bd > 78) {
      s.mode = 'prowl';
      s.cool = 4;
      return;
    }
  } else {
    go(s, Math.atan2(prey.y - s.y, prey.x - s.x), bd < 130 ? 150 : 104);
    if (bd < 52 && prey.shield <= 0) {
      s.mode = 'windup';
      s.tm = 0.55;
      g.events.push({ k: 'unmask', p: prey.id, x: s.x, y: s.y });
    }
    return;
  }
  if (prey.shield <= 0) {
    prey.held = s.id;
    prey.free = 0;
    prey.grab = false;
    s.mode = 'lunge';
    g.events.push({ k: 'grabbed', p: prey.id, x: prey.x, y: prey.y, n: 1 });
  }
}

/* ---------- being caught ---------- */

function stepTraps(g: GameState): void {
  g.traps.forEach((t, i) => {
    const was = t.cool > 0;
    t.cool = Math.max(0, t.cool - DT);
    if (was && t.cool === 0) g.rev++;
    if (t.seen > 0 && (t.seen = Math.max(0, t.seen - DT)) === 0) g.rev++;
    if (t.cool > 0 || isLit(g, t.x, t.y)) return;
    const p = g.players.find((q) => awake(q) && !q.held && !q.grab && q.shield <= 0 && dist(q.x, q.y, t.x, t.y) < TRAP_REACH);
    if (!p) return;
    p.held = -(i + 1);
    p.free = 0;
    t.cool = 16;
    g.rev++;
    g.events.push({ k: 'grabbed', p: p.id, x: t.x, y: t.y, n: 0 });
  });
}

/** Friends pull a caught keeper loose in a moment. Alone it takes a lot of kicking. */
function stepHeld(g: GameState): void {
  for (const p of g.players) {
    if (!p.held) continue;
    const by = p.held > 0 ? g.shadows.find((s) => s.id === p.held) : null;
    if (p.wisp || !p.connected || (p.held > 0 && !by)) {
      p.held = 0;
      p.free = 0;
      if (awake(p)) p.shield = Math.max(p.shield, 1.2);
      continue;
    }
    p.fade += DT * 0.03;
    const helpers = g.players.filter((q) => q.id !== p.id && awake(q) && !q.held && q.acting && dist(q.x, q.y, p.x, p.y) < REACH + 8);
    const eased = p.free < 1 && inSweet(p.free) ? g.players.find((q) => q !== p && awake(q) && !q.held && letGo(g, q) && dist(q.x, q.y, p.x, p.y) < REACH + 8) : undefined;
    p.free += DT * freeSpeed(g, helpers.length, hasBoon(g, 'strong'), by?.kind === 'tallow');
    if (eased) {
      p.free = 1;
      helpers.push(eased);
    }
    if ((p.held < 0 || by?.kind === 'tallow') && (dist(p.x, p.y, g.lantern.x, g.lantern.y) < ambientRadius(g) || inBeam(g, p.x, p.y, 14))) p.free += (DT / HOLD.free) * (by ? 0.3 : 1);
    if (p.free < 1) continue;
    helpers.forEach((q) => q.stats.freed++);
    p.held = 0;
    p.free = 0;
    p.shield = Math.max(p.shield, 1.4);
    if (by && by.kind !== 'tallow') {
      by.hp -= 0.55;
      by.mode = 'flee';
      by.tm = 3;
      by.cool = 9;
    }
    if (eased) {
      // A clean pull: they come out running, and whatever had them is stunned for longer.
      p.shield = 3;
      p.dash = Math.max(p.dash, 2);
      if (by) Object.assign(by, { mode: 'stun', tm: 3.2, cool: Math.max(by.cool, 14) });
      g.events.push({ k: 'sweet', what: 'free', p: eased.id, x: p.x, y: p.y });
    }
    g.events.push({ k: 'freed', p: p.id, x: p.x, y: p.y, n: helpers.length });
  }
}

function go(s: ShadowState, a: number, v: number): void {
  s.x += Math.cos(a) * v * DT;
  s.y += Math.sin(a) * v * DT;
  s.a = a;
}
function stepStalker(g: GameState, s: ShadowState, dl: number, away: number, r: number, alive: PlayerState[]): void {
  if (dl < r * 0.92) {
    s.hp -= DT * 0.2;
    go(s, away, 210);
    return;
  }
  let prey: PlayerState | null = null;
  let best = 0;
  for (const p of alive) {
    // A small flame far from the big one is the first thing they notice.
    const candle = p.candle > 0 && !lanternGlow(g, p.x, p.y) && !torchLit(g, p.x, p.y);
    if (p.lit && !candle) continue;
    let iso = 1400 - dist(p.x, p.y, s.x, s.y) - (candle ? 500 : 0);
    for (const q of alive) if (q !== p) iso += Math.min(400, dist(p.x, p.y, q.x, q.y)) * 0.5;
    if (iso > best) {
      best = iso;
      prey = p;
    }
  }
  if (prey) {
    s.mode = 'lunge';
    const d = dist(prey.x, prey.y, s.x, s.y);
    if (d > 20) go(s, Math.atan2(prey.y - s.y, prey.x - s.x), 138);
    if (d < 36 && prey.shield <= 0) {
      if (prey.candle > 0) prey.candle = Math.max(0.05, prey.candle - DT * 13);
      else prey.fade = Math.min(1, prey.fade + DT * 0.38);
    }
  } else {
    s.mode = 'prowl';
    orbit(s, dl, away, r * 1.22, 95);
  }
}
function orbit(s: ShadowState, dl: number, away: number, want: number, v: number): void {
  const dir = s.id % 2 ? 1 : -1;
  const pull = clamp((dl - want) / 90, -1, 1);
  go(s, away + Math.PI - dir * (Math.PI / 2) * (1 - Math.abs(pull)) + (pull < 0 ? Math.PI : 0), v + Math.max(0, dl - want) * 0.2);
}
function stepSnuffer(g: GameState, s: ShadowState, dl: number, away: number, r: number): void {
  const l = g.lantern;
  if (s.mode === 'windup') {
    s.a = away + Math.PI;
    if (s.tm <= 0) {
      s.mode = 'lunge';
      s.tm = 2.6;
      g.events.push({ k: 'lunge', x: s.x, y: s.y });
    }
    return;
  }
  if (s.mode === 'lunge') {
    go(s, away + Math.PI, 205);
    // A brave body in the way stops a snuffer.
    const guard = g.players.find((p) => awake(p) && p.id !== l.holder && dist(p.x, p.y, s.x, s.y) < 38);
    if (guard) {
      s.hp -= 0.55;
      s.mode = 'flee';
      s.tm = 2.5;
      guard.stats.banished++;
      return;
    }
    if (dl < 34) {
      const h = g.players.find((p) => p.id === l.holder);
      if (!h || h.shield <= 0) {
        l.fuel = Math.max(0.5, l.fuel - 8 * EASE[g.difficulty].sting);
        g.events.push({ k: 'snuff', x: l.x, y: l.y });
      }
      s.mode = 'flee';
      s.tm = 3;
      s.cool = 12;
    } else if (s.tm <= 0) {
      s.mode = 'flee';
      s.tm = 2;
      s.cool = 9;
    }
    return;
  }
  orbit(s, dl, away, r * 1.18, 105);
  if (s.cool <= 0 && dl < r * 1.5 && l.mode !== 'air') {
    s.mode = 'windup';
    s.tm = 0.95;
    s.cool = 11;
  }
}

/* ---------- finales ---------- */

function daze(g: GameState, b: BossState, secs: number): void {
  b.mode = 'dazed';
  b.daze = secs;
  b.p = 0;
  g.events.push({ k: 'bossdaze', x: b.x, y: b.y });
}
function wound(g: GameState, b: BossState): void {
  b.round++;
  b.p = 0;
  b.daze = 0;
  g.events.push({ k: b.round >= 3 ? 'bossdown' : 'bosshit', x: b.x, y: b.y });
  if (b.round >= 3) {
    b.mode = 'gone';
    g.shadows = [];
    if (g.hunter) g.hunter.hide = 1e6;
  } else {
    b.mode = g.level.boss === 'eel' ? 'under' : 'roam';
    b.tm = 4;
  }
}

function stepBoss(g: GameState): void {
  const b = g.boss;
  const lv = g.level;
  const ar = lv.arena;
  if (b.mode === 'gone') return;
  const alive = g.players.filter(awake);
  if (b.mode === 'sleep') {
    if (currentObstacle(g) >= g.obstacles.length && alive.some((p) => dist(p.x, p.y, ar.x, ar.y) < ar.r * 0.92)) {
      b.mode = lv.boss === 'eel' ? 'under' : 'roam';
      b.tm = 5;
      if (lv.boss === 'master') callMarks(g, b, 0.7);
      g.events.push({ k: 'bosswake', x: b.x, y: b.y });
    }
    return;
  }
  b.tm -= DT;
  const l = g.lantern;
  const rage = (1 + b.round * 0.16) * EASE[g.difficulty].pace;

  if (b.mode === 'dazed') {
    b.daze -= DT;
    if (lv.boss === 'stag') {
      // Hands on the hide: keepers other than the holder pull the ink loose.
      const hands = alive.filter((p) => p.id !== l.holder && p.acting && dist(p.x, p.y, b.x, b.y) < 96).length;
      b.p += (hands * DT) / stagSeconds(g);
    } else if (inBeam(g, b.x, b.y, 30)) b.p += DT / 3.2;
    if (b.p >= 1) wound(g, b);
    else if (b.daze <= 0) {
      b.p = 0;
      b.mode = lv.boss === 'eel' ? 'under' : 'roam';
      b.tm = 3;
    }
    return;
  }

  if (lv.boss === 'master') {
    // The Ringmaster calls two marks at a time. Two different keepers must be standing on them.
    prowl(g, b, 74 * rage);
    if (b.ma[0] === b.ma[1] || b.tm <= 0) {
      if (b.ma[0] !== b.ma[1]) {
        b.p = Math.max(0, b.p - 0.17);
        g.events.push({ k: 'bosscharge', x: b.x, y: b.y });
      }
      callMarks(g, b, rage);
    }
    const two = [lv.bossStations[b.ma[0]], lv.bossStations[b.ma[1]]];
    b.on = fill(g, two, 50, false);
    if (b.on.every(Boolean)) {
      b.p = Math.min(1, b.p + 0.34);
      g.events.push({ k: 'chime', p: -1, x: b.x, y: b.y });
      if (b.p >= 1) return wound(g, b);
      callMarks(g, b, rage);
    }
    strike(g, b, alive, 0.6);
  } else if (lv.boss === 'tallow') {
    // The last keeper. Watch him, and throw the light to each other past him.
    b.daze = Math.max(0, b.daze - DT);
    const near = [...alive].sort((p, q) => dist(p.x, p.y, b.x, b.y) - dist(q.x, q.y, b.x, b.y))[0];
    b.on = [alive.some((p) => watches(p, b)), false];
    if (near && b.daze <= 0 && !b.on[0]) {
      b.a = Math.atan2(near.y - b.y, near.x - b.x);
      b.x += Math.cos(b.a) * 118 * rage * DT;
      b.y += Math.sin(b.a) * 118 * rage * DT;
    }
    strike(g, b, alive, 0.7);
  } else if (lv.boss === 'stag') {
    if (b.mode === 'charge') {
      b.x += Math.cos(b.a) * 430 * rage * DT;
      b.y += Math.sin(b.a) * 430 * rage * DT;
      strike(g, b, alive);
      if (b.tm <= 0 || dist(b.x, b.y, ar.x, ar.y) > ar.r) {
        b.mode = 'roam';
        b.tm = 3.6 / rage;
      }
      return;
    }
    if (inBeam(g, b.x, b.y, 24)) b.p += DT / 2.2;
    else b.p = Math.max(0, b.p - DT / 5);
    if (b.p >= 1) return daze(g, b, 8.5);
    if (b.mode === 'windup') {
      if (b.tm > 0.35) b.a = Math.atan2(l.y - b.y, l.x - b.x);
      if (b.tm <= 0) {
        b.mode = 'charge';
        b.tm = 1.15;
        g.events.push({ k: 'bosscharge', x: b.x, y: b.y });
      }
      return;
    }
    prowl(g, b, 105 * rage);
    if (b.tm <= 0) {
      b.mode = 'windup';
      b.tm = 1.25;
    }
  } else if (lv.boss === 'eel') {
    // Submerged: it only rises when both bells ring together.
    prowl(g, b, 150 * rage);
    b.on = fill(g, lv.bossStations, 60, true);
    const ringing = alive.filter((p) => p.acting && atAny(p, lv.bossStations, 60)).length;
    const eased = inSweet(b.p) ? alive.find((p) => letGo(g, p) && atAny(p, lv.bossStations, 60)) : undefined;
    b.p = clamp(b.p + (b.on.every(Boolean) ? (DT / HOLD.bell) * together(ringing, 2) : -DT / 8), 0, 1);
    if (eased) g.events.push({ k: 'sweet', what: 'bell', p: eased.id, x: eased.x, y: eased.y });
    if (b.p >= 1 || eased) {
      const c = Math.atan2(b.y - ar.y, b.x - ar.x);
      b.x = ar.x + Math.cos(c) * 150;
      b.y = ar.y + Math.sin(c) * 150;
      return daze(g, b, eased ? 12.5 : 9);
    }
    strike(g, b, alive, 0.5);
  } else {
    prowl(g, b, 62 * rage);
    // Its glass wings turn a plain beam aside; only mirrored light bites.
    let hit = false;
    lv.bossStations.forEach((m, i) => {
      const p = alive.find((q) => q.acting && q.id !== l.holder && dist(q.x, q.y, m.x, m.y) < REACH + 10);
      b.on[i] = !!p;
      if (p) b.ma[i] = turnToward(b.ma[i], p.aim, 2.3 * DT);
      b.fed[i] = !!p && inBeam(g, m.x, m.y, 26);
      if (b.fed[i] && Math.abs(angleDiff(b.ma[i], Math.atan2(b.y - m.y, b.x - m.x))) < 0.17) hit = true;
    });
    b.p = clamp(b.p + (hit ? DT / 4 : -DT / 10), 0, 1);
    if (b.p >= 1) wound(g, b);
    else {
      strike(g, b, alive, 0.5);
      if (b.tm <= 0) {
        b.tm = 13 / rage;
        if (g.shadows.length < 5) {
          g.shadows.push({ id: g.nextId++, kind: 'snuffer', x: b.x, y: b.y, hp: 0.7, mode: 'prowl', tm: 0, a: 0, cool: 3, skin: -1, plan: 'none' });
        }
      }
    }
  }
}
function callMarks(g: GameState, b: BossState, rage: number): void {
  const a = Math.floor(rand(g) * 4);
  b.ma = [a, (a + 1 + Math.floor(rand(g) * 3)) % 4];
  b.tm = 9.5 / rage;
}
function prowl(g: GameState, b: BossState, v: number): void {
  const ar = g.level.arena;
  const ph = g.t * 0.32 + b.round;
  const R = g.level.boss === 'moth' ? 0.42 : 0.6;
  const tx = ar.x + 50 + Math.cos(ph) * ar.r * R;
  const ty = ar.y + Math.sin(ph * 1.3) * ar.r * 0.62;
  const d = dist(b.x, b.y, tx, ty);
  if (d > 4) {
    const s = Math.min(d, v * DT);
    b.x += ((tx - b.x) / d) * s;
    b.y += ((ty - b.y) / d) * s;
    b.a = Math.atan2(ty - b.y, tx - b.x);
  }
}
function strike(g: GameState, b: BossState, alive: PlayerState[], power = 1): void {
  for (const p of alive) {
    if (p.shield > 0 || dist(p.x, p.y, b.x, b.y) > 52) continue;
    const a = Math.atan2(p.y - b.y, p.x - b.x);
    slide(moveEnv(g), p, Math.cos(a) * 34, Math.sin(a) * 34, 14, playerMode(g, p));
    p.vx = Math.cos(a) * 420;
    p.vy = Math.sin(a) * 420;
    p.shield = 1.1;
    p.fade = Math.min(0.95, p.fade + 0.3 * power * EASE[g.difficulty].sting);
    if (g.lantern.holder === p.id) {
      g.lantern.fuel = Math.max(0.5, g.lantern.fuel - 8 * power * EASE[g.difficulty].sting);
      g.events.push({ k: 'snuff', x: p.x, y: p.y });
      if (power >= 1) dropLantern(g);
    }
  }
}

function stepBeacon(g: GameState): void {
  if (!beaconReady(g)) return;
  const bc = g.level.beacon;
  const near = g.players.filter((p) => awake(p) && p.acting && dist(p.x, p.y, bc.x, bc.y) < 135);
  const need = beaconNeeds(g);
  const lampHere = dist(g.lantern.x, g.lantern.y, bc.x, bc.y) < 150;
  g.beacon = clamp(g.beacon + (lampHere && near.length >= need ? (DT / HOLD.beacon) * together(near.length, need) : -DT / 9), 0, 1);
  if (g.beacon < 1) return;
  if (g.level.escape) beginEscape(g);
  else finish(g, '');
}

/* ---------- results ---------- */

export interface RunResult { won: boolean; region: Region; seconds: number; memories: number; fuel: number; solved: number; score: number; stars: number; total: number; pieces: number; places: number; difficulty: Difficulty; goals: number; tries: number; seed: number }
export function summarize(g: GameView & { region: Region }): RunResult {
  const won = g.phase === 'won';
  const solved = g.obstacles.filter((o) => o.solved).length;
  const revives = g.players.reduce((a, p) => a + p.stats.revives, 0);
  const seconds = Math.round(g.t);
  const total = g.obstacles.length;
  const pieces = g.sites.filter((s) => s.done).length;
  const goals = goalsMet(g);
  const tries = g.level.camps.length ? EASE[g.difficulty].tries - g.tries : 0;
  const score = Math.round(
    solved * 300 + pieces * 150 + goals * GOAL_BONUS - tries * 350 + g.boss.round * 400 + g.memories * 250 + revives * 60 + (won ? 2500 + Math.max(0, 1200 - seconds) * 2 + g.lantern.fuel * 8 : 0),
  );
  const stars = won ? 1 + (g.memories >= 3 ? 1 : 0) + (seconds < 1020 ? 1 : 0) : 0;
  return { won, region: g.region, seconds, memories: g.memories, fuel: Math.round(g.lantern.fuel), solved, score: Math.max(0, Math.round(score * g.level.omen.score * EASE[g.difficulty].score)), stars, total, pieces, places: g.sites.length, difficulty: g.difficulty, goals, tries, seed: g.level.seed };
}
