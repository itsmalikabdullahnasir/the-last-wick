import type { Region } from '@lantern/shared';

/*
 * The music, written down. Melodies are "degree:beats" (1 is the home note, 8 the one above it, 0 the
 * step below, - a rest) and chords are the degree they stand on, one to a bar. The same tune, The Last Wick,
 * is hidden in every region: it plays at each campfire, turns desperate on the run out, and is only ever
 * heard in a major key once the beacon is lit.
 */
export type Mood = Region | 'menu';
export type Scene = 'menu' | 'camp' | 'explore' | 'place' | 'tense' | 'chase' | 'boss' | 'escape' | 'won' | 'lost';
export type Inst = 'harp' | 'guitar' | 'box' | 'piano' | 'bell' | 'flute' | 'strings' | 'choir' | 'organ' | 'brass' | 'sub';
export type Drum = 'taiko' | 'frame' | 'tek' | 'shaker' | 'swell' | 'boom' | 'wood';
export type Layer = 'pad' | 'arp' | 'lead' | 'bass' | 'pulse' | 'drum' | 'hot';

export interface Phrase { mel: string; ch: number[] }
export interface Song {
  root: number;
  scale: number[];
  bpm: number;
  /** Beats in a bar. */
  beats: number;
  phrases: Phrase[];
  /** Which phrase comes next, and how: -1 leaves the tune out so the place can breathe. */
  form: [phrase: number, voice: -1 | 0 | 1][];
  lead: [Inst, Inst];
  /** How far above the root each voice sings. */
  up: [number, number];
  arp: Inst;
  /** Chord notes, one to each half beat. -1 rests, 9 strikes the whole chord. */
  pat: number[];
  pad: Inst;
}

export const MINOR = [0, 2, 3, 5, 7, 8, 10];
export const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const THEME = ['5:1.5 6:.5 5:1 3:1 | 4:1 3:1 1:2 | 2:1.5 3:.5 4:1 2:1 | 3:3 -:1', '5:1.5 6:.5 5:1 8:1 | 7:1 6:1 5:2 | 4:1 5:.5 4:.5 3:1 2:1 | 1:3 -:1', '8:2 7:1 5:1 | 6:2 5:1 3:1 | 4:1.5 5:.5 6:1 4:1 | 5:3 -:1'];
/** The tune as it is known in the dark, and as it was before. */
export const WICK: Phrase[] = [{ mel: THEME[0], ch: [1, 6, 7, 3] }, { mel: THEME[1], ch: [1, 3, 7, 1] }, { mel: THEME[2], ch: [1, 6, 4, 5] }];
export const WICK_HOME: Phrase[] = [{ mel: THEME[0], ch: [1, 6, 5, 1] }, { mel: THEME[1], ch: [1, 3, 2, 1] }, { mel: THEME[2], ch: [1, 6, 4, 5] }];
export const WICK_FORM: Song['form'] = [[0, 0], [1, 0], [2, 1], [1, 1]];

export const SONG: Record<Mood, Song> = {
  menu: { root: 50, scale: MINOR, bpm: 70, beats: 4, phrases: WICK, form: [[0, -1], [0, 0], [1, 0], [2, 1], [1, 1], [0, -1]], lead: ['box', 'strings'], up: [24, 12], arp: 'harp', pat: [0, 1, 2, 3, 4, 3, 2, 1], pad: 'strings' },
  // A walking waltz: harp under a flute.
  forest: {
    root: 45, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 100, beats: 3, pad: 'strings', arp: 'harp', pat: [0, 2, 3, 4, 3, 2], lead: ['flute', 'box'], up: [24, 24],
    phrases: [
      { mel: '5:2 8:1 | 7:1 6:1 5:1 | 4:2 3:1 | 2:3 | 3:2 4:1 | 5:1 6:1 4:1 | 3:1 2:1 0:1 | 1:3', ch: [1, 3, 4, 5, 1, 7, 5, 1] },
      { mel: '8:2 9:1 | 10:2 9:1 | 8:1 7:1 5:1 | 6:3 | 5:2 4:1 | 3:1 4:1 5:1 | 4:1 3:1 2:1 | 1:3', ch: [1, 3, 1, 4, 3, 1, 7, 1] },
    ],
    form: [[0, -1], [0, 0], [1, 0], [0, -1], [0, 1], [1, 1]],
  },
  // A piano left open in a flooded room, with voices somewhere below.
  library: {
    root: 43, scale: MINOR, bpm: 58, beats: 4, pad: 'choir', arp: 'piano', pat: [0, -1, 2, -1, 4, -1, 2, -1], lead: ['piano', 'box'], up: [24, 24],
    phrases: [
      { mel: '1:1 3:1 5:2 | 4:1 3:1 2:2 | 1:1 3:1 6:2 | 5:4 | 8:1.5 7:.5 5:2 | 6:1 5:1 3:2 | 4:1 3:1 2:1 1:1 | 2:4', ch: [1, 7, 6, 5, 1, 6, 4, 5] },
      { mel: '5:1 8:1 10:2 | 9:1 8:1 7:2 | 8:1 7:1 6:1 5:1 | 4:3 5:1 | 3:2 6:2 | 5:1 4:1 3:2 | 2:1.5 3:.5 2:1 0:1 | 1:4', ch: [1, 5, 6, 4, 6, 3, 5, 1] },
    ],
    form: [[0, 0], [1, -1], [1, 0], [0, 1], [1, 1], [0, -1]],
  },
  // Thin air: wide strings, glass on top.
  mountain: {
    root: 48, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 74, beats: 4, pad: 'strings', arp: 'box', pat: [0, 2, 4, -1, 3, -1, 5, -1], lead: ['strings', 'flute'], up: [12, 24],
    phrases: [
      { mel: '5:3 4:1 | 3:2 2:2 | 1:2 2:1 3:1 | 2:4 | 5:3 6:1 | 7:2 9:2 | 8:1 7:1 5:2 | 6:4', ch: [1, 3, 6, 2, 1, 5, 1, 2] },
      { mel: '3:1 5:1 8:2 | 7:2 5:2 | 6:1 5:1 3:2 | 2:3 3:1 | 4:2 6:2 | 5:2 3:2 | 2:1 3:1 5:1 2:1 | 1:4', ch: [1, 5, 6, 5, 2, 1, 5, 1] },
    ],
    form: [[0, -1], [0, 0], [1, 1], [0, -1], [1, 0], [0, 1]],
  },
  // A waltz from a machine that should have been switched off.
  carnival: {
    root: 46, scale: [0, 2, 3, 5, 7, 8, 11], bpm: 122, beats: 3, pad: 'choir', arp: 'organ', pat: [-1, -1, 9, -1, 9, -1], lead: ['organ', 'box'], up: [24, 24],
    phrases: [
      { mel: '5:1 5:.5 6:.5 5:1 | 3:2 5:1 | 8:1 7:1 6:1 | 5:3 | 4:1 4:.5 5:.5 4:1 | 2:2 4:1 | 3:1 2:1 0:1 | 1:3', ch: [1, 1, 4, 5, 4, 7, 5, 1] },
      { mel: '8:1 8:.5 9:.5 8:1 | 7:2 5:1 | 6:1 6:.5 7:.5 6:1 | 5:3 | 3:1 4:1 5:1 | 6:2 4:1 | 5:1 4:1 2:1 | 1:3', ch: [1, 5, 4, 5, 1, 4, 5, 1] },
    ],
    form: [[0, 1], [1, 1], [0, 0], [1, 0], [0, -1], [1, 1]],
  },
  // One low string and a box that has nearly run down.
  cellar: {
    root: 41, scale: [0, 1, 3, 5, 7, 8, 10], bpm: 52, beats: 4, pad: 'choir', arp: 'box', pat: [4, -1, -1, 3, -1, -1, 2, -1], lead: ['strings', 'box'], up: [12, 24],
    phrases: [
      { mel: '1:2 2:1 1:1 | 3:3 2:1 | 1:2 -1:2 | 0:4 | 1:2 3:1 5:1 | 6:2 5:2 | 4:1 3:1 2:2 | 1:4', ch: [1, 6, 4, 7, 1, 2, 2, 1] },
      { mel: '5:3 6:1 | 5:2 3:2 | 4:3 5:1 | 4:2 2:2 | 3:1 2:1 1:2 | 6:2 4:2 | 2:2 3:1 2:1 | 1:4', ch: [1, 1, 4, 7, 6, 4, 2, 1] },
    ],
    form: [[0, 0], [1, -1], [1, 1], [0, -1], [1, 0], [0, 1]],
  },
};

/** How loud each group of players is in each scene. */
export const ARRANGE: Record<Scene, Record<Layer, number>> = {
  menu: { pad: 0.8, arp: 0.7, lead: 0.9, bass: 0.6, pulse: 0, drum: 0, hot: 0 },
  camp: { pad: 0.55, arp: 1, lead: 0.9, bass: 0.6, pulse: 0, drum: 0, hot: 0 },
  explore: { pad: 0.75, arp: 0.6, lead: 0.8, bass: 0.55, pulse: 0, drum: 0, hot: 0 },
  place: { pad: 0.9, arp: 0.45, lead: 0, bass: 0.75, pulse: 0.4, drum: 0.25, hot: 0 },
  tense: { pad: 0.8, arp: 0, lead: 0, bass: 0.9, pulse: 0.8, drum: 0.6, hot: 0 },
  chase: { pad: 0.35, arp: 0, lead: 0, bass: 1, pulse: 1, drum: 1, hot: 0.85 },
  boss: { pad: 0.7, arp: 0, lead: 0, bass: 1, pulse: 0.9, drum: 0.95, hot: 1 },
  escape: { pad: 0.7, arp: 0, lead: 1, bass: 1, pulse: 0.9, drum: 1, hot: 0.6 },
  won: { pad: 0.9, arp: 1, lead: 1, bass: 0.7, pulse: 0, drum: 0, hot: 0 },
  lost: { pad: 0.7, arp: 0, lead: 0, bass: 0.6, pulse: 0, drum: 0, hot: 0 },
};
/** Beats a minute for the scenes that set their own pace. */
export const PACE: Partial<Record<Scene, number>> = { camp: 76, chase: 152, boss: 124, escape: 144, won: 84 };

export interface Note { at: number; len: number; deg: number }
const read = new Map<string, Note[]>();
/** Turns a written tune into notes, in beats. */
export function notes(mel: string): Note[] {
  let out = read.get(mel);
  if (out) return out;
  out = [];
  let at = 0;
  for (const w of mel.split(/[\s|]+/)) {
    if (!w) continue;
    const [d, l] = w.split(':');
    if (d !== '-') out.push({ at, len: +l, deg: +d });
    at += +l;
  }
  read.set(mel, out);
  return out;
}
/** Semitones above the home note for a degree, over as many octaves as it needs. */
export const semis = (scale: number[], deg: number): number => {
  const i = deg - 1;
  const o = Math.floor(i / 7);
  return scale[i - o * 7] + o * 12;
};
