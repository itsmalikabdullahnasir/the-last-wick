import {
  BTN_MASK, DIFFICULTIES, EMOTES, NEEDS, PINGS, PROTOCOL_VERSION, REGIONS, ROLES, clamp, type Difficulty, type Emote, type PingKind, type Region, type Role,
} from './constants';
import { FLAMES } from './boons';
import type { Level } from './level';
import type { BossMode, Cmd, GameEvent, GameState, GameView, LossReason, Phase, Plan, PlayerState, ShadowKind, ShadowMode, Surprise } from './state';
import type { RunResult } from './sim';

/* ---------- client to server ---------- */

export type ClientMsg =
  | { t: 'hello'; v: number; token: string; name: string; rk: string | null; soft: boolean; skin: string; hat: string }
  | { t: 'role'; role: Role }
  | { t: 'name'; name: string }
  | { t: 'skin'; skin: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'region'; region: Region }
  | { t: 'difficulty'; difficulty: Difficulty }
  | { t: 'in'; c: Cmd[] }
  | { t: 'ping'; kind: PingKind; x: number; y: number }
  | { t: 'emote'; e: Emote }
  | { t: 'need' }
  | { t: 'vote'; i: number }
  | { t: 'site'; i: number }
  | { t: 'hat'; hat: string }
  | { t: 'tallow'; on: boolean }
  | { t: 'again' }
  | { t: 'leave' }
  | { t: 'hb'; ts: number };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = <A extends readonly string[]>(list: A, v: unknown): v is A[number] => typeof v === 'string' && list.includes(v);

export const MAX_MESSAGE = 2048;
export const MAX_CMDS = 12;

/** Names keep letters, digits and a few marks from any script; everything else is dropped. */
export function cleanName(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.normalize('NFKC').replace(/[^\p{L}\p{N}\p{M} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}
export const cleanCode = (v: string): string => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const validCode = (v: string): boolean => /^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/.test(v);

/** Returns a safe, typed message or null. Nothing from a client is trusted before this. */
export function parseClient(raw: unknown): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(m)) return null;
  switch (m.t) {
    case 'hello': {
      if (m.v !== PROTOCOL_VERSION || typeof m.token !== 'string' || m.token.length > 1200) return null;
      const rk = typeof m.rk === 'string' && /^[a-f0-9]{32}$/.test(m.rk) ? m.rk : null;
      const skin = typeof m.skin === 'string' && /^[a-z]{1,16}$/.test(m.skin) ? m.skin : 'plain';
      return { t: 'hello', v: PROTOCOL_VERSION, token: m.token, name: cleanName(m.name), rk, soft: m.soft === true, skin, hat: typeof m.hat === 'string' && /^[a-z]{1,16}$/.test(m.hat) ? m.hat : 'none' };
    }
    case 'role':
      return oneOf(ROLES, m.role) ? { t: 'role', role: m.role } : null;
    case 'name':
      return cleanName(m.name) ? { t: 'name', name: cleanName(m.name) } : null;
    case 'skin':
      return typeof m.skin === 'string' && /^[a-z]{1,16}$/.test(m.skin) ? { t: 'skin', skin: m.skin } : null;
    case 'region':
      return oneOf(REGIONS, m.region) ? { t: 'region', region: m.region } : null;
    case 'difficulty':
      return oneOf(DIFFICULTIES, m.difficulty) ? { t: 'difficulty', difficulty: m.difficulty } : null;
    case 'need':
      return { t: 'need' };
    case 'ready':
      return typeof m.ready === 'boolean' ? { t: 'ready', ready: m.ready } : null;
    case 'in': {
      if (!Array.isArray(m.c) || m.c.length === 0 || m.c.length > MAX_CMDS) return null;
      const out: Cmd[] = [];
      for (const c of m.c) {
        if (!Array.isArray(c) || c.length !== 5 || !c.every(num)) return null;
        const [seq, mx, my, aim, btn] = c as number[];
        if (!Number.isInteger(seq) || seq < 0 || seq > 1e8 || !Number.isInteger(btn)) return null;
        out.push(unpackCmd([seq, mx, my, aim, btn]));
      }
      return { t: 'in', c: out };
    }
    case 'ping':
      return oneOf(PINGS, m.kind) && num(m.x) && num(m.y) ? { t: 'ping', kind: m.kind, x: clamp(m.x, 0, 1e5), y: clamp(m.y, 0, 1e5) } : null;
    case 'emote':
      return oneOf(EMOTES, m.e) ? { t: 'emote', e: m.e } : null;
    case 'vote':
      return m.i === 0 || m.i === 1 || m.i === 2 ? { t: 'vote', i: m.i } : null;
    case 'site':
      return num(m.i) && Number.isInteger(m.i) && m.i >= 0 && m.i < 32 ? { t: 'site', i: m.i } : null;
    case 'hat':
      return typeof m.hat === 'string' && /^[a-z]{1,16}$/.test(m.hat) ? { t: 'hat', hat: m.hat } : null;
    case 'tallow':
      return typeof m.on === 'boolean' ? { t: 'tallow', on: m.on } : null;
    case 'again':
      return { t: 'again' };
    case 'leave':
      return { t: 'leave' };
    case 'hb':
      return num(m.ts) ? { t: 'hb', ts: m.ts } : null;
    default:
      return null;
  }
}

export const packCmd = (c: Cmd): number[] => [c.seq, Math.round(clamp(c.mx, -1, 1) * 100), Math.round(clamp(c.my, -1, 1) * 100), Math.round(c.aim * 100), c.btn];
export function unpackCmd(a: number[]): Cmd {
  let mx = clamp(a[1] / 100, -1, 1);
  let my = clamp(a[2] / 100, -1, 1);
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  return { seq: a[0], mx, my, aim: clamp(a[3] / 100, -6.3, 6.3), btn: a[4] & BTN_MASK };
}

/* ---------- server to client ---------- */

export interface LobbySeat { id: number; name: string; role: Role; ready: boolean; connected: boolean; skin: string; hat: string; host: boolean; /** Plays Tallow in this round. */ tallow: boolean }
export interface LobbyInfo { code: string; phase: 'lobby' | 'play' | 'over'; region: Region; difficulty: Difficulty; seats: LobbySeat[]; countdown: number | null }
export type ErrorCode = 'full' | 'running' | 'missing' | 'version' | 'token' | 'rate' | 'bad';
export type SaveState = 'saved' | 'failed' | 'off';
export type ServerMsg =
  | { t: 'welcome'; you: number; rk: string; lobby: LobbyInfo; playing: boolean }
  | { t: 'lobby'; lobby: LobbyInfo }
  | { t: 'start'; region: Region; difficulty: Difficulty; seed: number; n: number; seats: { id: number; name: string; role: Role; skin: string; hat: string }[]; hunter: { id: number; name: string } | null }
  | { t: 's'; d: Snapshot }
  | { t: 'over'; result: RunResult; why: LossReason; players: { id: number; name: string; role: Role; skin: string; hat: string; stats: PlayerState['stats'] }[]; hunter: { id: number; name: string; caught: number } | null; save: SaveState; runId: string }
  | { t: 'err'; code: ErrorCode }
  | { t: 'hb'; ts: number };

const PHASES: Phase[] = ['play', 'won', 'lost'];
const LOSSES: LossReason[] = ['', 'dark', 'faded'];
const LMODES = ['held', 'ground', 'air', 'taken'] as const;
const SURPRISES: Surprise[] = ['none', 'storm', 'blackout', 'thief'];
const SMODES: ShadowMode[] = ['prowl', 'windup', 'lunge', 'flee', 'stun', 'watched', 'follow', 'chase', 'drag'];
const KINDS: ShadowKind[] = ['stalker', 'snuffer', 'mimic', 'tallow', 'frog'];
const PLANS: Plan[] = ['none', 'watch', 'follow', 'chase', 'human', 'thief'];
const BMODES: BossMode[] = ['sleep', 'roam', 'windup', 'charge', 'dazed', 'under', 'gone'];

const F = { WISP: 1, PLANK: 2, GRAB: 4, LIT: 8, ACT: 16, CONN: 32, BOT: 64 };

export interface Snapshot {
  k: number;
  ph: number;
  p: number[][];
  l: number[];
  sh: number[][];
  b: number[];
  m: number;
  bc: number;
  /** Flame, flash cooldown. */
  f: number[];
  /** An open vote: seconds left, three options, then picks as pairs. */
  v?: number[];
  /** At a campfire: seconds left, then picks as pairs. */
  pl?: number[];
  /** Last camp, tries, seconds of the last run, surprise and its time, seconds of signs. */
  x: number[];
  /** Circles and walls of fire, when there are any. */
  w?: number[][];
  fi?: number[][];
  /** The places being worked on right now. */
  si?: number[][];
  /** The Gatekeeper. */
  gd?: number[];
  /** Doors and torches as rows of 0 and 1, only when something changed. */
  d?: string;
  to?: string;
  /** A person as Tallow. */
  hu?: number[];
  bo?: number[];
  bw?: number[];
  /** Only present when obstacles or pickups changed. */
  o?: number[][];
  it?: number[][];
  /** Traps: 1 sprung, 2 revealed. */
  tr?: number[];
  e?: GameEvent[];
}
const r1 = (v: number) => Math.round(v * 10) / 10;
const r0 = Math.round;
const pct = (v: number) => Math.round(v * 200);

export function encodeSnapshot(g: GameState, full: boolean): Snapshot {
  const l = g.lantern;
  const b = g.boss;
  const s: Snapshot = {
    k: g.tick,
    ph: PHASES.indexOf(g.phase) * 10 + LOSSES.indexOf(g.loss),
    p: g.players.map((p) => [
      p.id, r1(p.x), r1(p.y), r1(p.vx), r1(p.vy), r0(p.aim * 100), pct(p.fade),
      (p.wisp ? F.WISP : 0) | (p.plank ? F.PLANK : 0) | (p.grab ? F.GRAB : 0) | (p.lit ? F.LIT : 0) | (p.acting ? F.ACT : 0) | (p.connected ? F.CONN : 0) | (p.bot ? F.BOT : 0),
      p.flasks, r0(p.hx), r0(p.hy), pct(p.revive), r1(p.shield), p.thread, r1(p.cd), p.seq, p.held, pct(p.free), r1(p.dash), r1(p.candle), p.site, p.ride, p.needT > 0 ? NEEDS.indexOf(p.need) + 1 : 0,
    ]),
    l: [r1(l.x), r1(l.y), r1(l.fuel), l.holder, LMODES.indexOf(l.mode), l.beam ? 1 : 0, r0(l.aim * 100), l.to, r0(l.tx), r0(l.ty), g.warmth],
    sh: g.shadows.map((q) => [q.id, KINDS.indexOf(q.kind), r0(q.x), r0(q.y), pct(Math.max(0, q.hp)), SMODES.indexOf(q.mode), r0(q.a * 100), q.skin, r1(Math.max(0, q.cool)), PLANS.indexOf(q.plan), r1(Math.max(0, q.tm))]),
    b: [BMODES.indexOf(b.mode), r0(b.x), r0(b.y), r0(b.a * 100), b.round, pct(b.p), r1(b.daze), r1(b.tm), (b.on[0] ? 1 : 0) | (b.on[1] ? 2 : 0) | (b.fed[0] ? 4 : 0) | (b.fed[1] ? 8 : 0), r0(b.ma[0] * 100), r0(b.ma[1] * 100)],
    m: g.memories,
    bc: pct(g.beacon),
    f: [FLAMES.indexOf(g.flame), r1(g.flashCd)],
    x: [g.camped, g.tries, r1(g.escape), SURPRISES.indexOf(g.surprise), r1(Math.max(0, g.surpriseT)), r1(g.sign)],
  };
  if (g.plan) s.pl = [r1(Math.max(0, g.plan.t)), ...Object.entries(g.plan.picks).flatMap(([k, v]) => [Number(k), v])];
  if (g.wards.length) s.w = g.wards.map((w) => [r0(w.x), r0(w.y), r0(w.r), r1(w.t), w.bright ? 1 : 0]);
  if (g.fires.length) s.fi = g.fires.map((f) => [r0(f.x1), r0(f.y1), r0(f.x2), r0(f.y2), r1(f.t)]);
  const cur = g.obstacles.findIndex((o) => !o.solved);
  const live = g.level.sites.filter((q) => full || (q.area === cur && (!g.sites[q.i].done || q.kind === 'raft')));
  if (live.length) s.si = live.map((q) => { const v = g.sites[q.i]; return [q.i, v.done ? 1 : 0, v.on, r0(v.a * 100), pct(v.p), v.step, r1(v.x), r1(v.y)]; });
  if (cur >= 0 && g.level.obstacles[cur].kind === 'guard') {
    const o = g.obstacles[cur];
    s.gd = [cur, r1(o.hx), r1(o.hy), r0(o.ma * 100), pct(o.progress), o.fed ? 1 : 0, r1(Math.max(0, (o.rung[0] ?? 0) - g.t)), o.on[0] ? 1 : 0, pct(o.rung[1] > 0 ? o.rung[1] : 0)];
  }
  if (g.vote) s.v = [r1(Math.max(0, g.vote.t)), ...g.vote.opts, ...Object.entries(g.vote.picks).flatMap(([k, v]) => [Number(k), v])];
  const h = g.hunter;
  if (h) s.hu = [r1(h.x), r1(h.y), r1(h.vx), r1(h.vy), r0(h.aim * 100), h.seq, r1(h.grabCd), r1(h.shadeCd), r1(h.blinkCd), r1(Math.min(99, h.hide)), h.connected ? 1 : 0, h.caught];
  if (full) {
    s.bo = g.boons;
    s.bw = g.bowls.map((b) => FLAMES.indexOf(b));
    s.o = g.obstacles.map((o) => [o.solved ? 1 : 0, pct(o.progress), o.planks, o.on.reduce((a, v, i) => a | (v ? 1 << i : 0), 0), r1(o.hx), r1(o.hy), o.grabbers, r0(o.ma * 100), o.fed ? 1 : 0]);
    s.d = g.doors.map((v) => (v ? 1 : 0)).join('');
    s.to = g.torches.map((v) => (v > 0 ? 1 : 0)).join('');
    s.tr = g.traps.map((t) => (t.cool > 0 ? 1 : 0) | (t.seen > 0 ? 2 : 0));
    s.it = g.pickups.map((k) => [r0(k.x), r0(k.y), k.taken ? 1 : 0, r1(k.seen)]);
  }
  if (g.events.length) s.e = g.events;
  return s;
}

/** Applies a snapshot onto a client-side view that was created from the same seed. */
export function applySnapshot(v: GameView, s: Snapshot): void {
  v.tick = s.k;
  v.t = s.k / 20;
  v.phase = PHASES[Math.floor(s.ph / 10)];
  v.loss = LOSSES[s.ph % 10];
  for (const a of s.p) {
    const p = v.players.find((q) => q.id === a[0]);
    if (!p) continue;
    [, p.x, p.y, p.vx, p.vy] = a;
    p.aim = a[5] / 100;
    p.fade = a[6] / 200;
    const f = a[7];
    p.wisp = !!(f & F.WISP);
    p.plank = !!(f & F.PLANK);
    p.grab = !!(f & F.GRAB);
    p.lit = !!(f & F.LIT);
    p.acting = !!(f & F.ACT);
    p.connected = !!(f & F.CONN);
    p.bot = !!(f & F.BOT);
    p.flasks = a[8];
    p.hx = a[9];
    p.hy = a[10];
    p.revive = a[11] / 200;
    p.shield = a[12];
    p.thread = a[13];
    p.cd = a[14];
    p.seq = a[15];
    p.held = a[16];
    p.free = a[17] / 200;
    p.dash = a[18];
    p.candle = a[19];
    p.site = a[20];
    p.ride = a[21];
    p.needT = a[22] ? 1 : 0;
    if (a[22]) p.need = NEEDS[a[22] - 1];
  }
  const l = v.lantern;
  [l.x, l.y, l.fuel, l.holder] = s.l;
  l.mode = LMODES[s.l[4]];
  l.beam = s.l[5] === 1;
  l.aim = s.l[6] / 100;
  l.to = s.l[7];
  l.tx = s.l[8];
  l.ty = s.l[9];
  v.warmth = s.l[10];
  v.shadows = s.sh.map((q) => ({ id: q[0], kind: KINDS[q[1]], x: q[2], y: q[3], hp: q[4] / 200, mode: SMODES[q[5]], a: q[6] / 100, skin: q[7], cool: q[8], plan: PLANS[q[9]], tm: q[10] }));
  const b = v.boss;
  b.mode = BMODES[s.b[0]];
  b.x = s.b[1];
  b.y = s.b[2];
  b.a = s.b[3] / 100;
  b.round = s.b[4];
  b.p = s.b[5] / 200;
  b.daze = s.b[6];
  b.tm = s.b[7];
  b.on = [!!(s.b[8] & 1), !!(s.b[8] & 2)];
  b.fed = [!!(s.b[8] & 4), !!(s.b[8] & 8)];
  b.ma = [s.b[9] / 100, s.b[10] / 100];
  v.flame = FLAMES[s.f[0]];
  v.flashCd = s.f[1];
  if (s.v) {
    const picks: Record<number, number> = {};
    for (let i = 4; i + 1 < s.v.length; i += 2) picks[s.v[i]] = s.v[i + 1];
    v.vote = { t: s.v[0], opts: s.v.slice(1, 4), picks };
  } else v.vote = null;
  if (s.pl) {
    const picks: Record<number, number> = {};
    for (let i = 1; i + 1 < s.pl.length; i += 2) picks[s.pl[i]] = s.pl[i + 1];
    v.plan = { t: s.pl[0], picks };
  } else v.plan = null;
  [v.camped, v.tries, v.escape] = s.x;
  v.surprise = SURPRISES[s.x[3]];
  v.surpriseT = s.x[4];
  v.sign = s.x[5];
  v.wards = (s.w ?? []).map(([x, y, r, t, b]) => ({ x, y, r, t, bright: b === 1 }));
  v.fires = (s.fi ?? []).map(([x1, y1, x2, y2, t]) => ({ x1, y1, x2, y2, t }));
  for (const a of s.si ?? []) {
    const q = v.sites[a[0]];
    if (q) Object.assign(q, { done: a[1] === 1, on: a[2], a: a[3] / 100, p: a[4] / 200, step: a[5], x: a[6], y: a[7] });
  }
  if (s.d) v.doors = [...s.d].map((c) => c === '1');
  if (s.to) v.torches = [...s.to].map((c) => (c === '1' ? 9999 : 0));
  if (s.bo) v.boons = s.bo;
  if (s.bw) v.bowls = s.bw.map((b) => FLAMES[b]);
  if (s.hu && v.hunter) {
    const h = v.hunter;
    [h.x, h.y, h.vx, h.vy] = s.hu;
    h.aim = s.hu[4] / 100;
    h.seq = s.hu[5];
    h.grabCd = s.hu[6];
    h.shadeCd = s.hu[7];
    h.blinkCd = s.hu[8];
    h.hide = s.hu[9];
    h.connected = s.hu[10] === 1;
    h.caught = s.hu[11];
  }
  v.memories = s.m;
  v.beacon = s.bc / 200;
  s.o?.forEach((a, i) => {
    const o = v.obstacles[i];
    if (!o) return;
    o.solved = a[0] === 1;
    o.progress = a[1] / 200;
    o.planks = a[2];
    o.on = o.on.map((_, j) => !!(a[3] & (1 << j)));
    o.hx = a[4];
    o.hy = a[5];
    o.grabbers = a[6];
    o.ma = a[7] / 100;
    o.fed = a[8] === 1;
  });
  if (s.gd) {
    const o = v.obstacles[s.gd[0]];
    if (o) {
      Object.assign(o, { hx: s.gd[1], hy: s.gd[2], ma: s.gd[3] / 100, progress: s.gd[4] / 200, fed: s.gd[5] === 1 });
      o.rung[0] = v.t + s.gd[6];
      o.on[0] = s.gd[7] === 1;
      o.rung[1] = s.gd[8] / 200;
    }
  }
  s.tr?.forEach((a, i) => {
    const t = v.traps[i];
    if (t) {
      t.cool = a & 1;
      t.seen = a & 2;
    }
  });
  s.it?.forEach((a, i) => {
    const k = v.pickups[i];
    if (!k) return;
    k.x = a[0];
    k.y = a[1];
    k.taken = a[2] === 1;
    k.seen = a[3];
  });
}

/** The saved form of a live game: the level is rebuilt from its seed. */
export function serializeGame(g: GameState): string {
  const { level, ...rest } = g;
  return JSON.stringify({ ...rest, n: level.n, paint: [] });
}
export function reviveGame(json: string, make: (region: Region, seed: number, n: number, difficulty: Difficulty) => Level): GameState {
  const { n, ...rest } = JSON.parse(json) as Omit<GameState, 'level'> & { n: number };
  return { ...rest, level: make(rest.region, rest.seed, n, rest.difficulty) };
}

/** Token bucket: a steady rate with a small allowance for bursts. */
export class RateLimit {
  private tokens: number;
  private at: number;
  strikes = 0;
  constructor(private readonly perSecond: number, private readonly burst: number, now: number) {
    this.tokens = burst;
    this.at = now;
  }
  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.perSecond);
    this.at = now;
    if (this.tokens < 1) {
      this.strikes++;
      return false;
    }
    this.tokens--;
    return true;
  }
}
