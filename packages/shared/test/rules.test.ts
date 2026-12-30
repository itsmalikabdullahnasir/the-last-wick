import { describe, expect, it } from 'vitest';
import {
  BTN, Bot, OMENS, T, createTutorial, currentObstacle, hunter, omenOf, tileAt, FADE_SECONDS, FUEL_MAX, HOLDER_IDLE_SECONDS, REGIONS, ROLES, TILE, ambientRadius, dist, isLit, lightRadius, playerSpeed, reviveGame, generateLevel, serializeGame, step, summarize, type ObstacleKind, type Role,
} from '../src/index';
import { game, give, playOut, put, run } from './helpers';

const far = (g: ReturnType<typeof game>, id: number) => put(g, id, g.level.arena.x, g.level.arena.y);

describe('light and fading', () => {
  it('shrinks as fuel runs low', () => {
    expect(lightRadius(100)).toBeGreaterThan(lightRadius(40));
    expect(lightRadius(40)).toBeGreaterThan(lightRadius(5));
    expect(lightRadius(0)).toBe(0);
  });
  it('fades a keeper outside the light in about 8 seconds, and a moth later', () => {
    const g = game(['ember', 'moth']);
    g.obstacles[0].solved = true;
    far(g, 0);
    far(g, 1);
    const at: number[] = [];
    run(g, 16, () => ({}), (s) => {
      s.players.forEach((p) => p.wisp && (at[p.id] ??= s.t));
      return at[0] !== undefined && at[1] !== undefined;
    });
    expect(at[0]).toBeCloseTo(FADE_SECONDS, 0);
    expect(at[1]).toBeGreaterThan(12);
  });
  it('is gentler until the first gate opens', () => {
    const lasted = (solved: boolean) => {
      const g = game();
      g.obstacles[0].solved = solved;
      far(g, 0);
      run(g, 30, () => ({}), (s) => s.players[0].wisp);
      return { t: g.t, fuel: g.lantern.fuel };
    };
    expect(lasted(false).t).toBeGreaterThan(lasted(true).t * 1.5);
    const g = game();
    g.nextShadow = g.nextHunt = 1;
    run(g, 40, () => ({}));
    expect(g.shadows).toHaveLength(0);
  });
  it('keeps everyone whole inside the light', () => {
    const g = game();
    run(g, 20, () => ({}));
    expect(g.players.every((p) => p.fade === 0 && !p.wisp)).toBe(true);
  });
  it('brings a wisp back only when the light reaches where they fell', () => {
    const g = game();
    Object.assign(g.players[1], { wisp: true, fade: 1, hx: g.level.start.x + 900, hy: g.level.start.y });
    give(g, 0);
    run(g, 4, () => ({}));
    expect(g.players[1].wisp).toBe(true);
    g.players[1].hx = g.players[0].x + 40;
    g.players[1].hy = g.players[0].y;
    run(g, 4, () => ({}));
    expect(g.players[1].wisp).toBe(false);
    expect(g.players[0].stats.revives).toBe(1);
  });
  it('lets a weaver share the light along a thread', () => {
    const g = game(['weaver', 'ember']);
    give(g, 1);
    const r = ambientRadius(g);
    put(g, 0, g.lantern.x + r + 25, g.lantern.y);
    g.level.start = { x: 0, y: 0 };
    expect(isLit(g, g.players[0].x, g.players[0].y)).toBe(false);
    run(g, 0.1, (id) => (id === 0 ? { btn: BTN.ABILITY } : {}));
    expect(g.players[0].thread).toBe(1);
    expect(g.players[0].lit).toBe(true);
  });
});

describe('the lantern', () => {
  it('slows its holder, who cannot gather', () => {
    const g = game();
    const p = g.players[0];
    const free = playerSpeed(g, p);
    give(g, 0);
    expect(playerSpeed(g, p)).toBeLessThan(free * 0.8);
    const flask = g.pickups.find((k) => k.kind === 'flask')!;
    Object.assign(flask, { x: p.x, y: p.y });
    const had = p.flasks;
    run(g, 0.5, () => ({}));
    expect(p.flasks).toBe(had);
    expect(flask.taken).toBe(false);
  });
  it('flies to a friend who is roughly where you aim', () => {
    const g = game();
    give(g, 0);
    put(g, 1, g.players[0].x + 150, g.players[0].y);
    run(g, 1, (id, s) => (id === 0 && s.tick === 0 ? { btn: BTN.THROW, aim: 0.2 } : { aim: 0.2 }));
    expect(g.lantern.holder).toBe(1);
    expect(g.players[1].stats.catches).toBe(1);
  });
  it('drops safely when its holder loses connection or falls asleep', () => {
    const a = game();
    give(a, 0);
    a.players[0].connected = false;
    run(a, 0.1, (id) => (id === 0 ? null : {}));
    expect(a.lantern).toMatchObject({ mode: 'ground', holder: -1 });
    const b = game();
    give(b, 0);
    run(b, HOLDER_IDLE_SECONDS + 1, () => ({}));
    expect(b.lantern.holder).toBe(-1);
  });
  it('burns faster while beaming and faster for bigger teams', () => {
    const burn = (roles: Role[], btn: number) => {
      const g = game(roles);
      give(g, 0);
      run(g, 10, (id) => (id === 0 ? { btn } : {}));
      return FUEL_MAX - g.lantern.fuel;
    };
    expect(burn(['ember', 'weaver'], BTN.BEAM)).toBeGreaterThan(burn(['ember', 'weaver'], 0) * 1.4);
    expect(burn([...ROLES], 0)).toBeGreaterThan(burn(['ember', 'weaver'], 0));
  });
  it('can be fed from a distance by an ember only', () => {
    const at = (role: Role) => {
      const g = game([role, role === 'weaver' ? 'ember' : 'weaver']);
      g.lantern.fuel = 40;
      g.players[0].flasks = 1;
      put(g, 0, g.lantern.x + 180, g.lantern.y);
      run(g, 0.1, (id) => (id === 0 ? { btn: BTN.ABILITY } : {}));
      return g.lantern.fuel;
    };
    expect(at('ember')).toBeGreaterThan(60);
    expect(at('weaver')).toBeLessThan(41);
  });
});

describe('shadows', () => {
  it('stay out of bright light and die in the beam', () => {
    const g = game();
    give(g, 0);
    g.shadows.push({ id: 1, kind: 'stalker', x: g.lantern.x + 60, y: g.lantern.y, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 99, skin: -1 });
    run(g, 2, () => ({}));
    expect(dist(g.shadows[0].x, g.shadows[0].y, g.lantern.x, g.lantern.y)).toBeGreaterThan(ambientRadius(g) * 0.85);
    run(g, 6, (_, s) => (s.shadows[0] ? { btn: BTN.BEAM, aim: Math.atan2(s.shadows[0].y - s.lantern.y, s.shadows[0].x - s.lantern.x) } : {}));
    expect(g.shadows).toHaveLength(0);
  });
  it('steal fuel when a snuffer reaches the lantern, unless a warden stands guard', () => {
    const lunge = (warded: boolean) => {
      const g = game(['ember', 'warden']);
      give(g, 0);
      put(g, 1, g.players[0].x - 60, g.players[0].y + 40);
      g.shadows.push({ id: 1, kind: 'snuffer', x: g.lantern.x + 200, y: g.lantern.y, hp: 1, mode: 'lunge', tm: 3, a: 0, cool: 9, skin: -1 });
      run(g, 2, (id, s) => (warded && id === 1 && s.tick === 0 ? { btn: BTN.ABILITY } : {}));
      return g.lantern.fuel;
    };
    expect(lunge(true) - lunge(false)).toBeGreaterThan(6);
  });
});

describe('obstacles need more than one keeper', () => {
  const kinds: ObstacleKind[] = ['plates', 'bridge', 'heavy', 'relay', 'mirrors'];
  for (const kind of kinds) {
    it(`${kind}: one keeper working alone gets nowhere`, () => {
      const g = game(['ember', 'weaver'], 'forest', [kind, 'plates']);
      const d = g.level.obstacles[0];
      const o = g.obstacles[0];
      o.planks = d.planks;
      g.players[1].connected = false;
      const tryFor = (input: Parameters<typeof run>[2]) => {
        g.lantern.fuel = 100;
        g.players[0].fade = 0;
        run(g, 7, (id, s) => (id === 0 ? input(id, s) : null));
        expect(o.solved).toBe(false);
      };
      for (const s of d.stations.length ? d.stations : [d.near]) {
        // Lantern on the ground beside them, hands free.
        Object.assign(g.lantern, { mode: 'ground', holder: -1, x: s.x - 90, y: s.y });
        put(g, 0, s.x + 6, s.y + 30);
        tryFor(() => ({ btn: BTN.ACT, aim: d.sealAngle }));
        // Lantern in hand, beaming at the thing.
        put(g, 0, s.x - 120, s.y);
        give(g, 0);
        tryFor(() => ({ btn: BTN.BEAM | BTN.ACT, aim: 0 }));
      }
      if (kind === 'heavy') {
        Object.assign(g.lantern, { mode: 'ground', holder: -1, x: o.hx, y: o.hy - 120 });
        put(g, 0, o.hx, o.hy + 50);
        g.players[0].lastBtn = 0;
        tryFor((_, s) => ({ btn: s.players[0].grab ? 0 : BTN.ACT, mx: 1 }));
        expect(g.players[0].grab).toBe(true);
      }
      if (kind === 'relay') {
        put(g, 0, d.limitX - 40, d.y);
        give(g, 0);
        // Throw it over and run after it: an uncaught lantern drifts back.
        tryFor((_, s) => ({ btn: s.lantern.holder === 0 ? (s.tick % 2 ? BTN.THROW : 0) : 0, aim: 0, mx: 1 }));
        expect(g.lantern.x).toBeLessThan(d.limitX);
      }
    });
  }
  it('light only counts the beacon when two keepers hold on together', () => {
    const g = game();
    g.obstacles.forEach((o) => (o.solved = true));
    g.boss.mode = 'gone';
    const b = g.level.beacon;
    put(g, 0, b.x - 40, b.y);
    put(g, 1, b.x - 40, b.y + 40);
    give(g, 0);
    run(g, 5, (id) => (id === 0 ? { btn: BTN.ACT } : {}));
    expect(g.phase).toBe('play');
    run(g, 5, () => ({ btn: BTN.ACT }));
    expect(g.phase).toBe('won');
  });
});

describe('Tallow', () => {
  const summon = (g: ReturnType<typeof game>, dx: number) => {
    give(g, 0);
    put(g, 1, g.players[0].x + 40, g.players[0].y + 30);
    g.nextHunt = 1e9;
    g.shadows.push({ id: 9, kind: 'tallow', x: g.players[0].x + dx, y: g.players[0].y, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 30, skin: -1 });
  };
  it('stands still while anyone faces him, and comes when nobody does', () => {
    const g = game();
    summon(g, 420);
    const x0 = hunter(g)!.x;
    run(g, 3, (id) => ({ aim: id === 1 ? 0 : 3.1 }));
    expect(hunter(g)!.x).toBe(x0);
    expect(hunter(g)!.mode).toBe('watched');
    run(g, 1.5, () => ({ aim: 3.1 }));
    expect(hunter(g)!.x).toBeLessThan(x0 - 50);
  });
  it('takes one keeper at a touch, drops the lantern safely, and leaves', () => {
    const g = game();
    summon(g, 300);
    run(g, 8, () => ({ aim: 3.1 }), (s) => s.players.some((p) => p.wisp));
    expect(g.players.filter((p) => p.wisp)).toHaveLength(1);
    expect(hunter(g)).toBeUndefined();
    expect(g.lantern.mode === 'ground' || g.lantern.holder === g.players.find((p) => !p.wisp)!.id).toBe(true);
    expect(g.phase).toBe('play');
  });
  it('is sent away by a steady beam, which feeds the lantern', () => {
    const g = game();
    summon(g, 300);
    g.lantern.fuel = 50;
    run(g, 6, (id) => (id === 0 ? { btn: BTN.BEAM, aim: 0 } : {}), (s) => !hunter(s));
    expect(hunter(g)).toBeUndefined();
    expect(g.players.some((p) => p.wisp)).toBe(false);
    expect(g.lantern.fuel).toBeGreaterThan(50);
  });
  it('comes on his own in every run, but never to the finale or the lesson', () => {
    const g = game();
    g.obstacles[0].solved = true;
    g.nextHunt = 1;
    run(g, 3, () => ({}));
    expect(hunter(g)).toBeDefined();
    const f = game();
    f.obstacles.forEach((o) => (o.solved = true));
    f.nextHunt = 1;
    run(f, 6, () => ({}));
    expect(hunter(f)).toBeUndefined();
    expect(createTutorial([{ id: 0, name: 'a', role: 'moth', skin: 'plain' }]).nextHunt).toBeGreaterThan(1e6);
  });
});

describe('being caught', () => {
  const trap = (lit: boolean) => {
    const g = game();
    const t = { x: g.level.start.x + 700, y: g.level.start.y };
    g.level.traps = [t];
    g.traps = [{ ...t, cool: 0, seen: 0 }];
    put(g, 0, t.x, t.y);
    put(g, 1, t.x + 50, t.y);
    Object.assign(g.lantern, lit ? { x: t.x, y: t.y - 60 } : { x: g.level.start.x, y: g.level.start.y });
    return g;
  };
  it('hands only grab in the dark', () => {
    const a = trap(true);
    run(a, 1, () => ({}));
    expect(a.players.every((p) => !p.held)).toBe(true);
    const b = trap(false);
    run(b, 0.2, () => ({}));
    expect(b.players[0].held).toBe(-1);
  });
  it('a caught keeper cannot walk; a friend frees them fast, kicking alone is slow', () => {
    const solo = trap(false);
    solo.players[1].connected = false;
    const x0 = solo.players[0].x;
    run(solo, 1, (id) => (id === 0 ? { mx: 1 } : null));
    expect(Math.abs(solo.players[0].x - x0)).toBeLessThan(8);
    let alone = 0;
    run(solo, 7, (id, g) => (id === 0 ? { btn: g.tick % 4 < 2 ? BTN.ACT : 0 } : null), (g) => (alone++, !g.players[0].held));
    expect(solo.players[0].held).toBe(0);
    const pair = trap(false);
    run(pair, 0.2, () => ({}));
    let helped = 0;
    run(pair, 7, (id) => (id === 1 ? { btn: BTN.ACT } : {}), (g) => (helped++, !g.players[0].held));
    expect(helped).toBeLessThan(alone / 2);
    expect(pair.players[1].stats.freed).toBe(1);
  });
  it('a false friend never copies its victim, walks through the light, and lets go in the beam', () => {
    const g = game(['ember', 'weaver', 'warden']);
    give(g, 0);
    put(g, 1, g.players[0].x + 120, g.players[0].y);
    put(g, 2, g.players[0].x - 60, g.players[0].y + 30);
    g.shadows.push({ id: 5, kind: 'mimic', x: g.players[1].x + 160, y: g.players[1].y, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 0, skin: 2 });
    run(g, 5, () => ({ aim: 3 }), (s) => s.players[1].held === 5);
    expect(g.players[1].held).toBe(5);
    run(g, 4, (id) => (id === 0 ? { btn: BTN.BEAM, aim: 0 } : {}), (s) => !s.players[1].held);
    expect(g.players[1].held).toBe(0);
  });
});

describe('throwing', () => {
  const pair = () => {
    const g = game();
    give(g, 0);
    put(g, 1, g.players[0].x + 160, g.players[0].y);
    return g;
  };
  it('finds a friend close by whatever the aim, and builds warmth', () => {
    const g = pair();
    const cold = ambientRadius(g);
    run(g, 1, (id, s) => (id === 0 ? { aim: 2, btn: s.tick === 0 ? BTN.THROW : 0 } : {}));
    expect(g.lantern.holder).toBe(1);
    expect(g.warmth).toBe(1);
    g.lantern.fuel = 100;
    expect(ambientRadius(g)).toBeGreaterThan(cold);
  });
  it('rewards a catch timed to the moment, but not a held button', () => {
    const play = (when: (g: ReturnType<typeof game>) => boolean) => {
      const g = pair();
      let perfect = false;
      run(g, 1.5, (id, s) => (id === 0 ? { btn: s.tick === 12 ? BTN.THROW : 0 } : { btn: when(s) ? BTN.ACT : 0 }), (s) => {
        perfect ||= s.events.some((e) => e.k === 'perfect');
        s.events.length = 0;
        return false;
      });
      return perfect;
    };
    expect(play((g) => g.lantern.mode === 'air' && dist(g.lantern.x, g.lantern.y, g.players[1].x, g.players[1].y) < 60)).toBe(true);
    expect(play(() => true)).toBe(false);
  });
  it('the lantern cannot be picked up from the stepping stones and walked across', () => {
    const g = createTutorial([{ id: 0, name: 'a', role: 'moth', skin: 'plain' }, { id: 1, name: 'b', role: 'warden', skin: 'plain' }]);
    const d = g.level.obstacles[0];
    Object.assign(g.lantern, { mode: 'ground', holder: -1, x: d.limitX - 20, y: d.y });
    put(g, 0, d.limitX + 30, d.y);
    expect(tileAt(g.level, g.players[0].x, g.players[0].y)).toBe(T.STONES);
    run(g, 12, (id, s) => (id === 0 ? { mx: s.lantern.holder === 0 ? 1 : 0, btn: s.tick % 6 < 2 ? BTN.ACT : 0 } : {}));
    expect(g.lantern.holder).toBe(-1);
    expect(currentObstacle(g)).toBe(0);
  });
});

describe('each night', () => {
  it('has an omen that every client works out alike, and all of them turn up', () => {
    expect(omenOf(1234)).toBe(omenOf(1234));
    expect(new Set(Array.from({ length: 200 }, (_, i) => omenOf(i * 31).id)).size).toBe(OMENS.length);
  });
  it('keeps puddles away from everything keepers must stand on', () => {
    for (const region of REGIONS) for (let seed = 1; seed < 25; seed++) {
      const lv = generateLevel(region, seed, 3);
      expect(lv.traps.length).toBeGreaterThan(5);
      for (const t of lv.traps) for (const o of lv.obstacles) for (const p of [o.near, o.far, ...o.stations]) expect(dist(t.x, t.y, p.x, p.y)).toBeGreaterThan(120);
    }
  });
});

describe('winning and losing', () => {
  it('loses when the lantern goes out', () => {
    const g = game();
    g.lantern.fuel = 1;
    run(g, 20, () => ({}));
    expect([g.phase, g.loss]).toEqual(['lost', 'dark']);
  });
  it('loses when everyone is a wisp', () => {
    const g = game();
    far(g, 0);
    far(g, 1);
    run(g, 20, () => ({}));
    expect([g.phase, g.loss]).toEqual(['lost', 'faded']);
  });
  it('scores a win far above a loss', () => {
    const g = game();
    g.phase = 'won';
    const won = summarize(g);
    g.phase = 'lost';
    expect(won.score).toBeGreaterThan(summarize(g).score + 2000);
  });
  for (const region of REGIONS)
    for (const n of [2, 3, 4])
      it(`${region} can be finished by ${n} keepers`, () => {
        const wins = [97, 291, 485].filter((seed, i) => playOut(region, seed, [0, 1, 2, 3].slice(0, n).map((k) => ROLES[(k + i) % 4])).phase === 'won');
        expect(wins.length).toBeGreaterThanOrEqual(2);
      });
});

describe('the tutorial', () => {
  it('can be finished with an echo, which walks to the beacon too', () => {
    const g = createTutorial([{ id: 0, name: 'a', role: 'moth', skin: 'plain' }, { id: 1, name: 'b', role: 'warden', skin: 'plain', bot: true }]);
    const bots = [new Bot(0), new Bot(1)];
    run(g, 80, (id, s) => bots[id].think(s));
    expect(g.phase).toBe('won');
  });
});

describe('saved games', () => {
  it('carry on exactly where they stopped', () => {
    const a = game([...ROLES], 'library');
    a.nextShadow = 1;
    run(a, 12, (id) => ({ mx: Math.cos(id), my: Math.sin(id) }));
    const b = reviveGame(serializeGame(a), generateLevel);
    for (const g of [a, b]) for (let i = 0; i < 200; i++) step(g, (p) => ({ seq: i, mx: Math.sin(i / 9 + p.id), my: 0.3, aim: 0, btn: 0 }));
    expect(serializeGame(b)).toBe(serializeGame(a));
  });
  it('keep keepers out of walls', () => {
    const g = game([...ROLES], 'mountain');
    run(g, 40, (id, s) => ({ mx: Math.sin(s.tick / 30 + id * 2), my: Math.cos(s.tick / 23 + id) }), () => {
      g.lantern.fuel = 100;
      g.players.forEach((p) => (p.fade = 0));
      for (const p of g.players) expect(g.level.tiles[Math.floor(p.y / TILE) * g.level.w + Math.floor(p.x / TILE)]).not.toBe(0);
      return false;
    });
  });
});
