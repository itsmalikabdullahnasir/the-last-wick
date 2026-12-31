/**
 * Plays real runs over the network with bot keepers, to test a deployed or local stack end to end.
 *   tsx scripts/bots.ts --web https://... --rt https://... --n 3 --region forest [--lose] [--room CODE] [--seconds 60] [--drop] [--hunt] [--hard story|normal|nightmare]
 */
import { Bot, HunterBot, currentObstacle, PROTOCOL_VERSION, applySnapshot, createGame, packCmd, undone, type Cmd, type GameEvent, type GameView, type Region, type ServerMsg } from '../packages/shared/src/index';

const arg = (k: string, d = '') => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || !process.argv[i + 1] ? 'true' : process.argv[i + 1]); };
const WEB = arg('web', 'http://127.0.0.1:3100');
const RT = arg('rt', 'http://127.0.0.1:8787');
const N = Number(arg('n', '2'));
const region = arg('region', 'forest') as Region;
const lose = arg('lose') === 'true';
const drop = arg('drop') === 'true';
/** The last client plays Tallow. */
const hunt = arg('hunt') === 'true';
const limit = Number(arg('seconds', '1500')) * 1000;
const tag = `${region} n=${N}${lose ? ' lose' : ''}${drop ? ' drop' : ''}${hunt ? ' hunt' : ''}`;

interface Client { ws: WebSocket; you: number; rk: string; view: GameView | null; over: Extract<ServerMsg, { t: 'over' }> | null; ready: Promise<void> }
const gaps: number[] = [];
let sent = 0;
let bytes = 0;
let last = 0;

async function token(): Promise<string> {
  const r = await fetch(`${WEB}/api/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error(`guest ${r.status}`);
  return ((await r.json()) as { token: string }).token;
}
function open(code: string, tok: string, i: number, rk: string | null = null): Client {
  const ws = new WebSocket(`${RT.replace(/^http/, 'ws')}/rooms/${code}/ws`, { headers: { Origin: WEB } } as unknown as string[]);
  const c: Client = { ws, you: -1, rk: '', view: null, over: null, ready: Promise.resolve() };
  c.ready = new Promise((ok, no) => {
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: tok, name: `Test ${'ABCD'[i]}`, rk, soft: false, skin: 'plain', hat: 'none' }));
    ws.onerror = () => no(new Error('socket'));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as ServerMsg;
      if (i === 0) bytes += (e.data as string).length;
      if (m.t === 'welcome') { c.you = m.you; c.rk = m.rk; ok(); }
      else if (m.t === 'err') no(new Error(m.code));
      else if (m.t === 'start') c.view = createGame(m.region, m.seed, m.seats, undefined, m.hunter, m.difficulty);
      else if (m.t === 's' && c.view) {
        applySnapshot(c.view, m.d);
        if (i === 0) note(c.view, m.d.e ?? []);
        if (i === 0) { const now = performance.now(); if (last) gaps.push(now - last); last = now; }
      } else if (m.t === 'over') c.over = m;
    };
  });
  return c;
}
/** The last things that happened, printed when a run is lost. */
const diary: string[] = [];
function note(v: GameView, evs: GameEvent[]): void {
  const where = v.level.obstacles[currentObstacle(v)]?.kind ?? v.level.boss;
  for (const e of evs) if (!['ping', 'emote', 'ability', 'flask', 'press'].includes(e.k)) diary.push(`${v.t.toFixed(1)} ${where} ${e.k} ${'p' in e ? e.p : ''}`);
  if (v.tick % 20 === 0) diary.push(`${v.t.toFixed(0)} ${where} fuel ${v.lantern.fuel.toFixed(0)} ${v.lantern.mode}${v.lantern.holder} ${v.players.map((p) => `p${p.id}(${p.x.toFixed(0)},${p.y.toFixed(0)} fade ${p.fade.toFixed(1)}${p.wisp ? ' wisp' : ''}${p.held ? ' held' : ''})`).join(' ')} lamp(${v.lantern.x.toFixed(0)},${v.lantern.y.toFixed(0)}) ${v.shadows.filter((s) => s.kind === 'tallow').map((s) => `T(${s.x.toFixed(0)},${s.y.toFixed(0)} ${s.mode})`).join('')}`);
  if (diary.length > 90) diary.shift();
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const t0 = Date.now();
const code = arg('room') || ((await (await fetch(`${RT}/rooms`, { method: 'POST', headers: { Origin: WEB } })).json()) as { code: string }).code;
const toks = await Promise.all(Array.from({ length: N }, token));
const cs: Client[] = [];
for (let i = 0; i < N; i++) { const c = open(code, toks[i], i); await c.ready; cs.push(c); }
if (!arg('room')) cs[0].ws.send(JSON.stringify({ t: 'region', region }));
if (arg('hard')) cs[0].ws.send(JSON.stringify({ t: 'difficulty', difficulty: arg('hard') }));
if (hunt) cs[N - 1].ws.send(JSON.stringify({ t: 'tallow', on: true }));
await wait(200);
cs.forEach((c) => c.ws.send(JSON.stringify({ t: 'ready', ready: true })));
while (cs.some((c) => !c.view)) { await wait(100); if (Date.now() - t0 > 60_000) throw new Error('never started'); }
console.log(`[${tag}] room ${code} seed ${cs[0].view!.level.seed} started`);

const bots = cs.map((c) => (c.view!.hunter?.id === c.you ? new HunterBot() : new Bot(c.you)));
if (hunt && !cs[0].view!.hunter) throw new Error('nobody became Tallow');
let votes = 0;
const seq = cs.map(() => 1);
const prev: (Cmd | null)[] = cs.map(() => null);
const queue: Cmd[][] = cs.map(() => []);
let dropped = false;
const loop = setInterval(() => {
  cs.forEach((c, i) => {
    if (!c.view || c.ws.readyState !== WebSocket.OPEN || c.over) return;
    if (c.view.vote && c.view.vote.picks[c.you] === undefined && c.view.tick % 20 === 0 && c.view.hunter?.id !== c.you) { c.ws.send(JSON.stringify({ t: 'vote', i: i % 3 })); votes++; }
    // Round the fire: go in pairs, the first pair to one place and the second to another.
    const plan = c.view.plan;
    if (plan && plan.picks[c.you] === undefined && c.view.tick % 20 === 0 && c.view.hunter?.id !== c.you) { const to = undone(c.view); if (to.length) c.ws.send(JSON.stringify({ t: 'site', i: to[(i >> 1) % to.length].i })); }
    const cmd = bots[i].think(c.view);
    if (lose) { cmd.mx = i ? Math.cos(i * 2) : 0; cmd.my = i ? Math.sin(i * 2) : 0; cmd.btn = 0; }
    cmd.seq = seq[i]++;
    const p = prev[i];
    if (p && !cmd.mx && !cmd.my && !cmd.btn && !p.mx && !p.my && !p.btn && Math.abs(p.aim - cmd.aim) < 0.12) return;
    prev[i] = cmd;
    queue[i].push(cmd);
    if (queue[i].length >= 2 || p?.btn !== cmd.btn) { c.ws.send(JSON.stringify({ t: 'in', c: queue[i].map(packCmd) })); queue[i] = []; sent++; }
  });
}, 50);

while (!cs.some((c) => c.over) && Date.now() - t0 < limit) {
  await wait(250);
  if (drop && !dropped && cs[0].view!.t > 12) {
    // Cut the line of whoever holds the lantern, then come back with the same key.
    dropped = true;
    const h = Math.max(0, cs.findIndex((c) => c.you === cs[0].view!.lantern.holder));
    const o = (h + 1) % N;
    cs[h].ws.close();
    await wait(2500);
    const v = cs[o].view!;
    const p = v.players.find((q) => q.id === cs[h].you)!;
    console.log(`[${tag}] dropped holder: lantern ${v.lantern.mode} by ${v.lantern.holder}, connected=${p.connected}`);
    if (v.lantern.holder === cs[h].you) throw new Error('lantern stayed with a missing keeper');
    const back = open(code, toks[h], h, cs[h].rk);
    await back.ready;
    if (back.you !== cs[h].you) throw new Error('lost the seat');
    while (!back.view) await wait(50);
    cs[h] = back;
    console.log(`[${tag}] reconnected to seat ${back.you}`);
  }
}
clearInterval(loop);
const v = cs[0].view!;
const o = cs.find((c) => c.over)?.over;
gaps.sort((a, b) => a - b);
const q = (k: number) => gaps[Math.floor(gaps.length * k)]?.toFixed(0);
console.log(`[${tag}] ${o ? (o.result.won ? 'WON' : `LOST (${o.why})`) : 'STOPPED'} t=${v.t.toFixed(0)}s wall=${((Date.now() - t0) / 1000).toFixed(0)}s save=${o?.save} votes=${votes} gifts=${v.boons.length}${o?.hunter ? ` caught=${o.hunter.caught}` : ''} score=${o?.result.score} | snapshot gap ms p50=${q(0.5)} p95=${q(0.95)} p99=${q(0.99)} max=${q(0.9999)} | sent ${sent} msgs | ${(bytes / 1024 / Math.max(1, v.t)).toFixed(1)} KB/s per client`);
if (o && !o.result.won && !lose) console.log(diary.join('\n'));
cs.forEach((c) => c.ws.close());
process.exit(o && o.result.won !== lose ? 0 : 1);
