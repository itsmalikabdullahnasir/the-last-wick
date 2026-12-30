import {
  BTN_MASK, EMOTES, PINGS, PROTOCOL_VERSION, REGIONS, ROLES, clamp, type Emote, type PingKind, type Region, type Role,
} from './constants';
import type { Level } from './level';
import type { BossMode, Cmd, GameEvent, GameState, GameView, LossReason, Phase, PlayerState, ShadowKind, ShadowMode } from './state';
import type { RunResult } from './sim';

/* ---------- client to server ---------- */

export type ClientMsg =
  | { t: 'hello'; v: number; token: string; name: string; rk: string | null; soft: boolean; skin: string }
  | { t: 'role'; role: Role }
  | { t: 'name'; name: string }
  | { t: 'skin'; skin: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'region'; region: Region }
  | { t: 'in'; c: Cmd[] }
  | { t: 'ping'; kind: PingKind; x: number; y: number }
  | { t: 'emote'; e: Emote }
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
      return { t: 'hello', v: PROTOCOL_VERSION, token: m.token, name: cleanName(m.name), rk, soft: m.soft === true, skin };
    }
    case 'role':
      return oneOf(ROLES, m.role) ? { t: 'role', role: m.role } : null;
    case 'name':
      return cleanName(m.name) ? { t: 'name', name: cleanName(m.name) } : null;
    case 'skin':
      return typeof m.skin === 'string' && /^[a-z]{1,16}$/.test(m.skin) ? { t: 'skin', skin: m.skin } : null;
    case 'region':
      return oneOf(REGIONS, m.region) ? { t: 'region', region: m.region } : null;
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

export interface LobbySeat { id: number; name: string; role: Role; ready: boolean; connected: boolean; skin: string; host: boolean }
export interface LobbyInfo { code: string; phase: 'lobby' | 'play' | 'over'; region: Region; seats: LobbySeat[]; countdown: number | null }
export type ErrorCode = 'full' | 'running' | 'missing' | 'version' | 'token' | 'rate' | 'bad';
export type SaveState = 'saved' | 'failed' | 'off';
export type ServerMsg =
  | { t: 'welcome'; you: number; rk: string; lobby: LobbyInfo; playing: boolean }
  | { t: 'lobby'; lobby: LobbyInfo }
  | { t: 'start'; region: Region; seed: number; n: number; seats: { id: number; name: string; role: Role; skin: string }[] }
  | { t: 's'; d: Snapshot }
  | { t: 'over'; result: RunResult; why: LossReason; players: { id: number; name: string; role: Role; skin: string; stats: PlayerState['stats'] }[]; save: SaveState; runId: string }
  | { t: 'err'; code: ErrorCode }
  | { t: 'hb'; ts: number };

const PHASES: Phase[] = ['play', 'won', 'lost'];
const LOSSES: LossReason[] = ['', 'dark', 'faded'];
const LMODES = ['held', 'ground', 'air'] as const;
const SMODES: ShadowMode[] = ['prowl', 'windup', 'lunge', 'flee', 'stun', 'watched'];
const KINDS: ShadowKind[] = ['stalker', 'snuffer', 'mimic', 'tallow'];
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
      p.flasks, r0(p.hx), r0(p.hy), pct(p.revive), r1(p.shield), p.thread, r1(p.cd), p.seq, p.held, pct(p.free),
    ]),
    l: [r1(l.x), r1(l.y), r1(l.fuel), l.holder, LMODES.indexOf(l.mode), l.beam ? 1 : 0, r0(l.aim * 100), l.to, r0(l.tx), r0(l.ty), g.warmth],
    sh: g.shadows.map((q) => [q.id, KINDS.indexOf(q.kind), r0(q.x), r0(q.y), pct(Math.max(0, q.hp)), SMODES.indexOf(q.mode), r0(q.a * 100), q.skin, r1(Math.max(0, q.cool))]),
    b: [BMODES.indexOf(b.mode), r0(b.x), r0(b.y), r0(b.a * 100), b.round, pct(b.p), r1(b.daze), r1(b.tm), (b.on[0] ? 1 : 0) | (b.on[1] ? 2 : 0) | (b.fed[0] ? 4 : 0) | (b.fed[1] ? 8 : 0), r0(b.ma[0] * 100), r0(b.ma[1] * 100)],
    m: g.memories,
    bc: pct(g.beacon),
  };
  if (full) {
    s.o = g.obstacles.map((o) => [o.solved ? 1 : 0, pct(o.progress), o.planks, o.on.reduce((a, v, i) => a | (v ? 1 << i : 0), 0), r1(o.hx), r1(o.hy), o.grabbers, r0(o.ma * 100), o.fed ? 1 : 0]);
    s.tr = g.traps.map((t) => (t.cool > 0 ? 1 : 0) | (t.seen > 0 ? 2 : 0));
    s.it = g.pickups.map((k) => [r0(k.x), r0(k.y), k.taken ? 1 : 0, r1(Math.max(0, k.seen))]);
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
  v.shadows = s.sh.map((q) => ({ id: q[0], kind: KINDS[q[1]], x: q[2], y: q[3], hp: q[4] / 200, mode: SMODES[q[5]], a: q[6] / 100, skin: q[7], cool: q[8], tm: 0 }));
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
  return JSON.stringify({ ...rest, n: level.n });
}
export function reviveGame(json: string, make: (region: Region, seed: number, n: number) => Level): GameState {
  const { n, ...rest } = JSON.parse(json) as Omit<GameState, 'level'> & { n: number };
  return { ...rest, level: make(rest.region, rest.seed, n) };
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
