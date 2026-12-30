// Dev helper: screenshots of the menus and the tutorial. node tour.mjs outPrefix [base]
import { chromium } from '@playwright/test';
const [, , out, base = 'http://127.0.0.1:3000'] = process.argv;
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const shot = async (name, path, w, h, act) => {
  const phone = w < 700 || h < 500;
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const p = await c.newPage();
  const seen = new Set();
  p.on('console', (m) => { const s = m.text().slice(0, 260); if (['error', 'warning'].includes(m.type()) && !seen.has(s)) { seen.add(s); console.log(name, m.type(), s); } });
  p.on('pageerror', (e) => console.log(name, 'PAGEERROR', e.message.slice(0, 300)));
  await p.goto(base + path);
  await p.waitForTimeout(900);
  await act?.(p);
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `${out}-${name}.png` });
  await c.close();
};
await Promise.all([
  shot('land', '/', 1440, 860, async (p) => { await p.mouse.move(700, 500); await p.mouse.move(1080, 520, { steps: 24 }); await p.mouse.move(320, 420, { steps: 30 }); await p.mouse.move(230, 540, { steps: 10 }); }),
  shot('prac', '/practice', 1280, 760, (p) => p.getByRole('button', { name: 'Glass Mountain' }).click()),
  shot('pracphone', '/practice', 390, 844, (p) => p.getByRole('button', { name: 'Drowned Library' }).tap()),
  shot('ledger', '/ledger', 1280, 860, (p) => p.mouse.move(700, 500, { steps: 9 })),
  shot('settings', '/', 1280, 820, (p) => p.getByRole('button', { name: 'Settings' }).click()),
  shot('tut', '/tutorial', 1280, 720, async (p) => { await p.waitForSelector('.game[data-ready=true]'); await p.waitForTimeout(1200); }),
  shot('landscape', '/tutorial', 844, 390, async (p) => { await p.waitForSelector('.game[data-ready=true]'); await p.waitForTimeout(1200); }),
]);
await b.close();
