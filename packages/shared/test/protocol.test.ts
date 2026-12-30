import { describe, expect, it } from 'vitest';
import {
  Bot, PROTOCOL_VERSION, ROLES, RateLimit, applySnapshot, cleanName, createGame, encodeSnapshot, packCmd, parseClient, signGuest, signText, skinsFor, hatsFor, step, stepBody, moveEnv, playerSpeed, unpackCmd, validCode, verifyGuest, verifyText, type Body, type Cmd,
} from '../src/index';
import { game, still } from './helpers';

describe('messages from clients', () => {
  it('accepts what the game sends', () => {
    expect(parseClient(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token: 'a.b', name: 'Pip', rk: null, soft: false, skin: 'plain' }))).toMatchObject({ t: 'hello', name: 'Pip' });
    expect(parseClient('{"t":"in","c":[[1,100,0,314,3]]}')).toEqual({ t: 'in', c: [{ seq: 1, mx: 1, my: 0, aim: 3.14, btn: 3 }] });
    expect(parseClient('{"t":"ping","kind":"danger","x":5,"y":6}')).toMatchObject({ kind: 'danger' });
  });
  it('rejects everything else', () => {
    const bad = [
      '', 'x', 'null', '[]', '{}', '{"t":"nope"}', '{"t":"in"}', '{"t":"in","c":[]}', '{"t":"in","c":[[1,2,3]]}', '{"t":"in","c":[[1,"a",0,0,0]]}', '{"t":"in","c":[[-1,0,0,0,0]]}', '{"t":"in","c":[[1.5,0,0,0,0]]}',
      `{"t":"in","c":[${Array(20).fill('[1,0,0,0,0]').join()}]}`, '{"t":"role","role":"admin"}', '{"t":"region","region":"__proto__"}', '{"t":"ready","ready":"yes"}', '{"t":"ping","kind":"here","x":null,"y":1}', '{"t":"emote","e":"x"}',
      '{"t":"hello","v":999,"token":"a","name":"b"}', '{"t":"name","name":"<>"}', '{"t":"skin","skin":"../x"}', '{"t":"hat","hat":"A B"}', '{"t":"vote","i":3}', '{"t":"vote","i":"0"}', '{"t":"tallow","on":1}', 'x'.repeat(5000),
    ];
    for (const b of bad) expect(parseClient(b), b.slice(0, 60)).toBeNull();
    expect(parseClient(new ArrayBuffer(4))).toBeNull();
  });
  it('survives random noise', () => {
    let s = 9;
    const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const make = (d: number): unknown => {
      const r = rnd();
      if (d > 3 || r < 0.4) return [1e309, -1, 0, 'in', null, true, 'ping', NaN, 99][Math.floor(rnd() * 9)];
      return r < 0.7 ? Array.from({ length: Math.floor(rnd() * 5) }, () => make(d + 1)) : { t: ['in', 'ping', 'hello', 'role'][Math.floor(rnd() * 4)], c: make(d + 1), x: make(d + 1), kind: make(d + 1) };
    };
    for (let i = 0; i < 3000; i++) expect(() => parseClient(JSON.stringify(make(0)))).not.toThrow();
  });
  it('never lets a client move faster than full tilt', () => {
    const c = unpackCmd([1, 9999, 9999, 0, 255]);
    expect(Math.hypot(c.mx, c.my)).toBeCloseTo(1);
    expect(c.btn).toBe(31);
  });
  it('cleans names and checks codes', () => {
    expect(cleanName('  <b>Zoë</b>  the   Brave!! ')).toBe('bZoëb the Brav');
    expect(cleanName('علي')).toBe('علي');
    expect(cleanName({})).toBe('');
    expect([validCode('ABCDE'), validCode('ABCD'), validCode('ABC1E'), validCode('ABCIO')]).toEqual([true, false, false, false]);
  });
  it('limits how fast messages may arrive', () => {
    const l = new RateLimit(30, 60, 0);
    expect(Array.from({ length: 100 }, () => l.take(0)).filter(Boolean)).toHaveLength(60);
    expect(l.take(1000)).toBe(true);
    expect(l.strikes).toBe(40);
  });
});

describe('snapshots', () => {
  it('rebuild the same view on a client', () => {
    const seats = ROLES.map((role, id) => ({ id, name: role, role, skin: 'plain' }));
    const g = createGame('mountain', 1234, seats);
    const v = createGame('mountain', 1234, seats);
    const bots = seats.map((s) => new Bot(s.id));
    let rev = -1;
    for (let i = 0; i < 20 * 130 && g.phase === 'play'; i++) {
      const c = bots.map((b) => b.think(g));
      step(g, (p) => c[p.id]);
      applySnapshot(v, JSON.parse(JSON.stringify(encodeSnapshot(g, g.rev !== rev))));
      rev = g.rev;
      g.events = [];
    }
    expect(v.t).toBeCloseTo(g.t);
    g.players.forEach((p, i) => {
      expect(v.players[i].x).toBeCloseTo(p.x, 0);
      expect(v.players[i]).toMatchObject({ wisp: p.wisp, plank: p.plank, flasks: p.flasks, grab: p.grab });
    });
    expect(v.obstacles.map((o) => o.solved)).toEqual(g.obstacles.map((o) => o.solved));
    expect(v.pickups.map((k) => k.taken)).toEqual(g.pickups.map((k) => k.taken));
    expect(v.lantern.fuel).toBeCloseTo(g.lantern.fuel, 0);
    expect(v).toMatchObject({ flame: g.flame, boons: g.boons, bowls: g.bowls, memories: g.memories });
    expect(v.shadows.map((q) => [q.kind, q.plan, q.mode])).toEqual(g.shadows.map((q) => [q.kind, q.plan, q.mode]));
  });
  it('stay small enough for a phone connection', () => {
    const g = game([...ROLES]);
    expect(JSON.stringify(encodeSnapshot(g, false)).length).toBeLessThan(1000);
  });
});

describe('a person as Tallow', () => {
  it('travels to every client', () => {
    const seats = ROLES.slice(0, 2).map((role, id) => ({ id, name: role, role, skin: 'plain' }));
    const make = () => createGame('forest', 5, seats, undefined, { id: 3, name: 'Tam' });
    const g = make();
    const v = make();
    g.t = 50;
    for (let i = 0; i < 300; i++) step(g, (p) => ({ seq: i, mx: p.id === 3 ? -1 : 0, my: 0, aim: 0, btn: 0 }));
    applySnapshot(v, JSON.parse(JSON.stringify(encodeSnapshot(g, true))));
    expect(v.hunter!.x).toBeCloseTo(g.hunter!.x, 0);
    expect(v.hunter!.seq).toBe(299);
    expect(v.level.n).toBe(2);
  });
});

describe('client prediction', () => {
  it('matches the server when replaying unacknowledged commands', () => {
    const g = game();
    const p = g.players[0];
    const cmds: Cmd[] = Array.from({ length: 80 }, (_, i) => unpackCmd(packCmd(still({ seq: i + 1, mx: Math.sin(i / 7), my: Math.cos(i / 11) }))));
    const pred: Body = { x: p.x, y: p.y, vx: 0, vy: 0 };
    for (const c of cmds) {
      const env = moveEnv(g);
      env.t = g.t + 0.05;
      stepBody(env, pred, c.mx, c.my, playerSpeed(g, p), 'walk', 0.05);
      step(g, (q) => (q.id === 0 ? c : still()));
      expect(Math.hypot(pred.x - p.x, pred.y - p.y)).toBeLessThan(0.01);
    }
  });
});

describe('signatures', () => {
  it('accept their own text only', async () => {
    const sig = await signText('k', 'run:abc');
    expect(await verifyText('k', 'run:abc', sig)).toBe(true);
    expect(await verifyText('k', 'run:abd', sig)).toBe(false);
    expect(await verifyText('other', 'run:abc', sig)).toBe(false);
    expect(await verifyText('k', 'run:abc', '')).toBe(false);
  });
  it('protect guest passes from edits and from age', async () => {
    const t = await signGuest('k', { id: 'g1', skins: ['plain'], hats: ['none'], exp: 1000 });
    expect(await verifyGuest('k', t, 500)).toMatchObject({ id: 'g1' });
    expect(await verifyGuest('k', t, 2000)).toBeNull();
    const [, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ id: 'g2', skins: ['dawn'], exp: 9e9 })).toString('base64url');
    expect(await verifyGuest('k', `${forged}.${sig}`, 500)).toBeNull();
    expect(await verifyGuest('k', 'rubbish', 500)).toBeNull();
  });
  const zero = { forest: 0, library: 0, mountain: 0, carnival: 0, cellar: 0, memories: 0, runs: 0, wins: 0 };
  it('earn hats by playing', () => {
    expect(hatsFor(zero)).toEqual(['none']);
    expect(hatsFor({ ...zero, runs: 3, wins: 1, cellar: 1 })).toEqual(['none', 'acorn', 'pot', 'crown', 'candle']);
  });
  it('earn lantern glass by playing', () => {
    expect(skinsFor({ ...zero })).toEqual(['plain']);
    expect(skinsFor({ ...zero, forest: 1, library: 2, mountain: 1, memories: 12 })).toEqual(['plain', 'fern', 'tide', 'frost', 'petal', 'dawn']);
  });
});
