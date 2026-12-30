import { describe, expect, it } from 'vitest';
import {
  BTN, Bot, createTutorial, FADE_SECONDS, FUEL_MAX, HOLDER_IDLE_SECONDS, REGIONS, ROLES, TILE, ambientRadius, dist, isLit, lightRadius, playerSpeed, reviveGame, generateLevel, serializeGame, step, summarize, type ObstacleKind, type Role,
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
    g.shadows.push({ id: 1, kind: 'stalker', x: g.lantern.x + 60, y: g.lantern.y, hp: 1, mode: 'prowl', tm: 0, a: 0, cool: 99 });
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
      g.shadows.push({ id: 1, kind: 'snuffer', x: g.lantern.x + 200, y: g.lantern.y, hp: 1, mode: 'lunge', tm: 3, a: 0, cool: 9 });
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
