import { Bot, createGame, generateLevel, step, type Cmd, type GameState, type ObstacleKind, type Region, type Role } from '../src/index';

export const still = (p: Partial<Cmd> = {}): Cmd => ({ seq: 0, mx: 0, my: 0, aim: 0, btn: 0, ...p });
export function game(roles: Role[] = ['ember', 'weaver'], region: Region = 'forest', kinds?: ObstacleKind[], seed = 5): GameState {
  const level = kinds ? generateLevel(region, seed, roles.length, kinds) : undefined;
  const g = createGame(region, seed, roles.map((role, id) => ({ id, name: role, role, skin: 'plain' })), level);
  // Most tests look at one rule at a time, without shadows wandering in.
  g.nextShadow = 1e9;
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
