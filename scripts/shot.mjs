// Dev helper: node shot.mjs out url w h [mx my] [waitMs]
import { chromium } from '@playwright/test';
const [, , out, url, w, h, mx, my, wait] = process.argv;
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +w < 700 ? 2 : 1, hasTouch: +w < 700 });
const p = await c.newPage();
const seen = new Set(); p.on('console', (m) => { const s = m.text().slice(0, 260); if (['error', 'warning'].includes(m.type()) && !seen.has(s) && seen.size < 6) { seen.add(s); console.log(m.type(), s); } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 400)));
await p.goto(url, { waitUntil: 'load' });
await p.waitForTimeout(700);
if (mx) { await p.mouse.move(+mx - 60, +my - 20); await p.mouse.move(+mx, +my, { steps: 10 }); }
await p.waitForTimeout(+(wait ?? 1500));
await p.screenshot({ path: out });
await b.close();
