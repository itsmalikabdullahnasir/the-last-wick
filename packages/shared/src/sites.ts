import type { Region } from './constants';

/** The places around each campfire. In every one of them somebody goes in and somebody makes that possible. */
export const SITE_KINDS = ['tower', 'hall', 'mill', 'split', 'climb', 'raft', 'wind', 'maze', 'locks'] as const;
export type SiteKind = (typeof SITE_KINDS)[number];
export const SITE_W = 23;
export const SITE_D = 15;

/**
 * Floor plans, deepest row first and the porch last.
 * # wall  . floor  ~ pit  = step that only exists in the lantern's light  i sill the lantern cannot cross  w deep water
 * L solid while lit  D solid while dark  a-d doors  A-C flooded basins  1-9 stations  P the piece  H the helper's post
 * h grasping hands  T torch  F flask  W the middle of things: a wheel, a raft, a brazier
 */
export const PLANS: Record<SiteKind, string[]> = {
  tower: [
    '#######################',
    '########.......########',
    '########...P...########',
    '########..F....########',
    '######~~~~~==~~~~######',
    '######~~~~~==~~~~######',
    '######~~=====~~~~######',
    '######~~==~~~~~~~######',
    '######~~==~~~~~~~######',
    '######~~======~~~######',
    '######~~~~~~==~~~######',
    '######~~~~~~==~~~######',
    '#######T........#######',
    '#######....H....#######',
    '########.......########',
  ],
  hall: [
    '#######################',
    '#########..P..#########',
    '####...F...........####',
    '######7####8####9######',
    '####...............####',
    '####...............####',
    '######4####5####6######',
    '####...............####',
    '####...............####',
    '######1####2####3######',
    '####.......W.......####',
    '##########iii##########',
    '#######....H...T#######',
    '#######.........#######',
    '########.......########',
  ],
  mill: [
    '#######################',
    '#########F.P..#########',
    '##########...##########',
    '######...........######',
    '#####..h.......h..#####',
    '#####.............#####',
    '#####......W......#####',
    '#####.............#####',
    '#####..h.......h..#####',
    '######...........######',
    '##########aaa##########',
    '#########.....#########',
    '#######T...H....#######',
    '#######.........#######',
    '########.......########',
  ],
  split: [
    '#######################',
    '##########.P.##########',
    '######...........######',
    '######cccc###.4..######',
    '######.3..###....######',
    '######....###dddd######',
    '######....###.2..######',
    '######...F###....######',
    '######aaaa###....######',
    '######....###bbbb######',
    '######.1..###....######',
    '######....###....######',
    '######T....H.....######',
    '#######.........#######',
    '########.......########',
  ],
  climb: [
    '#######################',
    '##########.P.##########',
    '########......F########',
    '########..4....########',
    '########bbbbbbb########',
    '########.......########',
    '########....3..########',
    '########.......########',
    '########..2....########',
    '########aaaaaaa########',
    '########.......########',
    '########....1..########',
    '#######T........#######',
    '#######....H....#######',
    '########.......########',
  ],
  raft: [
    '#######################',
    '########.......########',
    '########...P.F.########',
    '########.......########',
    '####wwwwwwwwwwwwwww####',
    '###wwwwhwwwwwwwwwwww###',
    '###wwwwwwwwwwwhwwwww###',
    '###wwwwwwwwwwwwwwwww###',
    '###wwwwwhwwwwwwwwwww###',
    '###wwwwwwwwwwwwhwwww###',
    '####wwwwwwwwwwwwwww####',
    '######wwwwwWwwwww######',
    '#######T........#######',
    '#######....H....#######',
    '########.......########',
  ],
  wind: [
    '#######################',
    '##########.P.##########',
    '########...W...########',
    '########.......########',
    '#####.............#####',
    '#####.............#####',
    '#####...#.....#...#####',
    '#####.............#####',
    '#####......#......#####',
    '#####.............#####',
    '#####...#.....#...#####',
    '#####.............#####',
    '########.......########',
    '#######T...H...F#######',
    '########.......########',
  ],
  maze: [
    '#######################',
    '##########.P.##########',
    '########.......########',
    '########.F.....########',
    '########LLLLLLL########',
    '########.......########',
    '########DDDDDDD########',
    '########.......########',
    '########LLLLLLL########',
    '########.......########',
    '########DDDDDDD########',
    '########.......########',
    '#######....H....#######',
    '#######T........#######',
    '########.......########',
  ],
  locks: [
    '#######################',
    '##########.P.##########',
    '########.....F.########',
    '########CCCCCCC########',
    '########CCCCCCC########',
    '########...3...########',
    '########BBBBBBB########',
    '########BBBBBBB########',
    '########...2...########',
    '########AAAAAAA########',
    '########AAAAAAA########',
    '########.......########',
    '#######....1....#######',
    '#######T...H....#######',
    '########.......########',
  ],
};

export interface SiteWords {
  /** What to do inside, and what to do from outside. */
  fetch: string;
  help: string;
  /** Who finds it easiest. */
  suits: string;
}
export const SITE_WORDS: Record<SiteKind, SiteWords> = {
  tower: { fetch: 'Climb the steps. They only exist while the light is on them', help: 'Shine the beam on the steps in front of your friend', suits: 'Weaver climbs, anyone shines' },
  hall: { fetch: 'Take a candle in. Go through the door your friend names', help: 'Hold the board and read out the signs, first door first', suits: 'Moth goes in' },
  mill: { fetch: 'Take a candle, get past the wheel and bring out the piece', help: 'Hold the crank so the wheel stands still. Snuffers will come', suits: 'Warden holds the crank' },
  split: { fetch: 'Take one path. Each plate opens a door on the other side', help: 'Take the other path. Each plate opens a door for your friend', suits: 'Anyone, one on each side' },
  climb: { fetch: 'Climb before the ink does. Stand on a plate to let your friend up', help: 'Hold the plate, then follow. The ink is rising', suits: 'Weaver pulls, Moth runs' },
  raft: { fetch: 'Get on the raft and steer the same way together', help: 'Row with your friend. Shake off the hands', suits: 'Everyone aboard' },
  wind: { fetch: 'Walk on the windy side, so the flame has cover', help: 'Carry the lantern to the brazier behind your friend', suits: 'Warden blocks the wind' },
  maze: { fetch: 'Pale walls are only solid in the light, black ones only in the dark', help: 'Move the light for your friend: near, away, near, away', suits: 'Moth walks, anyone lights' },
  locks: { fetch: 'Cross the dry basins. Work the levers inside', help: 'Work the first lever. One basin fills when another drains', suits: 'Ember or Weaver on the lever' },
};

export interface SiteName { name: string; piece: string }
export const SITE_NAMES: Record<Region, Record<SiteKind, SiteName>> = {
  forest: {
    tower: { name: 'The Bell Tower', piece: 'bell rope' }, hall: { name: 'The Town Hall', piece: 'old key' }, mill: { name: 'The Flooded Mill', piece: 'mill gear' },
    split: { name: 'The Twin Hollows', piece: 'carved acorn' }, climb: { name: 'The Old Well', piece: 'well bucket' }, raft: { name: 'The Black Pond', piece: 'fishing lamp' },
    wind: { name: 'The Bare Ridge', piece: 'weathercock' }, maze: { name: 'The Hedge Garden', piece: 'garden shears' }, locks: { name: 'The Beaver Locks', piece: 'sluice handle' },
  },
  library: {
    tower: { name: 'The Star Gallery', piece: 'brass telescope' }, hall: { name: 'The Reading Rooms', piece: 'master key' }, mill: { name: 'The Printing Press', piece: 'press wheel' },
    split: { name: 'The Double Stacks', piece: 'bookmark' }, climb: { name: 'The Drowned Stair', piece: 'silver bell' }, raft: { name: 'The Sunken Archive', piece: 'sealed scroll' },
    wind: { name: 'The Page Storm', piece: 'paperweight' }, maze: { name: 'The Glass Cases', piece: 'reading lens' }, locks: { name: 'The Ink Tanks', piece: 'pump handle' },
  },
  mountain: {
    tower: { name: 'The Ice Steps', piece: 'climbing rope' }, hall: { name: 'The Miners\' Lodge', piece: 'iron key' }, mill: { name: 'The Ore Crusher', piece: 'crusher gear' },
    split: { name: 'The Two Tunnels', piece: 'pickaxe head' }, climb: { name: 'The Meltwater Shaft', piece: 'shaft pulley' }, raft: { name: 'The Mirror Lake', piece: 'frozen flag' },
    wind: { name: 'The Howling Pass', piece: 'wind horn' }, maze: { name: 'The Crystal Maze', piece: 'clear prism' }, locks: { name: 'The Thaw Gates', piece: 'valve wheel' },
  },
  carnival: {
    tower: { name: 'The High Wire', piece: 'balance pole' }, hall: { name: 'The Haunted House', piece: 'skeleton key' }, mill: { name: 'The Big Wheel', piece: 'wheel bolt' },
    split: { name: 'The Twin Slides', piece: 'gold ticket' }, climb: { name: 'The Drop Tower', piece: 'brass handle' }, raft: { name: 'The Swan Boats', piece: 'swan crown' },
    wind: { name: 'The Balloon Field', piece: 'striped flag' }, maze: { name: 'The Hall of Mirrors', piece: 'hand mirror' }, locks: { name: 'The Water Show', piece: 'fountain key' },
  },
  cellar: {
    tower: { name: 'The Broken Stair', piece: 'stair rope' }, hall: { name: 'The Keepers\' Rooms', piece: 'door key' }, mill: { name: 'The Wax Press', piece: 'press gear' },
    split: { name: 'The Two Pantries', piece: 'silver spoon' }, climb: { name: 'The Chimney', piece: 'iron hook' }, raft: { name: 'The Wax Lake', piece: 'wax seal' },
    wind: { name: 'The Cold Draught', piece: 'door latch' }, maze: { name: 'The Curtain Room', piece: 'curtain ring' }, locks: { name: 'The Melting Vats', piece: 'vat handle' },
  },
};
export const siteName = (r: Region, k: SiteKind): SiteName => SITE_NAMES[r][k];
