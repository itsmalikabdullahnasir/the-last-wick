import { describe, expect, it } from 'vitest';
import { Bot, REGIONS, ROLES, createGame, holdFor, step } from '@lantern/shared';
import { goalFor, hintFor } from '../src/game/hints';

describe('the prompt and its circle agree', () => {
  for (const region of REGIONS)
    it(`through a whole night in the ${region}`, () => {
      const g = createGame(region, 97, ROLES.slice(0, 3).map((role, id) => ({ id, name: role, role, skin: 'plain', bot: true })), undefined, null, 'normal');
      const bots = g.players.map((p) => new Bot(p.id));
      const bad = new Set<string>();
      const seen = new Set<string>();
      while (g.phase === 'play' && g.t < 1500) {
        const c = bots.map((b) => b.think(g));
        step(g, (p) => c[p.id]);
        g.events.length = 0;
        for (const p of g.players) {
          const h = hintFor(g, p);
          if (!h) continue;
          // "Hold" without a circle is exactly what players could not read before.
          if (h.key === 'hold') {
            const q = holdFor(g, p);
            seen.add(q?.kind ?? 'none');
            if (!q || q.tap) bad.add(`${h.text} -> ${q?.kind ?? 'nothing'}`);
          }
          if (h.no && h.key !== 'none') bad.add(`${h.text}: says no, but offers a key`);
          expect(h.text.length).toBeLessThan(110);
        }
      }
      expect([...bad]).toEqual([]);
      expect(seen.size).toBeGreaterThan(2);
      expect(g.phase).toBe('won');
    }, 120_000);
  it('the goal counts the pins that are left', () => {
    const g = createGame('forest', 5, ROLES.slice(0, 2).map((role, id) => ({ id, name: role, role, skin: 'plain' })));
    const i = g.level.obstacles.findIndex((d) => d.kind === 'guard');
    for (let k = 0; k < i; k++) g.obstacles[k].solved = true;
    g.camped = i;
    Object.assign(g.obstacles[i], { planks: g.level.obstacles[i].planks, fed: true });
    const a = goalFor(g, 1);
    g.obstacles[i].progress = 1 / 3;
    const b = goalFor(g, 1);
    expect([a.text, b.text].map((t) => /\d/.exec(t)?.[0])).toEqual(['3', '2']);
    // The page only looks at a goal again when its name changes.
    expect(a.id).not.toBe(b.id);
  });
});
