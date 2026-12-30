/** How frightening is the chase? Prints its length and how close he comes. */
import { Bot, REGIONS, ROLES, chasing, createGame, hunter, step } from '../src/index';
for (const n of [2, 3, 4]) {
  const len: number[] = [];
  const min: number[] = [];
  const mean: number[] = [];
  let drags = 0;
  for (const region of REGIONS) for (let s = 1; s <= 4; s++) {
    const g = createGame(region, s * 61, ROLES.slice(0, n).map((role, id) => ({ id, name: role, role, skin: 'plain', bot: true })));
    const bots = g.players.map((p) => new Bot(p.id));
    let t0 = 0;
    let t1 = 0;
    const d: number[] = [];
    while (g.phase === 'play' && g.t < 700) {
      const c = bots.map((b) => b.think(g));
      step(g, (p) => c[p.id]);
      for (const e of g.events) if (e.k === 'dragged' && chasing(g)) drags++;
      g.events.length = 0;
      if (chasing(g)) {
        t0 ||= g.t;
        t1 = g.t;
        const h = hunter(g);
        if (h && h.mode === 'chase') d.push(Math.min(...g.players.filter((p) => !p.wisp).map((p) => Math.hypot(p.x - h.x, p.y - h.y))));
      } else if (t0) break;
    }
    if (d.length) {
      len.push(t1 - t0);
      min.push(Math.min(...d));
      mean.push(d.reduce((a, b) => a + b, 0) / d.length);
    }
  }
  const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0);
  console.log(`n=${n}: lasts ${avg(len)}s, closest ${avg(min)}px, usually ${avg(mean)}px behind, caught ${drags} times in ${len.length}`);
}
