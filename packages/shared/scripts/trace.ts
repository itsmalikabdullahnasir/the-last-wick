/** Prints what each bot is doing in one run. Usage: tsx scripts/trace.ts region n seed from to */
import { Bot, ROLES, createGame, currentObstacle, step, type Region } from '../src/index';
const [region, n, seed, from, to] = [process.argv[2] as Region, +process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6]];
const g = createGame(region, seed, [...Array(n)].map((_, i) => ({ id: i, name: 'b', role: ROLES[(i + seed / 97) % 4], skin: 'plain', bot: true })));
const bots = [...Array(n)].map((_, i) => new Bot(i));
const r = Math.round;
while (g.phase === 'play' && g.t < to) {
  const c = bots.map((b) => b.think(g));
  step(g, (p) => c[p.id]);
  if (g.t >= from && g.tick % 80 === 0) {
    const i = currentObstacle(g);
    const d = g.level.obstacles[i];
    const o = g.obstacles[i];
    console.log(
      g.t.toFixed(0), d?.kind ?? g.boss.mode + g.boss.round,
      d ? `near ${r(d.near.x)},${r(d.near.y)} pl${o.planks}/${d.planks} pr${o.progress.toFixed(2)} h${r(o.hx)},${r(o.hy)} on${o.on.map(Number)}` : g.boss.p.toFixed(2),
      `L ${r(g.lantern.x)},${r(g.lantern.y)} ${g.lantern.mode}${g.lantern.holder} f${r(g.lantern.fuel)}`,
      g.players.map((p) => `${p.role.slice(0, 2)}:${r(p.x)},${r(p.y)} fd${p.fade.toFixed(1)}${p.wisp ? 'W' : ''}${p.plank ? 'P' : ''}${p.grab ? 'G' : ''}F${p.flasks}`).join(' | '), 'sh' + g.shadows.length,
    );
  }
  g.events.length = 0;
}
