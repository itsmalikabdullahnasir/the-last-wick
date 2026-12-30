import { describe, expect, it } from 'vitest';
import { REGIONS, SITE_KINDS, T, connected, generateLevel, isArea, tileAt, tutorialLevel } from '../src/index';

describe('levels', () => {
  it('are always connected, with every item and station reachable', () => {
    for (const region of REGIONS) for (const n of [2, 3, 4]) for (let s = 0; s < 40; s++) expect(connected(generateLevel(region, s * 13 + 1, n))).toBe(true);
  });
  it('are the same for the same seed and differ between seeds', () => {
    const a = generateLevel('forest', 42, 3);
    expect(Buffer.from(a.tiles)).toEqual(Buffer.from(generateLevel('forest', 42, 3).tiles));
    expect(Buffer.from(a.tiles)).not.toEqual(Buffer.from(generateLevel('forest', 43, 3).tiles));
  });
  it('are three campfires with places around them, a guarded gate in the middle, the chase, and a last hurdle', () => {
    for (const region of REGIONS) for (let s = 0; s < 30; s++) {
      const lv = generateLevel(region, s, 4);
      const kinds = lv.obstacles.map((o) => o.kind);
      expect(kinds).toHaveLength(6);
      expect([kinds[2], kinds[3]]).toEqual(['guard', 'chase']);
      expect(new Set(kinds).size).toBe(6);
      const gates = lv.obstacles.filter((o) => isArea(o.kind));
      expect(lv.camps.map((c) => c.from)).toEqual([...gates.map((o) => o.i), 6]);
      for (const o of gates) {
        const here = lv.sites.filter((q) => q.area === o.i);
        expect(here.length).toBe(o.planks);
        expect(here.length).toBeGreaterThanOrEqual(2);
        // Never the same place twice around one fire, and every place holds its own piece.
        expect(new Set(here.map((q) => q.kind)).size).toBe(here.length);
        for (const q of here) expect(lv.pickups.filter((p) => p.kind === 'plank' && p.note === q.i)).toHaveLength(1);
      }
    }
  });
  it('give each region its own ground', () => {
    const has = (r: (typeof REGIONS)[number], t: number) => generateLevel(r, 9, 2).tiles.includes(t);
    expect([has('forest', T.BRAMBLE), has('library', T.SHALLOW), has('mountain', T.ICE)]).toEqual([true, true, true]);
    expect([has('carnival', T.BELT), has('cellar', T.WAX)]).toEqual([true, true]);
    expect([has('forest', T.ICE), has('library', T.BRAMBLE), has('mountain', T.SHALLOW)]).toEqual([false, false, false]);
  });
  it('visit every kind of place, and the tower, the hall and the mill first in the forest', () => {
    const seen = new Set(REGIONS.flatMap((r) => [1, 2, 3, 4, 5].flatMap((s) => generateLevel(r, s, 2).sites.map((q) => q.kind))));
    expect([...seen].sort()).toEqual([...SITE_KINDS].sort());
    for (let s = 0; s < 10; s++) expect(generateLevel('forest', s, 2).sites.filter((q) => q.area === 0).map((q) => q.kind).sort()).toEqual(['hall', 'mill', 'tower']);
  });
  it('place more fuel for bigger teams', () => {
    const count = (n: number, kind: string) => generateLevel('forest', 5, n).pickups.filter((p) => p.kind === kind).length;
    expect(count(4, 'flask')).toBeGreaterThan(count(2, 'flask'));
  });
  it('hide side rooms with something worth the risk', () => {
    let rooms = 0;
    for (const region of REGIONS) for (let seed = 0; seed < 20; seed++) {
      const lv = generateLevel(region, seed * 71, 3);
      rooms += lv.rooms.length;
      for (const q of lv.rooms.filter((o) => o.kind === 'relic')) expect(lv.pickups.some((p) => p.kind === 'relic' && Math.hypot(p.x - q.x, p.y - q.y) < 5)).toBe(true);
    }
    expect(rooms / 100).toBeGreaterThan(1.4);
  });
  it('number their seven memories in order', () => {
    for (const region of REGIONS) expect(generateLevel(region, 3, 2).pickups.filter((p) => p.kind === 'memory').map((p) => p.note)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it('include a tutorial with a way through', () => {
    const lv = tutorialLevel();
    expect(tileAt(lv, lv.start.x, lv.start.y)).toBe(T.FLOOR);
    expect(connected(lv)).toBe(true);
  });
});
