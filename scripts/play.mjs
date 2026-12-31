// Dev helper: screenshots of a practice run. node play.mjs outPrefix region w h seconds,seconds [bots] [role]
import { chromium } from '@playwright/test';
const [, , out, region, w, h, times, bots = '2', role = 'Ember', seed = '97'] = process.argv;
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +w < 900 ? 2 : 1, hasTouch: +w < 900, isMobile: +w < 900 });
const p = await c.newPage();
const seen = new Set(); p.on('console', (m) => { const s = m.text().slice(0, 260); if (['error', 'warning'].includes(m.type()) && !seen.has(s) && seen.size < 6) { seen.add(s); console.log(m.type(), s); } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.stack?.slice(0, 600)));
await p.goto(`${process.env.E2E_BASE ?? 'http://127.0.0.1:3100'}/practice?seed=${seed}`);
await p.waitForTimeout(1200);
const names = { forest: 'Ink Forest', library: 'Drowned Library', mountain: 'Glass Mountain' };
await p.getByRole('button', { name: names[region] }).click();
await p.getByRole('radio', { name: role }).click();
await p.getByLabel('Echoes').selectOption(bots);
if (times.startsWith('menu')) { await p.waitForTimeout(1500); await p.screenshot({ path: `${out}-menu.png` }); await b.close(); process.exit(); }
await p.getByRole('button', { name: 'Set out' }).click();
await p.waitForSelector('.game[data-ready=true]', { timeout: 30000 });
await p.getByRole('button', { name: 'To the fire' }).click({ timeout: 4000 }).catch(() => {});
await p.evaluate(() => (window.__lk.source.view.plan = null));
let at = 0;
for (const t of times.split(',').map(Number)) {
  await p.waitForTimeout((t - at) * 1000); at = t;
  await p.screenshot({ path: `${out}-${t}.png` });
}
console.log(await p.evaluate(() => { const f = window.__lk.play.frames.slice(-200).sort((a, b) => a - b); return { median: f[100], p95: f[190], t: window.__lk.source.view.t }; }));
await b.close();
