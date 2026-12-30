import { ROWS, TILE, clamp, makeRng, tuningFor, type Region } from './constants';
import { FLAMES, type Flame } from './boons';
import { OMENS, omenOf, type Omen } from './story';

export const T = { WALL: 0, FLOOR: 1, CHASM: 2, GATE: 3, STONES: 4, BRIDGE: 5, BRAMBLE: 6, SHALLOW: 7, ICE: 8, /** Solid, but drawn as open ground: the foot of the beacon. */ BLOCK: 9, /** Carnival floors that carry you along. */ BELT: 10, /** Cold wax: slow going unless the light softens it. */ WAX: 11 } as const;

export type ObstacleKind = 'plates' | 'bridge' | 'relay' | 'heavy' | 'mirrors' | 'code' | 'chain' | 'chimes' | 'chase';
export interface Pt { x: number; y: number }
export interface ObstacleDef {
  i: number;
  kind: ObstacleKind;
  /** Centre of the way through, in world pixels. */
  x: number;
  y: number;
  /** Everything right of this is beyond the obstacle until it is solved. */
  limitX: number;
  near: Pt;
  far: Pt;
  /** plates: pads. bridge: rope cranks. mirrors: [mirror]. heavy: [socket]. */
  stations: Pt[];
  seals: Pt[];
  sealAngle: number;
  heavy: Pt | null;
  planks: number;
  /** code: which stones to press, in order. */
  code: number[];
  /** chase: crossing this line wakes him. */
  startX: number;
}
export type PickupKind = 'flask' | 'plank' | 'memory' | 'relic';
/** Optional rooms off the road. The lantern struggles there. */
export interface RoomDef { x: number; y: number; r: number; kind: 'bowl' | 'relic'; flame: Flame }
export interface PickupDef { kind: PickupKind; x: number; y: number; hidden: boolean; section: number; /** Which memory this is. */ note: number }
export type BossKind = 'stag' | 'eel' | 'moth' | 'master' | 'tallow';
export interface Level {
  region: Region;
  seed: number;
  n: number;
  w: number;
  h: number;
  tiles: Uint8Array;
  owner: Int8Array;
  obstacles: ObstacleDef[];
  pickups: PickupDef[];
  start: Pt;
  beacon: Pt;
  arena: { x: number; y: number; r: number };
  boss: BossKind;
  bossStations: Pt[];
  /** Puddles with something in them. */
  traps: Pt[];
  rooms: RoomDef[];
  omen: Omen;
  tutorial: boolean;
}

export const BOSS_OF: Record<Region, BossKind> = { forest: 'stag', library: 'eel', mountain: 'moth', carnival: 'master', cellar: 'tallow' };
/** Each region leans on its own mix; the first obstacle is always a gentle one. */
const POOLS: Record<Region, { first: ObstacleKind; rest: ObstacleKind[] }> = {
  forest: { first: 'plates', rest: ['bridge', 'heavy', 'relay', 'chain', 'chimes', 'mirrors'] },
  library: { first: 'bridge', rest: ['mirrors', 'heavy', 'relay', 'code', 'plates', 'chimes'] },
  mountain: { first: 'relay', rest: ['mirrors', 'plates', 'heavy', 'bridge', 'chain', 'code'] },
  carnival: { first: 'chimes', rest: ['code', 'plates', 'relay', 'heavy', 'mirrors', 'chain'] },
  cellar: { first: 'chain', rest: ['chimes', 'relay', 'bridge', 'code', 'mirrors', 'heavy'] },
};
/** The chase always comes here: late enough to know him, early enough to breathe before the finale. */
const CHASE_AT = 5;

const SECTION_W = 27;
const CHASE_W = 74;
const widthOf = (k: ObstacleKind) => (k === 'chase' ? CHASE_W : SECTION_W);
const ARENA_W = 30;
const at = (c: number, r: number): Pt => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE });

export function generateLevel(region: Region, seed: number, n: number, kindsOverride?: ObstacleKind[]): Level {
  for (let attempt = 0; attempt < 40; attempt++) {
    const lv = build(region, seed, seed + attempt * 101, n, kindsOverride);
    if (connected(lv)) return lv;
  }
  throw new Error(`No connected layout for ${region}/${seed}`);
}

function build(region: Region, seed: number, layoutSeed: number, n: number, kindsOverride?: ObstacleKind[]): Level {
  const rnd = makeRng(layoutSeed * 2654435761);
  const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const tune = tuningFor(n);

  let kinds: ObstacleKind[];
  if (kindsOverride) kinds = kindsOverride;
  else {
    const pool = POOLS[region];
    const rest = [...pool.rest];
    // Shuffle until no obstacle repeats back to back.
    for (let tries = 0; tries < 60; tries++) {
      for (let i = rest.length - 1; i > 0; i--) {
        const j = ri(0, i);
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      if ([pool.first, ...rest].every((k, i, all) => i === 0 || all[i - 1] !== k)) break;
    }
    kinds = [pool.first, ...rest];
    kinds.splice(CHASE_AT, 0, 'chase');
  }

  const xs = kinds.map((_, i) => kinds.slice(0, i).reduce((a, k) => a + widthOf(k), 0));
  const road = kinds.reduce((a, k) => a + widthOf(k), 0);
  const w = road + ARENA_W;
  const h = ROWS;
  const tiles = new Uint8Array(w * h);
  const owner = new Int8Array(w * h).fill(-1);
  const inside = (c: number, r: number) => c >= 1 && r >= 1 && c < w - 1 && r < h - 1;
  const set = (c: number, r: number, t: number, o = -1) => {
    if (inside(c, r)) {
      tiles[r * w + c] = t;
      owner[r * w + c] = o;
    }
  };
  const disc = (c: number, r: number, rad: number, wobble = 0.9) => {
    const ph = rnd() * 6.28;
    for (let y = Math.floor(r - rad - 1); y <= r + rad + 1; y++)
      for (let x = Math.floor(c - rad - 1); x <= c + rad + 1; x++) {
        const a = Math.atan2(y - r, x - c);
        const rr = rad + Math.sin(a * 3 + ph) * 0.5 * wobble + Math.sin(a * 5 - ph) * 0.35 * wobble;
        if (Math.hypot(x - c, y - r) <= rr) set(x, y, T.FLOOR);
      }
  };
  const corridor = (c0: number, r0: number, c1: number, r1: number, rad: number) => {
    const steps = Math.ceil(Math.hypot(c1 - c0, r1 - r0)) + 1;
    for (let i = 0; i <= steps; i++) disc(c0 + ((c1 - c0) * i) / steps, r0 + ((r1 - r0) * i) / steps, rad, 0.4);
  };

  const obstacles: ObstacleDef[] = [];
  const pickups: PickupDef[] = [];
  const nooks: { c: number; r: number; s: number; mouth: [number, number] }[] = [];
  let rowIn = ri(10, 15);
  const start = at(4, rowIn);
  disc(4, rowIn, 3.4);
  const exits: number[] = [];

  // Pass 1: carve caves.
  /** Points along the chase, used to scatter things to trip on. */
  const run: [number, number][] = [];
  kinds.forEach((kind, s) => {
    const x0 = xs[s];
    const rowOut = clamp(rowIn + ri(-5, 5), 9, h - 10);
    exits.push(rowOut);
    if (kind === 'chase') {
      // One long winding road and nowhere to hide.
      let c = x0 + 1;
      let r = rowIn;
      const legs = Math.floor((CHASE_W - 11) / 7);
      for (let k = 1; k <= legs; k++) {
        const nc = x0 + 1 + k * 7;
        const nr = k === legs ? rowOut : clamp(r + (rnd() < 0.5 ? -1 : 1) * ri(3, 6), 6, h - 7);
        corridor(c, r, nc, nr, 2.5);
        run.push([nc, nr], [Math.round((c + nc) / 2), Math.round((r + nr) / 2)]);
        c = nc;
        r = nr;
      }
      corridor(c, r, x0 + CHASE_W - 6, rowOut, 2.6);
      disc(x0 + CHASE_W - 8, rowOut, 4.3);
      rowIn = rowOut;
      return;
    }
    const mid = x0 + ri(7, 10);
    const midRow = clamp(Math.round((rowIn + rowOut) / 2) + ri(-3, 3), 7, h - 8);
    corridor(x0 + 1, rowIn, mid, midRow, 2.3);
    disc(mid, midRow, ri(4, 5));
    corridor(mid, midRow, x0 + 17, rowOut, 2.4);
    disc(x0 + 16, rowOut, 6.2);
    const spots: [number, number][] = [
      [mid + ri(-3, 0), clamp(midRow - ri(7, 9), 4, h - 5)],
      [mid + ri(0, 4), clamp(midRow + ri(7, 9), 4, h - 5)],
      [x0 + ri(13, 17), clamp(rowOut + (rnd() < 0.5 ? -1 : 1) * ri(8, 10), 4, h - 5)],
    ];
    for (const [c, r] of spots) {
      const fromC = c < x0 + 12 ? mid : x0 + 16;
      const fromR = c < x0 + 12 ? midRow : rowOut;
      corridor(fromC, fromR, c, r, 1.15);
      disc(c, r, ri(2, 3));
      nooks.push({ c, r, s, mouth: [Math.round((fromC + c) / 2), Math.round((fromR + r) / 2)] });
    }
    rowIn = rowOut;
  });

  // Arena.
  const ax = road + 14;
  const ay = clamp(rowIn, 12, h - 13);
  corridor(road - 1, rowIn, ax - 6, ay, 2.4);
  disc(ax, ay, 10.4, 0.5);

  // Region terrain, before the obstacles stamp over it.
  const ph1 = rnd() * 10;
  const ph2 = rnd() * 10;
  const field = (c: number, r: number) => Math.sin(c * 0.55 + ph1) + Math.sin(r * 0.7 + ph2) + Math.sin((c + r) * 0.33 + ph1) + Math.sin((c - r) * 0.41);
  if (region !== 'forest') {
    const t = { library: T.SHALLOW, mountain: T.ICE, carnival: T.BELT, cellar: T.WAX }[region];
    const cut = { library: 0.55, mountain: 0.85, carnival: 1.0, cellar: 0.8 }[region];
    for (let r = 1; r < h - 1; r++)
      for (let c = 9; c < w - 1; c++) if (tiles[r * w + c] === T.FLOOR && field(c, r) > cut) tiles[r * w + c] = t;
  } else {
    for (const k of nooks) {
      if (rnd() < 0.3) continue;
      for (let r = k.mouth[1] - 1; r <= k.mouth[1] + 1; r++)
        for (let c = k.mouth[0] - 2; c <= k.mouth[0] + 2; c++)
          if (inside(c, r) && tiles[r * w + c] === T.FLOOR) tiles[r * w + c] = T.BRAMBLE;
    }
  }

  // Pass 2: obstacles.
  kinds.forEach((kind, s) => {
    const x0 = xs[s];
    const gr = exits[s];
    const end = x0 + widthOf(kind);
    const def: ObstacleDef = {
      i: s, kind, x: 0, y: (gr + 0.5) * TILE, limitX: 0, near: at(end - 9, gr), far: at(end + 1, gr),
      stations: [], seals: [], sealAngle: 0, heavy: null, planks: 0, code: [], startX: 0,
    };
    const flat = (c0: number, c1: number, r0: number, r1: number) => {
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) set(c, r, T.FLOOR);
    };
    if (kind === 'bridge' || kind === 'relay') {
      const b0 = end - 7;
      const b1 = end - 3;
      for (let r = 0; r < h; r++)
        for (let c = b0 - 1; c <= b1 + 1; c++) {
          const edge = c === b0 - 1 || c === b1 + 1;
          if (edge) {
            if (Math.abs(r - gr) <= 5) set(c, r, T.FLOOR);
            else set(c, r, T.WALL);
          } else if (r > 0 && r < h - 1 && Math.abs(r - gr) <= 8) set(c, r, T.CHASM);
          else set(c, r, T.WALL);
        }
      flat(b0 - 4, b0 - 1, gr - 4, gr + 4);
      flat(b1 + 1, b1 + 3, gr - 2, gr + 2);
      for (let r = gr - 1; r <= gr + 1; r++)
        for (let c = b0; c <= b1; c++) set(c, r, kind === 'bridge' ? T.BRIDGE : T.STONES, s);
      def.x = ((b0 + b1 + 1) / 2) * TILE;
      def.limitX = b0 * TILE;
      def.near = at(b0 - 2, gr);
      def.far = at(b1 + 2, gr);
      if (kind === 'bridge') {
        // With only two keepers one of them holds the light, so the ropes hang closer together.
        const reach = n === 2 ? 3 : 4;
        def.stations = [at(b0 - 2, gr - reach), at(b0 - 2, gr + reach)];
        def.planks = tune.planks;
      }
    } else {
      const g0 = end - 3;
      for (let r = 0; r < h; r++)
        for (let c = g0; c <= g0 + 1; c++) set(c, r, Math.abs(r - gr) <= 1 ? T.GATE : T.WALL, Math.abs(r - gr) <= 1 ? s : -1);
      flat(g0 - 3, g0 - 1, gr - 1, gr + 1);
      flat(g0 + 2, g0 + 4, gr - 1, gr + 1);
      def.x = (g0 + 1) * TILE;
      def.limitX = g0 * TILE;
      def.near = at(g0 - 2, gr);
      def.far = at(g0 + 3, gr);
      const cx = end - 11;
      if (kind === 'chase') {
        def.startX = (x0 + 7) * TILE;
        flat(g0 - 5, g0 - 1, gr - 2, gr + 2);
        obstacles.push(def);
        return;
      }
      if (kind !== 'heavy') def.planks = tune.shards;
      if (kind === 'plates') {
        const pads: [number, number][] = n === 2 ? [[cx, gr - 4], [cx, gr + 4]] : [[cx, gr - 5], [cx, gr + 5], [cx - 6, gr]];
        for (const [c, r] of pads.slice(0, tune.plates)) {
          flat(c - 1, c + 1, r - 1, r + 1);
          corridor(cx, gr, c, r, 1.3);
          def.stations.push(at(c, r));
        }
      } else if (kind === 'code') {
        // A tablet only one can read, and stones only the others can press.
        disc(cx, gr, 6, 0.3);
        def.stations = [at(cx - 5, gr), at(cx - 1, gr - 4), at(cx + 3, gr - 3), at(cx + 3, gr + 3), at(cx - 1, gr + 4)];
        const pick = [0, 1, 2, 3];
        for (let i = 3; i > 0; i--) {
          const j = ri(0, i);
          [pick[i], pick[j]] = [pick[j], pick[i]];
        }
        def.code = pick.slice(0, n >= 4 ? 4 : 3);
      } else if (kind === 'chain') {
        // Light can be handed along a line of keepers, but only so far from hand to hand.
        const span = n === 2 ? 300 : n === 3 ? 440 : 560;
        const seal = at(g0 - 4, gr);
        const font = { x: seal.x - span, y: seal.y };
        corridor(Math.floor(font.x / TILE) - 2, gr, g0 - 3, gr, 2.8);
        def.stations = [font];
        def.seals = [seal];
      } else if (kind === 'chimes') {
        const reach = n === 2 ? 4 : 5;
        const bells: [number, number][] = [[cx, gr - reach], [cx, gr + reach], [cx - 6, gr]];
        for (const [c, r] of bells.slice(0, n >= 4 ? 3 : 2)) {
          flat(c - 1, c + 1, r - 1, r + 1);
          corridor(cx, gr, c, r, 1.3);
          def.stations.push(at(c, r));
        }
      } else if (kind === 'mirrors') {
        disc(cx, gr, 5.8, 0.3);
        def.stations = [at(cx, gr)];
        def.sealAngle = -0.35 - rnd() * 0.85;
        const m = def.stations[0];
        def.seals = [0, Math.PI / 2].map((o) => ({ x: m.x + Math.cos(def.sealAngle + o) * 200, y: m.y + Math.sin(def.sealAngle + o) * 200 }));
      } else {
        corridor(end - 17, gr, g0 - 3, gr, 2.6);
        def.stations = [at(g0 - 3, gr)];
        def.heavy = at(end - 16, gr);
      }
    }
    obstacles.push(def);
  });

  // Items sit in the nooks, outside safe light.
  const freeSpot = (c: number, r: number): Pt => {
    for (let k = 0; k < 30; k++) {
      const cc = c + ri(-2, 2);
      const rr = r + ri(-2, 2);
      const t = inside(cc, rr) ? tiles[rr * w + cc] : 0;
      if (t === T.FLOOR || t === T.SHALLOW || t === T.ICE) {
        const p = at(cc, rr);
        if (pickups.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 40)) return p;
      }
    }
    return at(c, r);
  };
  let note = 0;
  kinds.forEach((kind, s) => {
    if (kind === 'chase') {
      pickups.push({ kind: 'flask', ...at(xs[s] + CHASE_W - 9, exits[s] - 2), hidden: false, section: s, note: -1 });
      return;
    }
    const mine = nooks.filter((k) => k.s === s);
    for (let i = 0; i < tune.flasksPerSection; i++) {
      const k = mine[i % mine.length];
      pickups.push({ kind: 'flask', ...freeSpot(k.c, k.r), hidden: false, section: s, note: -1 });
    }
    for (let i = 0; i < obstacles[s].planks; i++) {
      const k = mine[(i + 1) % mine.length];
      pickups.push({ kind: 'plank', ...freeSpot(k.c, k.r), hidden: false, section: s, note: -1 });
    }
    const m = mine[ri(0, mine.length - 1)];
    pickups.push({ kind: 'memory', ...freeSpot(m.c, m.r), hidden: true, section: s, note: note++ });
  });
  for (let i = 0; i < 3 + n; i++) {
    const a = (i / (3 + n)) * Math.PI * 2 + 0.4;
    pickups.push({ kind: 'flask', ...freeSpot(Math.round(ax + Math.cos(a) * 8), Math.round(ay + Math.sin(a) * 8)), hidden: false, section: kinds.length, note: -1 });
  }

  const boss = BOSS_OF[region];
  const bossStations = boss === 'master' ? [at(ax - 4, ay - 4), at(ax + 2, ay - 5), at(ax + 2, ay + 5), at(ax - 4, ay + 4)] : boss === 'eel' ? [at(ax - 2, ay - (n === 2 ? 5 : 7)), at(ax - 2, ay + (n === 2 ? 5 : 7))] : boss === 'moth' ? [at(ax - 5, ay - 4), at(ax - 5, ay + 4)] : [];
  // Keep stations and the beacon plinth on dry, even ground.
  const beacon = at(ax + 7, ay);
  for (const p of [...bossStations, beacon]) {
    const c = Math.floor(p.x / TILE);
    const r = Math.floor(p.y / TILE);
    for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) set(x, y, T.FLOOR);
  }
  footing(tiles, w, beacon);

  // Side rooms are dug into solid wall, off the road, with a narrow way in.
  const rooms: RoomDef[] = [];
  const spare = [...FLAMES].filter((f) => f !== 'gold');
  for (let tries = 0; tries < 260 && rooms.length < 3; tries++) {
    const s = ri(1, kinds.length - 1);
    if (kinds[s] === 'chase' || rooms.some((q) => Math.abs(q.x - (xs[s] + 13) * TILE) < 14 * TILE)) continue;
    const c = xs[s] + ri(4, SECTION_W - 11);
    const r = rnd() < 0.5 ? ri(4, 6) : ri(h - 7, h - 5);
    let clear = true;
    for (let y = r - 4; y <= r + 4 && clear; y++) for (let x = c - 4; x <= c + 4; x++) if (inside(x, y) && tiles[y * w + x] !== T.WALL) clear = false;
    if (!clear) continue;
    let door: [number, number] | null = null;
    let bd = 10;
    for (let y = 2; y < h - 2; y++) for (let x = xs[s] + 2; x < xs[s] + SECTION_W - 9; x++) {
      const t = tiles[y * w + x];
      const d = Math.hypot(x - c, y - r);
      if ((t === T.FLOOR || t === T.SHALLOW || t === T.ICE || t === T.BELT || t === T.WAX) && d < bd) {
        bd = d;
        door = [x, y];
      }
    }
    if (!door) continue;
    disc(c, r, 2.7, 0.3);
    corridor(door[0], door[1], c, r, 0.9);
    const bowl = rooms.filter((q) => q.kind === 'bowl').length <= rooms.filter((q) => q.kind === 'relic').length;
    const p = at(c, r);
    rooms.push({ ...p, r: 3.6 * TILE, kind: bowl ? 'bowl' : 'relic', flame: bowl ? spare.splice(ri(0, spare.length - 1), 1)[0] : 'gold' });
    if (!bowl) pickups.push({ kind: 'relic', ...p, hidden: false, section: s, note: -1 });
    pickups.push({ kind: 'flask', ...at(c + 1, r + (r < h / 2 ? -1 : 1)), hidden: false, section: s, note: -1 });
  }

  // Puddles lie in open dark ground, well clear of anything the keepers must stand on.
  const omen = omenOf(seed);
  const keep: Pt[] = [start, ...obstacles.flatMap((o) => [o.near, o.far, ...o.stations, ...o.seals, ...(o.heavy ? [o.heavy] : [])])];
  const traps: Pt[] = [];
  kinds.forEach((_, s) => {
    if (kinds[s] === 'chase') {
      for (const [c, r] of run.slice(2, -2)) if (rnd() < 0.45) traps.push(at(c, clamp(r + ri(-1, 1), 3, h - 4)));
      return;
    }
    let want = Math.round((s === 0 ? 1 : 2.4) * omen.traps);
    for (let k = 0; k < 160 && want > 0; k++) {
      const c = xs[s] + ri(3, SECTION_W - 9);
      const r = ri(3, h - 4);
      const p = at(c, r);
      const t = tiles[r * w + c];
      if ((t !== T.FLOOR && t !== T.SHALLOW) || keep.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 130)) continue;
      if (traps.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 190) || pickups.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 44)) continue;
      traps.push(p);
      want--;
    }
  });
  return {
    region, seed, n, w, h, tiles, owner, obstacles, pickups, start, beacon,
    arena: { ...at(ax, ay), r: 9.6 * TILE }, boss, bossStations, traps, rooms, omen, tutorial: false,
  };
}

/** Nobody can stand inside the beacon, or hide behind it by accident. */
function footing(tiles: Uint8Array, w: number, b: Pt): void {
  const c = Math.floor(b.x / TILE);
  const r = Math.floor(b.y / TILE);
  for (let x = c - 1; x <= c + 1; x++) tiles[r * w + x] = T.BLOCK;
}

/** Every item and station must be reachable once obstacles are solved. */
export function connected(lv: Level): boolean {
  const seen = new Uint8Array(lv.w * lv.h);
  const q = [Math.floor(lv.start.y / TILE) * lv.w + Math.floor(lv.start.x / TILE)];
  if (lv.tiles[q[0]] === T.WALL) return false;
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const p = q[i];
    for (const d of [1, -1, lv.w, -lv.w]) {
      const k = p + d;
      if (!seen[k] && lv.tiles[k] !== T.WALL && lv.tiles[k] !== T.CHASM) {
        seen[k] = 1;
        q.push(k);
      }
    }
  }
  const ok = (p: Pt) => seen[Math.floor(p.y / TILE) * lv.w + Math.floor(p.x / TILE)] === 1;
  return (
    ok(lv.beacon) && lv.pickups.every(ok) && lv.bossStations.every(ok) &&
    lv.obstacles.every((o) => ok(o.near) && ok(o.far) && o.stations.every(ok) && (!o.heavy || ok(o.heavy)))
  );
}

/** A tiny two-obstacle glade used by the playable tutorial. */
export function tutorialLevel(): Level {
  const w = 44;
  const h = ROWS;
  const tiles = new Uint8Array(w * h);
  const owner = new Int8Array(w * h).fill(-1);
  const gr = 12;
  const fill = (c0: number, c1: number, r0: number, r1: number, t: number, o = -1) => {
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        tiles[r * w + c] = t;
        owner[r * w + c] = o;
      }
  };
  const blob = (cx: number, cy: number, rad: number) => {
    for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) if (Math.hypot(c - cx, r - cy) < rad + Math.sin(c * 1.7 + r) * 0.4) tiles[r * w + c] = T.FLOOR;
  };
  blob(6, gr, 4.6);
  blob(12, gr, 3.6);
  blob(12, gr - 5, 2.4);
  fill(4, 16, gr - 1, gr + 1, T.FLOOR);
  fill(17, 21, gr - 7, gr + 7, T.CHASM);
  fill(17, 21, gr - 1, gr + 1, T.STONES, 0);
  blob(25, gr, 4.2);
  blob(31, gr, 4.6);
  fill(22, 40, gr - 1, gr + 1, T.FLOOR);
  footing(tiles, w, at(33, gr));
  const base = { seals: [], sealAngle: 0, heavy: null, planks: 0, code: [], startX: 0 };
  return {
    region: 'forest', seed: 7, n: 2, w, h, tiles, owner,
    obstacles: [{ i: 0, kind: 'relay', x: 19.5 * TILE, y: (gr + 0.5) * TILE, limitX: 17 * TILE, near: at(15, gr), far: at(23, gr), stations: [], ...base }],
    pickups: [{ kind: 'flask', ...at(12, gr - 5), hidden: false, section: 0, note: -1 }],
    start: at(6, gr), beacon: at(33, gr), arena: { ...at(31, gr), r: 5 * TILE }, boss: 'stag', bossStations: [], traps: [], rooms: [], omen: OMENS[0], tutorial: true,
  };
}
