import type * as Phaser from 'phaser';
import {
  CAMP_RADIUS, CANDLE_RADIUS, SCALE_GOAL, STONE_WEIGHTS, T, TILE, TORCH_RADIUS, areaOf, clamp, dist, draftOf, escapeFront, lanternGlow, moveEnv, pieceLocked, scaleWeight, shadowOn, tileBlocked,
  type GameView, type PlayerState, type Pt, type SiteDef,
} from '@lantern/shared';
import { seeded } from '@/art/brush';
import type { PlayScene } from './PlayScene';

type Img = Phaser.GameObjects.Image;
export type Light = [number, number, number, number];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where a place's big picture stands: beside its porch, on solid ground. */
export function landmarkAt(s: SiteDef): Pt {
  const c = s.c0 + (s.flip ? 3 : 19);
  return { x: (c + 0.5) * TILE, y: s.dir < 0 ? (s.row0 + 1) * TILE - 4 : (s.row0 + 4.6) * TILE };
}
/** The signs over the nine doors of a hall, shuffled for each night. */
export function doorSigns(s: SiteDef, seed: number): number[] {
  const rn = seeded(seed * 3 + s.i * 101 + 7);
  const out = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = 8; i > 0; i--) {
    const j = Math.floor(rn() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
/** Which piece somebody carries, as the number of the place it came from. */
export const pieceOf = (g: GameView, p: PlayerState): number => {
  const k = g.pickups.findIndex((q) => q.kind === 'plank' && q.taken && q.seen === -1 - p.id);
  return k < 0 ? -1 : g.level.pickups[k].note;
};

/** Draws the campfires, the places around them, the big gates and the last run. */
export class PlacesView {
  private cells: { img: Img; kind: number; c: number; r: number; o: number; k: number }[] = [];
  private torches: Img[] = [];
  private camps: Img[] = [];
  private levers: { img: Img; on: () => boolean }[] = [];
  private arms = new Map<number, Img[]>();
  private raft = new Map<number, { img: Img; hands: Img[]; x: number; y: number }>();
  private braziers = new Map<number, Img>();
  private plates: { img: Img; x: number; y: number }[] = [];
  private mounds: { img: Img; o: number; i: number }[] = [];
  private stones: { img: Img; o: number; i: number; home: Pt; pan: Pt }[] = [];
  private pan: Img | null = null;
  private guard: Img | null = null;
  private candles = new Map<number, Img>();
  private flames: Img[] = [];
  private pits: { x: number; y: number }[] = [];
  private still: Img[] = [];
  private frame = 0;

  constructor(private readonly s: PlayScene) {
    const g = s.view;
    const lv = g.level;
    for (const p of g.players) if (s.sheet.has('candle')) this.candles.set(p.id, s.img('candle', 0, 0).setVisible(false));
    if (!lv.sites.length) return;
    for (let r = 0; r < lv.h; r++)
      for (let c = 0; c < lv.w; c++) {
        const v = lv.tiles[r * lv.w + c];
        const key = v === T.DOOR ? 'bars' : v === T.STEP ? 'step' : v === T.PALE ? 'pale' : v === T.DARK ? 'black' : v === T.FLOOD ? 'flood' : null;
        if (v === T.CRUMBLE) this.pits.push({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE });
        if (!key) continue;
        const flat = key === 'step' || key === 'flood';
        const x = (c + 0.5) * TILE;
        const y = (r + 0.5) * TILE;
        const img = s.img(key, x, flat ? y : y + 17, flat ? -465 : y + 17).setFlipX((c + r) % 2 === 1).setVisible(false);
        this.cells.push({ img, kind: v, c, r, o: lv.owner[r * lv.w + c], k: 0 });
      }
    this.pits.sort((a, b) => a.x - b.x);
    for (const q of lv.torches) this.torches.push(s.img('torch0', q.x, q.y));
    for (const q of lv.camps) this.camps.push(s.img('camp0', q.x, q.y + 8));
    for (const q of lv.sites) {
      const at = landmarkAt(q);
      s.tallThing(s.img(`land_${q.kind}`, at.x, at.y), 84, 200);
      this.still.push(s.img('post', q.back.x + (q.flip ? 62 : -62), q.back.y + 16));
      switch (q.kind) {
        case 'hall': {
          s.tallThing(s.img('board', q.post.x, q.post.y - 20), 32, 60);
          const signs = doorSigns(q, lv.seed);
          q.stations.forEach((d, i) => this.still.push(s.img(`sign_${signs[i]}`, d.x + TILE * 0.98, d.y + 2, d.y + 40).setScale(s.sheet.get('sign_0')!.scale * 0.92)));
          break;
        }
        case 'mill': {
          this.still.push(s.img('crank', q.post.x, q.post.y - 16));
          this.arms.set(q.i, [0, 1, 2].map(() => s.img('arm', q.mid.x, q.mid.y, -440)));
          s.img('hub', q.mid.x, q.mid.y, -439);
          break;
        }
        case 'split':
        case 'climb':
          for (const d of q.stations) this.plates.push({ img: s.img('plate', d.x, d.y, -480), x: d.x, y: d.y });
          break;
        case 'raft':
          this.raft.set(q.i, { img: s.img('raft', q.mid.x, q.mid.y, -430), hands: q.hands.map((h) => s.img('hands0', h.x, h.y + 18, -431)), x: q.mid.x, y: q.mid.y });
          break;
        case 'wind':
          this.braziers.set(q.i, s.img('brazier0', q.mid.x, q.mid.y + 14));
          break;
        case 'locks':
          q.stations.forEach((d, i) => this.levers.push({ img: s.img('lever0', d.x, d.y - 12), on: () => (s.view.sites[q.i].on & (i === 0 ? 1 : 2)) !== 0 }));
          break;
      }
    }
    for (const k of lv.links) this.levers.push({ img: s.img('lever0', k.lever.x, k.lever.y - 12), on: () => s.view.doors[k.door] });
    for (const o of lv.obstacles) {
      if (o.kind === 'map') {
        o.stations.forEach((d, i) => this.mounds.push({ img: s.img('mound0', d.x, d.y, -478), o: o.i, i }));
        o.seals.forEach((d, i) => this.still.push(s.img(`sign_${i}`, d.x, d.y - (i < 4 ? 6 : 0), d.y + 10)));
      }
      if (o.kind === 'scale') {
        const pan = o.stations[0];
        this.pan = s.img('pan', pan.x, pan.y, -479);
        STONE_WEIGHTS.forEach((w, i) => this.stones.push({ img: s.img(`weight${w}`, o.stations[i + 1].x, o.stations[i + 1].y + 12), o: o.i, i: i + 1, home: o.stations[i + 1], pan }));
      }
      if (o.kind === 'guard') this.guard = s.img('guard0_0', o.stations[0].x, o.stations[0].y).setVisible(false);
    }
  }

  private near(x: number, y: number, pad = 160): boolean {
    const c = this.s.cam;
    return Math.abs(x - c.x) < this.s.half.x + pad && Math.abs(y - c.y) < this.s.half.y + pad;
  }

  update(t: number, dt: number): void {
    const { s } = this;
    const g = s.view;
    this.frame++;
    for (const [id, im] of this.candles) {
      const p = g.players.find((q) => q.id === id)!;
      const a = s.actors.get(id)!;
      const on = p.candle > 0 && !p.wisp && p.connected;
      im.setVisible(on);
      if (!on) continue;
      // The last few seconds stutter, so nobody is caught out.
      const low = p.candle < 12 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 9 + id)) : 1;
      const k = s.sheet.get('candle')!.scale * 0.9;
      im.setPosition(a.x + (a.flip ? -21 : 21), a.y - 4).setDepth(a.y + 0.35).setScale(k, k * (0.55 + 0.45 * clamp(p.candle / 50, 0, 1))).setAlpha(low);
      if (Math.random() < 0.05) s.spark(a.x + (a.flip ? -21 : 21), a.y - 32, 1);
    }
    this.circles(g, t);
    if (!g.level.sites.length) return;
    this.tiles(g, t, dt);
    this.torches.forEach((im, i) => {
      const lit = g.torches[i] > 0;
      s.swap(im, lit ? `torch1_${Math.floor(t * 9 + i) % 4}` : 'torch0');
    });
    this.camps.forEach((im, i) => {
      s.swap(im, `camp${Math.floor(t * 9 + i * 1.7) % 4}`);
      const cold = g.level.camps[i].from > g.camped;
      im.setAlpha(cold ? 0.55 : 1);
      if (!cold && Math.random() < 0.12 && this.near(im.x, im.y)) s.spark(im.x + (Math.random() - 0.5) * 40, im.y - 40, 1);
    });
    for (const l of this.levers) s.swap(l.img, l.on() ? 'lever1' : 'lever0');
    for (const p of this.plates) {
      if (!this.near(p.x, p.y)) continue;
      const on = g.players.some((q) => !q.wisp && dist(q.x, q.y, p.x, p.y) < 48);
      p.img.setTint(on ? 0xffe39a : 0xffffff).setScale(s.sheet.get('plate')!.scale * (on ? 0.93 : 1));
    }
    for (const q of g.level.sites) if (this.near(q.mid.x, q.mid.y, 420)) this.place(g, q, t, dt);
    this.gates(g, t, dt);
    this.last(g);
    if (g.surprise === 'storm') this.rain(t);
  }

  private tiles(g: GameView, t: number, dt: number): void {
    const { s } = this;
    const env = moveEnv(g);
    const ease = 1 - Math.exp(-dt * 11);
    for (const c of this.cells) {
      const x = (c.c + 0.5) * TILE;
      const y = (c.r + 0.5) * TILE;
      if (!this.near(x, y, 70)) {
        c.img.setVisible(false);
        c.k = -1;
        continue;
      }
      const open = g.doors[c.o] === true;
      let want: number;
      if (c.kind === T.STEP) want = open || lanternGlow(g, x, y) ? 1 : 0;
      else if (c.kind === T.PALE || c.kind === T.DARK) want = open ? 0 : tileBlocked(env, c.c, c.r, 'walk') ? 1 : 0.14;
      else want = open ? 0 : 1;
      c.k = c.k < 0 ? want : lerp(c.k, want, ease);
      const f = s.sheet.get(c.img.frame.name)!.scale;
      c.img.setVisible(c.k > 0.02);
      if (c.kind === T.DOOR) c.img.setScale(f, f * Math.max(0.05, c.k)).setAlpha(Math.min(1, c.k * 2));
      else if (c.kind === T.STEP) c.img.setScale(f * (0.5 + 0.5 * c.k)).setAlpha(c.k * (0.92 + Math.sin(t * 5 + c.c) * 0.08));
      else if (c.kind === T.FLOOD) c.img.setAlpha(c.k).setPosition(x + Math.sin(t * 1.6 + c.r) * 2, y);
      else c.img.setAlpha(c.k).setScale(f, f * (0.8 + 0.2 * c.k));
    }
  }

  private place(g: GameView, d: SiteDef, t: number, dt: number): void {
    const { s } = this;
    const q = g.sites[d.i];
    if (d.kind === 'mill') {
      const f = s.sheet.get('arm')!.scale;
      this.arms.get(d.i)!.forEach((im, i) => im.setRotation(q.a + (i * Math.PI * 2) / 3).setScale(f));
      if (!(q.on & 1) && !q.done) for (let k = 0; k < 3; k++) {
        const a = q.a + k * 2.094;
        s.gfx.fillStyle(0x17151d, 0.16).fillTriangle(d.mid.x, d.mid.y, d.mid.x + Math.cos(a - 0.05) * 205, d.mid.y + Math.sin(a - 0.05) * 205 + 9, d.mid.x + Math.cos(a - 0.42) * 190, d.mid.y + Math.sin(a - 0.42) * 190 + 9);
      }
    } else if (d.kind === 'climb' && q.a > 3) {
      // Ink climbing the shaft.
      const x0 = (d.c0 + 8) * TILE - 4;
      const w = 7 * TILE + 8;
      const at = (v: number) => (d.dir < 0 ? (d.row0 + 1 - v) * TILE : (d.row0 + v) * TILE);
      const y0 = at(3);
      const y1 = at(q.a);
      const pts: Pt[] = [{ x: x0, y: y0 }];
      for (let i = 0; i <= 16; i++) pts.push({ x: x0 + (w * i) / 16, y: y1 + Math.sin(t * 3 + i * 1.1) * 7 + Math.sin(t * 5.3 + i * 2.3) * 3 });
      pts.push({ x: x0 + w, y: y0 });
      s.gfx.fillStyle(0x0d0b14, 0.96).fillPoints(pts as Phaser.Types.Math.Vector2Like[] as Phaser.Math.Vector2[], true);
      // Slow curls of ink under the surface.
      for (let i = 0; i < 9; i++) {
        const k = (i * 0.37) % 1;
        const y = lerp(y0, y1, 0.12 + 0.8 * ((i * 0.61) % 1));
        const x = x0 + 30 + k * (w - 60) + Math.sin(t * 0.8 + i) * 12;
        s.gfx.lineStyle(2.4, 0x5b5168, 0.8).beginPath().arc(x, y, 9 + (i % 3) * 5, t * 0.6 + i, t * 0.6 + i + 3.6).strokePath();
      }
      s.gfx.lineStyle(3, 0xcdbfe8, 0.8).beginPath();
      pts.slice(1, -1).forEach((p, i) => (i ? s.gfx.lineTo(p.x, p.y) : s.gfx.moveTo(p.x, p.y)));
      s.gfx.strokePath();
    } else if (d.kind === 'raft') {
      const r = this.raft.get(d.i)!;
      const k = 1 - Math.exp(-dt * 12);
      r.x = lerp(r.x, q.x, k);
      r.y = lerp(r.y, q.y, k);
      r.img.setPosition(r.x, r.y + 6 + Math.sin(t * 2) * 1.5).setRotation(q.step ? Math.sin(t * 28) * 0.03 : Math.sin(t * 1.2) * 0.015);
      s.gfx.lineStyle(2.4, 0xeafffb, 0.5).strokeEllipse(r.x, r.y + 12, 128 + Math.sin(t * 3) * 6, 86);
      r.hands.forEach((im, i) => {
        const hold = q.step === i + 1;
        s.swap(im, `hands${Math.floor(t * (hold ? 11 : 4) + i) % 4}`);
        const f = s.sheet.get('hands0')!.scale;
        im.setScale(f * (hold ? 1.35 : 0.85)).setDepth(hold ? r.y + 60 : -431).setAlpha(q.done && !hold ? 0.35 : 1);
      });
    } else if (d.kind === 'wind') {
      s.swap(this.braziers.get(d.i)!, q.on ? 'brazier1' : 'brazier0');
      if (q.on && Math.random() < 0.2) s.spark(d.mid.x, d.mid.y - 40, 1);
      if (g.doors[d.perm]) return;
      const w = draftOf(d, g.level.seed, g.t);
      const top = d.dir < 0 ? (d.row0 - 11.4) * TILE : (d.row0 + 2.5) * TILE;
      const rn = seeded(d.i + 3);
      const dir = Math.cos(w.a) > 0 ? 1 : -1;
      if (w.s > 0.05) for (let i = 0; i < 24; i++) {
        const y = top + rn() * 9.9 * TILE;
        const k = (rn() + t * (1.1 + rn())) % 1;
        const x = (d.c0 + 5) * TILE + (dir > 0 ? k : 1 - k) * 13 * TILE;
        const len = (40 + rn() * 60) * dir;
        s.over.lineStyle(1.6 + rn() * 1.8, 0xffffff, w.s * (0.3 + rn() * 0.5)).lineBetween(x, y, x - len, y + Math.sin(k * 9) * 5);
      }
    }
  }

  private gates(g: GameView, t: number, dt: number): void {
    const { s } = this;
    for (const m of this.mounds) {
      const o = g.obstacles[m.o];
      s.swap(m.img, o.solved ? 'mound1' : o.on[m.i] ? 'mound1' : 'mound0');
    }
    for (const w of this.stones) {
      const o = g.obstacles[w.o];
      const on = o.on[w.i];
      const at = on ? { x: w.pan.x + [-42, 34, -20, 46][w.i - 1], y: w.pan.y + [-14, -20, 20, 14][w.i - 1] } : { x: w.home.x, y: w.home.y + 12 };
      const k = 1 - Math.exp(-dt * 10);
      w.img.setPosition(lerp(w.img.x, at.x, k), lerp(w.img.y, at.y, k)).setDepth(at.y);
    }
    const d = areaOf(g);
    if (this.pan) {
      const def = g.level.obstacles.find((o) => o.kind === 'scale')!;
      const w = scaleWeight(g, def, g.obstacles[def.i]);
      const dip = clamp(w.total / SCALE_GOAL, 0, 1.4) * 8;
      const pan = def.stations[0];
      this.pan.setPosition(pan.x, lerp(this.pan.y, pan.y + dip, 1 - Math.exp(-dt * 7))).setTint(w.total === SCALE_GOAL ? 0xffe39a : 0xffffff);
    }
    if (d?.kind === 'shadow') this.wall(g, t);
    if (!this.guard) return;
    const def = g.level.obstacles.find((o) => o.kind === 'guard')!;
    const o = g.obstacles[def.i];
    const im = this.guard;
    // It sleeps under the ground until the gate has its pieces.
    im.setVisible(!o.solved && o.fed);
    if (!im.visible) return;
    const pins = clamp(Math.round(o.progress * 3), 0, 3);
    const rest = (o.rung[0] ?? 0) > g.t;
    s.swap(im, `guard${pins}_${Math.floor(t * (rest ? 2 : 6)) % 3}`);
    const f = s.sheet.get('guard0_0')!.scale * 1.1;
    const left = Math.cos(o.ma) < 0;
    const shake = o.on[0] ? Math.sin(t * 40) * 3 : 0;
    const k = 1 - Math.exp(-dt * 10);
    im.setPosition(lerp(im.x, o.hx, k) + shake, lerp(im.y, o.hy + 22, k)).setDepth(o.hy + 10).setFlipX(left).setScale(f, f * (1 + Math.sin(t * 3) * 0.02)).setRotation(Math.sin(o.ma) * 0.16 * (left ? -1 : 1));
    // A dark front to keep away from, and a bright back to reach for.
    s.gfx.fillStyle(0x0d0b14, 0.35).fillEllipse(o.hx, o.hy + 24, 190, 66);
    s.gfx.fillStyle(0xe2502b, 0.16 + 0.05 * Math.sin(t * 6)).slice(o.hx, o.hy, 92, o.ma - 1.1, o.ma + 1.1).fillPath();
    if (!rest) for (let i = 0; i < 3; i++) s.gfx.lineStyle(5 - i, 0xffd46b, 0.35 + 0.3 * Math.sin(t * 5 - i)).beginPath().arc(o.hx, o.hy, 78 + i * 12, o.ma + 1.85, o.ma + Math.PI * 2 - 1.85).strokePath();
  }

  /** Shadows thrown on the wall, and the hollows they have to fill. */
  private wall(g: GameView, t: number): void {
    const { s } = this;
    const d = areaOf(g)!;
    const o = g.obstacles[d.i];
    const ready = o.planks >= d.planks;
    const x = d.seals[0].x;
    if (ready) for (const p of g.players) {
      const w = shadowOn(g, p, x);
      if (!w) continue;
      const a = s.actors.get(p.id)!;
      const h = 17 * w.size;
      s.gfx.fillStyle(0x0d0b14, 0.5).fillPoints([{ x: a.x, y: a.y - 9 }, { x, y: w.y - h }, { x, y: w.y + h }, { x: a.x, y: a.y + 9 }] as Phaser.Types.Math.Vector2Like[] as Phaser.Math.Vector2[], true);
      s.over.fillStyle(0x0d0b14, 0.88).fillEllipse(x + 2, w.y, 17, h * 2).fillCircle(x + 2, w.y - h * 0.95, 9 + w.size * 2.4);
    }
    d.seals.forEach((q, i) => {
      const on = (o.grabbers & (1 << i)) !== 0;
      const n = 1 + Math.sin(t * 4 + i) * 0.05;
      s.over.lineStyle(7, 0x17151d, ready ? 0.9 : 0.4).strokeEllipse(q.x, q.y, 34 * n, 70 * n).lineStyle(3.6, on ? 0xffc22e : 0xefe6d2, ready ? 1 : 0.5).strokeEllipse(q.x, q.y, 34 * n, 70 * n);
    });
  }

  /** Drawn circles, and thread set alight. */
  private circles(g: GameView, t: number): void {
    const { s } = this;
    for (const w of g.wards) {
      const k = clamp(w.t / 1.2, 0, 1);
      const c = w.bright ? 0xffc22e : 0x9cc4ff;
      s.gfx.fillStyle(c, (w.bright ? 0.2 : 0.1) * k).fillCircle(w.x, w.y, w.r);
      for (const [r, lw] of [[w.r, 5], [w.r - 13, 2.4]]) s.gfx.lineStyle(lw, c, 0.9 * k).strokeCircle(w.x, w.y, r + Math.sin(t * 4) * 2);
      for (let i = 0; i < 12; i++) {
        const a = i * 0.5236 + t * 0.4;
        s.gfx.lineStyle(3, c, 0.9 * k).lineBetween(w.x + Math.cos(a) * (w.r - 12), w.y + Math.sin(a) * (w.r - 12), w.x + Math.cos(a) * (w.r + 9), w.y + Math.sin(a) * (w.r + 9));
      }
      if (w.bright) for (let i = 0; i < 3; i++) s.over.lineStyle(3 - i, 0xfff3c4, (0.55 - i * 0.14) * k).strokeEllipse(w.x, w.y - w.r * 0.32, w.r * (2 - i * 0.3), w.r * (1.55 - i * 0.24));
    }
    let n = 0;
    for (const f of g.fires) {
      const len = dist(f.x1, f.y1, f.x2, f.y2);
      const many = Math.max(3, Math.round(len / 30));
      for (let i = 0; i <= many; i++) {
        const im = (this.flames[n] ??= s.img('blaze0', 0, 0));
        n++;
        s.swap(im, `blaze${(Math.floor(t * 11) + i) % 4}`);
        const x = lerp(f.x1, f.x2, i / many);
        const y = lerp(f.y1, f.y2, i / many);
        const k = s.sheet.get('blaze0')!.scale * 0.42 * clamp(f.t / 0.8, 0, 1) * (0.85 + 0.25 * Math.sin(t * 7 + i * 2));
        im.setVisible(true).setPosition(x, y + 10).setDepth(y + 10).setScale(k);
      }
      if (Math.random() < 0.5) s.spark(lerp(f.x1, f.x2, Math.random()), lerp(f.y1, f.y2, Math.random()) - 20, 1);
    }
    for (; n < this.flames.length; n++) this.flames[n].setVisible(false);
  }

  /** The ground goes, a row at a time. */
  private last(g: GameView): void {
    const { s } = this;
    const front = escapeFront(g);
    if (front < 0) return;
    while (this.pits.length && this.pits[0].x + TILE / 2 < front) {
      const p = this.pits.shift()!;
      const im = s.img('pit', p.x, p.y, -462);
      const f = im.scale;
      im.setScale(f * 0.3).setAlpha(0.4);
      s.tweens.add({ targets: im, scale: f, alpha: 1, duration: 260, ease: 'Back.Out' });
      if (Math.random() < 0.5) s.dust(p.x, p.y, 3);
    }
    // Cracks run ahead of it.
    const rn = seeded(Math.floor(front / 40));
    for (let i = 0; i < 9; i++) {
      const x = front + rn() * 90;
      const y = s.cam.y + (rn() - 0.5) * 560;
      s.gfx.lineStyle(3, 0x17151d, 0.6).lineBetween(x, y, x + 16 + rn() * 26, y + (rn() - 0.5) * 34);
    }
  }

  private rain(t: number): void {
    const { s } = this;
    const rn = seeded(77);
    const W = s.half.x * 2;
    const H = s.half.y * 2;
    for (let i = 0; i < 70; i++) {
      const v = 1.3 + rn() * 0.9;
      const x = s.cam.x - s.half.x + ((((rn() - t * v * 0.16) % 1) + 1) % 1) * W;
      const y = s.cam.y - s.half.y + ((rn() + t * v) % 1) * H;
      const len = 26 + rn() * 34;
      s.over.lineStyle(1.4 + rn(), 0xdfeaf6, 0.28 + rn() * 0.3).lineBetween(x, y, x - len * 0.16, y + len);
    }
  }

  lights(t: number): Light[] {
    const { s } = this;
    const g = s.view;
    const out: Light[] = [];
    const add = (x: number, y: number, r: number, k: number) => {
      if (Math.abs(x - s.cam.x) < s.half.x + r && Math.abs(y - s.cam.y) < s.half.y + r) out.push([x, y, r, k]);
    };
    for (const p of g.players) {
      if (p.candle <= 0 || p.wisp) continue;
      const a = s.actors.get(p.id)!;
      const low = p.candle < 12 ? 0.82 + 0.18 * Math.sin(t * 13 + p.id) : 1;
      add(a.x, a.y - 14, CANDLE_RADIUS * low, 0.98);
    }
    for (const w of g.wards) if (w.bright) add(w.x, w.y, w.r, 1);
    for (const f of g.fires) for (const k of [0, 0.5, 1]) add(lerp(f.x1, f.x2, k), lerp(f.y1, f.y2, k), 95, 1);
    g.level.torches.forEach((q, i) => g.torches[i] > 0 && add(q.x, q.y - 20, TORCH_RADIUS * (1 + Math.sin(t * 7 + i) * 0.02), 0.97));
    for (const c of g.level.camps) if (c.from <= g.camped) add(c.x, c.y - 10, CAMP_RADIUS * (1 + Math.sin(t * 5) * 0.02), 1);
    for (const d of g.level.sites) {
      if (d.kind === 'wind' && g.sites[d.i].on) add(d.mid.x, d.mid.y - 20, 150, 1);
      const at = landmarkAt(d);
      // A little colour of its own, so a place can be found from the fire.
      if (!g.sites[d.i].done) add(at.x, at.y - 96, 60 + Math.sin(t * 2 + d.i) * 3, 0.62);
    }
    for (const k of g.pickups) if (k.kind === 'plank' && !k.taken) add(k.x, k.y - 10, pieceLocked(g, g.level.pickups[k.i].note) ? 26 : 38, 0.8);
    return out.sort((a, b) => dist(a[0], a[1], s.cam.x, s.cam.y) - a[2] - (dist(b[0], b[1], s.cam.x, s.cam.y) - b[2]));
  }
}
