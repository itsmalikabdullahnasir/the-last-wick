// Renders the music and effects to .wav files and prints how loud each is:  node scripts/listen.mjs outDir [music|fx|all]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from '@playwright/test';
const [out, part = 'all'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const need = createRequire(createRequire(import.meta.url).resolve('tsx/package.json'));
const root = path.resolve('apps/web/src');
const js = (await need('esbuild').build({ stdin: { contents: "export { Sound } from './game/audio';", resolveDir: root }, bundle: true, write: false, format: 'iife', globalName: 'A', alias: { '@': root }, tsconfigRaw: '{}' })).outputFiles[0].text;
const b = await chromium.launch({ channel: 'chromium' });
const src = readFileSync(path.join(root, 'game/audio.ts'), 'utf8');
const fx = [...src.slice(src.indexOf('export type Fx'), src.indexOf('const rand')).matchAll(/'(\w+)'/g)].map((m) => m[1]);
const regions = ['menu', 'forest', 'library', 'mountain', 'carnival', 'cellar'];
const jobs = [];
if (part !== 'fx') {
  for (const m of regions) jobs.push([m, m === 'menu' ? 'menu' : 'explore', 44]);
  for (const s of ['camp', 'place', 'tense', 'chase', 'boss', 'escape', 'won', 'lost']) jobs.push([regions[1 + (jobs.length % 5)], s, 22]);
}
if (part !== 'music') for (const f of fx) if (f !== 'chase' && f !== 'won' && f !== 'lost') jobs.push(['forest', f, 4.5]);
await Promise.all([0, 1, 2, 3].map(async (w) => {
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('ERROR', e.message));
  await p.goto('about:blank');
  await p.addScriptTag({ content: js });
  for (let i = w; i < jobs.length; i += 4) {
    const [mood, what, secs] = jobs[i];
    const r = await p.evaluate(async ([m, s, n]) => {
      const t0 = performance.now();
      const a = await globalThis.A.Sound.bounce(m, s, n);
      const L = a.getChannelData(0), R = a.getChannelData(1);
      const pcm = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      let peak = 0, sum = 0;
      for (const v of L) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
      const u = new Uint8Array(pcm.buffer); let str = '';
      for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode(...u.subarray(i, i + 32768));
      return { peak, rms: Math.sqrt(sum / L.length), ms: performance.now() - t0, b64: btoa(str) };
    }, [mood, what, secs]).catch((e) => (console.log('FAIL', mood, what, e.message), null));
    if (!r) continue;
    const pcm = Buffer.from(r.b64, 'base64');
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(32000, 24); h.writeUInt32LE(128000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    writeFileSync(path.join(out, `${mood}_${what}.wav`), Buffer.concat([h, pcm]));
    console.log(`${(mood + ' ' + what).padEnd(22)} peak ${r.peak.toFixed(2)}  rms ${r.rms.toFixed(3)}  ${Math.round(r.ms)} ms`);
  }
}));
await b.close();
