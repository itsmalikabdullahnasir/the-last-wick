import { describe, expect, it } from 'vitest';
import {
  BTN, Bot, CANDLE_SECONDS, FUEL_MAX, GOALS, REGIONS, ROLES, ROLE_WEIGHT, SCALE_GOAL, STONE_WEIGHTS, T, TILE, applySnapshot, areaOf, awardsFor, castPlan, createGame, dist, encodeSnapshot, freshStats, goalOf, PLAN_SECONDS, isLit, lanternGlow, moveEnv, pieceLocked, reviveGame, generateLevel, levelFor, scaleWeight,
  serializeGame, siteFor, step, stepBody, summarize, surpriseOf, tileAt, tryAgain, undone, type GameState, type ObstacleKind, type Role, type SiteDef, type SiteKind,
} from '../src/index';
import { atFire, give, night, put, run, still } from './helpers';

/** A night whose first area has the place we want to look at. */
function at(kind: SiteKind, roles: Role[] = ['ember', 'weaver']): { g: GameState; s: SiteDef } {
  for (const region of REGIONS) for (let seed = 1; seed < 40; seed++) {
    if (!generateLevel(region, seed, roles.length).sites.some((q) => q.area === 0 && q.kind === kind)) continue;
    const g = night(roles, region, seed);
    return { g, s: g.level.sites.find((q) => q.area === 0 && q.kind === kind)! };
  }
  throw new Error(kind);
}
/** A night standing at the gate we want to look at, with every piece already in it. */
function gate(kind: ObstacleKind, roles: Role[] = ['ember', 'weaver']): { g: GameState; i: number } {
  for (const region of REGIONS) for (let seed = 1; seed < 40; seed++) {
    const lv = generateLevel(region, seed, roles.length);
    const i = lv.obstacles.findIndex((o) => o.kind === kind);
    if (i < 0) continue;
    const g = night(roles, region, seed);
    for (let k = 0; k < i; k++) g.obstacles[k].solved = true;
    for (const q of g.level.sites) if (q.area <= i) g.sites[q.i].done = true;
    g.obstacles[i].planks = lv.obstacles[i].planks;
    g.camped = i;
    const o = lv.obstacles[i];
    for (const p of g.players) put(g, p.id, o.near.x, o.near.y);
    Object.assign(g.lantern, { x: o.near.x, y: o.near.y, mode: 'ground', holder: -1 });
    return { g, i };
  }
  throw new Error(kind);
}
const press = (g: GameState, id: number, btn: number = BTN.ACT) => {
  run(g, 0.05, () => ({}));
  run(g, 0.05, (p) => (p === id ? { btn } : {}));
};
const tileOf = (g: GameState, t: number, s: SiteDef) => {
  for (let i = 0; i < g.level.tiles.length; i++) {
    const p = { x: (i % g.level.w + 0.5) * TILE, y: (Math.floor(i / g.level.w) + 0.5) * TILE };
    if (g.level.tiles[i] === t && dist(p.x, p.y, s.mid.x, s.mid.y) < 420) return p;
  }
  throw new Error('no tile');
};

describe('choosing where to go', () => {
  it('waits at the fire until everyone has picked, and stops the clock meanwhile', () => {
    const g = createGame('forest', 5, [0, 1].map((id) => ({ id, name: 'a', role: ROLES[id], skin: 'plain' })));
    atFire(g);
    expect(g.plan).not.toBeNull();
    const fuel = g.lantern.fuel;
    run(g, 3, () => ({}));
    expect(g.lantern.fuel).toBe(fuel);
    expect(g.shadows).toHaveLength(0);
    const left = undone(g);
    castPlan(g, 0, left[1].i);
    run(g, 2, () => ({}));
    expect(g.plan).not.toBeNull();
    castPlan(g, 1, left[1].i);
    run(g, 2, () => ({}), (s) => !s.plan);
    expect(g.plan).toBeNull();
    expect(siteFor(g, g.players[0])!.i).toBe(left[1].i);
  });
  it('does not wait for ever, never leaves a pair apart, and refuses places that are not there', () => {
    const g = createGame('forest', 5, [0, 1].map((id) => ({ id, name: 'a', role: ROLES[id], skin: 'plain' })));
    atFire(g);
    for (const bad of [-1, 99, 1.5, NaN]) castPlan(g, 0, bad);
    castPlan(g, 0, g.level.sites.find((s) => s.area !== 0)!.i);
    expect(g.plan!.picks).toEqual({});
    run(g, PLAN_SECONDS + 5, () => ({}), (s) => !s.plan);
    expect(g.plan).toBeNull();
    expect(g.players[0].site).toBe(g.players[1].site);
  });
  it('sends four keepers out as two pairs', () => {
    const g = createGame('forest', 5, ROLES.map((role, id) => ({ id, name: 'a', role, skin: 'plain' })));
    atFire(g);
    run(g, PLAN_SECONDS + 5, () => ({}), (s) => !s.plan);
    const to = g.players.map((p) => p.site);
    expect(to[0]).toBe(to[1]);
    expect(to[2]).toBe(to[3]);
    expect(to[0]).not.toBe(to[2]);
  });
});

describe('the places', () => {
  it('tower: the steps only carry you while the lantern shines on them', () => {
    const { g, s } = at('tower');
    const q = tileOf(g, T.STEP, s);
    Object.assign(g.lantern, { mode: 'ground', holder: -1, x: q.x, y: q.y });
    put(g, 0, q.x, q.y);
    run(g, 2, () => ({}));
    expect(dist(g.players[0].x, g.players[0].y, q.x, q.y)).toBeLessThan(10);
    Object.assign(g.lantern, g.level.start);
    run(g, 2, () => ({}));
    expect(dist(g.players[0].x, g.players[0].y, s.post.x, s.post.y)).toBeLessThan(40);
    expect(g.players[0].wisp).toBe(false);
  });
  it('hall: the right door lets you on, the wrong one sends you back', () => {
    const { g, s } = at('hall');
    put(g, 0, s.stations[s.code[0]].x, s.stations[s.code[0]].y);
    run(g, 0.1, () => ({}));
    expect(g.sites[s.i].step).toBe(1);
    const wrong = s.stations[3 + ((s.code[1] + 1) % 3)];
    put(g, 0, wrong.x, wrong.y);
    run(g, 0.1, () => ({}));
    expect(g.sites[s.i].step).toBe(1);
    expect(dist(g.players[0].x, g.players[0].y, s.mid.x, s.mid.y)).toBeLessThan(40);
  });
  it('mill: the wheel knocks people over unless a friend holds the crank', () => {
    const hurt = (cranked: boolean) => {
      const { g, s } = at('mill');
      put(g, 1, s.post.x, s.post.y);
      let hits = 0;
      run(g, 5, (id) => (id === 1 && cranked ? { btn: BTN.ACT } : {}), () => {
        put(g, 0, s.mid.x + 100, s.mid.y);
        g.shadows = [];
        hits += g.events.filter((e) => e.k === 'tumble').length;
        g.events = [];
        return false;
      });
      return hits;
    };
    expect(hurt(false)).toBeGreaterThan(0);
    expect(hurt(true)).toBe(0);
  });
  it('split: a plate opens a door on the friend\'s side', () => {
    const { g, s } = at('split');
    put(g, 0, s.stations[0].x, s.stations[0].y);
    run(g, 0.2, () => ({}));
    expect(s.doors.map((d) => g.doors[d])).toEqual([false, true, false, false]);
    put(g, 0, s.post.x, s.post.y);
    run(g, 0.2, () => ({}));
    expect(g.doors[s.doors[1]]).toBe(false);
  });
  it('raft: one keeper cannot row it, two can', () => {
    const row = (crew: number[]) => {
      const { g, s } = at('raft');
      const q = g.sites[s.i];
      const x0 = q.x;
      const y0 = q.y;
      for (const id of crew) put(g, id, q.x, q.y);
      run(g, 0.1, (id) => (crew.includes(id) ? { btn: BTN.ACT } : {}));
      expect(crew.every((id) => g.players[id].ride === s.i + 1)).toBe(true);
      run(g, 1.5, () => ({ my: s.dir }));
      return dist(q.x, q.y, x0, y0);
    };
    expect(row([0])).toBe(0);
    expect(row([0, 1])).toBeGreaterThan(40);
  });
  it('wind: blows fuel away unless a friend stands in front, and the piece waits for the brazier', () => {
    const { g, s } = at('wind');
    expect(pieceLocked(g, s.i)).toBe(true);
    put(g, 0, s.mid.x, s.mid.y);
    give(g, 0);
    run(g, 3, () => ({}), () => ((g.lantern.fuel = 90), false));
    expect(pieceLocked(g, s.i)).toBe(false);
  });
  it('maze: pale walls stop you in the light, black ones in the dark', () => {
    const { g, s } = at('maze');
    const pale = tileOf(g, T.PALE, s);
    const dark = tileOf(g, T.DARK, s);
    const pass = (q: { x: number; y: number }, lit: boolean) => {
      Object.assign(g.lantern, { mode: 'ground', holder: -1, ...(lit ? q : g.level.start) });
      expect(lanternGlow(g, q.x, q.y)).toBe(lit);
      const b = { x: q.x, y: q.y - s.dir * TILE, vx: 0, vy: 0 };
      const y0 = b.y;
      for (let i = 0; i < 30; i++) stepBody(moveEnv(g), b, 0, s.dir, 160, 'walk', 0.05);
      return Math.abs(b.y - y0) > TILE * 1.2;
    };
    expect([pass(pale, true), pass(pale, false), pass(dark, true), pass(dark, false)]).toEqual([false, true, true, false]);
  });
  it('locks: no setting of the two levers opens every basin at once', () => {
    const { g, s } = at('locks');
    const seen: string[] = [];
    for (const k of [0, 1, 0, 1]) {
      put(g, 0, s.stations[k].x, s.stations[k].y);
      press(g, 0);
      run(g, 0.1, () => ({}));
      const open = s.doors.map((d) => g.doors[d]);
      seen.push(open.map(Number).join(''));
      expect(open.every(Boolean)).toBe(false);
    }
    for (const i of [0, 1, 2]) expect(seen.some((q) => q[i] === '1')).toBe(true);
  });
  it('give up their piece once, stay finished, and send something after whoever took it', () => {
    const { g, s } = at('split');
    const k = g.pickups.find((p) => p.kind === 'plank' && g.level.pickups[p.i].note === s.i)!;
    Object.assign(g.lantern, { mode: 'ground', holder: -1, ...s.post });
    put(g, 0, k.x, k.y);
    run(g, 1, () => ({}), () => g.players[0].plank);
    expect(g.players[0].plank).toBe(true);
    expect(g.sites[s.i].done).toBe(true);
    expect(g.players[0].stats.fetched).toBe(1);
    expect(g.shadows.length).toBeGreaterThan(0);
    expect(s.doors.every((d) => g.doors[d])).toBe(true);
  });
});

describe('the big gates', () => {
  it('scale: any two or more keepers can make the weight with the stones there are', () => {
    const sums = new Set(Array.from({ length: 1 << STONE_WEIGHTS.length }, (_, m) => STONE_WEIGHTS.reduce((a, w, i) => a + (m & (1 << i) ? w : 0), 0)));
    for (const a of ROLES) for (const b of ROLES) if (a !== b) expect(sums.has(SCALE_GOAL - ROLE_WEIGHT[a] - ROLE_WEIGHT[b])).toBe(true);
    expect(sums.has(SCALE_GOAL - ROLES.reduce((n, r) => n + ROLE_WEIGHT[r], 0))).toBe(true);
  });
  it('scale: opens at the right weight only', () => {
    const { g, i } = gate('scale');
    const d = g.level.obstacles[i];
    for (const p of g.players) put(g, p.id, d.stations[0].x + p.id * 10, d.stations[0].y);
    run(g, 3, () => ({}));
    expect(g.obstacles[i].solved).toBe(false);
    const need = SCALE_GOAL - ROLE_WEIGHT.ember - ROLE_WEIGHT.weaver;
    const m = Array.from({ length: 16 }, (_, k) => k).find((k) => STONE_WEIGHTS.reduce((a, w, j) => a + (k & (1 << j) ? w : 0), 0) === need)!;
    STONE_WEIGHTS.forEach((_, j) => (g.obstacles[i].on[j + 1] = (m & (1 << j)) !== 0));
    expect(scaleWeight(g, d, g.obstacles[i]).total).toBe(SCALE_GOAL);
    run(g, 3, () => ({}), (s) => s.obstacles[i].solved);
    expect(g.obstacles[i].solved).toBe(true);
  });
  it('map: opens when the right marks are pressed in order', () => {
    const { g, i } = gate('map');
    const d = g.level.obstacles[i];
    for (const k of d.code) {
      put(g, 0, d.stations[k].x, d.stations[k].y);
      press(g, 0);
    }
    run(g, 0.5, () => ({}), (s) => s.obstacles[i].solved);
    expect(g.obstacles[i].solved).toBe(true);
  });
  it('guard: pins come out from behind, while it stares at the light', () => {
    const { g, i } = gate('guard');
    const o = g.obstacles[i];
    const d = g.level.obstacles[i];
    const pull = (side: number) => {
      run(g, 6, (id) => (id === 0 ? { btn: BTN.ACT } : {}), () => {
        g.players.forEach((p) => (p.fade = 0));
        g.lantern.fuel = FUEL_MAX;
        g.shadows = [];
        Object.assign(g.lantern, { mode: 'ground', holder: -1, x: o.hx - 170, y: o.hy });
        put(g, 1, o.hx - 175, o.hy);
        put(g, 0, o.hx + Math.cos(o.ma) * side * 60, o.hy + Math.sin(o.ma) * side * 60);
        return o.solved;
      });
      return o.progress;
    };
    run(g, 0.1, () => ({}));
    expect(d.kind).toBe('guard');
    expect(pull(1)).toBe(0);
    expect(pull(-1)).toBeGreaterThan(0.3);
  });
});

describe('small lights', () => {
  it('a candle is lit from the lantern, lasts about a minute in the dark, and keeps you whole', () => {
    const g = night();
    Object.assign(g.lantern, { mode: 'held', holder: 1, x: g.players[1].x, y: g.players[1].y });
    put(g, 0, g.players[1].x + 30, g.players[1].y);
    press(g, 0, BTN.THROW);
    expect(g.players[0].candle).toBeGreaterThan(CANDLE_SECONDS - 2);
    // Somewhere far from every light.
    const away = g.level.obstacles[4].near;
    put(g, 0, away.x, away.y);
    let safe = 0;
    run(g, CANDLE_SECONDS + 4, () => ({}), (s) => {
      s.lantern.fuel = 90;
      if (s.players[0].candle > 0) safe = Math.max(safe, s.players[0].fade);
      return s.players[0].wisp;
    });
    expect(safe).toBeLessThan(0.2);
    expect(g.players[0].candle).toBe(0);
  });
  it('an Ember lights a torch, which stays a safe spot', () => {
    const g = night();
    const t = g.level.torches[0];
    Object.assign(g.lantern, g.level.start);
    put(g, 0, t.x + 40, t.y);
    press(g, 0, BTN.ABILITY);
    expect(g.torches[0]).toBeGreaterThan(0);
    expect(g.players[0].stats.torches).toBe(1);
    expect(isLit(g, t.x, t.y + 30)).toBe(true);
  });
});

describe('powers together', () => {
  it('fuel on a thread is a wall of fire that burns what touches it', () => {
    const g = night();
    put(g, 1, g.level.camps[0].x - 80, g.level.camps[0].y + 40);
    put(g, 0, g.level.camps[0].x + 80, g.level.camps[0].y + 40);
    press(g, 1, BTN.ABILITY);
    expect(g.players[1].thread).toBe(0);
    g.players[0].flasks = 1;
    g.level.torches = [];
    press(g, 0, BTN.ABILITY);
    expect(g.fires).toHaveLength(1);
    g.shadows.push({ id: 5, kind: 'snuffer', x: g.level.camps[0].x, y: g.level.camps[0].y + 40, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 9, skin: -1, plan: 'none' });
    run(g, 0.5, () => ({}));
    expect(g.shadows.filter((s) => s.id === 5)).toHaveLength(0);
  });
  it('a Weaver pulls a tied friend back', () => {
    const g = night(['weaver', 'ember']);
    const c = g.level.camps[0];
    put(g, 0, c.x - 60, c.y + 50);
    put(g, 1, c.x + 60, c.y + 50);
    press(g, 0, BTN.ABILITY);
    expect(g.players[0].thread).toBe(1);
    put(g, 1, c.x + 160, c.y + 50);
    run(g, 0.8, () => ({}));
    const before = dist(g.players[0].x, g.players[0].y, g.players[1].x, g.players[1].y);
    press(g, 0, BTN.ABILITY);
    run(g, 0.6, () => ({}));
    expect(dist(g.players[0].x, g.players[0].y, g.players[1].x, g.players[1].y)).toBeLessThan(before - 40);
  });
  it('a Warden\'s circle keeps monsters out', () => {
    const g = night(['warden', 'ember']);
    press(g, 0, BTN.ABILITY);
    expect(g.wards).toHaveLength(1);
    const w = g.wards[0];
    g.shadows.push({ id: 5, kind: 'stalker', x: w.x + 20, y: w.y, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 9, skin: -1, plan: 'none' });
    run(g, 0.1, () => ({}));
    expect(dist(g.shadows[0].x, g.shadows[0].y, w.x, w.y)).toBeGreaterThanOrEqual(w.r - 1);
  });
  it('a Moth shows hidden signs to everyone', () => {
    const g = night(['moth', 'ember']);
    press(g, 0, BTN.ABILITY);
    expect(g.sign).toBeGreaterThan(3);
  });
});

describe('nobody is ever stuck', () => {
  it('eases a keeper who woke up touching a wall back onto the floor', () => {
    const g = night(['ember', 'weaver'], 'mountain', 3);
    const lv = g.level;
    // Any floor tile with a wall to its right.
    const i = lv.tiles.findIndex((t, k) => t === T.FLOOR && lv.tiles[k + 1] === T.WALL && lv.tiles[k - 1] === T.FLOOR);
    const right = (i % lv.w + 1) * TILE;
    const p = { x: right - 4, y: (Math.floor(i / lv.w) + 0.5) * TILE, vx: 0, vy: 0 };
    for (let k = 0; k < 20; k++) stepBody(moveEnv(g), p, 0, 0, 100, 'walk', 0.05);
    const x = p.x;
    for (let k = 0; k < 10; k++) stepBody(moveEnv(g), p, -1, 0, 100, 'walk', 0.05);
    expect(x).toBeLessThan(right - 4);
    expect(p.x).toBeLessThan(x - 20);
  });
  it('leaves a dropped piece at the door of its place, not across the water', () => {
    const { g, s } = at('raft');
    put(g, 0, s.prize.x, s.prize.y);
    const it = g.pickups.find((q) => q.kind === 'plank' && g.level.pickups[q.i].note === s.i)!;
    Object.assign(it, { taken: true, seen: -1 });
    g.players[0].plank = true;
    g.sites[s.i].done = true;
    run(g, 0.1, () => ({}));
    g.players[0].fade = 0.999;
    Object.assign(g.lantern, { x: s.back.x, y: s.back.y, mode: 'ground', holder: -1 });
    run(g, 8, () => ({}), (q) => !q.players[0].plank);
    const k = g.pickups.find((q) => q.kind === 'plank' && !q.taken && g.level.pickups[q.i].note === s.i)!;
    expect(dist(k.x, k.y, s.door.x, s.door.y)).toBeLessThan(5);
  });
});
describe('when it goes wrong', () => {
  it('the last fire takes everyone back, and finished places stay finished', () => {
    const { g, s } = at('split');
    g.sites[s.i].done = true;
    g.lantern.fuel = 0.2;
    put(g, 0, s.mid.x, s.mid.y);
    Object.assign(g.lantern, { x: s.mid.x, y: s.mid.y });
    run(g, 6, () => ({}), (q) => q.tries < 2);
    expect(g.phase).toBe('play');
    expect(g.tries).toBe(1);
    expect(g.sites[s.i].done).toBe(true);
    expect(g.lantern.fuel).toBeGreaterThan(FUEL_MAX - 5);
    const c = g.level.camps[0];
    for (const p of g.players) expect(dist(p.x, p.y, c.x, c.y)).toBeLessThan(90);
  });
  it('ends the night when the tries are used up', () => {
    const g = night();
    expect([tryAgain(g), tryAgain(g), tryAgain(g)]).toEqual([true, true, false]);
  });
  it('gives a dropped piece back', () => {
    const { g, s } = at('split');
    const k = g.pickups.find((p) => p.kind === 'plank' && g.level.pickups[p.i].note === s.i)!;
    Object.assign(g.lantern, { mode: 'ground', holder: -1, ...s.post });
    put(g, 0, k.x, k.y);
    run(g, 1, () => ({}), () => g.players[0].plank);
    tryAgain(g);
    expect(g.players[0].plank).toBe(false);
    expect(k.taken).toBe(false);
    expect(dist(k.x, k.y, g.level.camps[0].x, g.level.camps[0].y)).toBeLessThan(100);
  });
});

describe('surprises', () => {
  const second = (want: string) => {
    for (let seed = 1; seed < 60; seed++) {
      if (surpriseOf(seed) !== want) continue;
      const g = night(['ember', 'weaver'], 'library', seed);
      for (const i of [0, 1]) g.obstacles[i].solved = true;
      for (const s of g.level.sites) if (s.area === 0) g.sites[s.i].done = true;
      const c = g.level.camps[1];
      for (const p of g.players) put(g, p.id, c.x + p.id * 30, c.y + 40);
      give(g, 0);
      run(g, 1, () => ({}), (s) => !!s.vote || !!s.plan);
      g.vote = g.plan = null;
      g.nextShadow = g.nextHunt = 1e9;
      g.areaAt = g.t - 60;
      run(g, 1, () => ({ mx: 0.01 }), (s) => s.surprise !== 'none');
      expect(g.surprise).toBe(want);
      return g;
    }
    throw new Error(want);
  };
  it('storm and blackout pass by themselves, and come once', () => {
    for (const k of ['storm', 'blackout']) {
      const g = second(k);
      run(g, 45, (_, s) => ({ mx: s.tick % 40 < 20 ? 0.2 : -0.2 }), (s) => ((s.lantern.fuel = 90), s.surprise === 'none'));
      expect(g.surprise).toBe('none');
      run(g, 5, () => ({}));
      expect(g.surprise).toBe('none');
    }
  });
  it('Tallow takes the lantern, and hands on it win it back', () => {
    const g = second('thief');
    expect(g.lantern).toMatchObject({ mode: 'taken', holder: -1 });
    run(g, 20, () => ({ btn: BTN.ACT }), (s) => {
      for (const p of s.players) put(s, p.id, s.lantern.x + 20, s.lantern.y);
      return s.lantern.mode !== 'taken';
    });
    expect(g.lantern.mode).not.toBe('taken');
    expect(g.shadows.some((s) => s.plan === 'thief')).toBe(false);
  });
});

describe('the last run', () => {
  it('begins at the beacon, takes whoever is slow, and is won at the far end', () => {
    const g = night();
    for (const o of g.obstacles) o.solved = true;
    Object.assign(g.boss, { mode: 'gone', round: 3 });
    const b = g.level.beacon;
    for (const p of g.players) put(g, p.id, b.x - 40 + p.id * 30, b.y + 40);
    give(g, 0);
    run(g, 15, () => ({ btn: BTN.ACT }), (s) => s.escape >= 0);
    expect(g.escape).toBeGreaterThanOrEqual(0);
    expect(g.phase).toBe('play');
    const bots = g.players.map((p) => new Bot(p.id));
    run(g, 25, (id, s) => bots[id].think(s));
    expect(g.phase).toBe('won');
  });
});

describe('secrets and awards', () => {
  it('give each keeper a different secret, the same on every screen', () => {
    for (let seed = 0; seed < 50; seed++) {
      const ids = [0, 1, 2, 3].map((i) => goalOf(seed, i).id);
      expect(new Set(ids).size).toBe(4);
    }
    for (const q of GOALS) expect(q.get(freshStats())).toBe(0);
  });
  it('add to the score', () => {
    const g = night();
    g.phase = 'won';
    const plain = summarize(g);
    const q = goalOf(g.level.seed, 0);
    for (const k of Object.keys(g.players[0].stats) as (keyof ReturnType<typeof freshStats>)[]) g.players[0].stats[k] = 99;
    expect(q.get(g.players[0].stats)).toBeGreaterThanOrEqual(q.need);
    const more = summarize(g);
    expect(more.goals).toBe(plain.goals + 1);
    expect(more.score).toBeGreaterThan(plain.score);
  });
  it('give everyone one award of their own', () => {
    const mk = (id: number, s: object) => ({ id, stats: { ...freshStats(), ...s } });
    const a = awardsFor([mk(0, { dark: 90 }), mk(1, { throws: 9, catches: 9 }), mk(2, { dragged: 3 }), mk(3, {})]);
    expect([a[0].title, a[2].title, a[3].title]).toEqual(['Bravest', 'Most dragged away', 'Good company']);
    expect(['Best thrower', 'Safest hands']).toContain(a[1].title);
  });
});

describe('screens far away', () => {
  it('see the same places, doors, candles, circles and surprises', () => {
    const seats = ROLES.map((role, id) => ({ id, name: role, role, skin: 'plain' }));
    const g = createGame('forest', 5, seats);
    const v = createGame('forest', 5, seats);
    const sync = (full: boolean) => applySnapshot(v, JSON.parse(JSON.stringify(encodeSnapshot(g, full))));
    atFire(g);
    castPlan(g, 0, 1);
    sync(true);
    expect(v.plan!.picks).toEqual({ 0: 1 });
    g.plan = null;
    Object.assign(g.players[0], { candle: 30, site: 1, ride: 0 });
    Object.assign(g, { surprise: 'storm', surpriseT: 12, tries: 1, sign: 3, escape: 2.5 });
    g.wards.push({ x: 100, y: 200, r: 125, t: 4, bright: true });
    g.fires.push({ x1: 1, y1: 2, x2: 300, y2: 4, t: 5 });
    g.doors[0] = true;
    g.torches[1] = 50;
    Object.assign(g.sites[0], { on: 3, a: 1.5, step: 2 });
    g.sites[1].done = true;
    sync(true);
    expect(v).toMatchObject({ plan: null, surprise: 'storm', tries: 1, doors: g.doors });
    expect(v.sign).toBeCloseTo(3, 0);
    expect(v.escape).toBeCloseTo(2.5, 0);
    expect(v.wards[0]).toMatchObject({ x: 100, y: 200, bright: true });
    expect(v.fires[0]).toMatchObject({ x1: 1, x2: 300 });
    expect(v.torches.map((t) => t > 0)).toEqual(g.torches.map((t) => t > 0));
    expect(v.sites[0]).toMatchObject({ on: 3, step: 2 });
    expect(v.sites[1].done).toBe(true);
    expect(v.players[0].candle).toBeCloseTo(30, 0);
    expect(v.players[0].site).toBe(1);
  });
  it('survive a server restart in the middle of a place', () => {
    const { g, s } = at('raft');
    for (const id of [0, 1]) put(g, id, g.sites[s.i].x, g.sites[s.i].y);
    run(g, 2, (_, q) => ({ my: s.dir, btn: q.players[0].ride ? 0 : BTN.ACT }));
    const b = reviveGame(serializeGame(g), levelFor);
    for (const q of [g, b]) for (let i = 0; i < 100; i++) step(q, () => still({ my: s.dir, mx: 0.2 }));
    expect(serializeGame(b)).toBe(serializeGame(g));
    expect(areaOf(b)!.i).toBe(0);
    expect(tileAt(b.level, b.level.start.x, b.level.start.y)).toBe(T.FLOOR);
  });
});
