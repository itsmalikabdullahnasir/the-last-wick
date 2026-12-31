import * as Phaser from 'phaser';
import { SCALE_GOAL, areaOf, chasing, clamp, currentObstacle, dist, hunter, isArea, scaleWeight, siteAt, siteFor, siteName, throwTarget, unseenBy, type Pt } from '@lantern/shared';
import { NEED_TEXT } from '@/art/icons';
import { GLOW, ROLE } from '@/art/palettes';
import { getSettings, prefersReducedMotion } from '@/lib/settings';
import { hallSigns, inDanger, readsBoard, scrapOf } from './jobs';
import { BRIGHT } from './meter';
import { landmarkAt } from './PlacesView';
import { throwArc, type PlayScene } from './PlayScene';

/** Marks that sit on top of the ink: names, progress rings, signals and pointers to friends out of view. */
export class HudScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private play!: PlayScene;
  private names = new Map<number, Phaser.GameObjects.Text>();
  private icons = new Map<string, Phaser.GameObjects.Image>();
  private used = new Set<string>();

  constructor() {
    super('hud');
  }
  create(): void {
    this.play = this.scene.get('play') as PlayScene;
    this.g = this.add.graphics();
  }
  private icon(id: string, key: string, x: number, y: number, size: number, alpha = 1): Phaser.GameObjects.Image {
    const f = this.play.sheet.get(key)!;
    let i = this.icons.get(id);
    if (!i) this.icons.set(id, (i = this.add.image(0, 0, f.page, f.key)));
    if (i.frame.name !== f.key) i.setTexture(f.page, f.key);
    this.used.add(id);
    return i.setOrigin(f.ax, f.ay).setPosition(x, y).setScale(f.scale * size).setAlpha(alpha).setVisible(true).setRotation(0);
  }
  private ring(p: Pt, r: number, v: number, color = 0xffc95e): void {
    if (v <= 0.005) return;
    const u = this.play.res;
    this.g.lineStyle(7 * u, 0x17151d, 0.8).beginPath().arc(p.x, p.y, r, -Math.PI / 2, Math.PI * 1.5).strokePath();
    this.g.lineStyle(4 * u, color, 1).beginPath().arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, v) * Math.PI * 2).strokePath();
  }

  private glow(id: number): number {
    const p = this.play.view.players.find((q) => q.id === id);
    return p ? Phaser.Display.Color.HexStringToColor(GLOW[p.role]).color : 0xffc95e;
  }
  /** Everything anybody is holding, on the thing itself: each keeper's share in their own colour. */
  private work(time: number, u: number): void {
    const s = this.play;
    const m = s.meter;
    const z = s.cameras.main.zoom;
    const still = prefersReducedMotion();
    const top = -Math.PI / 2;
    const arc = (x: number, y: number, r: number, a: number, b: number, w: number, c: number, k = 1) => this.g.lineStyle(w * u, c, k).beginPath().arc(x, y, r, a, b).strokePath();
    for (const c of m.circles.values()) {
      const h = c.hold;
      if (h.wait === 'rest' || (c.v < 0.006 && !c.hands.length)) continue;
      const { x, y } = s.toScreen(h.x, h.y);
      const r = h.r * z;
      if (h.endless) {
        // No end to it: a slow turning circle means that it works.
        const a = still ? 0 : time / 620;
        arc(x, y, r, 0, Math.PI * 2, 9, 0x17151d, 0.72);
        const n = Math.max(2, c.hands.length);
        for (let i = 0; i < n; i++) arc(x, y, r, a + (i / n) * 6.283, a + ((i + 0.5) / n) * 6.283, 5, this.glow(c.hands[i % c.hands.length]), still ? 0.65 + 0.35 * Math.sin(time / 300) : 1);
        continue;
      }
      arc(x, y, r, 0, Math.PI * 2, 11, 0x17151d, 0.8);
      const mine = c === m.mine && !h.tap;
      if (h.sweet && mine) arc(x, y, r, top + BRIGHT[0] * 6.283, top + BRIGHT[1] * 6.283, 8, 0xfff3c4, m.face.bright ? 1 : 0.5);
      let from = 0;
      for (const p of c.parts) {
        arc(x, y, r, top + from * 6.283, top + (from + p.v) * 6.283, 6, this.glow(p.id));
        from += p.v;
      }
      if (h.wait && c.hands.length) {
        // Hands are on it, but something is missing: small dashes that breathe.
        const k = 0.45 + 0.45 * Math.sin(time / 190);
        for (let i = 0; i < 8; i++) arc(x, y, r, i * 0.785, i * 0.785 + 0.3, 5, this.glow(c.hands[0]), k);
      }
    }
    for (const d of m.finished) {
      const k = (m.face.now - d.at) / 0.6;
      const q = s.toScreen(d.x, d.y);
      const r = d.r * z * (still ? 1 : 1 + k * 0.5);
      arc(q.x, q.y, r, 0, Math.PI * 2, 8 * (1 - k), d.sweet ? 0xfff3c4 : 0xffd46b, 1 - k);
      if (d.sweet && !still) for (let i = 0; i < 8; i++) this.g.fillStyle(0xfff3c4, 1 - k).fillCircle(q.x + Math.cos(i * 0.785) * r * 1.2, q.y + Math.sin(i * 0.785) * r * 1.2, 5 * u * (1 - k));
    }
  }
  /** A call for help stands over whoever made it, in their own colour, and follows them to the edge of the page. */
  private calls(time: number, W: number, H: number, u: number): void {
    const s = this.play;
    for (const p of s.view.players) {
      if (p.needT <= 0 || s.view.phase !== 'play') continue;
      const a = s.actors.get(p.id)!;
      const q = s.toScreen(p.wisp ? p.hx : a.x, p.wisp ? p.hy : a.y);
      const text = NEED_TEXT[p.need].call;
      const t = this.label(`need${p.id}`, text, 0, 0, 17);
      const w = t.width + 26 * u;
      const h = 34 * u;
      const lift = prefersReducedMotion() ? 0 : Math.abs(Math.sin(time / 260)) * 6 * u;
      const x = clamp(q.x, w / 2 + 12 * u, W - w / 2 - 12 * u);
      const y = clamp(q.y - 116 * s.cameras.main.zoom - lift, 128 * u, H - 120 * u);
      const c = this.glow(p.id);
      const tip = clamp(q.x, x - w / 2 + 16 * u, x + w / 2 - 16 * u);
      this.g.fillStyle(c, 1).fillTriangle(tip - 9 * u, y + h / 2 - 2 * u, tip + 9 * u, y + h / 2 - 2 * u, tip, y + h / 2 + 13 * u);
      this.g.fillStyle(0x17151d, 0.95).fillRoundedRect(x - w / 2, y - h / 2, w, h, 9 * u).lineStyle(3.5 * u, c, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 9 * u);
      t.setPosition(x, y + 11 * u);
      if (p.id !== s.you) {
        // A widening circle on the ground shows where, from far away.
        const k = (time % 1200) / 1200;
        this.g.lineStyle(4 * u, c, 1 - k).strokeEllipse(q.x, q.y, 150 * k * u, 90 * k * u);
      }
    }
  }

  /** Points to what the team needs next: a missing part, or fuel when the flame is low. */
  private guide(time: number, W: number, H: number, u: number): void {
    const s = this.play;
    const g = s.view;
    if (g.phase !== 'play' || g.level.tutorial || s.evil) return;
    const me = s.actors.get(s.you)!;
    const cur = currentObstacle(g);
    const d = g.level.obstacles[cur];
    const limit = d ? d.limitX : Infinity;
    const nearest = (kind: 'flask' | 'plank') => g.pickups.filter((k) => !k.taken && k.kind === kind && k.x < limit && dist(k.x, k.y, me.x, me.y) < 1300).sort((a, b) => dist(a.x, a.y, me.x, me.y) - dist(b.x, b.y, me.x, me.y))[0];
    const carrying = g.players.filter((p) => p.plank).length;
    const want: [string, { x: number; y: number }][] = [];
    const road = this.wayTo();
    if (road) want.push(road);
    if (d && !isArea(d.kind) && g.obstacles[cur].planks + carrying < d.planks) {
      const k = nearest('plank');
      if (k) want.push(['part', k]);
    }
    if (g.lantern.fuel < 42 && !g.players.some((p) => p.flasks > 0)) {
      const k = nearest('flask');
      if (k) want.push(['flask', k]);
    }
    for (const [what, k] of want) {
      const q = s.toScreen(k.x, k.y - 12);
      const pad = 42 * u;
      const x = clamp(q.x, pad, W - pad);
      const y = clamp(q.y, pad * 2.4, H - pad);
      const key = what === 'flask' ? 'flask' : what === 'part' ? (d?.kind === 'bridge' ? 'plank' : 'shard') : what;
      if (x === q.x && y === q.y) {
        if (what === 'lamp') continue;
        const r = (27 + Math.sin(time / 210) * 4) * u;
        this.g.lineStyle(8 * u, 0x17151d, 0.8).strokeCircle(x, y, r).lineStyle(4 * u, what === 'flask' ? 0xff9d3c : 0xffffff, 1).strokeCircle(x, y, r);
        continue;
      }
      const a = Math.atan2(q.y - y, q.x - x);
      this.g.fillStyle(0x17151d, 0.88).fillCircle(x, y, 19 * u).lineStyle(2.4 * u, what === 'flask' ? 0xff9d3c : 0xefe6d2, 1).strokeCircle(x, y, 19 * u);
      this.g.fillStyle(what === 'flask' ? 0xff9d3c : 0xefe6d2, 1).fillTriangle(x + Math.cos(a) * 31 * u, y + Math.sin(a) * 31 * u, x + Math.cos(a + 0.45) * 21 * u, y + Math.sin(a + 0.45) * 21 * u, x + Math.cos(a - 0.45) * 21 * u, y + Math.sin(a - 0.45) * 21 * u);
      this.icon(`want-${what}`, key, x, y + (what === 'lamp' ? 11 : 7) * u, u * (key === 'plank' ? 0.5 : key.startsWith('piece') ? 0.62 : 0.7));
    }
  }

  /** The next thing on this keeper's own list: their place, the piece in it, the big gate, or the road on. */
  private wayTo(): [string, Pt] | null {
    const s = this.play;
    const g = s.view;
    if (!g.level.sites.length || g.lantern.mode === 'taken') return null;
    const me = s.me();
    const a = s.actors.get(s.you)!;
    if (g.escape >= 0) return ['lamp', g.level.escape!.exit];
    const d = g.level.obstacles[currentObstacle(g)];
    if (!d) return g.boss.mode === 'sleep' ? ['lamp', g.level.arena] : null;
    if (isArea(d.kind)) {
      const all = g.obstacles[d.i].planks >= d.planks;
      if (me.plank || all) return dist(a.x, a.y, d.near.x, d.near.y) > 360 ? ['lamp', { x: d.near.x, y: d.near.y - 40 }] : null;
      const q = siteFor(g, me);
      if (!q) return ['lamp', d.near];
      const inside = siteAt(g, a.x, a.y)?.i === q.i;
      return [`piece_${q.i}`, inside ? q.prize : dist(a.x, a.y, q.door.x, q.door.y) < 130 ? q.prize : q.door];
    }
    return dist(a.x, a.y, d.near.x, d.near.y) > 420 ? ['lamp', d.near] : null;
  }

  private labels = new Map<string, Phaser.GameObjects.Text>();
  private said = new Set<string>();
  private label(id: string, text: string, x: number, y: number, size: number, color = '#fbf5e6', alpha = 1): Phaser.GameObjects.Text {
    let t = this.labels.get(id);
    if (!t) {
      t = this.add.text(0, 0, text, { fontFamily: getComputedStyle(document.body).fontFamily, fontSize: `${size * this.play.res}px`, fontStyle: '700', color, stroke: '#17151d', strokeThickness: 5 * this.play.res }).setOrigin(0.5, 1);
      this.labels.set(id, t);
    }
    this.said.add(id);
    return t.setVisible(true).setText(text).setColor(color).setPosition(x, y).setAlpha(alpha);
  }
  /** A strip of paper with signs on it. */
  private paper(id: string, signs: (number | null)[], done: number, x: number, y: number, u: number, notes: string[] = []): void {
    const step = 58 * u;
    const w = signs.length * step + 24 * u;
    this.g.fillStyle(0xefe6d2, 1).fillRoundedRect(x - w / 2, y - 34 * u, w, 68 * u, 10 * u).lineStyle(3 * u, 0x17151d, 1).strokeRoundedRect(x - w / 2, y - 34 * u, w, 68 * u, 10 * u);
    signs.forEach((c, i) => {
      const px = x + (i - (signs.length - 1) / 2) * step;
      if (i === done) this.g.fillStyle(0xffc95e, 1).fillCircle(px, y, 25 * u);
      if (c === null) this.label(`${id}q${i}`, '?', px, y + 16 * u, 26, '#fbf5e6');
      else this.icon(`${id}s${i}`, `glyph_${c}`, px, y, u * 1.05, i < done ? 0.3 : 1);
      if (notes[i]) this.label(`${id}n${i}`, notes[i], px, y + 54 * u, 13);
    });
  }

  /** Names of the places, clues, progress and warnings for the campfire areas. */
  private around(W: number, u: number): void {
    const s = this.play;
    const g = s.view;
    if (!g.level.sites.length || g.phase !== 'play') return;
    const z = s.cam.zoom;
    const me = s.me();
    const cur = currentObstacle(g);
    for (const q of g.level.sites) {
      if (q.area !== cur) continue;
      const at = landmarkAt(q);
      const c = s.toScreen(at.x, at.y - 212);
      const far = dist(at.x, at.y, s.cam.x, s.cam.y);
      const st = g.sites[q.i];
      if (far < 900) {
        const n = siteName(g.level.region, q.kind);
        this.label(`site${q.i}`, st.done ? `${n.name}: done` : n.name, c.x, c.y, 17, st.done ? '#b9c7a6' : '#ffd98a');
      }
      if (st.done && q.kind !== 'raft') continue;
      if (q.kind === 'hall' && readsBoard(g, me, q) && !s.evil) {
        const b = s.toScreen(q.post.x, q.post.y - 128);
        this.paper('hall', hallSigns(g, q), st.step, clamp(b.x, 140 * u, W - 140 * u), Math.max(b.y, 150 * u), u, ['1st', '2nd', '3rd']);
      }
      if (q.kind === 'wind' && !st.on) this.ring(s.toScreen(q.mid.x, q.mid.y - 40), 46 * z, st.p, 0xffc22e);
    }
    const d = areaOf(g);
    if (!d) return;
    const o = g.obstacles[d.i];
    if (o.planks < d.planks) {
      // The gate shows which pieces it still wants.
      const mine = g.level.sites.filter((q) => q.area === d.i);
      const c = s.toScreen(d.near.x, d.near.y - 96);
      mine.forEach((q, i) => {
        const x = c.x + (i - (mine.length - 1) / 2) * 50 * u;
        const k = g.pickups.find((p) => p.kind === 'plank' && g.level.pickups[p.i].note === q.i);
        const put = !!k?.taken && k.seen <= -99;
        this.g.fillStyle(0x17151d, 0.86).fillCircle(x, c.y, 22 * u).lineStyle(2.6 * u, put ? 0xffc22e : 0xefe6d2, 1).strokeCircle(x, c.y, 22 * u);
        this.icon(`gate${q.i}`, `piece_${q.i}`, x, c.y + 11 * u, u * 0.62, put ? 1 : 0.28);
      });
      return;
    }
    if (d.kind === 'map' && !s.evil) {
      const { top, side } = scrapOf(g, me);
      const c = s.toScreen(d.limitX - 7.5 * 48, d.y - 5.9 * 48);
      if (dist(me.x, me.y, d.limitX - 360, d.y) < 620) this.paper('map', [top, side], -1, clamp(c.x, 120 * u, W - 120 * u), Math.max(c.y - 46 * u, 150 * u), u, ['Top', 'Side']);
    } else if (d.kind === 'scale') {
      const w = scaleWeight(g, d, o);
      const p = d.stations[0];
      const c = s.toScreen(p.x, p.y - 66);
      this.label('scale', `${w.total} of ${SCALE_GOAL}`, c.x, c.y, 26, w.total === SCALE_GOAL ? '#ffd46b' : w.total > SCALE_GOAL ? '#ff8f6b' : '#fbf5e6');
      if (w.total === SCALE_GOAL && w.keepers.length < 2) this.label('scale2', 'Two keepers must stand on it', c.x, c.y + 20 * u, 14);
      this.ring(s.toScreen(p.x, p.y), 88 * z, o.progress);
    } else if (d.kind === 'shadow') for (const q of d.seals) this.ring(s.toScreen(q.x, q.y), 46 * z, o.progress);
    else if (d.kind === 'guard' && o.fed) {
      const c = s.toScreen(o.hx, o.hy - 128);
      const out = Math.round(o.progress * 3);
      for (let i = 0; i < 3; i++) this.g.fillStyle(i < out ? 0xffc95e : 0x17151d, 1).fillEllipse(c.x + (i - 1) * 24 * u, c.y, 17 * u, 14 * u).lineStyle(2 * u, 0xefe6d2, 1).strokeEllipse(c.x + (i - 1) * 24 * u, c.y, 17 * u, 14 * u);
    }
  }

  private fakes = new Map<number, Phaser.GameObjects.Text>();
  private lurkers: { x: number; y: number; from: number; to: number; w: number }[] = [];
  private face: Phaser.GameObjects.Image | null = null;

  /** Pairs of eyes that open beyond the light and shut when you look. */
  private eyes(time: number, W: number, H: number, u: number): void {
    const s = this.play;
    if (getSettings().scares === 'gentle' || s.view.level.tutorial || s.view.phase !== 'play') return;
    this.lurkers = this.lurkers.filter((e) => time < e.to);
    if (this.lurkers.length < 3 && Math.random() < 0.006 + s.hush * 0.03) {
      const x = s.lanternAt.x + (Math.random() - 0.5) * 1100;
      const y = s.lanternAt.y + (Math.random() - 0.5) * 700;
      if (Math.hypot(x - s.lanternAt.x, y - s.lanternAt.y) > 370) this.lurkers.push({ x, y, from: time, to: time + 1400 + Math.random() * 3200, w: 0.8 + Math.random() * 0.7 });
    }
    // These do not blink. They are his, or they belong to something much smaller.
    for (const m of s.view.shadows) {
      if (m.mode !== 'windup' || (m.kind !== 'frog' && !(m.kind === 'tallow' && m.plan === 'watch'))) continue;
      const q = s.toScreen(m.x, m.y - 148);
      const open = Math.min(1, (3.6 - m.tm) / 1.2);
      const z = s.cameras.main.zoom;
      for (const k of [-1, 1]) {
        this.g.fillStyle(0x0a0910, 0.55 * open).fillEllipse(q.x + k * 12 * z, q.y, 26 * z, 34 * z);
        this.g.fillStyle(0xfff3d0, open).fillEllipse(q.x + k * 12 * z, q.y, 13 * z, 21 * z * open);
        this.g.fillStyle(0xd8442a, open).fillCircle(q.x + k * 12 * z, q.y + 2 * z, 3.2 * z);
      }
    }
    for (const e of this.lurkers) {
      const q = s.toScreen(e.x, e.y);
      if (q.x < 0 || q.y < 60 * u || q.x > W || q.y > H) continue;
      const shy = Math.hypot(e.x - s.lanternAt.x, e.y - s.lanternAt.y) < 330;
      if (shy) e.to = Math.min(e.to, time + 160);
      const open = Math.min(1, (time - e.from) / 350, (e.to - time) / 180) * (Math.sin(time / 700 + e.x) > 0.96 ? 0.1 : 1);
      for (const k of [-1, 1]) this.g.fillStyle(0xf5f0e4, 0.85).fillEllipse(q.x + k * 8 * u * e.w, q.y, 7 * u * e.w, 11 * u * e.w * Math.max(0.06, open));
    }
  }

  /** The eye above Tallow says whether someone is watching. At the edge of the page it says where he is. */
  private hunted(time: number, W: number, H: number, u: number): void {
    const s = this.play;
    const m = hunter(s.view);
    if (m && m.mode === 'follow' && !unseenBy(m, s.you)) {
      // Only friends see this: a red arc behind the one he follows.
      const v = s.actors.get(m.skin);
      if (v) {
        const q = s.toScreen(v.x, v.y - 24);
        const a = Math.atan2(m.y - v.y, m.x - v.x);
        const z = s.cameras.main.zoom;
        const k = 0.55 + 0.45 * Math.sin(time / 110);
        for (let i = 0; i < 3; i++) this.g.lineStyle((6 - i) * u, i === 1 ? 0xffd46b : 0xff5a3a, k).beginPath().arc(q.x, q.y, (48 + i * 13) * z, a - 0.6, a + 0.6).strokePath();
      }
    }
    if (m && m.mode !== 'windup' && m.mode !== 'follow' && !(s.evil && m.plan === 'human')) {
      const q = s.toScreen(m.x, m.y - 214);
      const pad = 54 * u;
      const x = clamp(q.x, pad, W - pad);
      const y = clamp(q.y, pad * 1.7, H - pad);
      const seen = !chasing(s.view) && m.mode !== 'drag' && s.watched();
      const c = seen ? 0xffd46b : 0xff6b4a;
      const k = seen ? 1 : 0.5 + 0.5 * Math.abs(Math.sin(time / 170));
      this.g.fillStyle(0x17151d, 0.88).fillEllipse(x, y, 58 * u, 34 * u).lineStyle(3 * u, c, k).strokeEllipse(x, y, 52 * u, seen ? 28 * u : 9 * u);
      if (seen) this.g.fillStyle(c, 1).fillCircle(x, y, 7 * u);
      if (m.hp < 0.98 && m.plan !== 'thief') this.ring({ x, y }, 34 * u, 1 - m.hp, 0xfff3c4);
    }
    const age = time - s.frightAt;
    const full = getSettings().scares === 'full' && !prefersReducedMotion();
    if (age < 520 && full) {
      const f = s.sheet.get(s.frightFace)!;
      this.face ??= this.add.image(0, 0, f.page, f.key).setDepth(10);
      if (this.face.frame.name !== f.key) this.face.setTexture(f.page, f.key);
      this.face.setOrigin(f.ax, f.ay);
      const k = Math.min(1, age / 90);
      this.g.fillStyle(0x050409, 0.86 * (1 - Math.max(0, age - 330) / 190)).fillRect(0, 0, W, H);
      this.face.setVisible(true).setPosition(W / 2 + (Math.random() - 0.5) * 16 * u, H * 0.54 + (Math.random() - 0.5) * 16 * u).setScale(((H / 420) * (0.62 + 0.5 * k + age / 2600))).setAlpha(1 - Math.max(0, age - 330) / 190);
    } else this.face?.setVisible(false);
  }

  /** Four drawn signs. Only the keeper at the tablet sees the order. */
  private signs(code: number[], done: number, x: number, y: number, u: number): void {
    const step = 58 * u;
    this.g.fillStyle(0xefe6d2, 1).fillRoundedRect(x - (code.length * step) / 2 - 12 * u, y - 34 * u, code.length * step + 24 * u, 68 * u, 10 * u);
    this.g.lineStyle(3 * u, 0x17151d, 1).strokeRoundedRect(x - (code.length * step) / 2 - 12 * u, y - 34 * u, code.length * step + 24 * u, 68 * u, 10 * u);
    code.forEach((c, i) => {
      const px = x + (i - (code.length - 1) / 2) * step;
      if (i === done) this.g.fillStyle(0xffc95e, 1).fillCircle(px, y, 25 * u);
      this.icon(`sign${i}`, `glyph_${c}`, px, y, u * 1.05, i < done ? 0.3 : 1);
    });
  }

  override update(time: number): void {
    const s = this.play;
    if (!s.sheet || !s.view || !s.actors.size) return;
    const g = s.view;
    const u = s.res;
    const W = this.scale.width;
    const H = this.scale.height;
    this.g.clear();
    this.used.clear();
    this.said.clear();
    const strong = getSettings().contrast;
    const me = s.me();
    const taken: Pt[] = [];

    if (s.evil && g.hunter) {
      const h = g.hunter;
      const a = s.actors.get(s.you)!;
      const q = s.toScreen(a.x, a.y);
      const z = s.cameras.main.zoom;
      if (h.hide > 0) this.ring({ x: q.x, y: q.y - 70 * z }, 26 * u, Math.min(1, h.hide / 9), 0x9cc4ff);
      else if (h.grabCd > 0.05) this.ring({ x: q.x, y: q.y + 6 * z }, 21 * z, 1 - h.grabCd / 7, 0xff6b4a);
    }
    for (const p of g.players) {
      const a = s.actors.get(p.id)!;
      const q = s.toScreen(a.x, a.y);
      const color = Phaser.Display.Color.HexStringToColor(ROLE[p.role].color).color;
      const pad = 46 * u;
      const off = q.x < pad * 0.4 || q.y < pad * 0.4 || q.x > W - pad * 0.4 || q.y > H - pad * 0.4;
      let name = this.names.get(p.id);
      if (!name) {
        name = this.add.text(0, 0, p.name, { fontFamily: getComputedStyle(document.body).fontFamily, fontSize: `${15 * u}px`, fontStyle: '600', color: '#fbf5e6', stroke: '#17151d', strokeThickness: 4.5 * u }).setOrigin(0.5, 1);
        this.names.set(p.id, name);
      }
      if (p.id !== me.id && off) {
        // A brushed wedge at the edge of the page, with the friend's own shape and how faded they are.
        let x = clamp(q.x, pad, W - pad);
        let y = clamp(q.y, pad * 1.6, H - pad * 1.4);
        for (let tries = 0; tries < 4 && taken.some((o) => Math.hypot(o.x - x, o.y - y) < 74 * u); tries++) {
          if (x <= pad || x >= W - pad) y += y > H / 2 ? -78 * u : 78 * u;
          else x += x > W / 2 ? -96 * u : 96 * u;
        }
        taken.push({ x, y });
        const ang = Math.atan2(q.y - y, q.x - x);
        const tip = 32 * u;
        this.g.fillStyle(0x17151d, 0.9).fillCircle(x, y, 20 * u);
        this.g.fillStyle(color, 1).fillTriangle(x + Math.cos(ang) * tip, y + Math.sin(ang) * tip, x + Math.cos(ang + 0.72) * 21 * u, y + Math.sin(ang + 0.72) * 21 * u, x + Math.cos(ang - 0.72) * 21 * u, y + Math.sin(ang - 0.72) * 21 * u);
        this.icon(`m${p.id}`, p.wisp ? 'wisp' : `mark_${p.role}`, x, y + (p.wisp ? 6 * u : 0), u * (p.wisp ? 0.6 : 1));
        if (p.fade > 0.05 && !p.wisp) this.ring({ x, y }, 20 * u, 1 - p.fade, 0xefe6d2);
        const bad = g.level.sites.length > 0 && inDanger(g, p);
        if (p.candle > 0 && !p.wisp) {
          // Their candle, burning here too. It gutters when something is close to them.
          const k = bad ? 0.55 + 0.45 * Math.abs(Math.sin(time / 70)) : 1;
          this.icon(`c${p.id}`, 'candle', x + 25 * u + (bad ? Math.sin(time / 40) * 2 * u : 0), y + 17 * u, u * 0.8, k);
        }
        if (bad) this.g.lineStyle(4 * u, 0xff5a3a, 0.5 + 0.5 * Math.sin(time / 90)).strokeCircle(x, y, (27 + Math.sin(time / 90) * 3) * u);
        name.setVisible(true).setText(`${p.name}  ${Math.round(dist(a.x, a.y, me.x, me.y) / 48)}`).setPosition(clamp(x, 60 * u, W - 60 * u), y - 24 * u);
      } else {
        const tall = 74 * s.cameras.main.zoom;
        name.setVisible((p.id !== me.id || strong) && !(s.evil && p.fade > 0.98)).setText(!p.connected ? `${p.name} (asleep)` : p.bot && s.remote ? `${p.name} (echo)` : p.name).setPosition(q.x, q.y - tall);
        if (p.id !== me.id || strong) this.icon(`m${p.id}`, `mark_${p.role}`, q.x - name.width / 2 - 11 * u, q.y - tall - 10 * u, u * 0.62);
        // How long is left, only when it matters.
        if (p.fade > 0.35 && !p.wisp) this.ring({ x: q.x, y: q.y - 26 * s.cameras.main.zoom }, 36 * s.cameras.main.zoom, 1 - p.fade, p.fade > 0.7 ? 0xff7d4d : 0xefe6d2);
      }
      if (p.wisp) this.ring(s.toScreen(p.hx, p.hy - 24), 34 * s.cameras.main.zoom, Math.max(p.revive, 0.01), 0x9cc4ff);
      if (p.id === me.id && !p.wisp && p.cd > 0.1) {
        const max = { ember: 1.2, weaver: 14, warden: 9, moth: 12 }[p.role];
        this.g.lineStyle(3 * u, color, 0.9).beginPath().arc(q.x, q.y + 6 * s.cameras.main.zoom, 21 * s.cameras.main.zoom, 0.25, 0.25 + (Math.PI - 0.5) * (1 - p.cd / max)).strokePath();
      }
    }

    // A false friend wears its victim's name, but never the mark.
    for (const m of g.shadows) {
      const label = this.fakes.get(m.id);
      const shown = m.kind !== 'mimic' || m.mode === 'windup' || m.mode === 'flee' || m.mode === 'stun' || g.players.some((p) => p.held === m.id);
      if (shown) {
        label?.setVisible(false);
        continue;
      }
      const who = g.players.find((p) => p.id === m.skin);
      if (!who) continue;
      const q = s.toScreen(m.x, m.y);
      const t = label ?? this.add.text(0, 0, who.name, { fontFamily: getComputedStyle(document.body).fontFamily, fontSize: `${15 * u}px`, fontStyle: '600', color: '#fbf5e6', stroke: '#17151d', strokeThickness: 4.5 * u }).setOrigin(0.5, 1);
      this.fakes.set(m.id, t);
      t.setVisible(true).setPosition(q.x, q.y - 74 * s.cameras.main.zoom);
    }
    for (const [id, t] of this.fakes)
      if (!g.shadows.some((m) => m.id === id)) {
        t.destroy();
        this.fakes.delete(id);
      }
    this.guide(time, W, H, u);
    this.around(W, u);
    this.eyes(time, W, H, u);
    this.work(time, u);
    this.calls(time, W, H, u);
    this.hunted(time, W, H, u);

    const l = s.lanternAt;
    const lp = s.toScreen(l.x, l.y);
    if (lp.x < 0 || lp.y < 0 || lp.x > W || lp.y > H) {
      const x = clamp(lp.x, 60 * u, W - 60 * u);
      const y = clamp(lp.y, 70 * u, H - 70 * u);
      const beat = 1 + Math.sin(time / 160) * 0.08;
      this.g.fillStyle(0xffc95e, 0.28).fillCircle(x, y, 34 * u * beat);
      this.icon('lantern', 'lantern_plain', x, y + 18 * u, u * beat * 0.9);
    }
    // While carrying the lantern, show who a throw would reach.
    if (g.lantern.holder === me.id && g.phase === 'play') {
      const to = throwTarget(g, me, me.aim);
      // Dots along the very arc the lantern would fly.
      const from = s.actors.get(me.id)!;
      const goal = to ? s.actors.get(to.id)! : { x: from.x + Math.cos(me.aim) * 280, y: from.y + Math.sin(me.aim) * 280 };
      const span = dist(from.x, from.y, goal.x, goal.y);
      const n = Math.max(5, Math.round(span / 26));
      for (let i = 1; i < n; i++) {
        const k = (i + ((time / 420) % 1)) / n;
        if (k > 0.97) continue;
        const q = s.toScreen(from.x + (goal.x - from.x) * k, from.y + (goal.y - from.y) * k - throwArc(span, k) - 14);
        const big = 1 + Math.sin(k * Math.PI) * 0.5;
        this.g.fillStyle(0x17151d, 0.92).fillCircle(q.x, q.y, 5.4 * u * big).fillStyle(to ? 0xffc22e : 0xefe6d2, 1).fillCircle(q.x, q.y, 3.4 * u * big);
      }
      if (!to) {
        const q = s.toScreen(goal.x, goal.y);
        this.g.lineStyle(5 * u, 0x17151d, 0.7).strokeEllipse(q.x, q.y, 42 * u, 23 * u).lineStyle(2.4 * u, 0xefe6d2, 1).strokeEllipse(q.x, q.y, 42 * u, 23 * u);
      }
      if (to) {
        const a = s.actors.get(to.id)!;
        const q = s.toScreen(a.x, a.y - 2);
        const z = s.cameras.main.zoom;
        this.g.lineStyle(3 * u, 0xffd46b, 0.9);
        for (let i = 0; i < 6; i++) this.g.beginPath().arc(q.x, q.y, 27 * z, i * 1.047 + time / 700, i * 1.047 + 0.6 + time / 700).strokePath();
      }
    }

    const cur = currentObstacle(g);
    const d = g.level.obstacles[cur];
    if (d) {
      const o = g.obstacles[cur];
      const z = s.cameras.main.zoom;
      if (isArea(d.kind)) {
        // Drawn with the places.
      } else if (o.planks < d.planks) {
        // Parts still needed, as empty sockets that fill up.
        const c = s.toScreen(d.near.x, d.near.y - 78);
        for (let i = 0; i < d.planks; i++) {
          const x = c.x + (i - (d.planks - 1) / 2) * 34 * u;
          this.g.fillStyle(0x17151d, 0.82).fillCircle(x, c.y, 15 * u).lineStyle(2 * u, 0xefe6d2, 0.9).strokeCircle(x, c.y, 15 * u);
          if (i < o.planks) this.icon(`part${i}`, d.kind === 'bridge' ? 'plank' : 'shard', x, c.y + 6 * u, u * (d.kind === 'bridge' ? 0.44 : 0.62));
        }
      } else if (d.kind === 'code') {
        const t = d.stations[0];
        this.ring(s.toScreen(t.x, t.y - 34), 46 * z, o.progress);
        if (!s.evil && dist(me.x, me.y, t.x, t.y) < 62 && !me.wisp) {
          const c = s.toScreen(t.x, t.y - 128);
          this.signs(d.code, Math.round(o.progress * d.code.length), clamp(c.x, 140 * u, W - 140 * u), Math.max(c.y, 130 * u), u);
        }
      } else if (d.kind === 'chase') {
        if (o.fed) {
          // Where to run.
          const c = s.toScreen(d.near.x, d.near.y - 60);
          const pad = 56 * u;
          const x = clamp(c.x, pad, W - pad);
          const y = clamp(c.y, pad * 1.8, H - pad);
          const k = 1 + Math.sin(time / 120) * 0.12;
          this.g.fillStyle(0x17151d, 0.85).fillCircle(x, y, 26 * u * k).lineStyle(4 * u, 0xffd46b, 1).strokeCircle(x, y, 26 * u * k);
          if (x !== c.x) this.g.fillStyle(0xffd46b, 1).fillTriangle(x + 40 * u * k, y, x + 26 * u, y - 12 * u, x + 26 * u, y + 12 * u);
          this.icon('lamp', 'lamp', x, y + 13 * u, u * 0.8);
        }
      } else if (d.kind === 'chain') this.ring(s.toScreen(d.seals[0].x, d.seals[0].y), 46 * z, o.progress);
      else if (d.kind !== 'relay' && d.kind !== 'heavy' && d.kind !== 'bridge') for (const p of d.kind === 'mirrors' ? d.seals : d.stations) this.ring(s.toScreen(p.x, p.y), 38 * z, o.progress);
    }
    const b = g.boss;
    if (b.mode !== 'sleep' && b.mode !== 'gone') {
      const c = s.toScreen(b.x, b.y - (g.level.boss === 'tallow' || g.level.boss === 'master' ? 190 : 118));
      for (let i = 0; i < 3; i++) {
        const full = i >= b.round;
        this.g.fillStyle(full ? 0x17151d : 0xffc95e, 1).fillEllipse(c.x + (i - 1) * 24 * u, c.y, 17 * u, 14 * u).lineStyle(2 * u, 0xefe6d2, 1).strokeEllipse(c.x + (i - 1) * 24 * u, c.y, 17 * u, 14 * u);
      }
      if (g.level.boss === 'master' && b.mode === 'roam') {
        // The two called marks, and how long they stay lit. They show through the dark.
        for (const i of [b.ma[0], b.ma[1]]) {
          const m = g.level.bossStations[Math.round(i)];
          if (!m) continue;
          const q = s.toScreen(m.x, m.y);
          const z = s.cameras.main.zoom;
          this.g.lineStyle(8 * u, 0x17151d, 0.8).strokeEllipse(q.x, q.y, 112 * z, 70 * z).lineStyle(4 * u, 0xffd46b, 0.7 + 0.3 * Math.sin(time / 120)).strokeEllipse(q.x, q.y, 112 * z, 70 * z);
        }
      }
      const held = (g.level.boss === 'eel' && b.mode === 'under') || (g.level.boss === 'stag' && b.mode === 'dazed') || g.level.boss === 'moth';
      if (!held) this.ring(s.toScreen(b.x, b.y - (g.level.boss === 'tallow' || g.level.boss === 'master' ? 60 : 10)), 78 * s.cameras.main.zoom, b.p);
    }

    s.pings = s.pings.filter((p) => time - p.t < (p.kind === 'behind' ? 1900 : 5000));
    for (const p of s.pings) {
      const q = s.toScreen(p.x, p.y);
      const age = (time - p.t) / (p.kind === 'behind' ? 1900 : 5000);
      const pad = 40 * u;
      const x = clamp(q.x, pad, W - pad);
      const y = clamp(q.y - (p.kind === 'behind' ? 112 * s.cameras.main.zoom : 34 * u), pad * 2, H - pad);
      const pop = Math.min(1, (time - p.t) / 140);
      const c = Phaser.Display.Color.HexStringToColor(ROLE[g.players.find((k) => k.id === p.by)?.role ?? 'ember'].color).color;
      const wave = ((time - p.t) % 1100) / 1100;
      if (x === q.x) this.g.lineStyle(3 * u, c, (1 - wave) * (1 - age)).strokeEllipse(q.x, q.y, 80 * u * wave, 48 * u * wave);
      this.icon(`p${p.by}`, `ping_${p.kind}`, x, y, u * 1.05 * pop, 1 - Math.max(0, age - 0.8) * 5);
    }
    s.emotes = s.emotes.filter((e) => time - e.t < 2200);
    for (const e of s.emotes) {
      const a = s.actors.get(e.by)!;
      const q = s.toScreen(a.x, a.y - 100);
      const k = Math.min(1, (time - e.t) / 160);
      this.icon(`e${e.by}`, e.key, clamp(q.x, 30 * u, W - 30 * u), clamp(q.y - Math.sin((time - e.t) / 180) * 4 * u, 40 * u, H - 40 * u), u * (1.35 - 0.25 * k) * k, 1 - Math.max(0, (time - e.t - 1700) / 500));
    }
    for (const [id, i] of this.icons) if (!this.used.has(id)) i.setVisible(false);
    for (const [id, i] of this.labels) if (!this.said.has(id)) i.setVisible(false);
  }
}
