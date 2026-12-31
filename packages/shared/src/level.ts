import { EASE, FULL_ROWS, ROWS, TILE, clamp, makeRng, tuningFor, type Difficulty, type Region } from './constants';
import { FLAMES, type Flame } from './boons';
import { PLANS, SITE_D, SITE_KINDS, SITE_W, type SiteKind } from './sites';
import { OMENS, omenOf, type Omen } from './story';

export const T = { WALL: 0, FLOOR: 1, CHASM: 2, GATE: 3, STONES: 4, BRIDGE: 5, BRAMBLE: 6, SHALLOW: 7, ICE: 8, /** Solid, but drawn as open ground: the foot of the beacon. */ BLOCK: 9, /** Carnival floors that carry you along. */ BELT: 10, /** Cold wax: slow going unless the light softens it. */ WAX: 11,
  /** Opens and shuts: see `doors`. */ DOOR: 12, /** A basin that is dry while its door is open. */ FLOOD: 13, /** Floor that only exists in the lantern's light. */ STEP: 14, /** The lantern goes no further. */ SILL: 15,
  /** Solid while lit. */ PALE: 16, /** Solid while dark. */ DARK: 17, /** Only a raft crosses it. */ DEEP: 18, /** Falls away during the last run. */ CRUMBLE: 19 } as const;

export type ObstacleKind = 'plates' | 'bridge' | 'relay' | 'heavy' | 'mirrors' | 'code' | 'chain' | 'chimes' | 'chase' | AreaKind;
/** The big gates. Each closes a whole area, asks for a piece from every place in it, and then sets a puzzle of its own. */
export const AREA_KINDS = ['map', 'scale', 'shadow', 'guard'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];
export const isArea = (k: ObstacleKind | undefined): k is AreaKind => AREA_KINDS.includes(k as AreaKind);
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
/** A place with a piece in it, beside a campfire. */
export interface SiteDef {
  i: number;
  kind: SiteKind;
  /** The big gate that needs its piece. */
  area: number;
  /** Tile column of its left side, the row of its porch, and whether it lies above (-1) or below (1) the porch. */
  c0: number;
  row0: number;
  dir: 1 | -1;
  flip: boolean;
  door: Pt;
  /** A spot on the road outside, out of the light's reach. */
  back: Pt;
  post: Pt;
  prize: Pt;
  mid: Pt;
  stations: Pt[];
  hands: Pt[];
  /** Doors by letter, the one that opens for good when the piece is taken, and a shortcut to the gate (-1 if none). */
  doors: number[];
  perm: number;
  short: number;
  /** hall: which door is the right one in each row. */
  code: number[];
}
export interface CampDef extends Pt { /** The obstacle this fire comes before. */ from: number }
/** A lever at one place that opens a store at another. */
export interface LinkDef { lever: Pt; door: number; store: Pt }
export interface EscapeDef { door: number; /** Where the ground starts to go. */ x0: number; exit: Pt }
export type PickupKind = 'flask' | 'plank' | 'memory' | 'relic';
/** Optional rooms off the road. The lantern struggles there. */
export interface RoomDef { x: number; y: number; r: number; kind: 'bowl' | 'relic'; flame: Flame }
export interface PickupDef { kind: PickupKind; x: number; y: number; hidden: boolean; section: number; /** Which memory this is, or which place a piece belongs to. */ note: number }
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
  sites: SiteDef[];
  /** How many doors there are. Tiles that open and shut point at one of them. */
  doors: number;
  torches: Pt[];
  camps: CampDef[];
  links: LinkDef[];
  escape: EscapeDef | null;
}

export const BOSS_OF: Record<Region, BossKind> = { forest: 'stag', library: 'eel', mountain: 'moth', carnival: 'master', cellar: 'tallow' };
/** What lies on the road between two areas, by region. */
const ROAD: Record<Region, { cross: ObstacleKind[]; last: ObstacleKind[] }> = {
  forest: { cross: ['relay', 'bridge', 'heavy'], last: ['plates', 'chain', 'chimes'] },
  library: { cross: ['bridge', 'relay', 'heavy'], last: ['code', 'mirrors', 'chimes'] },
  mountain: { cross: ['relay', 'bridge'], last: ['mirrors', 'chain', 'code'] },
  carnival: { cross: ['heavy', 'relay', 'bridge'], last: ['chimes', 'code', 'plates'] },
  cellar: { cross: ['relay', 'heavy', 'bridge'], last: ['chain', 'mirrors', 'chimes'] },
};
/** Places in the second and the third area. The first has as many as the difficulty asks for. */
const PLACES = 2;
/** The first night in the forest always starts with these. */
const FIRST: SiteKind[] = ['tower', 'hall', 'mill'];

const SECTION_W = 27;
const CHASE_W = 74;
const AREA_W = 64;
const widthOf = (k: ObstacleKind) => (k === 'chase' ? CHASE_W : isArea(k) ? AREA_W : SECTION_W);
const ARENA_W = 30;
const ESCAPE_W = 48;
/** The road through a full night, and the porch rows of the places above and below it. */
const ROAD_ROW = 29;
const TOP_ROW = 19;
const LOW_ROW = 38;
const at = (c: number, r: number): Pt => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE });

export function generateLevel(region: Region, seed: number, n: number, kindsOverride?: ObstacleKind[], first = 3): Level {
  for (let attempt = 0; attempt < 40; attempt++) {
    const lv = build(region, seed, seed + attempt * 101, n, kindsOverride, first);
    if (connected(lv)) return lv;
  }
  throw new Error(`No connected layout for ${region}/${seed}`);
}

/** The road of a whole night, as hard as it was asked for. The same four values always give the same road. */
export const levelFor = (region: Region, seed: number, n: number, difficulty: Difficulty): Level => generateLevel(region, seed, n, undefined, EASE[difficulty].pieces);

function build(region: Region, seed: number, layoutSeed: number, n: number, kindsOverride: ObstacleKind[] | undefined, first: number): Level {
  const rnd = makeRng(layoutSeed * 2654435761);
  const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const tune = tuningFor(n);

  const mix = <A,>(list: readonly A[]): A[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = ri(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const full = !kindsOverride || kindsOverride.some(isArea);
  let kinds: ObstacleKind[];
  if (kindsOverride) kinds = kindsOverride;
  else {
    const gates = mix(['map', 'scale', 'shadow'] as ObstacleKind[]);
    kinds = [gates[0], mix(ROAD[region].cross)[0], 'guard', 'chase', gates[1], mix(ROAD[region].last)[0]];
  }
  const places = mix(SITE_KINDS);
  if (region === 'forest') {
    const rest = places.filter((k) => !FIRST.includes(k));
    places.splice(0, places.length, ...mix(FIRST), ...rest);
  }

  const xs = kinds.map((_, i) => kinds.slice(0, i).reduce((a, k) => a + widthOf(k), 0));
  const road = kinds.reduce((a, k) => a + widthOf(k), 0);
  const w = road + ARENA_W + (full ? ESCAPE_W : 0);
  const h = full ? FULL_ROWS : ROWS;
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
  let rowIn = full ? ROAD_ROW : ri(10, 15);
  const start = full && isArea(kinds[0]) ? at(24, rowIn) : at(4, rowIn);
  disc(4, rowIn, 3.4);
  const exits: number[] = [];
  const sites: SiteDef[] = [];
  const torches: Pt[] = [];
  const camps: CampDef[] = [];
  const links: LinkDef[] = [];
  const rooms: RoomDef[] = [];
  let doors = 0;
  /** Which corner of an area holds what, decided while carving and filled in after the terrain. */
  const plots: { s: number; slot: number; site: boolean }[] = [];
  const porch = (x0: number, slot: number) => ({ c: x0 + (slot % 2 ? 44 : 15), r: slot < 2 ? TOP_ROW : LOW_ROW, dir: (slot < 2 ? -1 : 1) as 1 | -1 });
  let area = 0;

  // Pass 1: carve caves.
  /** Points along the chase, used to scatter things to trip on. */
  const run: [number, number][] = [];
  kinds.forEach((kind, s) => {
    const x0 = xs[s];
    if (isArea(kind)) {
      exits.push(ROAD_ROW);
      const hub = x0 + 30;
      corridor(x0 + 1, rowIn, hub, ROAD_ROW, 2.3);
      disc(hub, ROAD_ROW, 6.6);
      corridor(hub, ROAD_ROW, x0 + 53, ROAD_ROW, 2.2);
      disc(x0 + 53, ROAD_ROW, 6);
      camps.push({ ...at(hub, ROAD_ROW), from: s });
      const slots = mix([0, 1, 2, 3]);
      const many = area ? PLACES : first;
      slots.forEach((slot, k) => {
        const p = porch(x0, slot);
        const out = p.r - p.dir * 4;
        plots.push({ s, slot, site: k < many });
        disc(p.c, p.r - p.dir * 2, 2.6, 0.4);
        corridor(p.c, p.r - p.dir, p.c, out, 1.9);
        corridor(p.c, out, hub, ROAD_ROW, 1.8);
        // The two on the left are also joined by a path of their own, so the road is never the only way.
        if (slot % 2 === 0) corridor(p.c, p.r - p.dir * 2, x0 + 7, ROAD_ROW, 1.5);
        torches.push(at(p.c + (slot % 2 ? -2 : 2), out));
      });
      torches.push(at(x0 + 41, ROAD_ROW - 1));
      area++;
      rowIn = ROAD_ROW;
      return;
    }
    const rowOut = full ? clamp(rowIn + ri(-5, 5), ROAD_ROW - 7, ROAD_ROW + 7) : clamp(rowIn + ri(-5, 5), 9, h - 10);
    exits.push(rowOut);
    if (kind === 'chase') {
      // One long winding road and nowhere to hide.
      let c = x0 + 1;
      let r = rowIn;
      const legs = Math.floor((CHASE_W - 11) / 7);
      for (let k = 1; k <= legs; k++) {
        const nc = x0 + 1 + k * 7;
        const nr = k === legs ? rowOut : clamp(r + (rnd() < 0.5 ? -1 : 1) * ri(3, 6), full ? ROAD_ROW - 11 : 6, full ? ROAD_ROW + 11 : h - 7);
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
  if (full) camps.push({ ...at(road + 1, rowIn), from: kinds.length });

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

  /** The room before a big gate, and the puzzle in it. */
  const areaGate = (def: ObstacleDef, kind: AreaKind, g0: number, gr: number) => {
    const cx = g0 - 8;
    def.planks = plots.filter((p) => p.s === def.i && p.site).length;
    for (let r = gr - 5; r <= gr + 5; r++) for (let c = cx - 6; c <= g0 - 1; c++) if (Math.abs(r - gr) <= 4 || Math.abs(c - cx) <= 5) set(c, r, T.FLOOR);
    if (kind === 'map') {
      for (const r of [-3, 0, 3]) for (const c of [-3, -1, 1, 3]) def.stations.push(at(cx + c, gr + r));
      def.seals = [...[-3, -1, 1, 3].map((c) => at(cx + c, gr - 5)), ...[-3, 0, 3].map((r) => at(cx - 5, gr + r))];
      while (def.code.length < 3) {
        const k = ri(0, 11);
        if (!def.code.includes(k)) def.code.push(k);
      }
    } else if (kind === 'scale') {
      def.stations = [at(cx + 2, gr), at(cx - 3, gr - 4), at(cx + 1, gr - 5), at(cx - 3, gr + 4), at(cx + 1, gr + 5)];
    } else if (kind === 'shadow') {
      def.stations = [at(g0 - 8, gr)];
      const x = g0 * TILE - 6;
      def.seals = (n >= 4 ? [-3.1, 0, 3.1] : [-2.5, 2.5]).map((d) => ({ x, y: (gr + 0.5 + d) * TILE }));
    } else def.stations = [at(g0 - 5, gr)];
  };

  /** Stamps one of the places onto the map. */
  const stamp = (s: number, slot: number, kind: SiteKind) => {
    const p = porch(xs[s], slot);
    const flip = rnd() < 0.5;
    const c0 = p.c - 11;
    const cell = (u: number, v: number): [number, number] => [c0 + (flip ? SITE_W - 1 - u : u), p.r + p.dir * v];
    const pt = (u: number, v: number) => at(...cell(u, v));
    const site: SiteDef = {
      i: sites.length, kind, area: s, c0, row0: p.r, dir: p.dir, flip, door: pt(11, 0), back: at(p.c, p.r - p.dir * 4), post: pt(11, 1), prize: pt(11, 13), mid: pt(11, 7),
      stations: [], hands: [], doors: [], perm: doors++, short: -1, code: kind === 'hall' ? [ri(0, 2), ri(0, 2), ri(0, 2)] : [],
    };
    const letter = (k: number) => {
      while (site.doors.length <= k) site.doors.push(doors++);
      return site.doors[k];
    };
    PLANS[kind].forEach((line, i) => {
      const v = SITE_D - 1 - i;
      for (let u = 0; u < SITE_W; u++) {
        const ch = line[u];
        const [c, r] = cell(u, v);
        const water = kind === 'raft' && 'wWh'.includes(ch);
        if (ch === '#') set(c, r, T.WALL);
        else if (ch === '~') set(c, r, T.CHASM);
        else if (ch === '=') set(c, r, T.STEP, site.perm);
        else if (ch === 'i') set(c, r, T.SILL);
        else if (ch === 'L') set(c, r, T.PALE, site.perm);
        else if (ch === 'D') set(c, r, T.DARK, site.perm);
        else if (ch >= 'a' && ch <= 'd') set(c, r, T.DOOR, letter(ch.charCodeAt(0) - 97));
        else if (ch >= 'A' && ch <= 'C') set(c, r, T.FLOOD, letter(ch.charCodeAt(0) - 65));
        else set(c, r, water ? T.DEEP : T.FLOOR);
        if (ch >= '1' && ch <= '9') site.stations[Number(ch) - 1] = pt(u, v);
        else if (ch === 'P') site.prize = pt(u, v);
        else if (ch === 'H') site.post = pt(u, v);
        else if (ch === 'W') site.mid = pt(u, v);
        else if (ch === 'T') torches.push(pt(u, v));
        else if (ch === 'F') pickups.push({ kind: 'flask', ...pt(u, v), hidden: false, section: s, note: -1 });
        else if (ch === 'h') (kind === 'raft' ? site.hands : hands).push(pt(u, v));
      }
    });
    pickups.push({ kind: 'plank', ...site.prize, hidden: false, section: s, note: site.i });
    if (slot % 2) {
      // A way straight to the big gate, once the piece has been taken.
      site.short = doors++;
      const row = p.r - p.dir;
      const g = xs[s];
      for (let c = p.c; c <= g + 58; c++) for (const r of [row, row - p.dir]) set(c, r, T.FLOOR);
      for (let c = g + 47; c <= g + 59; c++) if (c < g + 56 || c > g + 58) set(c, row - p.dir * 2, T.WALL);
      for (let c = g + 56; c <= g + 58; c++) {
        set(c, row - p.dir * 2, T.DOOR, site.short);
        for (let k = 3; k <= 5; k++) set(c, row - p.dir * k, T.FLOOR);
      }
    }
    sites.push(site);
    return { site, cell };
  };
  const hands: Pt[] = [];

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
      if (isArea(kind)) {
        areaGate(def, kind, g0, gr);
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
    // On a full night the pieces come from the places, so the road itself asks for hands only.
    if (full) def.planks = 0;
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
  let nth = 0;
  let placed = 0;
  const flames = [...FLAMES].filter((f) => f !== 'gold');
  kinds.forEach((kind, s) => {
    if (isArea(kind)) {
      const x0 = xs[s];
      const mine: { site: SiteDef; cell: (u: number, v: number) => [number, number] }[] = [];
      for (const p of plots.filter((q) => q.s === s)) {
        if (p.site) {
          mine.push(stamp(s, p.slot, places[placed++]));
          continue;
        }
        // An empty corner has a side room instead: a strange flame, or a chest.
        const q = porch(x0, p.slot);
        const r = q.r + q.dir * 6;
        corridor(q.c, q.r, q.c, r, 1);
        disc(q.c, r, 2.7, 0.3);
        const bowl = rooms.filter((o) => o.kind === 'bowl').length <= rooms.filter((o) => o.kind === 'relic').length && flames.length > 0;
        rooms.push({ ...at(q.c, r), r: 3.6 * TILE, kind: bowl ? 'bowl' : 'relic', flame: bowl ? flames.splice(ri(0, flames.length - 1), 1)[0] : 'gold' });
        if (!bowl) pickups.push({ kind: 'relic', ...at(q.c, r), hidden: false, section: s, note: -1 });
        pickups.push({ kind: 'flask', ...at(q.c + 1, r + q.dir), hidden: false, section: s, note: -1 });
      }
      if (mine.length > 1) {
        // A lever at the first place opens a store at the second.
        const [a, b] = mine;
        const door = doors++;
        for (let v = 0; v <= 2; v++) for (let u = 2; u <= 4; u++) set(...b.cell(u, v), T.FLOOR);
        set(...b.cell(5, 1), T.FLOOR);
        set(...b.cell(6, 1), T.DOOR, door);
        links.push({ lever: at(...a.cell(14, 1)), door, store: at(...b.cell(3, 1)) });
        for (const v of [0, 2]) pickups.push({ kind: 'flask', ...at(...b.cell(3, v)), hidden: false, section: s, note: -1 });
      }
      for (const [c, r] of [[x0 + 23, ROAD_ROW - 2], [x0 + 46, ROAD_ROW + 1]]) pickups.push({ kind: 'flask', ...freeSpot(c, r), hidden: false, section: s, note: -1 });
      for (const r of nth < 2 ? [ROAD_ROW - 5, ROAD_ROW + 5] : [ROAD_ROW - 5]) pickups.push({ kind: 'memory', ...freeSpot(x0 + 11, r), hidden: true, section: s, note: note++ });
      nth++;
      return;
    }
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
  const spare = [...FLAMES].filter((f) => f !== 'gold');
  for (let tries = 0; tries < 260 && !full && rooms.length < 3; tries++) {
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
  const traps: Pt[] = [...hands];
  const inSite = (c: number, r: number) => sites.some((q) => c >= q.c0 - 1 && c <= q.c0 + SITE_W && (r - q.row0) * q.dir >= -4);
  keep.push(...camps, ...torches, ...rooms);
  kinds.forEach((_, s) => {
    if (kinds[s] === 'chase') {
      for (const [c, r] of run.slice(2, -2)) if (rnd() < 0.45) traps.push(at(c, clamp(r + ri(-1, 1), 3, h - 4)));
      return;
    }
    const wide = isArea(kinds[s]);
    let want = Math.round((s === 0 ? 1 : wide ? 3.4 : 2.4) * omen.traps);
    for (let k = 0; k < (wide ? 400 : 160) && want > 0; k++) {
      const c = xs[s] + ri(3, wide ? 44 : SECTION_W - 9);
      const r = ri(3, h - 4);
      const p = at(c, r);
      const t = tiles[r * w + c];
      if (wide && inSite(c, r)) continue;
      if ((t !== T.FLOOR && t !== T.SHALLOW) || keep.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 130)) continue;
      if (traps.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 190) || pickups.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 44)) continue;
      traps.push(p);
      want--;
    }
  });
  let escape: EscapeDef | null = null;
  if (full) {
    // Behind the beacon lies a causeway that will not outlast the night.
    const c1 = road + 28;
    const end = w - 6;
    let c = c1;
    let r = ay;
    for (let k = 1; k <= 5; k++) {
      const nc = Math.round(c1 + ((end - c1) * k) / 5);
      const nr = k === 5 ? ay : clamp(r + (rnd() < 0.5 ? -1 : 1) * ri(2, 5), 8, h - 9);
      corridor(c, r, nc, nr, 2.2);
      c = nc;
      r = nr;
    }
    for (let y = 0; y < h; y++) for (let x = c1 - 1; x < end - 5; x++) if (tiles[y * w + x] === T.FLOOR) tiles[y * w + x] = T.CRUMBLE;
    disc(end - 2, ay, 3.6, 0.3);
    const door = doors++;
    for (let y = ay - 4; y <= ay + 4; y++) for (let x = c1 - 3; x < c1; x++) set(x, y, Math.abs(y - ay) > 1 ? T.WALL : x === c1 - 2 ? T.DOOR : T.FLOOR, Math.abs(y - ay) > 1 || x !== c1 - 2 ? -1 : door);
    escape = { door, x0: (c1 - 1) * TILE, exit: at(end - 2, ay) };
  }
  return {
    region, seed, n, w, h, tiles, owner, obstacles, pickups, start, beacon,
    arena: { ...at(ax, ay), r: 9.6 * TILE }, boss, bossStations, traps, rooms, omen, tutorial: false,
    sites, doors, torches, camps, links, escape,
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
    ok(lv.beacon) && lv.pickups.every(ok) && lv.bossStations.every(ok) && (!lv.escape || ok(lv.escape.exit)) &&
    lv.sites.every((q) => ok(q.post) && ok(q.prize) && ok(q.door) && ok(q.back) && q.stations.every(ok)) && lv.links.every((q) => ok(q.lever) && ok(q.store)) && lv.torches.every(ok) &&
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
    sites: [], doors: 0, torches: [], camps: [], links: [], escape: null,
  };
}
