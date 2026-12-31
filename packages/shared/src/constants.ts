/** Tunable game rules. Everything here is shared by the server, the client's prediction and the tests. */
export const PROTOCOL_VERSION = 6;

export const TILE = 48;
export const ROWS = 26;
/** Height of a full night, with places above and below the road. */
export const FULL_ROWS = 58;
export const TICK_RATE = 20;
export const DT = 1 / TICK_RATE;
export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;
export const RECONNECT_SECONDS = 60;

export const PLAYER_HALF = 14;
export const PLAYER_SPEED = 176;
export const HOLDER_SPEED = 0.74;
export const WISP_SPEED = 1.35;

/** Seconds a keeper lasts outside the light before becoming a wisp. */
export const FADE_SECONDS = 8;
export const MOTH_FADE_SECONDS = 14;
export const RECOVER_SECONDS = 2;
export const REVIVE_SECONDS = 2.5;

export const FUEL_MAX = 100;
/** Seconds a full lantern lasts at the 2-player burn rate. */
export const FUEL_SECONDS = 185;
export const FLASK_FUEL = 28;
export const LIGHT_MIN = 125;
export const LIGHT_MAX = 300;
export const BEAM_LENGTH = 480;
export const BEAM_HALF_ANGLE = 0.24;
export const BEAM_BURN = 1.7;
export const BEAM_AMBIENT = 0.62;

export const THROW_RANGE = 450;
export const THROW_SPEED = 470;
/** A throw finds a friend within this angle of your aim. Friends this near are found whatever the aim. */
export const THROW_CONE = 0.85;
export const THROW_NEAR = 210;
export const PASS_RANGE = 95;
export const PICKUP_RANGE = 34;
export const REACH = 74;
export const HOLDER_IDLE_SECONDS = 25;
export const LAMP_RADIUS = 125;

/** Until the first gate opens the night is kind: the flame burns slowly, fading takes longer and the worst things stay away. */
export const FIRST_BURN = 0.5;
export const FIRST_FADE = 1.6;
export const FIRST_CALM_SECONDS = 70;

/** Tallow stands still while somebody awake is facing him from within this range and angle. */
export const WATCH_RANGE = 580;
export const WATCH_HALF = 0.62;
export const HUNT_SECONDS = 30;
export const TRAP_REACH = 25;
/** How far one kick gets somebody who is caught. */
export const FREE_PRESS = 0.08;
/** Speed after catching a throw. */
export const DASH_SECONDS = 2;
export const DASH_SPEED = 1.5;
export const DASH_HOLDER = 1.25;
/** Fresh paint keeps a keeper safe for this long after the light has moved on. */
export const PAINT_SECONDS = 4;
export const FLASH_COST = 16;
export const FLASH_RADIUS = 340;
export const FLASH_COOLDOWN = 11;
export const STRIKE_REACH = 48;
/** How long Tallow drags somebody before the dark has them. */
export const DRAG_SECONDS = 8;
export const DRAG_SPEED = 76;
export const FOLLOW_SECONDS = 15;
export const WISP_HAUNT = 150;
export const WISP_COOLDOWN = 6;
export const CHAIN_REACH = 172;
export const VOTE_SECONDS = 15;

export const WARMTH_MAX = 5;
export const WARMTH_SECONDS = 24;

/** A small candle lit from the lantern, for whoever leaves it. It only burns down away from the big light. */
export const CANDLE_SECONDS = 65;
export const CANDLE_RADIUS = 104;
export const CANDLE_LOW = 14;
export const CANDLE_COST = 2;
export const TORCH_RADIUS = 135;
export const TORCH_REACH = 110;
/** A campfire keeps people safe and slowly fills the lantern. */
export const CAMP_RADIUS = 165;
export const CAMP_FILL = 5;
export const PLAN_SECONDS = 45;
/** A piece from one of the places is heavy. */
export const PIECE_SPEED = 0.76;
export const WARD_SECONDS = 5;
export const WARD_WALL = 125;
export const FIRE_SECONDS = 7;
export const SIGN_SECONDS = 7;
/** The final run: a head start, then the ground goes at this speed. */
export const ESCAPE_HEAD = 4.5;
export const ESCAPE_SPEED = 112;

export const THREAD_RANGE = 340;
export const THREAD_BREAK = 460;
export const THREAD_SECONDS = 12;
export const WARD_RADIUS = 250;
export const SHIELD_SECONDS = 5;
export const REVEAL_RADIUS = 540;
export const REVEAL_SECONDS = 10;
export const EMBER_THROW_RANGE = 400;

export const ROLES = ['ember', 'weaver', 'warden', 'moth'] as const;
export type Role = (typeof ROLES)[number];

export const REGIONS = ['forest', 'library', 'mountain', 'carnival', 'cellar'] as const;
export type Region = (typeof REGIONS)[number];

export const ABILITY_COOLDOWN: Record<Role, number> = { ember: 1.2, weaver: 14, warden: 9, moth: 12 };

/** What each keeper weighs on the old scale, and what the scale wants to see. */
export const ROLE_WEIGHT: Record<Role, number> = { moth: 1, weaver: 2, ember: 3, warden: 4 };
export const STONE_WEIGHTS = [1, 2, 3, 5] as const;
export const SCALE_GOAL = 12;

/** Seconds that things take while they are held, for one pair of hands. */
export const HOLD = { free: 0.9, thief: 2.4, pin: 1.6, pinPair: 1.2, rope: 7, mirror: 4, beacon: 2.6, bell: 3, /** How long a call for help stays up. */ need: 9 } as const;
/** The bright part of the circle. Letting go inside it finishes the work at once, with a bonus. */
export const SWEET = [0.68, 0.93] as const;

/** Things a keeper can call for with one key. */
export const NEEDS = ['friend', 'light', 'fuel', 'loose', 'revive', 'turn', 'behind', 'look'] as const;
export type Need = (typeof NEEDS)[number];

/** How hard the night is. The one who opened the room chooses. */
export const DIFFICULTIES = ['story', 'normal', 'nightmare'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export interface Ease {
  /** How fast the lantern burns, and how much longer people last in the dark. */
  burn: number; fade: number;
  /** How many monsters at once, how long between them, and how long between hunts. */
  cap: number; every: number; hunt: number;
  /** What a blow costs, and how fast big things and falling ground move. */
  sting: number; pace: number;
  /** Pieces the first gate asks for, and how often the last fire takes everyone back. */
  pieces: number; tries: number;
  /** Seconds the Gatekeeper reels after each pin. */
  reel: number;
  score: number;
}
export const EASE: Record<Difficulty, Ease> = {
  story: { burn: 0.42, fade: 2, cap: 0.5, every: 2, hunt: 1.9, sting: 0.5, pace: 0.72, pieces: 2, tries: 99, reel: 2.2, score: 0.6 },
  normal: { burn: 0.66, fade: 1.4, cap: 0.7, every: 1.5, hunt: 1.4, sting: 0.7, pace: 0.86, pieces: 2, tries: 4, reel: 1.1, score: 1 },
  nightmare: { burn: 1, fade: 1, cap: 1, every: 1, hunt: 1, sting: 1, pace: 1, pieces: 3, tries: 2, reel: 0, score: 1.5 },
};

export const EMOTES = ['cheer', 'thanks', 'sorry', 'laugh'] as const;
export type Emote = (typeof EMOTES)[number];
export const PINGS = ['here', 'danger', 'fuel', 'help', 'throw', 'wait', 'behind'] as const;
export type PingKind = (typeof PINGS)[number];

export const BTN = { ACT: 1, ABILITY: 2, BEAM: 4, THROW: 8, DROP: 16 } as const;
export const BTN_MASK = 31;

export interface Tuning {
  burn: number;
  shadowCap: number;
  spawnEvery: number;
  flasksPerSection: number;
  planks: number;
  /** Rune shards that wake plates and mirrors. */
  shards: number;
  plates: number;
}

/** Difficulty follows the number of keepers, so two players never face a four-player night. */
export function tuningFor(n: number): Tuning {
  if (n <= 2) return { burn: 1, shadowCap: 2, spawnEvery: 15, flasksPerSection: 3, planks: 2, shards: 2, plates: 2 };
  if (n === 3) return { burn: 1.12, shadowCap: 4, spawnEvery: 12, flasksPerSection: 3, planks: 3, shards: 2, plates: 2 };
  return { burn: 1.25, shadowCap: 5, spawnEvery: 9.5, flasksPerSection: 4, planks: 4, shards: 3, plates: 3 };
}

/** When a role is missing its duty is softened, so any 2 or 3 roles can finish a run. */
export interface Echoes {
  flaskBonus: number;
  crankBoost: number;
  fearBonus: number;
  glimmer: boolean;
}
export function echoesFor(roles: readonly Role[]): Echoes {
  const has = (r: Role) => roles.includes(r);
  return {
    flaskBonus: has('ember') ? 0 : 8,
    crankBoost: has('weaver') ? 1 : 1.5,
    fearBonus: has('warden') ? 1 : 1.25,
    glimmer: !has('moth'),
  };
}
export function flaskCapacity(role: Role, n: number): number {
  if (role === 'ember') return n <= 2 ? 4 : 3;
  return n <= 2 ? 2 : 1;
}

export function lightRadius(fuel: number): number {
  if (fuel <= 0) return 0;
  return LIGHT_MIN + (LIGHT_MAX - LIGHT_MIN) * Math.sqrt(Math.min(1, fuel / FUEL_MAX));
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** mulberry32 as a pure step, so the random state can live inside the saved game state. */
export function rngNext(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}
export function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    const [v, n] = rngNext(s);
    s = n;
    return v;
  };
}

/** Drowned Library: 0 = low water, 1 = high water. */
export function tideAt(region: Region, t: number): number {
  if (region !== 'library') return 0;
  const p = (t % 40) / 40;
  if (p < 0.45) return 0;
  if (p < 0.55) return (p - 0.45) * 10;
  if (p < 0.9) return 1;
  return (1 - p) * 10;
}

/** Hushed Carnival: moving floors push one way, rest, then push the other. */
export function beltAt(t: number, row: number): number {
  const p = (t % 12) / 12;
  const s = p < 0.42 ? 1 : p < 0.5 ? 0 : p < 0.92 ? -1 : 0;
  return s * (row % 2 ? 1 : -1);
}

/** Glass Mountain: strength 0..1 and direction of the current gust. */
export function gustAt(region: Region, seed: number, t: number): { s: number; a: number } {
  if (region !== 'mountain') return { s: 0, a: 0 };
  const period = 17;
  const k = Math.floor(t / period);
  const p = t - k * period;
  const [r] = rngNext(seed + k * 7919);
  const a = r * Math.PI * 2;
  if (k === 0 || p < 10) return { s: 0, a };
  const q = (p - 10) / 7;
  return { s: Math.sin(Math.min(1, q) * Math.PI), a };
}
