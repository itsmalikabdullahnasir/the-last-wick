/** Replays exact seeds offline with delayed bots, to separate level problems from network lag. tsx scripts/lagsim.ts region n seed lagTicks */
import { Bot, ROLES, createGame, currentObstacle, encodeSnapshot, applySnapshot, step, type Cmd, type Region } from '../packages/shared/src/index';
const [region, n, seed, lag] = [process.argv[2] as Region, +process.argv[3], +process.argv[4], +process.argv[5]];
const seats = ROLES.slice(0, n).map((role, id) => ({ id, name: role, role, skin: 'plain' }));
const g = createGame(region, seed, seats);
const v = createGame(region, seed, seats);
const bots = seats.map((s) => new Bot(s.id));
const snaps: string[] = [];
const out: Cmd[][] = [];
let lastSolve = 0;
let was = 0;
while (g.phase === 'play' && g.t < 900) {
  snaps.push(JSON.stringify(encodeSnapshot(g, true)));
  g.events = [];
  if (snaps.length > lag) applySnapshot(v, JSON.parse(snaps.shift()!));
  out.push(bots.map((b) => b.think(v)));
  const c = out.length > lag ? out.shift()! : null;
  step(g, (p) => (c ? c[p.id] : { seq: 0, mx: 0, my: 0, aim: 0, btn: 0 }));
  const cur = currentObstacle(g);
  if (cur !== was) { console.log(`  ${(g.t - lastSolve).toFixed(0)}s for ${g.level.obstacles[was]?.kind}`); was = cur; lastSolve = g.t; }
}
console.log(region, n, seed, 'lag', lag * 100, 'ms:', g.phase, g.loss, g.t.toFixed(0), 'at', g.level.obstacles[was]?.kind ?? `${g.level.boss} round ${g.boss.round}`);
