/** Counts how often each monster matters in bot runs, to tune how scary a night is. */
import { Bot, REGIONS, ROLES, createGame, step } from '../src/index';
for (const n of [2, 4]) {
  const c: Record<string, number> = {};
  let runs = 0;
  let secs = 0;
  for (const region of REGIONS) for (let s = 1; s <= 10; s++) {
    const g = createGame(region, s * 131, ROLES.slice(0, n).map((role, id) => ({ id, name: role, role, skin: 'plain', bot: true })));
    const bots = g.players.map((p) => new Bot(p.id));
    while (g.phase === 'play' && g.t < 900) {
      const cmds = bots.map((b) => b.think(g));
      step(g, (p) => cmds[p.id]);
      for (const e of g.events) {
        const k = e.k === 'grabbed' ? (e.n ? 'mimic grab' : 'hands grab') : e.k;
        c[k] = (c[k] ?? 0) + 1;
      }
      g.events.length = 0;
    }
    runs++;
    secs += g.t;
  }
  console.log(`n=${n} avg ${(secs / runs).toFixed(0)}s per run:`, ['hush', 'taken', 'sent', 'mimic grab', 'hands grab', 'freed', 'wisp', 'snuff', 'banish', 'catch', 'perfect'].map((k) => `${k} ${((c[k] ?? 0) / runs).toFixed(1)}`).join(', '));
}
