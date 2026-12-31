// Dev helper: sets up each new situation in a practice run and photographs it.
// node scripts/stage.mjs outDir region scene[,scene...] [phone]
import { chromium } from '@playwright/test';
const [, , out, region, list, size] = process.argv;
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const phone = size === 'phone';
const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => { localStorage.setItem('lk.hat', 'party'); localStorage.setItem('lk.name', 'Wick'); });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', region, e.stack?.slice(0, 600)));
p.on('console', (m) => m.type() === 'error' && console.log(region, m.text().slice(0, 240)));
const tag = `${region.split(' ')[1].toLowerCase()}${phone ? '-phone' : ''}`;
const shot = (n) => p.screenshot({ path: `${out}/${tag}-${n}.png` });
await p.goto(`${process.env.E2E_BASE ?? 'http://127.0.0.1:3100'}/practice?seed=97`);
await p.waitForTimeout(900);
await p.getByRole('button', { name: region }).click();
const evil = list.includes('evil');
if (evil) await p.getByRole('button', { name: 'Be Tallow' }).click();
await p.waitForTimeout(700);
await shot('menu');
await p.getByRole('button', { name: 'Set out' }).click();
await p.waitForSelector('.game[data-ready=true]');
await p.getByRole('button', { name: 'To the fire' }).click({ timeout: 4000 }).catch(() => {});
await p.evaluate(() => (window.__lk.source.view.plan = null));
await p.waitForTimeout(2300);
await shot('intro');
await p.waitForTimeout(5600);
const run = (f, a) => p.evaluate(f, a);
await run(() => {
  const src = window.__lk.source;
  src.holdEchoes((c) => ({ ...c, mx: 0, my: 0, btn: window.__btn ?? 0, aim: window.__aim ?? c.aim }));
  window.__go = (kind, spots, o = {}) => {
    const g = src.view;
    const i = typeof kind === 'number' ? kind : g.level.obstacles.findIndex((d) => d.kind === kind);
    g.obstacles.forEach((q, k) => { q.solved = k < i; q.progress = 0; if (k === i) q.planks = 9; });
    g.shadows = []; g.nextShadow = 1e9; g.nextHunt = 1e9; g.vote = null; g.lantern.fuel = 88;
    const d = g.level.obstacles[i];
    const base = o.at ?? (d ? d.stations[0] ?? d.near : g.level.arena);
    g.players.forEach((q, k) => Object.assign(q, { x: base.x + spots[k][0], y: base.y + spots[k][1], fade: 0, wisp: false, held: 0, vx: 0, vy: 0 }));
    Object.assign(g.lantern, { mode: 'held', holder: o.holder ?? 0, x: g.players[o.holder ?? 0].x, y: g.players[o.holder ?? 0].y });
    return { i, d };
  };
});
const face = async (x, y) => { if (!phone) await p.mouse.move(x, y); };
const scenes = {
  start: async () => { await shot('start'); },
  code: async () => {
    await run(() => window.__go('code', [[0, 40], [190, -130], [330, 40]], { holder: 0 }));
    await face(900, 300); await p.keyboard.down('KeyE'); await p.waitForTimeout(700); await shot('code'); await p.keyboard.up('KeyE');
  },
  chain: async () => {
    await run(() => { const g = window.__lk.source.view; const d = g.level.obstacles.find((q) => q.kind === 'chain'); const s = (d.seals[0].x - d.stations[0].x); window.__go('chain', [[0, 0], [150, 26], [s - 150, -20]]); });
    await face(1100, 360); await p.waitForTimeout(700); await shot('chain');
  },
  chimes: async () => {
    await run(() => { const g = window.__lk.source.view; const d = g.level.obstacles.find((q) => q.kind === 'chimes'); window.__go('chimes', [[20, 40], [d.stations[1].x - d.stations[0].x - 20, d.stations[1].y - d.stations[0].y + 10], [-80, 120]]); });
    await p.waitForTimeout(700); await shot('chimes');
  },
  chase: async () => {
    await run(() => { const g = window.__lk.source.view; const d = g.level.obstacles.find((q) => q.kind === 'chase'); window.__go('chase', [[0, 0], [70, 30], [-60, 20]], { at: { x: d.startX + 60, y: d.near.y } }); const l = g.level; const c = Math.floor((d.startX + 60) / 48); for (let r = 2; r < l.h - 2; r++) if (l.tiles[r * l.w + c] === 1) { g.players.forEach((q) => (q.y = (r + 1.5) * 48)); break; } });
    await p.waitForTimeout(1300); await shot('chase0'); await p.waitForTimeout(1700); await shot('chase1'); await p.waitForTimeout(700); await shot('chase2'); await p.waitForTimeout(500); await shot('chase3');
  },
  follow: async () => {
    await run(() => { const at = window.__lk.source.view.level.obstacles[1].near; window.__go(1, [[-420, 0], [-240, 10], [-330, 70]], { at }); const g = window.__lk.source.view; window.__aim = 0; const v = g.players[1]; g.shadows.push({ id: 900, kind: 'tallow', plan: 'follow', x: v.x - 140, y: v.y, hp: 1, mode: 'follow', tm: 0, a: 0, cool: 8, skin: 1 }); });
    await face(900, 340); await p.waitForTimeout(900); await shot('follow');
    if (!phone) { await p.keyboard.press('KeyB'); await p.waitForTimeout(200); await shot('shout'); }
    await run(() => { const g = window.__lk.source.view; g.shadows = []; window.__lk.source.events.push({ k: 'ping', p: 1, kind: 'behind', x: g.players[0].x, y: g.players[0].y }); });
    await p.waitForTimeout(330); await shot('alarm'); await run(() => { window.__aim = undefined; }); await p.waitForTimeout(1500);
  },
  drag: async () => {
    await run(() => { const at = window.__lk.source.view.level.obstacles[1].near; window.__go(1, [[-420, 0], [-240, 10], [-330, 70]], { at, holder: 2 }); const g = window.__lk.source.view; const v = g.players[0]; g.shadows.push({ id: 901, kind: 'tallow', plan: 'watch', x: v.x - 60, y: v.y, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 30, skin: -1 }); window.__aim = 0; });
    await face(1200, 350); await p.waitForTimeout(260); await shot('drag0'); await p.waitForTimeout(1300); await shot('drag1');
  },
  eyes: async () => {
    await run(() => { const at = window.__lk.source.view.level.obstacles[1].near; window.__go(1, [[-420, 0], [-340, 10], [-390, 70]], { at }); const g = window.__lk.source.view; const v = g.players[0]; g.shadows.push({ id: 902, kind: 'tallow', plan: 'watch', x: v.x + 260, y: v.y - 60, hp: 1, mode: 'windup', tm: 1.6, a: 3, cool: 30, skin: -1 }); });
    await p.waitForTimeout(900); await shot('eyes'); await p.waitForTimeout(1500); await shot('watched');
  },
  flash: async () => {
    await run(() => { const at = window.__lk.source.view.level.obstacles[1].near; window.__go(1, [[-420, 0], [-340, 10], [-390, 70]], { at }); const g = window.__lk.source.view; const v = g.players[0]; for (let i = 0; i < 3; i++) g.shadows.push({ id: 910 + i, kind: i ? 'stalker' : 'snuffer', plan: 'none', x: v.x + 170, y: v.y - 90 + i * 80, hp: 1, mode: 'prowl', tm: 0, a: 3, cool: 9, skin: -1 }); });
    await p.waitForTimeout(400); if (!phone) await p.keyboard.press('Space'); else await p.getByRole('button', { name: /^Flash/ }).tap(); await p.waitForTimeout(120); await shot('flash'); await p.waitForTimeout(500); await shot('flash2');
  },
  mask: async () => {
    await run(() => { const at = window.__lk.source.view.level.obstacles[1].near; window.__go(1, [[-420, 0], [-340, 10], [-390, 70]], { at, holder: 1 }); const g = window.__lk.source.view; const v = g.players[0]; g.shadows.push({ id: 920, kind: 'mimic', plan: 'none', x: v.x - 60, y: v.y - 20, hp: 1, mode: 'windup', tm: 0.55, a: 0, cool: 0, skin: 2 }); });
    await p.waitForTimeout(330); await shot('mask'); await p.waitForTimeout(400); await shot('mask2');
  },
  frog: async () => {
    await run(() => { const at = window.__lk.source.view.level.obstacles[1].near; window.__go(1, [[-420, 0], [-340, 10], [-390, 70]], { at }); const g = window.__lk.source.view; const v = g.players[0]; g.shadows.push({ id: 930, kind: 'frog', plan: 'none', x: v.x + 100, y: v.y + 30, hp: 1, mode: 'prowl', tm: 0.4, a: 0.3, cool: 9, skin: -1 }); });
    await p.waitForTimeout(500); await shot('frog');
  },
  room: async () => {
    for (const [k, r] of (await run(() => window.__lk.source.view.level.rooms)).entries()) {
      await run((q) => { const g = window.__lk.source.view; const s = g.level.obstacles.findIndex((d) => d.limitX > q.x); window.__go(s, [[-40, 20], [40, 40], [0, 60]], { at: q }); }, r);
      await p.waitForTimeout(800); await shot(`room${k}-${r.kind}`);
      if (r.kind === 'bowl') { await p.keyboard.press('KeyE'); await p.waitForTimeout(1100); await shot(`room${k}-swapped`); }
    }
  },
  vote: async () => {
    await run(() => { window.__go(1, [[-420, 0], [-340, 10], [-390, 70]], { at: window.__lk.source.view.level.obstacles[1].near }); window.__lk.source.view.vote = { opts: [0, 4, 7], t: 15, picks: {} }; });
    await p.waitForTimeout(3300); await shot('vote'); await p.keyboard.press('Digit2'); await p.waitForTimeout(700); await shot('boon');
  },
  boss: async () => {
    await run(() => { const g = window.__lk.source.view; const a = g.level.arena; window.__go(g.level.obstacles.length, [[-190, 60], [-110, 130], [-230, 130]], { at: a }); });
    await face(760, 300); await p.waitForTimeout(1500); await shot('boss'); await p.waitForTimeout(7200); await shot('boss2');
  },
  evil: async () => {
    await p.waitForTimeout(500); await shot('hidden');
    await run(() => { const g = window.__lk.source.view; g.hunter.hide = 0; const v = g.players[0]; g.hunter.x = v.x - 200; g.hunter.y = v.y; g.t = 60; g.tick = 1200; g.obstacles[0].solved = true; window.__aim = 0; });
    await p.waitForTimeout(700); await shot('out'); await run(() => { window.__aim = Math.PI; }); await p.waitForTimeout(900); await shot('seen');
    await run(() => { window.__aim = 0; const g = window.__lk.source.view; const v = g.players[1]; g.hunter.x = v.x - 30; g.hunter.y = v.y; const s = g.shadows.find((q) => q.plan === 'human'); if (s) { s.x = g.hunter.x; s.y = g.hunter.y; } g.hunter.grabCd = 0; }); await p.waitForTimeout(150);
    await p.keyboard.press('KeyE'); await p.waitForTimeout(900); await shot('grab');
  },
};
for (const s of list.split(',')) { try { await scenes[s](); } catch (e) { console.log('SCENE', s, String(e).slice(0, 300)); } }
await b.close();
