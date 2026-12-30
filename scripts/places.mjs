// Dev helper: visits every place, big gate and surprise of a practice run and photographs them.
// node scripts/places.mjs outDir "Ink Forest" [seed] [all|sites|gates|extras|start] [phone]
import { chromium } from '@playwright/test';
const [, , out, region, seed = '97', what = 'all', size] = process.argv;
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const phone = size === 'phone';
const ctx = await b.newContext(phone ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => { localStorage.setItem('lk.hat', 'party'); localStorage.setItem('lk.name', 'Wick'); });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', region, e.stack?.slice(0, 700)));
p.on('console', (m) => m.type() === 'error' && console.log(region, m.text().slice(0, 300)));
const tag = `${region.split(' ').at(-1).toLowerCase()}${phone ? '-phone' : ''}`;
const shot = (n) => p.screenshot({ path: `${out}/${tag}-${n}.jpg`, type: 'jpeg', quality: 82 });
const run = (f, a) => p.evaluate(f, a);
await p.goto(`${process.env.E2E_BASE ?? 'http://127.0.0.1:3100'}/practice?seed=${seed}`);
await p.waitForTimeout(900);
await p.getByRole('button', { name: region }).click();
await p.waitForTimeout(300);
await p.getByRole('button', { name: 'Set out' }).click();
await p.waitForSelector('.game[data-ready=true]');
console.log(tag, 'bake', await run(() => Math.round(window.__lk.play.bakeMs)), 'ms');
await p.waitForTimeout(1200);
if (what === 'start' || what === 'all') await shot('0-job');
await p.getByRole('button', { name: 'To the fire' }).click();
if (what === 'start' || what === 'all') {
  await p.waitForTimeout(1200);
  await shot('0-map');
  await p.locator('.place').first().click();
  await p.waitForTimeout(3500);
  await shot('0-play');
}
await run(() => {
  const src = window.__lk.source;
  src.holdEchoes((c) => ({ ...c, mx: 0, my: 0, btn: window.__btn ?? 0, aim: window.__aim ?? c.aim }));
  window.__put = (area, at, o = {}) => {
    const g = src.view;
    g.plan = null; g.vote = null;
    g.obstacles.forEach((q, i) => { q.solved = i < area; });
    g.camped = area; g.t = Math.max(g.t, 10); g.nextShadow = g.nextHunt = 1e9; g.shadows = o.shadows ?? []; g.surprise = 'none';
    if (g.obstacles[area]) Object.assign(g.obstacles[area], { planks: o.planks ?? 0, fed: false, progress: 0 });
    const spots = o.spots ?? [[0, 0], [-44, 20], [40, 26]];
    g.players.forEach((q, i) => Object.assign(q, { x: at.x + spots[i][0], y: at.y + spots[i][1], vx: 0, vy: 0, fade: 0, wisp: false, plank: false, held: 0, ride: 0, candle: (o.candle ?? []).includes(i) ? 60 : 0, slip: 0, shield: o.shield ?? 0 }));
    const h = o.holder ?? 1;
    Object.assign(g.lantern, { fuel: 80, holder: h, mode: 'held', beam: false, x: g.players[h].x, y: g.players[h].y });
    window.__aim = o.aim; window.__btn = o.btn ?? 0;
    const c = window.__lk.play.cam; c.x = g.players[0].x; c.y = g.players[0].y;
  };
});
const settle = (ms = 1500) => p.waitForTimeout(ms);
const sites = await run(() => window.__lk.source.view.level.sites.map((s) => ({ i: s.i, kind: s.kind, area: s.area, dir: s.dir })));
if (what === 'all' || what === 'sites') for (const s of sites) {
  await run((i) => { const s = window.__lk.source.view.level.sites[i]; window.__put(s.area, s.back, { aim: s.dir * Math.PI / 2 }); }, s.i);
  await settle(1700);
  await shot(`${s.i}-${s.kind}-out`);
  await run((i) => {
    const s = window.__lk.source.view.level.sites[i];
    const g = window.__lk.source.view;
    const mid = { x: s.post.x, y: s.post.y + s.dir * 150 };
    const o = { tower: { spots: [[0, 40 * s.dir], [-40, 0], [60, 0]], btn: 4, aim: s.dir * Math.PI / 2 }, hall: { candle: [0], spots: [[0, 130 * s.dir], [-10, -140 * s.dir], [36, -150 * s.dir]] } }[s.kind] ?? {};
    window.__put(s.area, mid, o);
    if (s.kind === 'raft') { g.players.forEach((q, k) => { if (k < 2) q.ride = s.i + 1; }); Object.assign(g.sites[s.i], { x: s.hands[0].x, y: s.hands[0].y }); }
    if (s.kind === 'climb') Object.assign(g.sites[s.i], { t: 14 });
    if (s.kind === 'locks') g.sites[s.i].on = 1;
    if (s.kind === 'tower') g.lantern.beam = true;
  }, s.i);
  await settle(1300);
  await shot(`${s.i}-${s.kind}-in`);
}
if (what === 'all' || what === 'gates') {
  const gates = await run(() => window.__lk.source.view.level.obstacles.filter((o) => ['map', 'scale', 'shadow', 'guard'].includes(o.kind)).map((o) => ({ i: o.i, kind: o.kind })));
  for (const d of gates) {
    await run((i) => {
      const o = window.__lk.source.view.level.obstacles[i];
      const c = o.kind === 'guard' ? { x: o.limitX - 9 * 48, y: o.y } : { x: o.limitX - 7.5 * 48, y: o.y };
      window.__put(i, c, { planks: o.planks, spots: o.kind === 'shadow' ? [[90, 40], [-60, 0], [90, -60]] : o.kind === 'guard' ? [[20, 40], [-90, 0], [30, -90]] : [[0, 40], [-70, 0], [60, -30]], shield: o.kind === 'guard' ? 9 : 0 });
      if (o.kind === 'scale') window.__lk.source.view.obstacles[i].on[2] = true;
    }, d.i);
    await settle(d.kind === 'guard' ? 3200 : 1500);
    await shot(`g${d.i}-${d.kind}`);
  }
}
if (what === 'all' || what === 'extras') {
  await run(() => { const g = window.__lk.source.view; const o = g.level.obstacles.find((q) => q.kind === 'guard'); const c = g.level.camps.find((q) => q.from === o.i); window.__put(o.i, c); g.surprise = 'storm'; g.surpriseT = 30; });
  await settle(); await shot('x-storm');
  await run(() => { const g = window.__lk.source.view; const o = g.level.obstacles.find((q) => q.kind === 'guard'); const c = g.level.camps.find((q) => q.from === o.i); window.__put(o.i, c); g.surprise = 'thief'; g.surpriseT = 30; g.surprised = true; Object.assign(g.lantern, { mode: 'taken', holder: -1 }); g.shadows = [{ id: 950, kind: 'tallow', plan: 'thief', x: c.x + 200, y: c.y - 40, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 40, skin: -1 }]; });
  await settle(); await shot('x-thief');
  await run(() => { const g = window.__lk.source.view; const c = g.level.camps[0]; window.__put(0, { x: c.x, y: c.y + 150 }); g.surprise = 'none'; const a = g.players[0]; g.wards = [{ x: a.x - 200, y: a.y, r: 110, t: 9, bright: false }, { x: a.x + 210, y: a.y - 40, r: 130, t: 9, bright: true }]; g.fires = [{ x1: a.x - 130, y1: a.y - 170, x2: a.x + 160, y2: a.y - 150, t: 9 }]; });
  await settle(1100); await shot('x-combos');
  await run(() => { const g = window.__lk.source.view; const e = g.level.escape; g.boss.mode = 'gone'; window.__put(g.obstacles.length, { x: e.x0 + 420, y: e.exit.y }); g.beacon = 1; g.escape = 5; g.doors[e.door] = true; });
  await settle(2600); await shot('x-escape');
}
await b.close();
