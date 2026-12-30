// Measures frame times in a four-keeper practice run. node scripts/perf.mjs [base]
// "throttled phone" is a phone-sized page with the CPU slowed 4x. It shares this computer's graphics chip, so it is only a hint about real phones.
import { chromium } from '@playwright/test';
const base = process.argv[2] ?? 'http://127.0.0.1:3100';
const gpu = process.env.GPU ?? 'high';
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', gpu === 'low' ? '--force_low_power_gpu' : '--force_high_performance_gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
async function run(name, w, h, dpr, slow, region) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: w < 700, hasTouch: w < 700 });
  const p = await c.newPage();
  if (slow > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  await p.goto(`${base}/practice?seed=291`);
  await p.waitForTimeout(1200);
  await p.getByRole('button', { name: { forest: 'Ink Forest', library: 'Drowned Library', mountain: 'Glass Mountain', carnival: 'Hushed Carnival', cellar: 'Wax Cellar' }[region] }).click();
  await p.getByLabel('Echoes').selectOption('3');
  const t0 = Date.now();
  await p.getByRole('button', { name: 'Set out' }).click();
  await p.waitForSelector('.game[data-ready=true]', { timeout: 60000 });
  await p.getByRole('button', { name: 'To the fire' }).click({ timeout: 4000 }).catch(() => {});
  await p.evaluate(() => (window.__lk.source.view.plan = null));
  const load = Date.now() - t0;
  await p.waitForTimeout(3000);
  await p.evaluate(() => (window.__lk.play.frames.length = 0));
  await p.waitForTimeout(9000);
  const r = await p.evaluate(() => {
    const s = window.__lk.play;
    const f = [...s.frames].sort((x, y) => x - y);
    const gl = document.querySelector('.game canvas').getContext('webgl');
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return { n: f.length, mean: f.reduce((x, y) => x + y, 0) / f.length, p95: f[Math.floor(f.length * 0.95)], p99: f[Math.floor(f.length * 0.99)], bake: Math.round(s.bakeMs), size: `${s.scale.width}x${s.scale.height}`, gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?', heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) };
  });
  console.log(`${name} ${region}: ${(1000 / r.mean).toFixed(0)} fps uncapped, p95 ${r.p95.toFixed(1)} ms, p99 ${r.p99.toFixed(1)} ms, canvas ${r.size}, painting ${r.bake} ms, ready in ${load} ms, heap ${r.heap} MB\n   ${r.gpu}`);
  await c.close();
}
for (const r of ['forest', 'carnival', 'cellar']) await run('laptop 1080p', 1920, 1080, 1, 1, r);
for (const r of ['library', 'carnival']) await run('throttled phone', 390, 844, 3, 4, r);
await b.close();
