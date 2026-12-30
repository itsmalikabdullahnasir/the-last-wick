import * as Phaser from 'phaser';
import { clamp, currentObstacle, dist, throwTarget, type Pt } from '@lantern/shared';
import { ROLE } from '@/art/palettes';
import { getSettings } from '@/lib/settings';
import type { PlayScene } from './PlayScene';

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

  override update(time: number): void {
    const s = this.play;
    if (!s.sheet || !s.view || !s.actors.size) return;
    const g = s.view;
    const u = s.res;
    const W = this.scale.width;
    const H = this.scale.height;
    this.g.clear();
    this.used.clear();
    const strong = getSettings().contrast;
    const me = s.me();
    const taken: Pt[] = [];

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
        name.setVisible(true).setText(`${p.name}  ${Math.round(dist(a.x, a.y, me.x, me.y) / 48)}`).setPosition(clamp(x, 60 * u, W - 60 * u), y - 24 * u);
      } else {
        const tall = 74 * s.cameras.main.zoom;
        name.setVisible(p.id !== me.id || strong).setText(!p.connected ? `${p.name} (asleep)` : p.bot && s.remote ? `${p.name} (echo)` : p.name).setPosition(q.x, q.y - tall);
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
      if (o.planks < d.planks) {
        // Parts still needed, as empty sockets that fill up.
        const c = s.toScreen(d.near.x, d.near.y - 78);
        for (let i = 0; i < d.planks; i++) {
          const x = c.x + (i - (d.planks - 1) / 2) * 34 * u;
          this.g.fillStyle(0x17151d, 0.82).fillCircle(x, c.y, 15 * u).lineStyle(2 * u, 0xefe6d2, 0.9).strokeCircle(x, c.y, 15 * u);
          if (i < o.planks) this.icon(`part${i}`, d.kind === 'bridge' ? 'plank' : 'shard', x, c.y + 6 * u, u * (d.kind === 'bridge' ? 0.44 : 0.62));
        }
      } else if (d.kind !== 'relay' && d.kind !== 'heavy') for (const p of d.kind === 'mirrors' ? d.seals : d.stations) this.ring(s.toScreen(p.x, p.y - (d.kind === 'bridge' ? 46 : 0)), 38 * z, o.progress);
    }
    const b = g.boss;
    if (b.mode !== 'sleep' && b.mode !== 'gone') {
      const c = s.toScreen(b.x, b.y - 118);
      for (let i = 0; i < 3; i++) {
        const full = i >= b.round;
        this.g.fillStyle(full ? 0x17151d : 0xffc95e, 1).fillEllipse(c.x + (i - 1) * 24 * u, c.y, 17 * u, 14 * u).lineStyle(2 * u, 0xefe6d2, 1).strokeEllipse(c.x + (i - 1) * 24 * u, c.y, 17 * u, 14 * u);
      }
      if (g.level.boss === 'eel' && b.mode === 'under') g.level.bossStations.forEach((p) => this.ring(s.toScreen(p.x, p.y - 40), 40 * s.cameras.main.zoom, b.p));
      else this.ring(s.toScreen(b.x, b.y - 10), 78 * s.cameras.main.zoom, b.p);
    }
    if (g.beacon > 0) this.ring(s.toScreen(g.level.beacon.x, g.level.beacon.y - 60), 70 * s.cameras.main.zoom, g.beacon);

    s.pings = s.pings.filter((p) => time - p.t < 5000);
    for (const p of s.pings) {
      const q = s.toScreen(p.x, p.y);
      const age = (time - p.t) / 5000;
      const pad = 40 * u;
      const x = clamp(q.x, pad, W - pad);
      const y = clamp(q.y - 34 * u, pad * 2, H - pad);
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
  }
}
