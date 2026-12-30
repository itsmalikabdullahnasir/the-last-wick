/** Plays full bot runs offline to check that every region can be won, and to tune difficulty. */
import { Bot, REGIONS, ROLES, createGame, currentObstacle, step, type Region, type Role } from '../src/index';

const seeds = Number(process.argv[2] ?? 12);
const only = process.argv[3] as Region | undefined;
const verbose = process.argv.includes('-v');
let worst = 0;
let ticks = 0;
let spent = 0;
for (const region of REGIONS) {
  if (only && only !== region && !only.startsWith('-')) continue;
  for (const n of [2, 3, 4]) {
    let wins = 0;
    const times: number[] = [];
    const fails: string[] = [];
    for (let s = 1; s <= seeds; s++) {
      const roles: Role[] = [0, 1, 2, 3].slice(0, n).map((i) => ROLES[(i + s) % 4]);
      const g = createGame(region, s * 97, roles.map((role, i) => ({ id: i, name: role, role, skin: 'plain', bot: true })));
      const bots = roles.map((_, i) => new Bot(i));
      const max = 20 * 60 * 25;
      while (g.phase === 'play' && g.tick < max) {
        const a = performance.now();
        const cmds = bots.map((b) => b.think(g));
        step(g, (p) => cmds[p.id]);
        const d = performance.now() - a;
        spent += d;
        ticks++;
        if (d > worst && g.tick > 40) worst = d;
        g.events.length = 0;
      }
      if (g.phase === 'won') { wins++; times.push(g.t); }
      else {
        const c = currentObstacle(g);
        fails.push(`seed ${s * 97}: ${g.phase}/${g.loss} t=${g.t.toFixed(0)} at ${g.level.obstacles[c]?.kind ?? 'boss r' + g.boss.round} [${g.level.obstacles.map((o) => o.kind)}]`);
      }
    }
    const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0;
    console.log(`${region.padEnd(9)} n=${n} wins ${wins}/${seeds} avg ${avg.toFixed(0)}s`);
    if (verbose) fails.forEach((f) => console.log('   ', f));
  }
}
console.log(`tick cost: avg ${(spent / ticks).toFixed(3)} ms, worst ${worst.toFixed(1)} ms`);
