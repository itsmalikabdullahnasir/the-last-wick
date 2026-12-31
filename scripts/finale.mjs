// Dev helper: jumps a practice run to its finale or to one obstacle kind, for screenshots. node finale.mjs out region [kind|boss] seconds,seconds [w h]
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
const [, , out, region, what, times, w = '1280', h = '720'] = process.argv;
const js = (await build({ entryPoints: ['packages/shared/src/bot.ts'], bundle: true, format: 'iife', globalName: 'LK', write: false, target: 'es2022' })).outputFiles[0].text;
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: +w, height: +h } })).newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.stack?.slice(0, 400)));
await p.goto(`${process.env.E2E_BASE ?? 'http://127.0.0.1:3100'}/practice?seed=97`);
await p.waitForTimeout(900);
await p.getByRole('button', { name: { forest: 'Ink Forest', library: 'Drowned Library', mountain: 'Glass Mountain' }[region] }).click();
await p.getByRole('button', { name: 'Set out' }).click();
await p.waitForSelector('.game[data-ready=true]');
await p.getByRole('button', { name: 'To the fire' }).click({ timeout: 4000 }).catch(() => {});
await p.evaluate(() => (window.__lk.source.view.plan = null));
await p.addScriptTag({ content: js + ';window.LK=LK' });
await p.evaluate((kind) => {
  const { source, play } = window.__lk;
  const g = source.view;
  const n = kind === 'boss' || kind === 'win' ? g.obstacles.length : g.level.obstacles.findIndex((o) => o.kind === kind);
  g.obstacles.forEach((o, i) => { if (i < n) { o.solved = true; o.progress = 1; } });
  const at = n >= g.obstacles.length ? { x: g.level.arena.x - 120, y: g.level.arena.y } : g.level.obstacles[n].near;
  if (n < g.obstacles.length) g.obstacles[n].planks = g.level.obstacles[n].planks;
  if (kind === 'win') { g.boss.mode = 'gone'; at.x = g.level.beacon.x - 90; }
  g.players.forEach((q, i) => { q.x = at.x - 30 - i * 26; q.y = at.y + i * 22; });
  g.lantern.x = at.x; g.lantern.y = at.y; g.rev++;
  play.cam.x = at.x; play.cam.y = at.y; play.pred = { ...g.players[0], vx: 0, vy: 0 };
  const bot = new window.LK.Bot(0);
  play.b.controls.read = () => ({ ...bot.think(source.view), free: false });
}, what);
let t0 = 0;
for (const t of times.split(',').map(Number)) { await p.waitForTimeout((t - t0) * 1000); t0 = t; await p.screenshot({ path: `${out}-${t}.png` }); }
await b.close();
