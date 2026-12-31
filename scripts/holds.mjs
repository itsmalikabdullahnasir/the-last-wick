// Dev helper: holds everything that can be held in a practice run and photographs the circle in each state.
// node scripts/holds.mjs outDir [phone]
import { chromium } from '@playwright/test';
const [, , out, size] = process.argv;
const phone = size === 'phone';
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext(phone ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => localStorage.setItem('lk.name', 'Wick'));
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.stack?.slice(0, 700)));
p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
const shot = (n) => p.screenshot({ path: `${out}/${phone ? 'p' : 'd'}-${n}.jpg`, type: 'jpeg', quality: 85 });
await p.goto(`${process.env.E2E_BASE ?? 'http://127.0.0.1:3100'}/practice?seed=97`);
await p.waitForTimeout(800);
await shot('0-choose');
await p.getByRole('button', { name: 'Set out' }).click();
await p.waitForSelector('.game[data-ready=true]');
await p.getByRole('button', { name: 'To the fire' }).click();
await p.waitForTimeout(400);
/** Sets the stage again on every tick, so that nothing walks off. */
await p.evaluate(() => {
  const src = window.__lk.source;
  window.__btns = {};
  src.holdEchoes((c) => ({ ...c, mx: 0, my: 0, btn: 0 }));
  const tick = src.tick.bind(src);
  src.tick = (c) => {
    const g = src.view;
    g.plan = g.vote = null;
    g.nextShadow = g.nextHunt = 1e9;
    g.surprised = true;
    g.lantern.fuel = 90;
    window.__stage?.(g);
    const k = Object.keys(window.__btns).length;
    if (k) src.holdEchoes((q) => ({ ...q, mx: 0, my: 0, btn: 1 }));
    else src.holdEchoes((q) => ({ ...q, mx: 0, my: 0, btn: 0 }));
    return tick({ ...c, mx: 0, my: 0, btn: c.btn });
  };
});
const echoes = (on) => p.evaluate((v) => { window.__btns = v ? { a: 1 } : {}; }, on);
const press = (on) => p.evaluate((v) => { const c = window.__lk.play.b.controls; if (v) c.touch.btn |= 1; else c.touch.btn = 0; if (c.device !== 'touch') window.dispatchEvent(new KeyboardEvent(v ? 'keydown' : 'keyup', { code: 'KeyE' })); }, on);
const gate = (g, kind, set) => { const i = g.level.obstacles.findIndex((d) => d.kind === kind); g.obstacles.forEach((o, k) => { o.solved = k < i; }); g.camped = i; const o = g.obstacles[i]; const d = g.level.obstacles[i]; o.planks = d.planks; set(d, o); };
const kinds = await p.evaluate(() => window.__lk.source.view.level.obstacles.map((d) => d.kind));
console.log(kinds.join(' '));
const G = `const gate = ${gate.toString()};`;
const at = (body, a) => p.evaluate(([src, arg]) => { const h = new Function('g', 'arg', src); window.__stage = (g) => h(g, arg); }, [`${G}${body}`, a]);
const PUT = 'const put = (i, x, y) => Object.assign(g.players[i], { x, y, vx: 0, vy: 0, fade: 0, wisp: false, shield: 0, plank: false });';
const GUARD = (behind) => `${PUT} gate(g, 'guard', (d, o) => { Object.assign(g.lantern, { mode: 'held', holder: 2, x: o.hx - 170, y: o.hy, beam: false }); put(2, o.hx - 170, o.hy); g.shadows = []; if (!o.fed) { put(0, o.hx + 130, o.hy); put(1, o.hx + 150, o.hy); return; } const a = o.ma; put(0, o.hx - Math.cos(a) * 66, o.hy - Math.sin(a) * 66 + 16); ${behind ? 'put(1, o.hx - Math.cos(a) * 66, o.hy - Math.sin(a) * 66 - 22);' : 'put(1, o.hx - 220, o.hy + 60);'} if (arg) { if (o.rung[1] > arg) o.rung[1] = arg; } });`;

await at(GUARD(false), 0.45);
await p.waitForTimeout(3600);
await shot('1-pin-idle');
await press(true);
await p.waitForTimeout(1100);
await shot('2-pin-half');
await at(GUARD(false), 0.82);
await p.waitForTimeout(700);
await shot('3-pin-bright');
await press(false);
await p.waitForTimeout(150);
await shot('4-pin-sweet');
await p.waitForTimeout(500);
await press(true);
await p.waitForTimeout(110);
await shot('5-pin-wait');
await press(false);
await at(GUARD(true), 0.62);
await p.waitForTimeout(3800);
await echoes(true);
await press(true);
await p.waitForTimeout(900);
await shot('6-pin-together');
await press(false);
await echoes(false);
// The board, which has no end.
await at(`${PUT} g.obstacles.forEach((o) => { o.solved = false; }); const s = g.level.sites.find((q) => q.kind === 'hall' || q.kind === 'mill'); g.obstacles.forEach((o, k) => { o.solved = k < s.area; }); g.camped = s.area; put(0, s.post.x, s.post.y); put(1, s.door.x - 60, s.door.y - s.dir * 60); put(2, s.door.x + 60, s.door.y - s.dir * 60); g.shadows = []; Object.assign(g.lantern, { mode: 'held', holder: 2, x: g.players[2].x, y: g.players[2].y });`);
await p.waitForTimeout(1500);
await press(true);
await p.waitForTimeout(700);
await shot('7-endless');
await press(false);
// A friend is caught, and somebody calls for help.
await at(`${PUT} g.obstacles.forEach((o) => { o.solved = false; }); const c = g.level.camps[0]; put(0, c.x + 420, c.y); put(1, c.x + 470, c.y + 6); put(2, c.x + 330, c.y - 40); g.shadows = []; Object.assign(g.lantern, { mode: 'held', holder: 2, x: c.x + 100, y: c.y }); g.players[2].x = c.x + 100; g.players[1].held = -1; g.players[1].need = 'loose'; g.players[1].needT = 5; g.players[2].need = 'fuel'; g.players[2].needT = 5; if (g.players[1].free > 0.4) g.players[1].free = 0.4;`);
await p.waitForTimeout(900);
await press(true);
await p.waitForTimeout(450);
await shot('8-free');
await press(false);
await p.evaluate(() => { window.__stage = null; });
await b.close();
