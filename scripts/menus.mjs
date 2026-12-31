// Dev helper: photographs the lobby (with a friend as Tallow), the ledger and the journal. node scripts/menus.mjs outDir
import { chromium } from '@playwright/test';
const out = process.argv[2];
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const open = async (w, h) => { const c = await b.newContext(w < 700 ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); return p; };
const base = process.env.E2E_BASE ?? 'http://127.0.0.1:3100';
const [a, t, m] = await Promise.all([open(1280, 720), open(1280, 720), open(390, 844)]);
await a.goto(base); await a.getByRole('button', { name: 'Create room' }).click(); await a.waitForURL(/\/r\//);
await a.getByRole('button', { name: 'Wax Cellar' }).click();
for (const p of [t, m]) { await p.goto(a.url()); await p.getByRole('button', { name: 'ready' }).waitFor(); }
await t.getByRole('button', { name: 'Be Tallow' }).click();
await m.getByRole('button', { name: 'ready' }).tap();
await a.waitForTimeout(1500);
await Promise.all([a.screenshot({ path: `${out}/lobby.png` }), t.screenshot({ path: `${out}/lobby-tallow.png` }), m.screenshot({ path: `${out}/lobby-phone.png` })]);
await a.goto(`${base}/ledger`); await a.waitForTimeout(2500); await a.screenshot({ path: `${out}/ledger.png`, fullPage: true });
await t.goto(`${base}/journal`); await t.waitForTimeout(1500); await t.locator('.beasts').screenshot({ path: `${out}/beasts.png` });
await b.close();
