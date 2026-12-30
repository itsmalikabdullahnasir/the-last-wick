// Dev helper: a lobby with n browsers, screenshots before and after ready, then the first seconds of the run.
import { chromium } from '@playwright/test';
const [, , out, n = '4', base = 'http://127.0.0.1:3100', play = '8'] = process.argv;
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ps = [];
for (let i = 0; i < +n; i++) {
  const phone = i === 1;
  const c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 760 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const p = await c.newPage();
  const seen = new Set();
  p.on('console', (m) => { const s = m.text().slice(0, 260); if (['error', 'warning'].includes(m.type()) && !seen.has(s)) { seen.add(s); console.log(i, m.type(), s); } });
  p.on('pageerror', (e) => console.log(i, 'PAGEERROR', e.message.slice(0, 300)));
  ps.push(p);
}
await ps[0].goto(base);
await ps[0].getByRole('button', { name: 'Create room' }).click();
await ps[0].waitForURL(/\/r\/[A-Z]{5}/);
const url = ps[0].url();
for (const p of ps.slice(1)) { await p.goto(url); await p.getByRole('button', { name: 'ready' }).waitFor(); }
await ps[0].getByRole('button', { name: 'ready' }).waitFor();
await ps[0].waitForTimeout(1500);
await ps[0].screenshot({ path: `${out}-wait.png` });
for (const p of ps.slice(1)) await p.getByRole('button', { name: 'ready' }).click();
await ps[0].waitForTimeout(1200);
await ps[0].screenshot({ path: `${out}-some.png` });
if (ps[1]) await ps[1].screenshot({ path: `${out}-phone.png` });
await ps[0].getByRole('button', { name: 'ready' }).click();
await ps[0].waitForTimeout(2300);
await ps[0].screenshot({ path: `${out}-fire.png` });
await Promise.all(ps.map((p) => p.waitForSelector('.game[data-ready=true]', { timeout: 40000 })));
await ps[0].waitForTimeout(+play * 1000);
await ps[0].screenshot({ path: `${out}-run.png` });
if (ps[1]) await ps[1].screenshot({ path: `${out}-runphone.png` });
await b.close();
