import { describe, expect, it } from 'vitest';
import { REGIONS, T, connected, generateLevel, tileAt, tutorialLevel } from '../src/index';

describe('levels', () => {
  it('are always connected, with every item and station reachable', () => {
    for (const region of REGIONS) for (const n of [2, 3, 4]) for (let s = 0; s < 40; s++) expect(connected(generateLevel(region, s * 13 + 1, n))).toBe(true);
  });
  it('are the same for the same seed and differ between seeds', () => {
    const a = generateLevel('forest', 42, 3);
    expect(Buffer.from(a.tiles)).toEqual(Buffer.from(generateLevel('forest', 42, 3).tiles));
    expect(Buffer.from(a.tiles)).not.toEqual(Buffer.from(generateLevel('forest', 43, 3).tiles));
  });
  it('hold at least three kinds of two-keeper obstacles, never the same twice in a row', () => {
    for (const region of REGIONS) for (let s = 0; s < 30; s++) {
      const kinds = generateLevel(region, s, 4).obstacles.map((o) => o.kind);
      expect(kinds).toHaveLength(7);
      expect(new Set(kinds).size).toBeGreaterThanOrEqual(3);
      kinds.forEach((k, i) => i && expect(k).not.toBe(kinds[i - 1]));
    }
  });
  it('give each region its own ground', () => {
    const has = (r: 'forest' | 'library' | 'mountain', t: number) => generateLevel(r, 9, 2).tiles.includes(t);
    expect([has('forest', T.BRAMBLE), has('library', T.SHALLOW), has('mountain', T.ICE)]).toEqual([true, true, true]);
    expect([has('forest', T.ICE), has('library', T.BRAMBLE), has('mountain', T.SHALLOW)]).toEqual([false, false, false]);
  });
  it('place more parts and fuel for bigger teams', () => {
    const count = (n: number, kind: string) => generateLevel('forest', 5, n).pickups.filter((p) => p.kind === kind).length;
    expect(count(4, 'plank')).toBeGreaterThan(count(2, 'plank'));
    expect(count(4, 'flask')).toBeGreaterThan(count(2, 'flask'));
  });
  it('include a tutorial with a way through', () => {
    const lv = tutorialLevel();
    expect(tileAt(lv, lv.start.x, lv.start.y)).toBe(T.FLOOR);
    expect(connected(lv)).toBe(true);
  });
});
