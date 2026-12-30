import type { Emote, PingKind, Region, Role } from './constants';
import type { Flame } from './boons';
import type { Level, PickupKind } from './level';

export interface Cmd { seq: number; mx: number; my: number; aim: number; btn: number }

export interface PlayerState {
  id: number;
  name: string;
  role: Role;
  skin: string;
  hat: string;
  x: number; y: number; vx: number; vy: number;
  aim: number;
  /** 0 = full colour, 1 = gone. */
  fade: number;
  wisp: boolean;
  /** Where the keeper fell; light must reach it to bring them back. */
  hx: number; hy: number;
  revive: number;
  shield: number;
  /** Seconds of speed left after a catch. */
  dash: number;
  /** Partner slot of a light-thread, or -1. */
  thread: number;
  threadT: number;
  cd: number;
  flasks: number;
  plank: boolean;
  grab: boolean;
  lit: boolean;
  /** Caught: a shadow's id, or minus (trap index + 1). 0 when free. */
  held: number;
  free: number;
  /** When act was last pressed, for perfect catches. */
  actAt: number;
  acting: boolean;
  connected: boolean;
  /** Played by a bot. */
  bot: boolean;
  idle: number;
  seq: number;
  lastBtn: number;
  stats: { revives: number; catches: number; fuel: number; banished: number; memories: number; freed: number };
}
export interface LanternState {
  x: number; y: number;
  fuel: number;
  holder: number;
  /** 'held' | 'ground' | 'air' */
  mode: 'held' | 'ground' | 'air';
  beam: boolean;
  aim: number;
  tx: number; ty: number;
  to: number;
  fromX: number; fromY: number;
  /** Who threw it. */
  by: number;
  /** What this flight has already struck. */
  hit: number[];
}
export type ShadowMode = 'prowl' | 'windup' | 'lunge' | 'flee' | 'stun' | 'watched' | 'follow' | 'chase' | 'drag';
export interface ShadowState { id: number; kind: ShadowKind; x: number; y: number; hp: number; mode: ShadowMode; tm: number; a: number; cool: number; /** The keeper a false friend is copying. */ skin: number; plan: Plan }
/** What Tallow is doing: nothing special, being watched, following one keeper, the chase, or played by a person. */
export type Plan = 'none' | 'watch' | 'follow' | 'chase' | 'human';
export type ShadowKind = 'stalker' | 'snuffer' | 'mimic' | 'tallow' | 'frog';
/** A person playing Tallow. */
export interface HunterState { id: number; name: string; x: number; y: number; vx: number; vy: number; aim: number; seq: number; lastBtn: number; connected: boolean; bot: boolean; grabCd: number; shadeCd: number; blinkCd: number; hide: number; caught: number; /** How long he has been stared at, and how long he can move regardless. */ nerve: number; loose: number }
export interface Vote { opts: number[]; t: number; picks: Record<number, number> }
export interface TrapState { x: number; y: number; cool: number; seen: number }
export interface ObstacleState {
  solved: boolean;
  progress: number;
  planks: number;
  on: boolean[];
  /** Heavy object position. */
  hx: number; hy: number;
  grabbers: number;
  /** Mirror angle and whether a beam is feeding it. */
  ma: number;
  fed: boolean;
  /** chimes: when each bell last rang. */
  rung: number[];
}
export interface PickupState { i: number; kind: PickupKind; x: number; y: number; taken: boolean; hidden: boolean; seen: number }
export type BossMode = 'sleep' | 'roam' | 'windup' | 'charge' | 'dazed' | 'under' | 'gone';
export interface BossState {
  mode: BossMode;
  x: number; y: number; a: number;
  round: number;
  /** Progress in the current phase, 0..1. */
  p: number;
  daze: number;
  tm: number;
  on: boolean[];
  ma: number[];
  fed: boolean[];
}
export type Phase = 'play' | 'won' | 'lost';
export type LossReason = '' | 'dark' | 'faded';

export type GameEvent =
  | { k: 'catch' | 'throw' | 'pickup' | 'drop' | 'feed' | 'refuse' | 'wisp' | 'revive' | 'ability' | 'plank' | 'memory' | 'grab' | 'flask'; p: number; x: number; y: number; n?: number }
  | { k: 'grabbed' | 'freed' | 'taken' | 'perfect'; p: number; x: number; y: number; n?: number }
  | { k: 'hush' | 'hushend' | 'sent' | 'frog' | 'chase' | 'escaped' | 'blink' | 'strike' | 'flash' | 'spotted' | 'slip'; x: number; y: number }
  | { k: 'letgo' | 'dragged' | 'unmask' | 'haunt' | 'press' | 'wrong' | 'chime' | 'flame'; p: number; x: number; y: number; n?: number }
  | { k: 'campfire' }
  | { k: 'boon'; n: number; from: 'vote' | 'relic' }
  | { k: 'solved'; o: number; x: number; y: number }
  | { k: 'banish' | 'lunge' | 'snuff'; x: number; y: number }
  | { k: 'bosswake' | 'bosshit' | 'bossdaze' | 'bossdown' | 'bosscharge' | 'drift'; x: number; y: number }
  | { k: 'ping'; p: number; x: number; y: number; kind: PingKind }
  | { k: 'emote'; p: number; e: Emote }
  | { k: 'won' | 'lost'; why: LossReason };

/** The part of the world that clients (and bots) can see. */
export interface GameView {
  level: Level;
  t: number;
  tick: number;
  phase: Phase;
  loss: LossReason;
  players: PlayerState[];
  lantern: LanternState;
  shadows: ShadowState[];
  obstacles: ObstacleState[];
  pickups: PickupState[];
  boss: BossState;
  traps: TrapState[];
  /** Grows with every catch between friends: a wider light and a calmer flame. */
  warmth: number;
  flame: Flame;
  boons: number[];
  vote: Vote | null;
  flashCd: number;
  /** Bowls in side rooms and the flame each now holds. */
  bowls: Flame[];
  /** Fresh paint. Only the server keeps it; clients see `lit`. */
  paint: { x: number; y: number; r: number; t: number }[];
  hunter: HunterState | null;
  /** Beacon relight progress, 0..1. */
  beacon: number;
  memories: number;
}
export interface GameState extends GameView {
  region: Region;
  seed: number;
  rng: number;
  nextShadow: number;
  nextHunt: number;
  hunts: number;
  warmT: number;
  perfectAt: number;
  luckUsed: boolean;
  frogDone: boolean;
  blinked: boolean;
  nextId: number;
  events: GameEvent[];
  /** Bumped whenever pickups or obstacles change, so they are only sent when needed. */
  rev: number;
}
