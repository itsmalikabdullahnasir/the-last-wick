import type { Difficulty, Emote, Need, PingKind, Region, Role } from './constants';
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
  /** When act was last let go. */
  offAt: number;
  acting: boolean;
  connected: boolean;
  /** Played by a bot. */
  bot: boolean;
  idle: number;
  seq: number;
  lastBtn: number;
  /** Seconds left on a hand candle. */
  candle: number;
  /** The place this keeper chose at the fire, or -1. */
  site: number;
  /** On a raft: the place's index plus one. */
  ride: number;
  /** How long the ground under them has been gone, and the last safe spot they stood on. */
  slip: number;
  /** What they are calling for, and for how much longer. */
  need: Need; needT: number;
  sx: number; sy: number;
  stats: Stats;
}
export interface Stats {
  revives: number; catches: number; fuel: number; banished: number; memories: number; freed: number;
  throws: number; dragged: number; fetched: number; helped: number; watched: number; dark: number; combos: number; torches: number;
}
export const freshStats = (): Stats => ({ revives: 0, catches: 0, fuel: 0, banished: 0, memories: 0, freed: 0, throws: 0, dragged: 0, fetched: 0, helped: 0, watched: 0, dark: 0, combos: 0, torches: 0 });
/** What is going on at one of the places. Each kind uses these in its own way. */
export interface SiteState {
  done: boolean;
  /** Bits: plates pressed, levers thrown, sluices open. */
  on: number;
  /** The wheel's angle, or how high the ink has risen. */
  a: number;
  p: number;
  step: number;
  x: number; y: number;
  t: number;
}
export type Surprise = 'none' | 'storm' | 'blackout' | 'thief';
export interface Ward { x: number; y: number; r: number; t: number; bright: boolean }
export interface FireWall { x1: number; y1: number; x2: number; y2: number; t: number }
export interface LanternState {
  x: number; y: number;
  fuel: number;
  holder: number;
  /** 'taken': Tallow has it. */
  mode: 'held' | 'ground' | 'air' | 'taken';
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
export type Plan = 'none' | 'watch' | 'follow' | 'chase' | 'human' | 'thief';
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
  | { k: 'campfire' | 'plan' | 'storm' | 'blackout' | 'calm' | 'escape' }
  | { k: 'again'; n: number }
  | { k: 'candle' | 'candleout' | 'torch' | 'piece' | 'tumble' | 'splash' | 'lever' | 'door' | 'wheel' | 'ward' | 'yank' | 'sign' | 'grip' | 'row' | 'gutter' | 'stolen' | 'wonback' | 'brazier'; p: number; x: number; y: number; n?: number }
  | { k: 'combo'; n: number; p: number; x: number; y: number }
  | { k: 'guardwake' | 'guardhit' | 'guardroar'; x: number; y: number; n?: number }
  | { k: 'boon'; n: number; from: 'vote' | 'relic' }
  | { k: 'solved'; o: number; x: number; y: number }
  | { k: 'banish' | 'lunge' | 'snuff'; x: number; y: number }
  | { k: 'bosswake' | 'bosshit' | 'bossdaze' | 'bossdown' | 'bosscharge' | 'drift'; x: number; y: number }
  | { k: 'ping'; p: number; x: number; y: number; kind: PingKind }
  /** Let go at just the right moment. */
  | { k: 'sweet'; what: 'pin' | 'rope' | 'bell' | 'thief' | 'free'; p: number; x: number; y: number }
  | { k: 'need'; p: number; need: Need; x: number; y: number }
  | { k: 'emote'; p: number; e: Emote }
  | { k: 'won' | 'lost'; why: LossReason };

/** The part of the world that clients (and bots) can see. */
export interface GameView {
  level: Level;
  difficulty: Difficulty;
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
  /** At a campfire: who goes where. */
  plan: { t: number; picks: Record<number, number> } | null;
  sites: SiteState[];
  doors: boolean[];
  /** Seconds each torch still burns. */
  torches: number[];
  /** The last campfire reached, by the obstacle it comes before. */
  camped: number;
  tries: number;
  wards: Ward[];
  fires: FireWall[];
  /** Seconds that hidden signs stay visible to everyone. */
  sign: number;
  surprise: Surprise;
  surpriseT: number;
  /** Seconds since the beacon was lit and the ground began to go, or -1. */
  escape: number;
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
  surprised: boolean;
  areaAt: number;
  frogDone: boolean;
  blinked: boolean;
  nextId: number;
  events: GameEvent[];
  /** Bumped whenever pickups or obstacles change, so they are only sent when needed. */
  rev: number;
}
