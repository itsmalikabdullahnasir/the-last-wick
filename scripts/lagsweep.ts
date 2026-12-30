/** How often delayed bots win, and where they lose. tsx scripts/lagsweep.ts players lagTicks runsPerRegion [stutters per minute] */
import { Bot, REGIONS, ROLES, applySnapshot, createGame, currentObstacle, encodeSnapshot, step, type Cmd } from '../packages/shared/src/index';
const [n, lag, runs] = [+process.argv[2], +process.argv[3], +process.argv[4]];
/** A stutter freezes one keeper's controls for a second, like bad Wi-Fi. */
const stutter = Number(process.argv[5] ?? 0) / 1200;
let wins = 0;
let all = 0;
let chases = 0;
let falls = 0;
let drags = 0;
const lost: string[] = [];
for (const region of REGIONS) for (let k = 0; k < runs; k++) {
  const seed = 1000 + k * 977 + region.length;
  const seats = ROLES.slice(0, n).map((role, id) => ({ id, name: role, role, skin: 'plain' }));
  const g = createGame(region, seed, seats);
  const v = createGame(region, seed, seats);
  const bots = seats.map((s) => new Bot(s.id));
  const snaps: string[] = [];
  const out: Cmd[][] = [];
  const stuck = seats.map(() => 0);
  const held: (Cmd | null)[] = seats.map(() => null);
  while (g.phase === 'play' && g.t < 700) {
    snaps.push(JSON.stringify(encodeSnapshot(g, true)));
    const run = g.level.obstacles[currentObstacle(g)]?.kind === 'chase';
    for (const e of g.events) if (e.k === 'chase') chases++; else if (run && e.k === 'dragged') drags++; else if (run && e.k === 'wisp') falls++;
    g.events = [];
    if (snaps.length > lag) applySnapshot(v, JSON.parse(snaps.shift()!));
    out.push(bots.map((b) => b.think(v)));
    const c = out.length > lag ? out.shift()! : null;
    seats.forEach((s) => {
      if (stuck[s.id] > 0) stuck[s.id]--;
      else {
        held[s.id] = c?.[s.id] ?? null;
        if (Math.random() < stutter) stuck[s.id] = 20;
      }
    });
    step(g, (p) => held[p.id] ?? { seq: 0, mx: 0, my: 0, aim: 0, btn: 0 });
  }
  all++;
  if (g.phase === 'won') wins++;
  else lost.push(`${region}:${seed} ${g.loss || 'stuck'} ${g.t.toFixed(0)}s at ${g.level.obstacles[currentObstacle(g)]?.kind ?? g.level.boss}`);
}
console.log(`n=${n} each way ${lag * 50} ms, ${stutter * 1200} stutters a minute: won ${wins}/${all}; per chase ${(drags / chases).toFixed(1)} dragged, ${(falls / chases).toFixed(1)} fell${lost.length ? '\n   ' + lost.join('\n   ') : ''}`);
