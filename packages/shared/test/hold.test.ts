import { describe, expect, it } from 'vitest';
import {
  BTN, Bot, DIFFICULTIES, EASE, HOLD, REGIONS, ROLES, SWEET, applySnapshot, askHelp, connected, createGame, encodeSnapshot, holdFor, holdsOf, levelFor, needOf, parseClient, reviveGame, serializeGame, step, summarize, undone,
  type Difficulty, type GameState, type Role,
} from '../src/index';
import { game, give, put, run } from './helpers';

const seatsOf = (roles: readonly Role[]) => roles.map((role, id) => ({ id, name: role, role, skin: 'plain' }));
/** Brings a plain road to its nth gate, with the parts already in place. */
function at(i: number, roles: Role[] = ['ember', 'weaver', 'moth']): GameState {
  const g = game(roles);
  for (let k = 0; k < i; k++) g.obstacles[k].solved = true;
  g.obstacles[i].planks = g.level.obstacles[i].planks;
  g.nextHunt = 1e9;
  return g;
}
/** The Gatekeeper, awake, staring at a lantern on the ground, with these keepers behind it. */
function guard(n: number, behind: number[]) {
  const g = createGame('forest', 5, seatsOf(ROLES.slice(0, n)));
  g.nextShadow = g.nextHunt = 1e9;
  const i = g.level.obstacles.findIndex((d) => d.kind === 'guard');
  const d = g.level.obstacles[i];
  const o = g.obstacles[i];
  for (let k = 0; k < i; k++) g.obstacles[k].solved = true;
  g.camped = i;
  o.planks = d.planks;
  const keep = () => {
    g.surprised = true;
    g.lantern.fuel = 100;
    g.shadows = [];
    g.players.forEach((p) => (p.fade = 0));
    Object.assign(g.lantern, { mode: 'ground', holder: -1, x: o.hx - 170, y: o.hy });
    g.players.forEach((p) => (behind.includes(p.id) ? put(g, p.id, o.hx - Math.cos(o.ma) * 60, o.hy - Math.sin(o.ma) * 60) : put(g, p.id, o.hx - 175, o.hy)));
    return false;
  };
  keep();
  run(g, 3, () => ({}), keep);
  return { g, o, keep, pull: (secs: number, who = behind, until?: () => boolean) => run(g, secs, (id) => (who.includes(id) ? { btn: BTN.ACT } : {}), () => { keep(); return until?.() ?? false; }) };
}

describe('holding shows itself', () => {
  it('the Gatekeeper: friends can see the pin coming out', () => {
    const { g, o, pull } = guard(3, [1]);
    const v = createGame('forest', 5, seatsOf(ROLES.slice(0, 3)));
    pull(0.8);
    expect(o.rung[1]).toBeGreaterThan(0.3);
    applySnapshot(v, JSON.parse(JSON.stringify(encodeSnapshot(g, true))));
    const h = holdsOf(v).find((q) => q.kind === 'pin')!;
    expect(h.v).toBeCloseTo(o.rung[1], 1);
    expect(h.hands).toEqual([1]);
  });
  it('letting go loses a little, not everything', () => {
    const { o, pull } = guard(3, [1]);
    pull(0.8);
    const was = o.rung[1];
    pull(0.5, []);
    expect(o.rung[1]).toBeGreaterThan(was - 0.2);
    expect(o.rung[1]).toBeLessThan(was);
  });
  it('it says why nothing happens while the Gatekeeper shakes itself', () => {
    const { g, o, pull } = guard(3, [1]);
    pull(3, [1], () => o.progress > 0.3);
    expect(holdFor(g, g.players[1])!.wait).toBe('rest');
  });
  it('one rope alone says it needs a friend, and two do not', () => {
    const g = at(1);
    const d = g.level.obstacles[1];
    give(g, 2);
    const stand = () => { put(g, 0, d.stations[0].x, d.stations[0].y); put(g, 1, d.stations[1].x, d.stations[1].y); return false; };
    stand();
    run(g, 0.3, (id) => (id === 0 ? { btn: BTN.ACT } : {}), stand);
    expect(holdFor(g, g.players[0])).toMatchObject({ kind: 'rope', wait: 'friend', rate: 0, hands: [0] });
    run(g, 0.3, (id) => (id < 2 ? { btn: BTN.ACT } : {}), stand);
    const h = holdFor(g, g.players[0])!;
    expect(h).toMatchObject({ wait: '', hands: [0, 1] });
    expect(h.rate).toBeGreaterThan(0);
  });
  it('the speed it promises is the speed it has', () => {
    const { g, o, pull } = guard(4, [1, 2]);
    pull(0.2);
    const a = o.rung[1];
    const h = holdFor(g, g.players[1])!;
    pull(0.5);
    expect((o.rung[1] - a) / 0.5).toBeCloseTo(h.rate, 1);
  });
  it('kicking and pulling fill one circle', () => {
    const g = at(0);
    put(g, 1, g.players[0].x + 40, g.players[0].y);
    g.players[0].held = -1;
    g.traps[0] ??= { x: 0, y: 0, cool: 99, seen: 0 };
    const mine = holdFor(g, g.players[0])!;
    const theirs = holdFor(g, g.players[1])!;
    expect(mine.id).toBe(theirs.id);
    expect(mine.tap).toBe(true);
    expect(theirs.tap).toBe(false);
  });
});

describe('together', () => {
  it('two pull a pin faster than one', () => {
    const time = (who: number[]) => { const { g, o, pull } = guard(4, who); const t = g.t; pull(5, who, () => o.progress > 0.3); return g.t - t; };
    expect(time([1, 2])).toBeLessThan(time([1]) * 0.75);
  });
  it('a third hand helps on the ropes, but two are enough', () => {
    const time = (n: number) => {
      const g = at(1, ['ember', 'moth', 'warden', 'weaver']);
      const d = g.level.obstacles[1];
      run(g, 12, (id) => (id < n ? { btn: BTN.ACT } : {}), () => {
        g.lantern.fuel = 100;
        g.players.forEach((p, i) => { p.fade = 0; put(g, i, d.stations[i % 2].x + (i > 1 ? 14 : 0), d.stations[i % 2].y); });
        put(g, 3, d.near.x - 200, d.near.y);
        return g.obstacles[1].solved;
      });
      return g.t;
    };
    expect(time(3)).toBeLessThan(time(2) - 1);
  });
});

describe('perfect release', () => {
  it('letting go in the bright part finishes the pull, with a longer stun', () => {
    const { g, o, pull } = guard(3, [1]);
    let sweet = 0;
    pull(3, [1], () => o.rung[1] > SWEET[0] + 0.05);
    run(g, 0.05, () => ({}), (q) => { sweet += q.events.filter((e) => e.k === 'sweet').length; return false; });
    expect(sweet).toBe(1);
    expect(o.progress).toBeGreaterThan(0.3);
    expect(o.rung[2]).toBeGreaterThan(g.t + 3);
  });
  it('letting go too early does nothing special, and never costs the work', () => {
    const { g, o, pull } = guard(3, [1]);
    pull(3, [1], () => o.rung[1] > 0.4);
    pull(0.1, []);
    expect(o.progress).toBe(0);
    expect(g.events.some((e) => e.k === 'sweet')).toBe(false);
    expect(o.rung[1]).toBeGreaterThan(0.3);
  });
  it('a quick tap in the bright part is not enough', () => {
    const { o, pull } = guard(3, [1]);
    o.rung[1] = 0.8;
    pull(0.1);
    pull(0.05, []);
    expect(o.progress).toBe(0);
  });
  it('a friend pulled free cleanly comes out running', () => {
    const g = at(0);
    g.players[0].held = -1;
    const stay = () => { put(g, 1, g.players[0].x + 40, g.players[0].y); Object.assign(g.lantern, { x: 0, y: 0, fuel: 90 }); return g.players[0].free > SWEET[0] + 0.05; };
    stay();
    run(g, 2, (id) => (id === 1 ? { btn: BTN.ACT } : {}), stay);
    expect(g.players[0].held).toBe(-1);
    run(g, 0.05, () => ({}));
    expect(g.players[0].held).toBe(0);
    expect(g.players[0].dash).toBeGreaterThan(1);
  });
  it('is never needed', () => {
    const { o, pull } = guard(2, [1]);
    pull(HOLD.pinPair + 0.2);
    expect(o.progress).toBeGreaterThan(0.3);
  });
});

describe('asking for help', () => {
  it('reads what is needed from where you stand', () => {
    const { g } = guard(3, [1]);
    expect(needOf(g, g.players[1])).toBe('turn');
    g.players[2].held = -1;
    expect(needOf(g, g.players[2])).toBe('loose');
    g.players[2].held = 0;
    g.players[2].wisp = true;
    expect(needOf(g, g.players[2])).toBe('revive');
    const q = at(1);
    put(q, 0, q.level.obstacles[1].stations[0].x, q.level.obstacles[1].stations[0].y);
    Object.assign(q.lantern, { x: q.players[0].x + 60, y: q.players[0].y });
    expect(needOf(q, q.players[0])).toBe('friend');
    Object.assign(q.lantern, { x: q.players[0].x - 900 });
    q.players[0].fade = 0.4;
    expect(needOf(q, q.players[0])).toBe('light');
    give(q, 0);
    q.lantern.fuel = 20;
    q.players[0].flasks = 0;
    expect(needOf(q, q.players[0])).toBe('fuel');
  });
  it('friends see it over you, it cannot be spammed, and it goes away when it is answered', () => {
    const g = at(0);
    g.players[0].held = -1;
    askHelp(g, 0);
    askHelp(g, 0);
    expect(g.events.filter((e) => e.k === 'need')).toHaveLength(1);
    const v = createGame('forest', 5, seatsOf(['ember', 'weaver', 'moth']), g.level);
    applySnapshot(v, JSON.parse(JSON.stringify(encodeSnapshot(g, false))));
    expect(v.players[0]).toMatchObject({ need: 'loose' });
    expect(v.players[0].needT).toBeGreaterThan(0);
    g.players[0].held = 0;
    run(g, 0.1, () => ({}));
    expect(g.players[0].needT).toBe(0);
    askHelp(g, 1);
    run(g, HOLD.need + 0.2, () => ({}), (q) => { q.lantern.fuel = 90; return false; });
    expect(g.players[1].needT).toBe(0);
  });
  it('the messages are checked', () => {
    expect(parseClient('{"t":"need","x":5}')).toEqual({ t: 'need' });
    expect(parseClient('{"t":"difficulty","difficulty":"story"}')).toEqual({ t: 'difficulty', difficulty: 'story' });
    expect(parseClient('{"t":"difficulty","difficulty":"easy"}')).toBeNull();
    expect(parseClient('{"t":"difficulty"}')).toBeNull();
  });
});

describe('difficulty', () => {
  it('story and normal ask for two pieces at the first gate, nightmare for three, and every road can be walked', () => {
    for (const region of REGIONS) for (const n of [2, 4]) for (let s = 1; s < 12; s++) for (const d of DIFFICULTIES) {
      const lv = levelFor(region, s * 37, n, d);
      expect(connected(lv)).toBe(true);
      expect(lv.sites.filter((q) => q.area === 0)).toHaveLength(EASE[d].pieces);
      expect(lv.obstacles[0].planks).toBe(EASE[d].pieces);
    }
  });
  it('the light lasts longer and the dark is kinder, step by step', () => {
    const left = (d: Difficulty) => {
      const g = createGame('forest', 5, seatsOf(['ember', 'warden']), undefined, null, d);
      g.nextShadow = g.nextHunt = 1e9;
      g.camped = 0;
      Object.assign(g.lantern, { x: g.level.start.x + 1500 });
      put(g, 1, g.level.obstacles[2].near.x, g.level.obstacles[2].near.y);
      run(g, 6, () => ({}));
      return { fuel: g.lantern.fuel, fade: g.players[1].fade, tries: g.tries };
    };
    const [a, b, c] = DIFFICULTIES.map(left);
    expect(a.fuel).toBeGreaterThan(b.fuel);
    expect(b.fuel).toBeGreaterThan(c.fuel);
    expect(a.fade).toBeLessThan(b.fade);
    expect(b.fade).toBeLessThan(c.fade);
    expect([b.tries, c.tries]).toEqual([4, 2]);
    expect(a.tries).toBeGreaterThan(50);
  });
  it('a saved night comes back just as hard, on the same road', () => {
    const g = createGame('carnival', 77, seatsOf(['ember', 'warden']), undefined, null, 'normal');
    const b = reviveGame(serializeGame(g), levelFor);
    expect(b.difficulty).toBe('normal');
    expect(Buffer.from(b.level.tiles)).toEqual(Buffer.from(g.level.tiles));
    expect(b.sites).toHaveLength(6);
  });
  it('a harder night is worth more', () => {
    const score = (d: Difficulty) => { const g = createGame('forest', 5, seatsOf(['ember', 'warden']), undefined, null, d); g.obstacles.forEach((o) => (o.solved = true)); g.phase = 'won'; return summarize(g); };
    expect(score('story').score).toBeLessThan(score('normal').score);
    expect(score('normal').score).toBeLessThan(score('nightmare').score);
    expect(score('normal')).toMatchObject({ places: 6, difficulty: 'normal' });
  });
  it('bots can finish a normal night', () => {
    const g = createGame('forest', 97, seatsOf(['ember', 'weaver']).map((s) => ({ ...s, bot: true })), undefined, null, 'normal');
    const bots = [new Bot(0), new Bot(1)];
    while (g.phase === 'play' && g.t < 1500) { const c = bots.map((b) => b.think(g)); step(g, (p) => c[p.id]); g.events.length = 0; }
    expect(g.phase).toBe('won');
    expect(undone(g)).toEqual([]);
  });
});
