import { SELF, env, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, signGuest, type ServerMsg } from '@lantern/shared';
import type { Env } from '../src/env';

const ORIGIN = { Origin: 'http://game.test' };
const pass = (id: string, skins = ['plain']) => signGuest('test-secret', { id, skins, hats: ['none', 'pot'], exp: Date.now() + 1e6 });
const create = async () => ((await (await SELF.fetch('http://rt/rooms', { method: 'POST', headers: ORIGIN })).json()) as { code: string }).code;

class Player {
  inbox: ServerMsg[] = [];
  closed: number | null = null;
  constructor(readonly ws: WebSocket) {
    ws.accept();
    ws.addEventListener('message', (e) => {
      if (e.data !== 'o') this.inbox.push(JSON.parse(e.data as string));
    });
    ws.addEventListener('close', (e) => {
      this.closed = e.code;
    });
  }
  send(m: unknown) {
    this.ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  }
  async wait<K extends ServerMsg['t']>(t: K, ok: (m: Extract<ServerMsg, { t: K }>) => boolean = () => true): Promise<Extract<ServerMsg, { t: K }>> {
    for (let i = 0; i < 700; i++) {
      const m = this.inbox.find((x) => x.t === t && ok(x as Extract<ServerMsg, { t: K }>));
      if (m) return m as Extract<ServerMsg, { t: K }>;
      await new Promise((r) => setTimeout(r, 15));
    }
    throw new Error(`no ${t}; got ${this.inbox.map((m) => m.t).slice(-6)}`);
  }
}
async function connect(code: string): Promise<Player> {
  const r = await SELF.fetch(`http://rt/rooms/${code}/ws`, { headers: { ...ORIGIN, Upgrade: 'websocket' } });
  expect(r.status).toBe(101);
  return new Player(r.webSocket!);
}
async function join(code: string, id: string, extra: object = {}): Promise<Player & { rk: string; you: number }> {
  const p = await connect(code);
  p.send({ t: 'hello', v: PROTOCOL_VERSION, token: await pass(id), name: id, rk: null, soft: false, skin: 'plain', ...extra });
  const w = await p.wait('welcome');
  return Object.assign(p, { rk: w.rk, you: w.you });
}

describe('doors', () => {
  it('only opens for the game site', async () => {
    expect((await SELF.fetch('http://rt/rooms', { method: 'POST' })).status).toBe(403);
    expect((await SELF.fetch('http://rt/rooms', { method: 'POST', headers: { Origin: 'http://evil.test' } })).status).toBe(403);
    expect((await SELF.fetch('http://rt/health')).status).toBe(200);
  });
  it('makes rooms, and knows which exist', async () => {
    const code = await create();
    expect(code).toMatch(/^[A-Z]{5}$/);
    expect(await (await SELF.fetch(`http://rt/rooms/${code.toLowerCase()}`, { headers: ORIGIN })).json()).toMatchObject({ code, players: 0, running: false });
    expect((await SELF.fetch('http://rt/rooms/ZZZZZ', { headers: ORIGIN })).status).toBe(404);
    expect((await SELF.fetch('http://rt/rooms/a!', { headers: ORIGIN })).status).toBe(404);
  });
  it('turns away forged passes, strangers to the protocol and a fifth keeper', async () => {
    const code = await create();
    const forged = await connect(code);
    forged.send({ t: 'hello', v: PROTOCOL_VERSION, token: 'abc.def', name: 'x', rk: null, skin: 'plain' });
    expect((await forged.wait('err')).code).toBe('token');
    const odd = await connect(code);
    odd.send('garbage');
    expect((await odd.wait('err')).code).toBe('version');
    for (const id of ['a', 'b', 'c', 'd']) await join(code, id);
    const fifth = await connect(code);
    fifth.send({ t: 'hello', v: PROTOCOL_VERSION, token: await pass('e'), name: 'e', rk: null, soft: false, skin: 'plain' });
    expect((await fifth.wait('err')).code).toBe('full');
  });
});

describe('lobby', () => {
  it('gives each keeper their own role and lets only the host choose the region', async () => {
    const code = await create();
    const a = await join(code, 'a');
    const b = await join(code, 'b');
    b.send({ t: 'role', role: 'ember' });
    b.send({ t: 'region', region: 'mountain' });
    b.send({ t: 'role', role: 'moth' });
    const l = await a.wait('lobby', (m) => m.lobby.seats[1]?.role === 'moth');
    expect(l.lobby.region).toBe('forest');
    expect(l.lobby.seats.map((s) => s.role)).toEqual(['ember', 'moth']);
    a.send({ t: 'region', region: 'mountain' });
    await b.wait('lobby', (m) => m.lobby.region === 'mountain');
  });
  it('lets only the host say how hard the night is, and everybody starts the same one', async () => {
    const code = await create();
    const a = await join(code, 'a');
    const b = await join(code, 'b');
    expect((await a.wait('welcome')).lobby.difficulty).toBe('normal');
    b.send({ t: 'difficulty', difficulty: 'story' });
    a.send({ t: 'difficulty', difficulty: 'nightmare' });
    await b.wait('lobby', (m) => m.lobby.difficulty === 'nightmare');
    expect(a.inbox.some((m) => m.t === 'lobby' && m.lobby.difficulty === 'story')).toBe(false);
    for (const p of [a, b]) p.send({ t: 'ready', ready: true });
    expect((await a.wait('start')).difficulty).toBe('nightmare');
    expect((await b.wait('start')).difficulty).toBe('nightmare');
    // Coming back in the middle of it tells the same.
    b.ws.close();
    await a.wait('s', (m) => (m.d.p[1][7] & 32) === 0);
    const again = await join(code, 'b', { rk: b.rk });
    expect((await again.wait('start')).difficulty).toBe('nightmare');
  });
  it('tells two keepers with one name apart', async () => {
    const code = await create();
    await join(code, 'a', { name: 'Dew' });
    const b = await join(code, 'b', { name: 'Dew' });
    expect((await b.wait('welcome')).lobby.seats.map((s) => s.name)).toEqual(['Dew', 'Dew 2']);
  });
  it('ignores lantern glass that was not earned', async () => {
    const code = await create();
    const a = await join(code, 'a', { skin: 'dawn' });
    expect((await a.wait('welcome')).lobby.seats[0].skin).toBe('plain');
  });
});

describe('hats and Tallow', () => {
  it('wear only what was earned', async () => {
    const code = await create();
    const a = await join(code, 'a', { hat: 'crown' });
    expect((await a.wait('welcome')).lobby.seats[0].hat).toBe('none');
    a.send({ t: 'hat', hat: 'candle' });
    a.send({ t: 'hat', hat: 'pot' });
    expect((await a.wait('lobby', (m) => m.lobby.seats[0].hat !== 'none')).lobby.seats[0].hat).toBe('pot');
  });
  it('one friend can be Tallow, but two keepers are still needed', async () => {
    const code = await create();
    const a = await join(code, 'a');
    const b = await join(code, 'b');
    a.send({ t: 'tallow', on: true });
    await b.wait('lobby', (m) => m.lobby.seats[0].tallow);
    b.send({ t: 'tallow', on: true });
    for (const p of [a, b]) p.send({ t: 'ready', ready: true });
    await a.wait('lobby', (m) => m.lobby.seats.every((s) => s.ready));
    expect(a.inbox.some((m) => m.t === 'lobby' && m.lobby.countdown !== null)).toBe(false);
    const c = await join(code, 'c');
    expect((await c.wait('welcome')).lobby.seats.map((s) => s.tallow)).toEqual([true, false, false]);
    c.send({ t: 'ready', ready: true });
    const start = await a.wait('start');
    expect(start.hunter).toMatchObject({ id: a.you });
    expect(start.seats.map((s) => s.id)).toEqual([b.you, c.you]);
    const from = (await a.wait('s')).d.hu![0];
    for (let i = 1; i <= 14; i++) {
      a.send({ t: 'in', c: [[i, -100, 0, 0, 0]] });
      await new Promise((r) => setTimeout(r, 45));
    }
    expect((await a.wait('s', (m) => (m.d.hu?.[5] ?? 0) >= 12)).d.hu![0]).toBeLessThan(from - 40);
  });
});

describe('a run', () => {
  async function started() {
    const code = await create();
    const a = await join(code, 'a');
    const b = await join(code, 'b');
    a.send({ t: 'ready', ready: true });
    b.send({ t: 'ready', ready: true });
    await a.wait('start');
    return { code, a, b };
  }
  it('starts even if a restart stops the countdown', async () => {
    const code = await create();
    const a = await join(code, 'a');
    const b = await join(code, 'b');
    a.send({ t: 'ready', ready: true });
    b.send({ t: 'ready', ready: true });
    await a.wait('lobby', (m) => m.lobby.countdown === 2);
    // What a restart leaves behind: the seats and the sockets, but no timer.
    await runInDurableObject((env as unknown as Env).ROOMS.get((env as unknown as Env).ROOMS.idFromName(code)), (o) => (o as unknown as { cancelCount(): void }).cancelCount());
    await a.wait('start');
    await b.wait('start');
  }, 15_000);
  it('starts when everyone is ready, moves keepers and acknowledges their input', async () => {
    const { a } = await started();
    const x0 = (await a.wait('s')).d.p[0][1];
    for (let i = 1; i <= 20; i++) {
      a.send({ t: 'in', c: [[i, 100, 0, 0, 0]] });
      await new Promise((r) => setTimeout(r, 40));
    }
    const s = await a.wait('s', (m) => m.d.p[0][15] >= 18);
    expect(s.d.p[0][1]).toBeGreaterThan(x0 + 40);
  });
  it('carries a call for help to the others', async () => {
    const { a, b } = await started();
    await b.wait('s');
    a.send({ t: 'need' });
    const s = await b.wait('s', (m) => !!m.d.p[0][22]);
    expect(s.d.p[1][22]).toBeFalsy();
  });
  it('keeps a seat for someone who drops, and hands it back', async () => {
    const { code, a, b } = await started();
    await b.wait('s');
    b.ws.close();
    await a.wait('s', (m) => (m.d.p[1][7] & 32) === 0);
    const again = await join(code, 'b', { rk: b.rk });
    expect(again.you).toBe(b.you);
    await again.wait('start');
    a.inbox = [];
    await a.wait('s', (m) => (m.d.p[1][7] & 32) !== 0);
    // Someone else holding the key gains nothing without the matching pass.
    const thief = await connect(code);
    thief.send({ t: 'hello', v: PROTOCOL_VERSION, token: await pass('z'), name: 'z', rk: b.rk, soft: false, skin: 'plain' });
    expect((await thief.wait('err')).code).toBe('running');
  });
  it('sleeps when empty and carries on when someone returns', async () => {
    const { code, a, b } = await started();
    await a.wait('s', (m) => m.d.k > 10);
    a.ws.close();
    b.ws.close();
    await new Promise((r) => setTimeout(r, 200));
    const stub = (env as unknown as Env).ROOMS.get((env as unknown as Env).ROOMS.idFromName(code));
    const look = () => runInDurableObject(stub, (o) => ({ loop: (o as unknown as { loop: unknown }).loop, tick: (o as unknown as { game: { tick: number } }).game.tick }));
    const one = await look();
    await new Promise((r) => setTimeout(r, 400));
    const two = await look();
    expect(one.loop).toBeNull();
    expect(two.tick).toBe(one.tick);
    const back = await join(code, 'a', { rk: a.rk });
    expect((await back.wait('s', (m) => m.d.k > one.tick)).d.k).toBeGreaterThan(one.tick);
  });
  it('still listens after a restart that lost its memory', async () => {
    const { code, a } = await started();
    const stub = (env as unknown as Env).ROOMS.get((env as unknown as Env).ROOMS.idFromName(code));
    await runInDurableObject(stub, (o) => (o as unknown as { feeds: Map<number, unknown> }).feeds.clear());
    const x0 = (await a.wait('s')).d.p[0][1];
    for (let i = 1; i <= 16; i++) {
      a.send({ t: 'in', c: [[i, 100, 0, 0, 0]] });
      await new Promise((r) => setTimeout(r, 45));
    }
    expect((await a.wait('s', (m) => m.d.p[0][15] >= 14)).d.p[0][1]).toBeGreaterThan(x0 + 30);
  });
  it('closes the door on floods', async () => {
    const { a } = await started();
    for (let i = 0; i < 1500; i++) a.send({ t: 'emote', e: 'cheer' });
    await a.wait('err', (m) => m.code === 'rate');
  });
});
