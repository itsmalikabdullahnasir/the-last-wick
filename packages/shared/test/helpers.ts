import { describe, expect, it } from 'vitest';
import { Bot, ROLES, createGame, generateLevel, step, type Cmd, type GameState, type ObstacleKind, type Region, type Role } from '../src/index';

export const still = (p: Partial<Cmd> = {}): Cmd => ({ seq: 0, mx: 0, my: 0, aim: 0, btn: 0, ...p });
/** Eight gates in a row and nothing else: a plain road for looking at one rule at a time. */
export const ROAD: ObstacleKind[] = ['plates', 'bridge', 'heavy', 'relay', 'mirrors', 'chase', 'code', 'chain'];
export function game(roles: Role[] = ['ember', 'weaver'], region: Region = 'forest', kinds = ROAD, seed = 5): GameState {
  const level = generateLevel(region, seed, roles.length, kinds);
  const g = createGame(region, seed, roles.map((role, id) => ({ id, name: role, role, skin: 'plain' })), level);
  // Most tests look at one rule at a time, without shadows wandering in.
  g.nextShadow = 1e9;
  return g;
}
/** Everyone stands at the first fire, which asks them where to go. */
export function atFire(g: GameState): void {
  const c = g.level.camps[0];
  Object.assign(g.lantern, { x: c.x, y: c.y + 30 });
  g.players.forEach((p, i) => put(g, p.id, c.x - 45 + i * 30, c.y + 50));
  run(g, 1, () => ({}), (s) => !!s.plan);
}
/** A whole night as it is played, with the places already chosen. */
export function night(roles: Role[] = ['ember', 'weaver'], region: Region = 'forest', seed = 5): GameState {
  const g = createGame(region, seed, roles.map((role, id) => ({ id, name: role, role, skin: 'plain' })));
  g.nextShadow = g.nextHunt = 1e9;
  atFire(g);
  g.plan = null;
  g.events.length = 0;
  return g;
}
export function run(g: GameState, seconds: number, input: (id: number, g: GameState) => Partial<Cmd> | null, until?: (g: GameState) => boolean): void {
  for (let i = 0; i < seconds * 20 && g.phase === 'play'; i++) {
    const all = new Map([...g.players, ...(g.hunter ? [g.hunter] : [])].map((p) => [p.id, input(p.id, g)]));
    step(g, (p) => {
      const c = all.get(p.id);
      return c ? still(c) : null;
    });
    if (until?.(g)) return;
  }
}
export const put = (g: GameState, id: number, x: number, y: number) => Object.assign(g.players[id], { x, y, vx: 0, vy: 0 });
export function give(g: GameState, id: number): void {
  Object.assign(g.lantern, { mode: 'held', holder: id, x: g.players[id].x, y: g.players[id].y });
}
export function playOut(region: Region, seed: number, roles: Role[], maxSeconds = 1500): GameState {
  const g = createGame(region, seed, roles.map((role, id) => ({ id, name: role, role, skin: 'plain', bot: true })));
  const bots = roles.map((_, i) => new Bot(i));
  while (g.phase === 'play' && g.t < maxSeconds) {
    const cmds = bots.map((b) => b.think(g));
    step(g, (p) => cmds[p.id]);
    g.events.length = 0;
  }
  return g;
}
/** Whole nights played by bots. Each region has its own file, so that they run side by side. */
export function finishes(region: Region): void {
  describe(`a night in the ${region}`, () => {
    for (const n of [2, 3, 4])
      it(`can be finished by ${n} keepers`, () => {
        const wins = [97, 291, 485].filter((seed, i) => playOut(region, seed, [0, 1, 2, 3].slice(0, n).map((k) => ROLES[(k + i) % 4])).phase === 'won');
        expect(wins.length).toBeGreaterThanOrEqual(2);
      });
  });
}
