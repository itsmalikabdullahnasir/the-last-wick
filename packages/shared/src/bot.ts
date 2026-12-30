import { BTN, PLAYER_SPEED, WATCH_RANGE, REACH, THROW_RANGE, TILE, clamp, dist, flaskCapacity } from './constants';
import { T, isArea, type Pt } from './level';
import { aboard, escapePlan, placePlan } from './bot-places';
import { areaOf, campNow, darkTorch, siteAt } from './places';
import { tileBlocked, type Mode, type MoveEnv } from './movement';
import { ambientRadius, awake, currentObstacle, flashCost, moveEnv, playerMode } from './sim';
import type { Cmd, GameView, PlayerState } from './state';
import { chasing, hunter } from './tallow';

/** Breadth-first path over the tile grid. Returns waypoints from start to goal, or null. */
export function findPath(env: MoveEnv, from: Pt, to: Pt, mode: Mode): Pt[] | null {
  const { w, h } = env.level;
  const cell = (p: Pt) => clamp(Math.floor(p.y / TILE), 0, h - 1) * w + clamp(Math.floor(p.x / TILE), 0, w - 1);
  const s = cell(from);
  let goal = cell(to);
  const open = (k: number) => (mode === 'hold' && env.level.tiles[k] === T.BRAMBLE) || !tileBlocked(env, k % w, (k / w) | 0, mode);
  if (!open(goal)) {
    const alt = [1, -1, w, -w].map((d) => goal + d).find((k) => k >= 0 && k < w * h && open(k));
    if (alt === undefined) return null;
    goal = alt;
  }
  if (s === goal) return [to];
  const prev = new Int32Array(w * h).fill(-1);
  const q = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  q[tail++] = goal;
  prev[goal] = goal;
  while (head < tail) {
    const k = q[head++];
    if (k === s) break;
    const c = k % w;
    const r = (k / w) | 0;
    const L = c > 0 && open(k - 1);
    const R = c < w - 1 && open(k + 1);
    const U = r > 0 && open(k - w);
    const D = r < h - 1 && open(k + w);
    const push = (n: number) => {
      if (prev[n] === -1) {
        prev[n] = k;
        q[tail++] = n;
      }
    };
    if (L) push(k - 1);
    if (R) push(k + 1);
    if (U) push(k - w);
    if (D) push(k + w);
    if (L && U && open(k - w - 1)) push(k - w - 1);
    if (R && U && open(k - w + 1)) push(k - w + 1);
    if (L && D && open(k + w - 1)) push(k + w - 1);
    if (R && D && open(k + w + 1)) push(k + w + 1);
    // Standing on a tile that just became solid: still let the search end there.
    for (const d of [1, -1, w, -w]) if (k + d === s) push(s);
  }
  if (prev[s] === -1) return null;
  const out: Pt[] = [];
  let k = s;
  while (k !== goal && out.length < 400) {
    k = prev[k];
    out.push({ x: ((k % w) + 0.5) * TILE, y: (((k / w) | 0) + 0.5) * TILE });
  }
  if (out.length) out[out.length - 1] = to;
  return out;
}

export interface Move { goal: Pt | null; stop: number; btn: number; aim: number | null; tap: number; mode?: 'push' }

export class Bot {
  private path: Pt[] = [];
  private pathGoal: Pt | null = null;
  private pathAt = -1;
  private seq = 0;
  private tapAt = -99;
  private tapBit = 0;
  private lastX = 0;
  private lastY = 0;
  private stuck = 0;
  private waitThrow = 0;
  private noticed = 0;
  /** How long the lantern has lain on the ground, in steps. */
  private lying = 0;
  private refill = false;
  constructor(readonly slot: number) {}

  think(g: GameView): Cmd {
    const me = g.players.find((p) => p.id === this.slot);
    const cmd: Cmd = { seq: ++this.seq, mx: 0, my: 0, aim: me?.aim ?? 0, btn: 0 };
    if (!me || g.phase !== 'play') return cmd;
    this.lying = g.lantern.mode === 'ground' ? this.lying + 1 : 0;
    const plan = this.plan(g, me);
    cmd.btn = plan.btn;
    if (plan.tap) {
      // Buttons act on the press. Wait for the world to answer before pressing again, or lag would undo it.
      if (this.seq - this.tapAt > 11 || plan.tap !== this.tapBit) {
        cmd.btn |= plan.tap;
        this.tapAt = this.seq;
        this.tapBit = plan.tap;
      }
    }

    if (plan.goal) {
      const d = dist(me.x, me.y, plan.goal.x, plan.goal.y);
      if (plan.mode === 'push' || d > plan.stop) {
        const next = plan.mode === 'push' ? plan.goal : this.follow(g, me, plan.goal);
        if (next) {
          const a = Math.atan2(next.y - me.y, next.x - me.x);
          const m = plan.mode === 'push' ? 1 : clamp(d / 70, 0.3, 1);
          cmd.mx = Math.cos(a) * m;
          cmd.my = Math.sin(a) * m;
          if (this.stuck > 14 && plan.mode !== 'push') {
            const side = (g.tick >> 4) % 2 ? 1.4 : -1.4;
            cmd.mx = Math.cos(a + side);
            cmd.my = Math.sin(a + side);
          }
          if (plan.aim === null) cmd.aim = a;
        }
      }
    }
    this.stuck = (cmd.mx || cmd.my) && Math.hypot(me.x - this.lastX, me.y - this.lastY) < 1.2 ? this.stuck + 1 : Math.max(0, this.stuck - 2);
    this.lastX = me.x;
    this.lastY = me.y;
    if (plan.aim !== null) cmd.aim = plan.aim;
    // Eyes on Tallow. One echo does the watching, after a moment to notice him, so people still have to help.
    const t = hunter(g);
    if (t && t.mode !== 'windup' && t.plan !== 'chase' && !(t.mode === 'follow' && t.skin === me.id && t.cool > 7) && dist(me.x, me.y, t.x, t.y) < WATCH_RANGE) {
      this.noticed++;
      const watcher = g.players.filter((p) => awake(p) && !p.held && dist(p.x, p.y, t.x, t.y) < WATCH_RANGE).sort((a, b) => a.id - b.id).at(-1);
      if (this.noticed > 14 && plan.aim === null && ((t.mode === 'follow' ? t.skin === me.id : watcher?.id === me.id || dist(me.x, me.y, t.x, t.y) < 190))) cmd.aim = Math.atan2(t.y - me.y, t.x - me.x);
    } else this.noticed = 0;
    return cmd;
  }

  private follow(g: GameView, me: PlayerState, goal: Pt): Pt | null {
    const mode = playerMode(g, me);
    if (mode === 'wisp') return goal;
    const moved = !this.pathGoal || dist(goal.x, goal.y, this.pathGoal.x, this.pathGoal.y) > 40;
    if ((moved && g.tick - this.pathAt > 4) || g.tick - this.pathAt > 16 || !this.path.length) {
      this.path = findPath(moveEnv(g), me, goal, mode) ?? [];
      this.pathGoal = { ...goal };
      this.pathAt = g.tick;
    }
    while (this.path.length > 1 && dist(me.x, me.y, this.path[0].x, this.path[0].y) < 20) this.path.shift();
    return this.path[0] ?? null;
  }

  private plan(g: GameView, me: PlayerState): Move {
    const idle: Move = { goal: null, stop: 8, btn: 0, aim: null, tap: 0 };
    const l = g.lantern;
    if (me.wisp) return { ...idle, goal: { x: me.hx, y: me.hy }, stop: 30 };
    if (me.held && l.holder !== me.id) return { ...idle, tap: BTN.ACT };
    if (g.vote || g.plan) return idle;
    if (l.mode === 'taken') return { ...idle, goal: l, stop: 36, btn: dist(me.x, me.y, l.x, l.y) < 78 ? BTN.ACT : 0 };
    if (g.escape >= 0) return escapePlan(g, me, idle, l.holder === me.id);
    if (me.ride) return aboard(g, me, idle, g.level.sites[me.ride - 1]) ?? idle;
    if (l.holder === me.id) return this.planHolder(g, me, idle);
    return this.planHelper(g, me, idle);
  }

  /** The threat the holder should turn the beam on, if any. */
  private threat(g: GameView, range: number): Pt | null {
    let best: Pt | null = null;
    let bd = range;
    for (const s of g.shadows) {
      const d = dist(s.x, s.y, g.lantern.x, g.lantern.y);
      if (s.kind === 'frog' || (s.kind === 'tallow' && (g.lantern.fuel < 45 || s.mode === 'windup')) || (s.kind === 'mimic' && d > 170)) continue;
      const dd = s.mode === 'windup' || s.mode === 'lunge' ? d * 0.4 : d;
      if (dd < bd) {
        bd = dd;
        best = s;
      }
    }
    return best;
  }

  private planHolder(g: GameView, me: PlayerState, base: Move): Move {
    const l = g.lantern;
    const lv = g.level;
    const cur = currentObstacle(g);
    const def = lv.obstacles[cur];
    const others = g.players.filter((p) => p.id !== me.id && awake(p));
    const r = ambientRadius(g);
    const plan: Move = { ...base };
    if (me.flasks > 0 && l.fuel < 66) return { ...plan, tap: BTN.ACT };

    const t = this.threat(g, l.fuel > 22 ? 330 : 210);
    const defend = () => {
      if (t) {
        plan.aim = Math.atan2(t.y - me.y, t.x - me.x);
        plan.btn |= BTN.BEAM;
      }
    };
    // The panic button: when somebody is held close by, or the dark crowds in.
    if (g.flashCd <= 0 && l.fuel > flashCost(g) + 22) {
      const grabbed = g.players.some((p) => p.held && dist(p.x, p.y, me.x, me.y) < 300);
      const crowd = g.shadows.filter((s) => s.kind !== 'frog' && s.mode !== 'stun' && dist(s.x, s.y, me.x, me.y) < 210).length;
      if (grabbed || crowd >= 3) return { ...plan, tap: BTN.ABILITY };
    }
    if (def?.kind === 'chase') return this.chaseHolder(g, me, plan, others);
    const fallen = g.players.filter((p) => p.wisp && p.connected && (!def || p.hx < def.limitX)).sort((a, b) => dist(a.hx, a.hy, me.x, me.y) - dist(b.hx, b.hy, me.x, me.y))[0];
    if (fallen) {
      plan.goal = { x: fallen.hx, y: fallen.hy };
      plan.stop = r * 0.5;
      if (dist(me.x, me.y, fallen.hx, fallen.hy) > r * 0.8) return plan;
      defend();
      return plan;
    }
    const caught = others.find((p) => p.held && dist(p.x, p.y, me.x, me.y) < 700);
    if (caught && !me.held && (siteAt(g, caught.x, caught.y) === siteAt(g, me.x, me.y) ? !(caught.held < 0 && siteAt(g, me.x, me.y)) : findPath(moveEnv(g), me, caught, 'hold') !== null && !siteAt(g, caught.x, caught.y))) {
      plan.goal = { x: caught.x, y: caught.y };
      plan.stop = 50;
      if (dist(me.x, me.y, caught.x, caught.y) < 74) plan.btn |= BTN.ACT;
      if (caught.held > 0) {
        plan.aim = Math.atan2(caught.y - me.y, caught.x - me.x);
        plan.btn |= BTN.BEAM;
      }
      return plan;
    }
    const straggler = others.some((p) => dist(p.x, p.y, me.x, me.y) > r * 1.25 && !p.lit);

    const area = areaOf(g);
    const camp = area ? campNow(g) : null;
    if (camp) {
      // The campfire fills the lantern.
      this.refill = l.fuel < 30 || (this.refill && l.fuel < 88);
      if (this.refill && !others.some((p) => p.flasks > 0) && !(g.obstacles[cur].fed && def.kind === 'guard')) {
        defend();
        return { ...plan, goal: camp, stop: 70 };
      }
    }
    // Running low: walk toward flasks so helpers can fetch them.
    if (!area && l.fuel < 48 && !others.some((p) => p.flasks > 0)) {
      const f = nearestPickup(g, me, 'flask', def ? def.limitX : Infinity);
      if (f) {
        plan.goal = f;
        plan.stop = 70;
        defend();
        return plan;
      }
    }

    if (!def) return this.finaleHolder(g, me, plan, others, defend);
    if (area) {
      const p = placePlan(g, me, plan, { helpers: others, rank: -1, holding: true, path: findPath });
      if (p) {
        if (p.aim === null && t && dist(t.x, t.y, me.x, me.y) < 260) {
          p.aim = Math.atan2(t.y - me.y, t.x - me.x);
          const s = siteAt(g, me.x, me.y);
          if (s?.kind !== 'maze') p.btn |= BTN.BEAM;
        }
        return p;
      }
    }
    const o = g.obstacles[cur];
    if (o.planks < def.planks) {
      const carrying = others.filter((p) => p.plank).length;
      const missing = o.planks + carrying < def.planks ? nearestPickup(g, me, 'plank', def.limitX) : null;
      plan.goal = missing ?? def.near;
      plan.stop = missing ? 90 : 50;
      if (straggler) plan.goal = nearestOf(others, me);
      defend();
      return plan;
    }
    switch (def.kind) {
      case 'plates': {
        const free = others.length >= def.stations.length;
        const c = free ? center(def.stations) : def.stations[0];
        plan.goal = c;
        plan.stop = free ? 30 : 14;
        break;
      }
      case 'bridge': {
        if (others.length >= 2) {
          plan.goal = def.near;
          plan.stop = 20;
        } else {
          plan.goal = def.stations[0];
          plan.stop = 22;
          if (dist(me.x, me.y, plan.goal.x, plan.goal.y) < 50) plan.btn |= BTN.ACT;
        }
        break;
      }
      case 'relay': {
        plan.goal = { x: def.limitX - 34, y: def.y };
        plan.stop = 14;
        const across = others.find((p) => p.x > def.limitX + 5 * TILE + 10 && dist(p.x, p.y, me.x, me.y) < THROW_RANGE - 8 && !p.grab);
        if (across) {
          plan.aim = Math.atan2(across.y - me.y, across.x - me.x);
          this.waitThrow++;
          if (this.waitThrow > 4) plan.tap = BTN.THROW;
          return plan;
        }
        this.waitThrow = 0;
        break;
      }
      case 'heavy': {
        const s = def.stations[0];
        const mid = { x: (o.hx + s.x) / 2, y: (o.hy + s.y) / 2 };
        if (others.length < 2) {
          // Two keepers and one heavy thing: the lantern must be set down.
          const f = clamp(150 / Math.max(1, dist(o.hx, o.hy, s.x, s.y)), 0, 0.6);
          const spot = { x: o.hx + (s.x - o.hx) * f, y: o.hy + (s.y - o.hy) * f - 84 };
          plan.goal = spot;
          plan.stop = 26;
          const mate = others[0];
          if (l.fuel < 45 && mate?.flasks) return plan;
          if (dist(me.x, me.y, spot.x, spot.y) < 40 && mate && dist(mate.x, mate.y, o.hx, o.hy) < 260) return { ...plan, tap: BTN.DROP };
        } else {
          plan.goal = { x: mid.x, y: mid.y - 64 };
          plan.stop = 34;
        }
        break;
      }
      case 'code': {
        // The light stays with the reader.
        plan.goal = def.stations[0];
        plan.stop = 24;
        if (dist(me.x, me.y, plan.goal.x, plan.goal.y) < 56) plan.btn |= BTN.ACT;
        break;
      }
      case 'chain':
        plan.goal = def.stations[0];
        plan.stop = 14;
        break;
      case 'chimes': {
        const mine = def.stations[others.length];
        plan.goal = mine ?? center(def.stations);
        plan.stop = 20;
        if (mine && dist(me.x, me.y, mine.x, mine.y) < 50) this.ring(g, plan, def.stations);
        break;
      }
      case 'mirrors': {
        const m = def.stations[0];
        plan.goal = { x: m.x - 185, y: m.y };
        plan.stop = 18;
        const gripped = others.some((p) => p.acting && dist(p.x, p.y, m.x, m.y) < REACH + 10);
        if (gripped && dist(me.x, me.y, m.x, m.y) < 440 && !(t && dist(t.x, t.y, me.x, me.y) < 150)) {
          plan.aim = Math.atan2(m.y - me.y, m.x - me.x);
          plan.btn |= BTN.BEAM;
          return plan;
        }
        break;
      }
    }
    if (straggler && def.kind !== 'relay' && def.kind !== 'plates' && def.kind !== 'chimes' && def.kind !== 'chain') plan.goal = nearestOf(others, me);
    defend();
    return plan;
  }

  /** Run, and keep the light flying forward. */
  private chaseHolder(g: GameView, me: PlayerState, plan: Move, others: PlayerState[]): Move {
    const def = g.level.obstacles[currentObstacle(g)];
    plan.goal = { x: def.near.x, y: def.near.y };
    plan.stop = 14;
    const caught = others.find((p) => p.held && dist(p.x, p.y, me.x, me.y) < 620);
    if (caught) {
      plan.goal = { x: caught.x, y: caught.y };
      plan.stop = 40;
      if (dist(me.x, me.y, caught.x, caught.y) < 74) plan.btn |= BTN.ACT;
      return plan;
    }
    if (!chasing(g)) {
      const lag = others.find((p) => dist(p.x, p.y, me.x, me.y) > 330);
      if (lag) plan.goal = lag;
      return plan;
    }
    const ahead = others.filter((p) => !p.held && p.x > me.x + 70 && dist(p.x, p.y, me.x, me.y) < THROW_RANGE - 30).sort((a, b) => b.x - a.x)[0];
    if (ahead && me.dash <= 0.2) return { ...plan, aim: Math.atan2(ahead.y - me.y, ahead.x - me.x), tap: BTN.THROW };
    return plan;
  }
  private chaseHelper(g: GameView, me: PlayerState, plan: Move, helpers: PlayerState[]): Move {
    const l = g.lantern;
    const def = g.level.obstacles[currentObstacle(g)];
    const near = [...helpers].sort((a, b) => dist(a.x, a.y, l.x, l.y) - dist(b.x, b.y, l.x, l.y))[0];
    if (l.mode === 'ground' && near?.id === me.id) {
      plan.goal = l;
      plan.stop = 40;
      if (dist(me.x, me.y, l.x, l.y) < REACH - 6) plan.tap = BTN.ACT;
      return plan;
    }
    plan.goal = { x: def.near.x - 20, y: def.near.y + (me.id % 2 ? 40 : -40) };
    plan.stop = 24;
    // Far enough ahead for a good throw, never out of its reach.
    if (l.mode !== 'ground' && me.x - l.x > (chasing(g) ? 290 : 120) && l.x < def.near.x - 300) plan.goal = null;
    return plan;
  }

  private finaleHolder(g: GameView, me: PlayerState, plan: Move, others: PlayerState[], defend: () => void): Move {
    const lv = g.level;
    const b = g.boss;
    const ar = lv.arena;
    if (b.mode === 'gone' || lv.tutorial) {
      plan.goal = { x: lv.beacon.x - 100, y: lv.beacon.y + 10 };
      plan.stop = 30;
      if (dist(me.x, me.y, lv.beacon.x, lv.beacon.y) < 130) plan.btn |= BTN.ACT;
      return plan;
    }
    if (b.mode === 'sleep') {
      const lag = others.find((p) => dist(p.x, p.y, me.x, me.y) > 260);
      plan.goal = lag ? lag : { x: ar.x - 80, y: ar.y };
      plan.stop = lag ? 150 : 20;
      defend();
      return plan;
    }
    const db = dist(me.x, me.y, b.x, b.y);
    if (lv.boss === 'master') return this.marks(g, me, plan) ?? { ...plan, goal: { x: ar.x - 40, y: ar.y }, stop: 40 };
    if (lv.boss === 'tallow') {
      const mate = others.find((p) => !p.held);
      const side = me.x < b.x ? -1 : 1;
      plan.goal = this.around(g, { x: b.x + side * 165, y: b.y });
      plan.stop = 26;
      plan.aim = Math.atan2(b.y - me.y, b.x - me.x);
      if (mate && dist(mate.x, mate.y, me.x, me.y) < THROW_RANGE - 20) {
        const line = Math.atan2(mate.y - me.y, mate.x - me.x);
        const past = Math.abs(Math.sin(line - plan.aim)) * db;
        if (past < 62 && Math.cos(line - plan.aim) > 0 && dist(mate.x, mate.y, me.x, me.y) > db + 40) return { ...plan, aim: line, tap: BTN.THROW };
      }
      return plan;
    }
    if (lv.boss === 'stag') {
      const a = Math.atan2(me.y - b.y, me.x - b.x);
      if (b.mode === 'charge' || (b.mode === 'windup' && b.tm < 0.35)) {
        plan.goal = this.around(g, { x: me.x + Math.cos(b.a + Math.PI / 2) * 120, y: me.y + Math.sin(b.a + Math.PI / 2) * 120 });
        return plan;
      }
      if (b.mode === 'dazed') {
        plan.goal = { x: b.x, y: b.y };
        plan.stop = 90;
        defend();
        return plan;
      }
      plan.goal = this.around(g, { x: b.x + Math.cos(a + 0.2) * 260, y: b.y + Math.sin(a + 0.2) * 260 });
      plan.stop = 40;
      if (db < 440) {
        plan.aim = Math.atan2(b.y - me.y, b.x - me.x);
        plan.btn |= BTN.BEAM;
      }
      return plan;
    }
    if (lv.boss === 'eel') {
      if (b.mode === 'dazed') {
        plan.goal = { x: b.x, y: b.y };
        plan.stop = 200;
        if (db < 460) {
          plan.aim = Math.atan2(b.y - me.y, b.x - me.x);
          plan.btn |= BTN.BEAM;
        }
        return plan;
      }
      if (others.length >= 2) {
        plan.goal = center(lv.bossStations);
        plan.stop = 24;
      } else {
        plan.goal = lv.bossStations[0];
        plan.stop = 20;
        if (dist(me.x, me.y, plan.goal.x, plan.goal.y) < 52) plan.btn |= BTN.ACT;
      }
      defend();
      return plan;
    }
    const gripped = lv.bossStations.find((m) => others.some((p) => p.acting && dist(p.x, p.y, m.x, m.y) < REACH + 10)) ?? lv.bossStations[0];
    plan.goal = { x: gripped.x - 150, y: gripped.y + (gripped.y < ar.y ? 30 : -30) };
    plan.stop = 26;
    if (dist(me.x, me.y, gripped.x, gripped.y) < 420 && others.some((p) => p.acting && dist(p.x, p.y, gripped.x, gripped.y) < REACH + 10)) {
      plan.aim = Math.atan2(gripped.y - me.y, gripped.x - me.x);
      plan.btn |= BTN.BEAM;
    } else defend();
    return plan;
  }

  /** Everyone counts the same beat, so the bells ring together. */
  private ring(g: GameView, plan: Move, bells: Pt[]): void {
    const set = bells.every((s) => g.players.some((p) => awake(p) && dist(p.x, p.y, s.x, s.y) < 58));
    if (set && g.tick % 34 < 3) plan.btn |= BTN.ACT;
  }
  private marks(g: GameView, me: PlayerState, plan: Move): Move | null {
    const up = g.players.filter((p) => awake(p) && !p.held);
    const i = up.findIndex((p) => p.id === me.id);
    if (i < 0 || i > 1) return null;
    const m = [0, 1].map((k) => g.level.bossStations[Math.round(g.boss.ma[k])]);
    if (!m[0] || !m[1]) return null;
    // The shorter way round for both.
    const d = (p: Pt, q: Pt) => dist(p.x, p.y, q.x, q.y);
    const cross = d(up[0], m[0]) + d(up[1] ?? up[0], m[1]) > d(up[0], m[1]) + d(up[1] ?? up[0], m[0]);
    return { ...plan, goal: m[cross ? 1 - i : i], stop: 14 };
  }

  private around(g: GameView, p: Pt): Pt {
    const ar = g.level.arena;
    const d = dist(p.x, p.y, ar.x, ar.y);
    const m = ar.r * 0.8;
    return d <= m ? p : { x: ar.x + ((p.x - ar.x) / d) * m, y: ar.y + ((p.y - ar.y) / d) * m };
  }

  private planHelper(g: GameView, me: PlayerState, base: Move): Move {
    const l = g.lantern;
    const lv = g.level;
    const cur = currentObstacle(g);
    const def = lv.obstacles[cur];
    const o = g.obstacles[cur];
    const r = ambientRadius(g);
    const active = g.players.filter(awake);
    const helpers = active.filter((p) => p.id !== l.holder);
    const rank = helpers.findIndex((p) => p.id === me.id);
    const plan: Move = { ...base };
    const dl = dist(me.x, me.y, l.x, l.y);
    const limit = def ? def.limitX : Infinity;

    this.useAbility(g, me, plan);

    if (def?.kind === 'chase' && !me.held) {
      const c = g.players.find((p) => p.held && p.id !== me.id && dist(p.x, p.y, me.x, me.y) < 500);
      if (!c) return this.chaseHelper(g, me, plan, helpers);
    }
    // Someone must carry the light.
    const setdown = def?.kind === 'shadow' && o.planks >= def.planks && active.length === 2 && l.fuel > 25 && dist(l.x, l.y, def.stations[0].x, def.stations[0].y) < 60;
    const lifting = def?.kind === 'heavy' && active.length === 2 && !g.players.some((p) => p.wisp && p.connected);
    if (l.mode === 'ground' && !setdown) {
      const fuelNow = me.flasks > 0 && l.fuel < 60;
      const nearest = [...active].sort((a, b) => dist(a.x, a.y, l.x, l.y) - dist(b.x, b.y, l.x, l.y))[0];
      // Whoever is closest takes it. If they do not, somebody else soon does.
      const mine = nearest?.id === me.id || (this.lying > 70 && !me.held && rank === (this.lying > 160 ? 0 : helpers.length - 1));
      const ferry = lifting && dist(o.hx, o.hy, l.x, l.y) > 235;
      if (me.grab && ferry && nearest?.id === me.id) return { ...plan, tap: BTN.ACT };
      if ((!lifting || ferry || fuelNow || l.fuel < 25) && mine && !me.grab) {
        plan.goal = l;
        plan.stop = 40;
        if (dl < REACH - 6) plan.tap = BTN.ACT;
        return plan;
      }
    }

    const committed = (def?.kind === 'plates' || def?.kind === 'bridge') && o.progress > 0.2;
    const caught = g.players.find((p) => p.held && p.id !== me.id && awake(p) && dist(p.x, p.y, me.x, me.y) < 420);
    if (caught && !me.grab && me.fade < 0.5 && (!siteAt(g, caught.x, caught.y) || siteAt(g, caught.x, caught.y) === siteAt(g, me.x, me.y)) && helpers.filter((p) => !p.held).sort((a, b) => dist(a.x, a.y, caught.x, caught.y) - dist(b.x, b.y, caught.x, caught.y))[0]?.id === me.id) {
      plan.goal = { x: caught.x, y: caught.y };
      plan.stop = 44;
      plan.tap = 0;
      if (dist(me.x, me.y, caught.x, caught.y) < 72) plan.btn |= BTN.ACT;
      return plan;
    }
    if (me.fade > (committed ? 0.88 : 0.55) && !me.lit && !me.grab) {
      plan.goal = l;
      plan.stop = r * 0.4;
      return plan;
    }
    if (me.grab && def?.kind === 'heavy') {
      const s = def.stations[0];
      if (active.filter((p) => p.grab).length < 2) return plan;
      const env = moveEnv(g);
      const path = findPath(env, { x: o.hx, y: o.hy }, s, 'heavy');
      const target = path?.find((p) => dist(p.x, p.y, o.hx, o.hy) > 30) ?? s;
      const a = Math.atan2(target.y - o.hy, target.x - o.hx);
      plan.goal = { x: me.x + Math.cos(a) * 100, y: me.y + Math.sin(a) * 100 };
      plan.mode = 'push';
      plan.tap = 0;
      return plan;
    }
    // Feed the lantern.
    if (me.flasks > 0 && l.fuel < 68 && l.mode !== 'air' && def?.kind !== 'chase') {
      if (me.role === 'ember' && dl < 380 && me.cd <= 0) return { ...plan, tap: BTN.ABILITY };
      plan.goal = l;
      plan.stop = 50;
      if (dl < REACH + 4) plan.tap = BTN.ACT;
      return plan;
    }
    if (def && isArea(def.kind)) {
      const p = placePlan(g, me, plan, { helpers, rank, holding: false, path: findPath });
      if (p) return p;
    }
    if (me.plank && def) {
      plan.goal = def.near;
      plan.stop = 60;
      return plan;
    }

    if (l.fuel < 48 && me.flasks === 0 && !me.grab && !helpers.some((p) => p.flasks > 0)) {
      const k = this.forage(g, me, 'flask', limit);
      if (k) return { ...plan, goal: k, stop: 6 };
    }
    if (def && o.planks >= def.planks) {
      switch (def.kind) {
        case 'plates': {
          const holderOn = helpers.length < def.stations.length ? 1 : 0;
          const s = def.stations[holderOn + rank];
          if (s && dist(s.x, s.y, l.x, l.y) < 640 && this.canReach(g, me, s)) return { ...plan, goal: s, stop: 12 };
          break;
        }
        case 'bridge': {
          const holderOn = helpers.length < 2 ? 1 : 0;
          const s = def.stations[holderOn + rank];
          if (s && dist(s.x, s.y, l.x, l.y) < 640) {
            plan.goal = s;
            plan.stop = 18;
            if (dist(me.x, me.y, s.x, s.y) < 50) plan.btn |= BTN.ACT;
            return plan;
          }
          break;
        }
        case 'relay':
          if (rank === 0 && l.mode === 'held' && l.x > def.limitX - 130) {
            plan.goal = { x: def.limitX + 5 * TILE + 34, y: def.y };
            plan.stop = 10;
            return plan;
          }
          break;
        case 'heavy': {
          const holderFar = dist(l.x, l.y, o.hx, o.hy) > r + 150;
          if (!holderFar && (rank < 3 || lifting)) {
            plan.goal = { x: o.hx, y: o.hy + 40 };
            plan.stop = 22;
            const ready = lifting ? l.mode === 'ground' : true;
            const dh = dist(me.x, me.y, o.hx, o.hy) - 24;
            if (ready && dh < REACH - 14 && dh < dl - 4) plan.tap = BTN.ACT;
            return plan;
          }
          break;
        }
        case 'code': {
          if (rank === 0) {
            const s = def.stations[1 + (def.code[Math.round(o.progress * def.code.length)] ?? 0)];
            plan.goal = s;
            plan.stop = 14;
            if (o.fed && dist(me.x, me.y, s.x, s.y) < 38) plan.tap = BTN.ACT;
            return plan;
          }
          break;
        }
        case 'chain': {
          const a = def.stations[0];
          const k = (rank + 1) / (helpers.length + 1);
          return { ...plan, goal: { x: a.x + (def.seals[0].x - a.x) * k, y: a.y }, stop: 8 };
        }
        case 'chimes': {
          const s = def.stations[rank];
          if (s && dist(s.x, s.y, l.x, l.y) < 640) {
            plan.goal = s;
            plan.stop = 20;
            if (dist(me.x, me.y, s.x, s.y) < 50) this.ring(g, plan, def.stations);
            return plan;
          }
          break;
        }
        case 'mirrors': {
          const m = def.stations[0];
          if (rank === 0 && dist(l.x, l.y, m.x, m.y) < 520) {
            plan.goal = { x: m.x + 10, y: m.y + 46 };
            plan.stop = 24;
            if (dist(me.x, me.y, m.x, m.y) < REACH) {
              plan.btn |= BTN.ACT;
              plan.aim = def.sealAngle;
            }
            return plan;
          }
          break;
        }
      }
    } else if (!def) {
      const f = this.finaleHelper(g, me, plan, helpers, rank);
      if (f) return f;
    }

    // Forage near the edge of the light.
    if (!me.plank && def && !isArea(def.kind) && o.planks < def.planks) {
      const k = this.forage(g, me, 'plank', limit);
      if (k) return { ...plan, goal: k, stop: 6 };
    }
    if (me.flasks < flaskCapacity(me.role, g.players.length)) {
      const k = this.forage(g, me, 'flask', limit);
      if (k) return { ...plan, goal: k, stop: 6 };
    }
    const mem = this.forage(g, me, 'memory', limit);
    if (mem) return { ...plan, goal: mem, stop: 6 };

    // Otherwise keep formation inside the light.
    const a = (rank / Math.max(1, helpers.length)) * Math.PI * 2 + 2.4;
    plan.goal = { x: l.x + Math.cos(a) * 80, y: l.y + Math.sin(a) * 80 };
    plan.stop = 46;
    if (!this.canReach(g, me, plan.goal)) plan.goal = { x: l.x, y: l.y };
    return plan;
  }

  private finaleHelper(g: GameView, me: PlayerState, plan: Move, helpers: PlayerState[], rank: number): Move | null {
    const lv = g.level;
    const b = g.boss;
    if (b.mode === 'gone' || lv.tutorial) {
      const spot = { x: lv.beacon.x - 70 + rank * 34, y: lv.beacon.y + 62 };
      plan.goal = spot;
      plan.stop = 24;
      if (dist(me.x, me.y, lv.beacon.x, lv.beacon.y) < 128) plan.btn |= BTN.ACT;
      return plan;
    }
    if (b.mode === 'sleep') return null;
    if (lv.boss === 'master') return this.marks(g, me, plan);
    if (lv.boss === 'tallow') {
      if (rank !== 0) return null;
      const side = g.lantern.x < b.x ? 1 : -1;
      plan.goal = this.around(g, { x: b.x + side * 165, y: b.y });
      plan.stop = 20;
      plan.aim = Math.atan2(b.y - me.y, b.x - me.x);
      return plan;
    }
    if (lv.boss === 'stag') {
      if (b.mode === 'dazed') {
        plan.goal = b;
        plan.stop = 60;
        if (dist(me.x, me.y, b.x, b.y) < 90) plan.btn |= BTN.ACT;
        return plan;
      }
      return null;
    }
    if (lv.boss === 'eel') {
      if (b.mode !== 'under') return null;
      const holderOn = helpers.length < 2 ? 1 : 0;
      const s = lv.bossStations[holderOn + rank];
      if (!s) return null;
      plan.goal = s;
      plan.stop = 20;
      if (dist(me.x, me.y, s.x, s.y) < 52) plan.btn |= BTN.ACT;
      return plan;
    }
    if (rank !== 0) return null;
    // Pick the mirror on the moth's far side so the turn is small.
    const m = lv.bossStations[0];
    plan.goal = { x: m.x + 8, y: m.y + 44 };
    plan.stop = 24;
    if (dist(me.x, me.y, m.x, m.y) < REACH) {
      plan.btn |= BTN.ACT;
      plan.aim = Math.atan2(b.y - m.y, b.x - m.x);
    }
    return plan;
  }

  private canReach(g: GameView, me: PlayerState, p: Pt): boolean {
    return !tileBlocked(moveEnv(g), Math.floor(p.x / TILE), Math.floor(p.y / TILE), playerMode(g, me));
  }

  /** The closest item that can be fetched and brought back before fading. */
  private forage(g: GameView, me: PlayerState, kind: 'flask' | 'plank' | 'memory', limit: number): Pt | null {
    const l = g.lantern;
    const r = ambientRadius(g);
    const budget = (me.role === 'moth' ? 14 : 8) * (0.62 - me.fade) * PLAYER_SPEED * 0.42;
    let best: Pt | null = null;
    let bd = Infinity;
    for (const k of g.pickups) {
      if (k.taken || k.kind !== kind || k.x > limit) continue;
      if (kind === 'memory' && k.seen <= 0) continue;
      if (Math.max(0, dist(k.x, k.y, l.x, l.y) - r) > budget) continue;
      if (g.players.some((p) => p.id < me.id && awake(p) && p.id !== l.holder && dist(p.x, p.y, k.x, k.y) < dist(me.x, me.y, k.x, k.y))) continue;
      const d = dist(me.x, me.y, k.x, k.y);
      if (d < bd && findPath(moveEnv(g), me, k, 'walk')) {
        bd = d;
        best = k;
      }
    }
    return best;
  }

  private useAbility(g: GameView, me: PlayerState, plan: Move): void {
    if (me.cd > 0 || me.grab) return;
    if (me.role === 'warden') {
      if (g.shadows.some((s) => s.mode !== 'stun' && dist(s.x, s.y, me.x, me.y) < 190)) plan.tap = BTN.ABILITY;
    } else if (me.role === 'weaver') {
      if (g.players.some((p) => p.id !== me.id && awake(p) && (p.fade > 0.25 || me.fade > 0.25) && (p.lit || me.lit) && dist(p.x, p.y, me.x, me.y) < 320)) plan.tap = BTN.ABILITY;
    } else if (me.role === 'ember') {
      if (darkTorch(g, me) >= 0 && g.surprise !== 'blackout') plan.tap = BTN.ABILITY;
    } else if (me.role === 'moth') {
      if (g.pickups.some((k) => !k.taken && k.hidden && k.seen <= 0 && dist(k.x, k.y, me.x, me.y) < 420)) plan.tap = BTN.ABILITY;
    }
  }
}

/** Plays Tallow against keepers, for practice and for tests. */
export class HunterBot {
  private seq = 0;
  think(g: GameView): Cmd {
    const h = g.hunter;
    const c: Cmd = { seq: ++this.seq, mx: 0, my: 0, aim: h?.aim ?? 0, btn: 0 };
    if (!h) return c;
    const prey = g.players.filter((p) => awake(p) && !p.held).sort((a, b) => dist(a.x, a.y, h.x, h.y) - dist(b.x, b.y, h.x, h.y))[0];
    if (!prey) return c;
    const d = dist(prey.x, prey.y, h.x, h.y);
    const a = Math.atan2(prey.y - h.y, prey.x - h.x);
    // Come round from behind.
    const bend = d > 150 && Math.cos(prey.aim - a) < -0.3 ? 0.9 : 0;
    c.mx = Math.cos(a + bend);
    c.my = Math.sin(a + bend);
    c.aim = a;
    if (d < 50 && h.grabCd <= 0 && this.seq % 4 < 2) c.btn |= BTN.ACT;
    if (h.shadeCd <= 0 && this.seq % 4 < 2) c.btn |= BTN.ABILITY;
    if (h.blinkCd <= 0 && d > 420 && this.seq % 4 < 2) c.btn |= BTN.THROW;
    return c;
  }
}

function center(p: Pt[]): Pt {
  return { x: p.reduce((a, b) => a + b.x, 0) / p.length, y: p.reduce((a, b) => a + b.y, 0) / p.length };
}
function nearestOf(ps: PlayerState[], me: Pt): Pt {
  return [...ps].sort((a, b) => dist(b.x, b.y, me.x, me.y) - dist(a.x, a.y, me.x, me.y))[0];
}
function nearestPickup(g: GameView, me: PlayerState, kind: 'flask' | 'plank', limit: number): Pt | null {
  const env = moveEnv(g);
  let best: Pt | null = null;
  let bd = Infinity;
  for (const k of g.pickups) {
    if (k.taken || k.kind !== kind || k.x > limit) continue;
    const d = dist(k.x, k.y, me.x, me.y);
    if (d < bd && d < 1500) {
      bd = d;
      best = k;
    }
  }
  if (best) {
    const lit: MoveEnv = { ...env, lx: best.x, ly: best.y };
    if (!findPath(lit, me, best, 'hold') && !findPath(env, me, best, 'hold')) return { x: best.x, y: best.y };
  }
  return best;
}
