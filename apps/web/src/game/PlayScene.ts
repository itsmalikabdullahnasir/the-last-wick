import * as Phaser from 'phaser';
import {
  BEAM_HALF_ANGLE, BTN, FLAME_INFO, HUNTER_SPEED, beltAt, beamLength, chainFrom, chasing, unseenBy, DT, LAMP_RADIUS, T, THROW_RANGE, TILE, ambientRadius, angleDiff, awake, clamp, currentObstacle, dist, gustAt, hunter, isLit, moveEnv,
  playerMode, playerSpeed, stepBody, tideAt, tileAt, CAMP_RADIUS, throwTarget, watches, SITE_D, SITE_W, isArea, pieceLocked, siteName, type Body, type Cmd, type GameEvent, type GameView, type PingKind, type PlayerState, type Pt, type ShadowState,
} from '@lantern/shared';
import { mix, seeded } from '@/art/brush';
import { GROUND_SCALE, SHEET_WORLD, paintSheet, sheetCols, sheetRows } from '@/art/ground';
import { NEED_TEXT } from '@/art/icons';
import { HAT_AT } from '@/art/keepers';
import { PALETTES, ROLE } from '@/art/palettes';
import { MAX_LIGHTS } from '@/ink/glsl';
import { getSettings, prefersReducedMotion } from '@/lib/settings';
import { Sound, type Scene } from './audio';
import type { Controls } from './controls';
import { Meter } from './meter';
import { goalFor, hintFor, type Goal, type Hint } from './hints';
import { InkPipeline } from './InkPipeline';
import { PlacesView, landmarkAt, pieceOf } from './PlacesView';
import type { Source } from './room';
import { FRAMES, VARIANTS, bake, type Sheet } from './textures';

export interface Bridge {
  source: Source;
  controls: Controls;
  sound: Sound;
  hint(h: Hint | null): void;
  goal(g: Goal): void;
  caption(text: string): void;
  ended(): void;
  ready(): void;
  event?(e: GameEvent): void;
}
/** What a clean release was good for. */
const CLEAN = { pin: 'It reels for longer, and nothing heard you', rope: 'Nothing in the dark heard you', bell: 'It stays up for longer', thief: 'The flame stands up straight', free: 'Whatever held on is stunned for longer' };
/** Presses that do their work at once. */
const AT_ONCE = new Set<GameEvent['k']>(['pickup', 'feed', 'press', 'lever', 'grab', 'flame', 'candle', 'haunt', 'torch']);
interface Actor {
  img: Phaser.GameObjects.Image;
  grey: Phaser.GameObjects.Image;
  shade: Phaser.GameObjects.Image;
  husk: Phaser.GameObjects.Image;
  hat: Phaser.GameObjects.Image | null;
  item: Phaser.GameObjects.Image;
  x: number; y: number; px: number; py: number;
  walk: number;
  squash: number;
  flip: boolean;
  view: 'front' | 'back' | 'side';
  stepAt: number;
}
interface Snap { t: number; p: Map<number, [number, number]>; l: [number, number]; s: Map<number, [number, number]>; b: [number, number]; h: [number, number][] }
interface Ping { x: number; y: number; kind: PingKind; by: number; t: number }
interface Emoted { by: number; key: string; t: number }

export const throwArc = (total: number, k: number): number => 14 + Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * Math.min(120, 34 + total * 0.24);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class PlayScene extends Phaser.Scene {
  pings: Ping[] = [];
  emotes: Emoted[] = [];
  actors = new Map<number, Actor>();
  lanternAt = { x: 0, y: 0, lift: 0 };
  view!: GameView;
  you = 0;
  sheet!: Sheet;
  res = 1;
  /** Frame times in ms, for the performance report. */
  frames: number[] = [];
  corrections: number[] = [];
  bakeMs = 0;
  private b!: Bridge;
  private ink!: InkPipeline;
  private acc = 0;
  private seq = 1;
  private aim = 0;
  private pending: Cmd[] = [];
  private pred: Body = { x: 0, y: 0, vx: 0, vy: 0 };
  private predPrev: Pt = { x: 0, y: 0 };
  private err: Pt = { x: 0, y: 0 };
  private predicting = false;
  private snaps: Snap[] = [];
  private snapAt = 0;
  private renderT = -1;
  private lantern!: Phaser.GameObjects.Image;
  private heavy = new Map<number, Phaser.GameObjects.Image>();
  private mirrors: { img: Phaser.GameObjects.Image; o: number }[] = [];
  private gates = new Map<number, Phaser.GameObjects.Image>();
  private decks = new Map<number, Phaser.GameObjects.Image[]>();
  private pads: { img: Phaser.GameObjects.Image; o: number; i: number }[] = [];
  private lamps = new Map<number, Phaser.GameObjects.Image>();
  private items: Phaser.GameObjects.Image[] = [];
  private brambles: { img: Phaser.GameObjects.Image; x: number; y: number; k: number }[] = [];
  private shades = new Map<number, Phaser.GameObjects.Image>();
  private boss!: Phaser.GameObjects.Image;
  private blaze!: Phaser.GameObjects.Image;
  private props: Phaser.GameObjects.Image[] = [];
  /** Tall scenery that may stand between a keeper and the eye. */
  private cover: Phaser.GameObjects.Image[] = [];
  private tides: Phaser.GameObjects.Image[] = [];
  gfx!: Phaser.GameObjects.Graphics;
  over!: Phaser.GameObjects.Graphics;
  private places!: PlacesView;
  /** Half of what the camera sees, in world units. */
  half = { x: 640, y: 400 };
  private paintFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private inkFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private air!: Phaser.GameObjects.Particles.ParticleEmitter;
  cam = { x: 0, y: 0, shake: 0, zoom: 1 };
  private radius = 200;
  private fade = 0;
  private bloom = 0;
  private solvedSeen: boolean[] = [];
  private endAt = 0;
  private goalId = '';
  private flash = 0;
  private lastHint = '';
  private hinted: Hint | null = null;
  /** Every circle that is filling, and the one round this keeper's own button. */
  meter = new Meter((c, mine) => this.worked(c, mine));
  private pressed = false;
  private lastPress = 0;
  private calm = false;
  private bellAt = 0;
  /** 0..1 while Tallow walks. */
  hush = 0;
  /** When the last sudden fright began, for the HUD. */
  frightAt = -1e9;
  private masks = new Map<number, { img: Phaser.GameObjects.Image; grey: Phaser.GameObjects.Image }>();
  private tallow!: Phaser.GameObjects.Image;
  private puddles: Phaser.GameObjects.Image[] = [];
  private grips = new Map<number, Phaser.GameObjects.Image>();
  private tall: { img: Phaser.GameObjects.Image; half: number; h: number }[] = [];
  private marks: Phaser.GameObjects.Image[] = [];
  private bowls = new Map<number, Phaser.GameObjects.Image>();
  private frogs = new Map<number, Phaser.GameObjects.Image>();
  /** Seconds of darkness left after the flame dips. */
  private blackout = 0;
  private burst = 0;
  /** Which face a fright shows. */
  frightFace: 'face' | 'mawface' = 'face';
  private breathAt = 0;
  private flight: { x: number; y: number; trail: { x: number; y: number; t: number }[] } | null = null;
  private bounce = 0;
  private heartAt = 0;
  private want: Scene = 'explore';
  private wantAt = 0;
  private airAt = 0;
  private whisperAt = 0;

  constructor() {
    super('play');
  }
  init(b: Bridge): void {
    this.b = b;
    this.view = b.source.view;
    this.you = b.source.you;
  }

  /* ---------- building the world ---------- */

  img(key: string, x: number, y: number, depth = y): Phaser.GameObjects.Image {
    const f = this.sheet.get(key)!;
    return this.add.image(x, y, f.page, f.key).setOrigin(f.ax, f.ay).setScale(f.scale).setDepth(depth);
  }
  swap(i: Phaser.GameObjects.Image, key: string): void {
    const f = this.sheet.get(key)!;
    if (i.frame.name !== f.key) i.setTexture(f.page, f.key).setOrigin(f.ax, f.ay);
  }

  spark(x: number, y: number, n: number): void {
    if (!this.calm) this.sparkFx.emitParticleAt(x, y, n);
  }
  dust(x: number, y: number, n: number): void {
    this.inkFx.emitParticleAt(x, y, n);
  }
  /** Something tall that turns to glass when this keeper stands behind it. */
  tallThing(img: Phaser.GameObjects.Image, half: number, h: number): void {
    this.tall.push({ img, half, h });
  }

  create(): void {
    const g = this.view;
    const lv = g.level;
    this.calm = prefersReducedMotion();
    const began = performance.now();
    this.sheet = bake(this, lv, g.players.map((p) => p.role), g.players.map((p) => p.hat));
    // Only the ground in view is painted now. The rest follows during the opening card, nearest first.
    this.cam.x = this.me().x;
    this.cam.y = this.me().y;
    for (let r = 0; r < sheetRows(lv); r++) for (let c = 0; c < sheetCols(lv); c++) this.unpainted.push([c, r]);
    while (this.unpainted.length && this.paintNext(760, 520));
    this.dress();
    this.build();

    for (const p of g.players) {
      const shade = this.img('shade', p.x, p.y, -500);
      const husk = this.img(`k_${p.role}_front_0`, p.x, p.y).setAlpha(0.35).setTint(0x8a8a92).setVisible(false);
      const img = this.img(`k_${p.role}_front_0`, p.x, p.y);
      const grey = this.img(`k_${p.role}_front_0`, p.x, p.y).setTintFill(0x57565e).setAlpha(0);
      const item = this.img('flask', p.x, p.y).setVisible(false);
      const hat = p.hat !== 'none' && this.sheet.has(`hat_${p.hat}`) ? this.img(`hat_${p.hat}`, p.x, p.y) : null;
      this.actors.set(p.id, { img, grey, shade, husk, hat, item, x: p.x, y: p.y, px: p.x, py: p.y, walk: 0, squash: 0, flip: false, view: 'front', stepAt: 0 });
    }
    if (g.hunter) {
      // Whoever plays Tallow has no keeper's body, only a place to look from.
      const ghost = () => this.img('shade', 0, 0).setVisible(false);
      const h = g.hunter;
      this.actors.set(h.id, { img: ghost(), grey: ghost(), shade: ghost(), husk: ghost(), hat: null, item: ghost(), x: h.x, y: h.y, px: h.x, py: h.y, walk: 0, squash: 0, flip: false, view: 'front', stepAt: 0 });
    }
    this.lantern = this.img(`lantern_plain`, g.lantern.x, g.lantern.y);
    this.tallow = this.img('tallow0', 0, 0).setVisible(false);
    for (const p of g.players) this.grips.set(p.id, this.img('hands0', 0, 0).setVisible(false));
    this.boss = this.img('boss0', g.boss.x, g.boss.y).setVisible(false);
    this.gfx = this.add.graphics().setDepth(-400);
    this.over = this.add.graphics().setDepth(90_000);
    this.places = new PlacesView(this);

    const blot = this.sheet.get('blot')!;
    const spark = this.sheet.get('spark')!;
    const pal = PALETTES[lv.region];
    const tint = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;
    this.paintFx = this.add.particles(0, 0, blot.page, { frame: blot.key, speed: { min: 60, max: 260 }, lifespan: { min: 400, max: 950 }, scale: { start: 0.55, end: 0 }, gravityY: 240, tint: [pal.accent, pal.accent2, pal.wall[1], pal.water].map(tint), emitting: false }).setDepth(80_000);
    this.inkFx = this.add.particles(0, 0, blot.page, { frame: blot.key, speed: { min: 30, max: 190 }, lifespan: { min: 300, max: 900 }, scale: { start: 0.6, end: 0 }, tint: 0x0b0a12, emitting: false }).setDepth(80_001);
    this.sparkFx = this.add.particles(0, 0, spark.page, { frame: spark.key, speed: { min: 20, max: 140 }, lifespan: { min: 350, max: 900 }, scale: { start: 0.55, end: 0 }, gravityY: -90, tint: [0xfff3c4, 0xffc95e, 0xff9d3c], blendMode: 'ADD', emitting: false }).setDepth(80_002);
    const drift = { carnival: { tint: [0xffd46b, 0xff8f6b, 0x8fe0d8], scale: 0.2, vy: [-16, 14], vx: [-12, 12], key: spark, life: 4800 }, cellar: { tint: [0xffe0a0], scale: 0.16, vy: [-30, -10], vx: [-5, 5], key: spark, life: 5200 }, forest: { tint: [0xffe58a, 0xc9e27a], scale: 0.22, vy: [-14, 10], vx: [-18, 18], key: spark, life: 5200 }, library: { tint: [0xe9fbf6, 0x9fe0d8], scale: 0.26, vy: [-38, -14], vx: [-6, 6], key: spark, life: 4600 }, mountain: { tint: [0xffffff], scale: 0.2, vy: [30, 70], vx: [-40, 10], key: blot, life: 4200 } }[lv.region];
    this.air = this.add.particles(0, 0, drift.key.page, {
      frame: drift.key.key, x: { min: -900, max: 900 }, y: { min: -600, max: 600 }, lifespan: drift.life, speedX: { min: drift.vx[0], max: drift.vx[1] }, speedY: { min: drift.vy[0], max: drift.vy[1] },
      scale: { start: drift.scale, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: drift.tint, frequency: this.calm ? 420 : 110,
    }).setDepth(79_000);

    (this.renderer as Phaser.Renderer.WebGL.WebGLRenderer).pipelines.addPostPipeline('Ink', InkPipeline);
    this.cameras.main.setPostPipeline('Ink');
    this.ink = this.cameras.main.getPostPipeline('Ink') as InkPipeline;
    this.ink.ink.inkDeep = pal.inkDeep;
    this.ink.ink.inkPale = pal.inkPale;
    this.cameras.main.setBackgroundColor(mix(pal.wall[0], '#0f1626', 0.55));

    this.solvedSeen = g.obstacles.map((o) => o.solved);
    const me = this.me();
    this.cam.x = me.x;
    this.cam.y = me.y;
    this.aim = me.aim;
    this.b.source.onState = () => this.onState();
    this.events.once('shutdown', () => (this.b.source.onState = null));
    this.scale.on('resize', () => this.fit());
    this.fit();
    this.onState();
    this.bakeMs = performance.now() - began;
    this.b.ready();
  }

  private unpainted: [number, number][] = [];
  /** Paints the closest sheet of ground that is still blank and within reach of the view. */
  private paintNext(w: number, h: number): boolean {
    const off = ([c, r]: [number, number]) => Math.max(Math.abs((c + 0.5) * SHEET_WORLD - this.cam.x) - w, Math.abs((r + 0.5) * SHEET_WORLD - this.cam.y) - h);
    let best = -1;
    let bd = SHEET_WORLD / 2;
    this.unpainted.forEach((q, i) => {
      const d = off(q);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) return false;
    const [c, r] = this.unpainted.splice(best, 1)[0];
    this.textures.addCanvas(`ground${c}_${r}`, paintSheet(this.view.level, c, r));
    this.add.image(c * SHEET_WORLD - 1 / GROUND_SCALE, r * SHEET_WORLD - 1 / GROUND_SCALE, `ground${c}_${r}`).setOrigin(0).setScale(1 / GROUND_SCALE).setDepth(-1000);
    return true;
  }

  private dress(): void {
    const lv = this.view.level;
    const at = (c: number, r: number) => (c < 0 || r < 0 || c >= lv.w || r >= lv.h ? 0 : lv.tiles[r * lv.w + c]);
    const solid = (c: number, r: number) => at(c, r) === T.WALL;
    // Nothing grows where a place's own building stands.
    const plots = lv.sites.map(landmarkAt);
    const built = (x: number, y: number) => plots.some((p) => Math.abs(p.x - x) < 150 && y > p.y - 130 && y < p.y + 150);
    // Thin walls inside a place are low blocks, so they read as walls and hide nobody.
    const inPlace = (c: number, r: number) => lv.sites.some((q) => c >= q.c0 && c < q.c0 + SITE_W && (r - q.row0) * q.dir >= 0 && (r - q.row0) * q.dir < SITE_D);
    const gap = (c: number, r: number, dx: number, dy: number) => {
      for (let d = 1; d <= 4; d++) if (!solid(c + dx * d, r + dy * d)) return d;
      return 9;
    };
    const thin = (c: number, r: number) => inPlace(c, r) && (gap(c, r, 1, 0) + gap(c, r, -1, 0) <= 4 || gap(c, r, 0, 1) + gap(c, r, 0, -1) <= 4);
    for (let r = 0; r < lv.h; r++)
      for (let c = 0; c < lv.w; c++) {
        const v = at(c, r);
        const rn = seeded((r * lv.w + c) * 13 + lv.seed);
        const x = (c + 0.5) * TILE;
        const y = (r + 0.5) * TILE;
        const n = Math.floor(rn() * VARIANTS);
        if (v === T.BRAMBLE) {
          const b = this.img(`bramble${n % 3}`, x + (rn() - 0.5) * 26, y + 12 + (rn() - 0.5) * 20).setFlipX(rn() < 0.5);
          this.brambles.push({ img: b, x, y, k: 0.8 + rn() * 0.45 });
          continue;
        }
        if (v !== T.WALL) {
          const roomy = [1, -1].every((d) => !solid(c + d, r) && !solid(c, r + d));
          if ((v === T.FLOOR || v === T.SHALLOW || v === T.ICE) && !roomy && rn() < 0.2) this.props.push(this.img(`f${n}`, x + (rn() - 0.5) * 22, y + (rn() - 0.5) * 16).setScale(this.sheet.get(`f${n}`)!.scale * (0.5 + rn() * 0.3)).setFlipX(rn() < 0.5));
          continue;
        }
        if (lv.sites.length && thin(c, r)) {
          this.props.push(this.img(`block${n % 3}`, x, y + 17).setFlipX(rn() < 0.5));
          continue;
        }
        let edge = false;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!solid(c + dx, r + dy) && at(c + dx, r + dy) !== T.CHASM && at(c + dx, r + dy) !== T.DEEP) edge = true;
        if (!edge || rn() < 0.3 || built(x, y)) continue;
        // Tall things never stand directly below open floor, or they would hide the keepers.
        const hides = [1, 2, 3].some((d) => !solid(c, r - d));
        const px = x + (rn() - 0.5) * 20;
        const py = y + 18 + (rn() - 0.5) * 12;
        if (hides) {
          if (rn() < 0.62) this.props.push(this.img(`f${n}`, px, py).setScale(this.sheet.get(`f${n}`)!.scale * (0.75 + rn() * 0.35)).setFlipX(rn() < 0.5));
        } else {
          const o = this.img(`w${n}`, px, py).setScale(this.sheet.get(`w${n}`)!.scale * (0.8 + rn() * 0.4)).setFlipX(rn() < 0.5);
          this.props.push(o);
          this.cover.push(o);
        }
      }
    if (lv.region === 'library') {
      const S = 0.25;
      for (let ox = 0, n = 0; ox < lv.w * TILE; ox += 4096, n++) {
        const cv = document.createElement('canvas');
        cv.width = 1024;
        cv.height = lv.h * TILE * S;
        const ctx = cv.getContext('2d', { willReadFrequently: true })!;
        ctx.fillStyle = '#157a8c';
        for (let r = 0; r < lv.h; r++)
          for (let c = 0; c < lv.w; c++)
            if (at(c, r) === T.SHALLOW) {
              ctx.beginPath();
              ctx.arc((c + 0.5) * TILE * S - ox * S, (r + 0.5) * TILE * S, TILE * S * 0.95, 0, 6.28);
              ctx.fill();
            }
        this.textures.addCanvas(`tide${n}`, cv);
        this.tides.push(this.add.image(ox, 0, `tide${n}`).setOrigin(0).setScale(4).setDepth(-450).setAlpha(0));
      }
    }
  }

  private build(): void {
    const lv = this.view.level;
    lv.obstacles.forEach((d, o) => {
      const done = this.view.obstacles[o].solved;
      if (d.kind === 'plates') d.stations.forEach((s, i) => this.pads.push({ img: this.img('plate', s.x, s.y, -480), o, i }));
      if (d.kind === 'bridge') {
        d.stations.forEach((s, i) => this.pads.push({ img: this.img('crank', s.x, s.y - 16), o, i }));
        this.decks.set(o, [0, 1, 2, 3, 4].map((i) => this.img('deck', d.limitX + (i + 0.5) * TILE, d.y, -470).setVisible(done)));
      }
      if (d.kind === 'mirrors') {
        this.mirrors.push({ img: this.img('mirror', d.stations[0].x, d.stations[0].y), o });
        d.seals.forEach((s, i) => this.pads.push({ img: this.img('seal', s.x, s.y, -470), o, i }));
      }
      if (d.kind === 'code') {
        this.tall.push({ img: this.img('tablet', d.stations[0].x, d.stations[0].y - 14), half: 30, h: 70 });
        d.stations.slice(1).forEach((s, i) => this.pads.push({ img: this.img(`stone${i}`, s.x, s.y, -475), o, i: i + 1 }));
      }
      if (d.kind === 'chain') {
        this.pads.push({ img: this.img('font', d.stations[0].x, d.stations[0].y, -475), o, i: 0 });
        this.pads.push({ img: this.img('seal', d.seals[0].x, d.seals[0].y, -470), o, i: 1 });
      }
      if (d.kind === 'chimes') d.stations.forEach((s, i) => this.pads.push({ img: this.img('bell', s.x, s.y - 14), o, i }));
      if (d.kind === 'chase') this.img('lamp', d.near.x, d.near.y - 58);
      if (d.kind === 'heavy') {
        this.img('socket', d.stations[0].x, d.stations[0].y + 6, -480);
        this.heavy.set(o, this.img('heavy', d.heavy!.x, d.heavy!.y));
      }
      if (d.kind !== 'bridge' && d.kind !== 'relay') this.gates.set(o, this.img('gate', d.x, d.y + 66).setVisible(!done));
      this.lamps.set(o, this.img('lamp', d.far.x, d.far.y - 52).setVisible(done));
    });
    this.img('lamp', lv.start.x, lv.start.y - 58);
    lv.bossStations.forEach((s, i) => {
      if (lv.boss === 'master') {
        this.marks.push(this.img('plate', s.x, s.y, -480));
        return;
      }
      const m = this.img(lv.boss === 'eel' ? 'bell' : 'mirror', s.x, s.y - (lv.boss === 'eel' ? 12 : 0));
      this.tall.push({ img: m, half: 32, h: 80 });
      if (lv.boss === 'moth') this.mirrors.push({ img: m, o: -1 - i });
    });
    this.blaze = this.img('blaze0', lv.beacon.x, lv.beacon.y - 112, lv.beacon.y - 1).setVisible(false);
    this.tall.push({ img: this.img('beacon', lv.beacon.x, lv.beacon.y), half: 62, h: 190 });
    for (const t of lv.traps) this.puddles.push(this.img('puddle', t.x, t.y, -470).setVisible(false));
    lv.rooms.forEach((q, i) => {
      if (q.kind === 'bowl') this.bowls.set(i, this.img(`bowl_${q.flame}`, q.x, q.y));
    });
    this.view.pickups.forEach((k) => {
      const kind = k.kind === 'relic' ? 'relic' : k.kind === 'plank' && lv.pickups[k.i].note >= 0 ? `piece_${lv.pickups[k.i].note}` : k.kind === 'plank' ? (lv.obstacles[lv.pickups[k.i].section]?.kind === 'bridge' ? 'plank' : 'shard') : k.kind;
      this.items.push(this.img(kind, k.x, k.y).setVisible(false));
    });
  }

  private fit(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.res = w / Math.max(1, window.innerWidth);
    // Everyone sees about the same area, whatever the shape of their screen.
    this.cam.zoom = clamp(Math.sqrt((w * h) / (1240 * 720)), 0.3 * this.res, 2.2 * this.res);
    this.cameras.main.setZoom(this.cam.zoom);
    this.half = { x: w / this.cam.zoom / 2, y: h / this.cam.zoom / 2 };
  }

  /** Is anyone holding Tallow still by looking at him? */
  watched(): boolean {
    const s = hunter(this.view);
    return !!s && (s.mode === 'watched' || this.view.players.some((p) => watches(p, s)));
  }
  get remote(): boolean {
    return this.b.source.remote;
  }
  /** True when this page belongs to the friend playing Tallow. */
  get evil(): boolean {
    return this.view.hunter?.id === this.you;
  }
  private shape: PlayerState | null = null;
  me(): PlayerState {
    const h = this.view.hunter;
    if (h && h.id === this.you) {
      // Shaped like a keeper, so that the camera and prediction need no special cases.
      this.shape ??= { ...this.view.players[0], role: 'warden', name: h.name, fade: 0, wisp: false, held: 0, grab: false, shield: 0, thread: -1, flasks: 0, plank: false, dash: 0, lit: true, bot: false };
      return Object.assign(this.shape, { id: h.id, x: h.x, y: h.y, vx: h.vx, vy: h.vy, aim: h.aim, seq: h.seq, connected: h.connected, cd: 0 });
    }
    return this.view.players.find((p) => p.id === this.you) ?? this.view.players[0];
  }
  private myMode(me: PlayerState): 'walk' | 'hold' | 'wisp' {
    return this.evil ? 'wisp' : playerMode(this.view, me);
  }
  /** Speed `ahead` seconds after the last word from the server, by which time a dash may be over. */
  private mySpeed(me: PlayerState, ahead: number): number {
    if (this.evil) return HUNTER_SPEED * (this.view.hunter!.hide > 0 ? 1.7 : 1);
    const { dash } = me;
    me.dash = Math.max(0, dash - ahead);
    const v = playerSpeed(this.view, me);
    me.dash = dash;
    return v;
  }

  /* ---------- state from the server or the local rules ---------- */

  private onState(): void {
    const g = (this.view = this.b.source.view);
    const me = this.me();
    this.snaps.push({
      t: g.t, p: new Map([...g.players, ...(g.hunter ? [g.hunter] : [])].map((p) => [p.id, [p.x, p.y]])), l: [g.lantern.x, g.lantern.y], s: new Map(g.shadows.map((s) => [s.id, [s.x, s.y]])),
      b: [g.boss.x, g.boss.y], h: g.obstacles.map((o) => [o.hx, o.hy]),
    });
    if (this.snaps.length > 30) this.snaps.shift();
    this.snapAt = performance.now();

    if (!this.b.source.remote) {
      this.predPrev = { x: this.pred.x || me.x, y: this.pred.y || me.y };
      this.pred = { x: me.x, y: me.y, vx: me.vx, vy: me.vy };
      return;
    }
    const body = g.shadows.find((q) => q.plan === 'human');
    const stopped = this.evil && !!body && body.mode !== 'prowl' && body.mode !== 'chase';
    const can = !stopped && !me.grab && !me.held && !me.ride && g.phase === 'play' && me.connected && !me.bot;
    if (!can) {
      this.predicting = false;
      return;
    }
    const was = { x: this.pred.x, y: this.pred.y };
    this.pending = this.pending.filter((c) => c.seq > me.seq);
    const b: Body = { x: me.x, y: me.y, vx: me.vx, vy: me.vy };
    const env = moveEnv(g);
    this.pending.forEach((c, i) => {
      env.t = g.t + (i + 1) * DT;
      if (this.myMode(me) === 'hold') {
        env.lx = b.x;
        env.ly = b.y;
      }
      stepBody(env, b, c.mx, c.my, this.mySpeed(me, (i + 1) * DT), this.myMode(me), DT, me.shield > (i + 1) * DT);
    });
    if (this.predicting) {
      const dx = was.x - b.x;
      const dy = was.y - b.y;
      const d = Math.hypot(dx, dy);
      if (this.corrections.length < 5000) this.corrections.push(d);
      if (d < 140) {
        // Small disagreements are eased out over a few frames instead of snapping.
        this.err.x += dx;
        this.err.y += dy;
        this.predPrev.x -= dx;
        this.predPrev.y -= dy;
      } else {
        this.err = { x: 0, y: 0 };
        this.predPrev = { x: b.x, y: b.y };
      }
    } else {
      this.predPrev = { x: b.x, y: b.y };
      this.err = { x: 0, y: 0 };
    }
    this.pred = b;
    this.predicting = true;
  }

  private tick(): void {
    const g = this.view;
    const me = this.me();
    const c = this.b.controls;
    c.holder = g.lantern.holder === me.id;
    const a = this.actors.get(me.id)!;
    const cam = this.cameras.main;
    const inp = c.read((x, y) => {
      const wx = this.cam.x + (x * this.res - cam.width / 2) / this.cam.zoom;
      const wy = this.cam.y + (y * this.res - cam.height / 2) / this.cam.zoom;
      return Math.atan2(wy - (a.y - 14), wx - a.x);
    });
    if (inp.aim !== null) this.aim = inp.aim;
    else if (inp.mx || inp.my) this.aim = Math.atan2(inp.my, inp.mx);
    let aim = this.aim;
    if (inp.free && inp.btn & BTN.THROW && !throwTarget(g, me, aim)) {
      // Without a pointer to aim with, a throw looks for the nearest friend.
      const to = g.players.filter((p) => p.id !== me.id && awake(p) && dist(p.x, p.y, me.x, me.y) < THROW_RANGE).sort((p, q) => dist(p.x, p.y, me.x, me.y) - dist(q.x, q.y, me.x, me.y))[0];
      if (to) aim = Math.atan2(to.y - me.y, to.x - me.x);
    }
    const cmd: Cmd = { seq: this.seq++, mx: Math.round(clamp(inp.mx, -1, 1) * 100) / 100, my: Math.round(clamp(inp.my, -1, 1) * 100) / 100, aim: Math.round(aim * 100) / 100, btn: inp.btn };
    const act = (cmd.btn & BTN.ACT) !== 0;
    if (act && !this.pressed && this.hinted?.no) {
      this.meter.shake();
      this.b.sound.play('nope');
    }
    this.pressed = act;
    if (cmd.btn) this.lastPress = cmd.btn;
    const sent = this.b.source.tick(cmd);
    if (!this.b.source.remote) return;
    this.predPrev = { x: this.pred.x, y: this.pred.y };
    if (!this.predicting) return;
    if (sent) this.pending.push(cmd);
    if (this.pending.length > 60) this.pending.shift();
    const env = moveEnv(g);
    env.t = g.t + this.pending.length * DT;
    if (this.myMode(me) === 'hold') {
      env.lx = this.pred.x;
      env.ly = this.pred.y;
    }
    stepBody(env, this.pred, cmd.mx, cmd.my, this.mySpeed(me, this.pending.length * DT), this.myMode(me), DT, me.shield > this.pending.length * DT);
  }

  private sampleAt(rt: number): { a: Snap; b: Snap; k: number } | null {
    const s = this.snaps;
    if (!s.length) return null;
    for (let i = s.length - 1; i > 0; i--) if (s[i - 1].t <= rt) return { a: s[i - 1], b: s[i], k: clamp((rt - s[i - 1].t) / Math.max(0.001, s[i].t - s[i - 1].t), 0, 1.4) };
    return { a: s[0], b: s[0], k: 0 };
  }

  /* ---------- every frame ---------- */

  override update(time: number): void {
    // Phaser's own delta reports about 16 ms after slow frames, however long they took. On a weak
    // computer that turned the whole game into slow motion, so the true time is used.
    const delta = this.game.loop.rawDelta;
    if (this.frames.length < 20_000) this.frames.push(delta);
    const dt = Math.min(0.1, delta / 1000);
    this.acc = Math.min(this.acc + delta / 1000, DT * 6);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.tick();
    }
    // Ground just out of view comes first. Ground further off is painted at leisure.
    if (this.unpainted.length && this.game.loop.frame % 5 === 0 && !this.paintNext(this.half.x + 160, this.half.y + 120) && this.game.loop.frame % 20 === 0) this.paintNext(this.half.x + 1900, this.half.y + 900);
    const g = this.view;
    const t = time / 1000;
    for (const e of this.b.source.events.splice(0)) this.happen(e);

    const latest = this.snaps[this.snaps.length - 1];
    const target = latest.t + (performance.now() - this.snapAt) / 1000 - (this.b.source.remote ? 0.11 : 0.05);
    if (this.renderT < 0 || Math.abs(target - this.renderT) > 0.4) this.renderT = target;
    else this.renderT += dt + (target - this.renderT - dt) * 0.08;
    const s = this.sampleAt(this.renderT)!;
    const pos = (m: 'p' | 's', id: number, fb: Pt): Pt => {
      const p = s.a[m].get(id);
      const q = s.b[m].get(id);
      if (!p || !q) return q ? { x: q[0], y: q[1] } : { x: fb.x, y: fb.y };
      return { x: lerp(p[0], q[0], s.k), y: lerp(p[1], q[1], s.k) };
    };

    this.err.x *= Math.exp(-dt * 12);
    this.err.y *= Math.exp(-dt * 12);
    const me = this.me();
    for (const p of this.evil ? [...g.players, me] : g.players) {
      let at = pos('p', p.id, p);
      if (p.id === me.id && (this.predicting || !this.b.source.remote) && !me.grab && !me.ride) {
        const k = this.acc / DT;
        at = { x: lerp(this.predPrev.x, this.pred.x, k) + this.err.x, y: lerp(this.predPrev.y, this.pred.y, k) + this.err.y };
      }
      if (p === me && this.evil) {
        const a = this.actors.get(me.id)!;
        a.x = at.x;
        a.y = at.y;
      } else this.drawActor(p, at, t, dt);
    }
    this.gfx.clear();
    this.over.clear();
    this.drawLantern(s, t);
    this.drawWorld(s, t, dt);
    this.drawShadows(pos, t, dt);
    this.drawBoss(s, t);
    this.dread(pos, t, dt);
    this.look(dt, t);
    this.finish(t, dt);

    const goal = goalFor(g, this.you);
    if (goal.id !== this.goalId) {
      this.goalId = goal.id;
      this.b.goal(goal);
    }
    this.work(g, me, dt);
    const h = g.phase === 'play' ? hintFor(g, me) : null;
    this.hinted = h;
    const hid = h ? h.key + h.text : '';
    if (hid !== this.lastHint) {
      this.lastHint = hid;
      this.b.hint(h);
    }
  }

  /** Runs the circles, and lets them be heard: a creak that climbs while something is being pulled. */
  private work(g: GameView, me: PlayerState, dt: number): void {
    const m = this.meter;
    m.update(g, me, this.pressed && !this.evil, this.b.source.lag(), dt);
    const own = m.mine;
    if (own && this.pressed && !own.hold.tap && (own.hold.endless || !own.hold.wait)) return this.b.sound.creak(own.v, 1, own.hold.endless);
    const a = this.actors.get(this.you)!;
    for (const c of m.circles.values()) {
      const near = 1 - dist(c.hold.x, c.hold.y, a.x, a.y) / 420;
      if (near > 0.1 && c.hands.length && !c.hold.endless && !c.hold.wait) return this.b.sound.creak(c.v, near * 0.4);
    }
  }
  /** Something that was being held is done. */
  private worked(c: { hold: { x: number; y: number }; hands: number[] }, mine: boolean): void {
    const near = clamp(1.25 - dist(c.hold.x, c.hold.y, this.cam.x, this.cam.y) / 1000, 0, 1);
    this.b.sound.play('pop', mine ? 1 : near * 0.6);
    this.sparkFx.explode(mine ? 16 : 8, c.hold.x, c.hold.y);
    if (mine) this.cam.shake += 3;
  }

  private drawActor(p: PlayerState, at: Pt, t: number, dt: number): void {
    const a = this.actors.get(p.id)!;
    const vx = (at.x - a.x) / Math.max(dt, 0.001);
    const vy = (at.y - a.y) / Math.max(dt, 0.001);
    a.x = at.x;
    a.y = at.y;
    const sp = Math.hypot(vx, vy);
    const moving = sp > 18;
    if (moving) {
      if (Math.abs(vx) > Math.abs(vy) * 0.85) {
        a.view = 'side';
        a.flip = vx < 0;
      } else {
        a.view = vy < 0 ? 'back' : 'front';
        a.flip = false;
      }
      a.walk += dt * Math.min(3.2, sp / 62);
    } else if (p.acting || g(p)) {
      a.view = 'front';
      a.flip = false;
    }
    function g(q: PlayerState): boolean {
      return q.grab;
    }
    a.squash *= Math.exp(-dt * 9);
    const hidden = !p.connected;
    if (p.wisp) {
      this.grips.get(p.id)!.setVisible(false);
      this.swap(a.img, 'wisp');
      const f = this.sheet.get('wisp')!;
      a.img.setPosition(at.x, at.y - 18 + Math.sin(t * 3 + p.id) * 6).setScale(f.scale * (1 + Math.sin(t * 6) * 0.05), f.scale).setFlipX(vx < 0).setAlpha(0.85).setDepth(at.y + 60);
      a.img.setTint(Phaser.Display.Color.HexStringToColor(ROLE[p.role].color).lighten(35).color);
      a.husk.setVisible(true).setPosition(p.hx, p.hy).setDepth(p.hy).setAlpha(0.4 + p.revive * 0.5);
      a.grey.setVisible(false);
      a.item.setVisible(false);
      a.shade.setVisible(false);
      a.hat?.setVisible(true).setPosition(at.x, a.img.y - 26).setScale(this.sheet.get(`hat_${p.hat}`)!.scale * 0.62).setDepth(at.y + 61).setRotation(0).setAlpha(0.85);
      return;
    }
    const grip = this.grips.get(p.id)!;
    grip.setVisible(p.held !== 0);
    if (p.held) {
      this.swap(grip, `hands${Math.floor(t * 9) % FRAMES}`);
      grip.setPosition(at.x + Math.sin(t * 31) * 1.5, at.y + 12).setDepth(at.y + 0.5);
    }
    a.husk.setVisible(false);
    a.shade.setVisible(true).setPosition(at.x, at.y + 2);
    const key = `k_${p.role}_${a.view}_${moving ? Math.floor(a.walk * FRAMES) % FRAMES : 0}`;
    this.swap(a.img, key);
    this.swap(a.grey, key);
    const f = this.sheet.get(key)!;
    const bob = moving ? Math.abs(Math.sin(a.walk * Math.PI * 2)) * 3 : 0;
    const breathe = moving ? 0 : Math.sin(t * 2.3 + p.id) * 0.012;
    const lean = (this.calm ? 0 : clamp(vx / 1500, -0.13, 0.13)) + (p.held ? Math.sin(t * 24) * 0.09 : 0);
    const sx = f.scale * 0.8 * (1 + a.squash * 0.3 - breathe);
    const sy = f.scale * 0.8 * (1 - a.squash * 0.35 + breathe);
    for (const i of [a.img, a.grey]) i.setPosition(at.x, at.y + 8 - bob).setScale(sx, sy).setFlipX(a.flip).setRotation(lean).setDepth(at.y);
    a.img.clearTint().setAlpha(hidden ? 0.35 : 1);
    // Fading is worn on the body: colour leaves the cloak before the keeper leaves the world.
    a.grey.setVisible(p.fade > 0.02 && !hidden).setAlpha(Math.min(0.86, p.fade * 1.05)).setDepth(at.y + 0.1);
    if (a.hat) {
      const up = HAT_AT[p.role] * 0.8;
      a.hat.setVisible(!hidden).setPosition(at.x + (a.view === 'side' ? (a.flip ? -2 : 2) : 0) + Math.sin(lean) * -up, at.y + 8 - bob + up * (sy / (f.scale * 0.8))).setScale(this.sheet.get(`hat_${p.hat}`)!.scale * 0.8 * (1 + a.squash * 0.2)).setFlipX(a.flip).setRotation(lean + Math.sin(a.walk * 6.283) * 0.04).setDepth(at.y + 0.15).setAlpha(1).setTint(p.fade > 0.5 ? 0x9a98a2 : 0xffffff);
    }
    // A dash after a catch leaves a streak of warm sparks.
    if (p.dash > 0 && moving && !this.calm && Math.random() < 0.7) this.sparkFx.emitParticleAt(at.x + (Math.random() - 0.5) * 16, at.y - 6, 1);
    if (p.plank) {
      const site = pieceOf(this.view, p);
      const kind = site >= 0 ? `piece_${site}` : this.view.level.obstacles[currentObstacle(this.view)]?.kind === 'bridge' ? 'plank' : 'shard';
      this.swap(a.item, kind);
      a.item.setVisible(true).setPosition(at.x, at.y - 62 - bob).setScale(this.sheet.get(kind)!.scale * 0.8).setDepth(at.y + 0.2);
    } else if (p.flasks > 0 && p.role !== 'ember') {
      this.swap(a.item, 'flask');
      a.item.setVisible(true).setPosition(at.x + (a.flip ? 14 : -14), at.y - 12 - bob).setScale(this.sheet.get('flask')!.scale * 0.5).setDepth(at.y + 0.2);
    } else a.item.setVisible(false);
    if (moving && t - a.stepAt > 0.29) {
      a.stepAt = t;
      const lx = this.cam.x;
      const under = tileAt(this.view.level, at.x, at.y);
      this.b.sound.step(clamp(1 - Math.abs(at.x - lx) / 700, 0, 1) * (p.id === this.you ? 1 : 0.5), clamp((at.x - lx) / 600, -0.8, 0.8), under === T.SHALLOW || under === T.FLOOD);
    }
  }

  private drawLantern(s: { a: Snap; b: Snap; k: number }, t: number): void {
    const g = this.view;
    const l = g.lantern;
    const f = this.sheet.get('lantern_plain')!;
    const holder = g.players.find((p) => p.id === l.holder);
    const skin = holder?.skin ?? g.players[0].skin;
    this.swap(this.lantern, this.sheet.has(`lantern_${skin}`) ? `lantern_${skin}` : 'lantern_plain');
    let x: number;
    let y: number;
    let lift = 0;
    let depth: number;
    let spin = Math.sin(t * 2.2) * 0.07;
    let grow = 1;
    if (l.mode === 'held' && holder) {
      const a = this.actors.get(holder.id)!;
      const side = a.view === 'side' ? (a.flip ? -1 : 1) : 1;
      this.lanternAt.x = a.x;
      this.lanternAt.y = a.y;
      x = a.x + side * (a.view === 'back' ? -14 : 20);
      y = a.y - 8;
      lift = 6 + Math.abs(Math.sin(a.walk * 6.28)) * 2;
      depth = a.y + (a.view === 'back' ? -0.2 : 0.3);
    } else {
      x = lerp(s.a.l[0], s.b.l[0], s.k);
      y = lerp(s.a.l[1], s.b.l[1], s.k);
      if (l.mode === 'air') {
        // A real arc: rises from the hand, turns over once, and falls toward whoever it is meant for.
        this.flight ??= { x, y, trail: [] };
        const fl = this.flight;
        const gone = dist(fl.x, fl.y, x, y);
        const total = Math.max(40, gone + dist(x, y, l.tx, l.ty));
        const k = clamp(gone / total, 0, 1);
        lift = throwArc(total, k);
        const dir = l.tx >= fl.x ? 1 : -1;
        const turn = k * k * (3 - 2 * k);
        spin = this.calm ? 0 : dir * turn * Math.PI * 2;
        grow = 1 + Math.sin(k * Math.PI) * 0.3;
        fl.trail.push({ x, y: y - lift - 16, t });
        this.gfx.fillStyle(0x17151d, 0.34 - 0.16 * Math.sin(k * Math.PI)).fillEllipse(x, y + 4, 34 - 12 * Math.sin(k * Math.PI), 13 - 4 * Math.sin(k * Math.PI));
        if (!this.calm) this.sparkFx.emitParticleAt(x, y - lift - 14, 1);
      } else if (this.flight) {
        this.flight = null;
        this.bounce = 1;
        this.b.sound.play('thud', 1);
        this.paintFx.explode(8, x, y);
      }
      this.bounce = Math.max(0, this.bounce - this.game.loop.delta / 420);
      if (l.mode === 'ground' && this.bounce > 0) lift = Math.abs(Math.sin(this.bounce * Math.PI * 2)) * 16 * this.bounce;
      this.lanternAt.x = x;
      this.lanternAt.y = y;
      depth = y + (l.mode === 'air' ? 200 : 1);
      if (l.mode === 'taken') {
        // Held high against his chest.
        lift = 78 + Math.sin(t * 6) * 3;
        spin = Math.sin(t * 5) * 0.2;
        depth = y + 12;
      }
    }
    if (l.mode === 'held') this.flight = null;
    this.ribbon(t);
    this.lanternAt.lift = lift;
    const low = clamp(1 - l.fuel / 28, 0, 1);
    const jitter = this.calm ? 0 : Math.sin(t * 31) * 0.02 * (1 + low * 3);
    this.lantern.setPosition(x, y - lift).setDepth(depth).setScale(f.scale * (0.92 + jitter) * grow, f.scale * (0.92 - jitter) * grow).setRotation(spin);
    this.wick(x, y - lift, t, low, l.mode === 'held' ? 1 : grow);
    // Warmth: one small ember circles the lantern for every good catch.
    for (let i = 0; i < g.warmth; i++) {
      const a = t * 2.1 + (i / g.warmth) * 6.283;
      this.over.fillStyle(0xff9d3c, 0.95).fillCircle(x + Math.cos(a) * 25, y - lift - 18 + Math.sin(a) * 9, 3.4);
      this.over.fillStyle(0xfff3c4, 1).fillCircle(x + Math.cos(a) * 25, y - lift - 18 + Math.sin(a) * 9, 1.6);
    }
    if (!this.calm && Math.random() < 0.05 + low * 0.12) this.sparkFx.emitParticleAt(x, y - lift - 14, 1);
  }

  private cheerAt = -9;
  /** The flame is alive. It has two eyes, a mouth, and opinions. */
  private wick(x: number, y: number, t: number, low: number, k: number): void {
    const g = this.view;
    const s = hunter(g);
    const dread = s && !unseenBy(s, this.you) ? clamp(1 - dist(s.x, s.y, x, y) / 700, 0, 1) : s ? 0.75 : 0;
    const threat = Math.max(dread, g.shadows.some((q) => q.kind !== 'frog' && dist(q.x, q.y, x, y) < 230) ? 0.45 : 0);
    const joy = t - this.cheerAt < 1.5;
    // It leans toward anything worth finding.
    let lx = 0;
    let ly = 0;
    if (threat < 0.3) {
      const near = [...g.pickups.filter((q) => !q.taken && (q.kind === 'memory' || q.kind === 'relic')), ...g.level.rooms].sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y))[0];
      if (near && dist(near.x, near.y, x, y) < 620) {
        const a = Math.atan2(near.y - y, near.x - x);
        lx = Math.cos(a) * 3;
        ly = Math.sin(a) * 1.6;
      }
    }
    const shiver = this.calm ? 0 : Math.sin(t * 53) * threat * 1.6;
    const cx = x + lx + shiver;
    const cy = y - 17 + ly - (joy ? Math.abs(Math.sin(t * 13)) * 3 : 0);
    const f = this.over;
    const c = Phaser.Display.Color.HexStringToColor(FLAME_INFO[g.flame].color).color;
    f.fillStyle(c, 0.95).fillEllipse(cx, cy, 15 * k, (17 - low * 6) * k).fillTriangle(cx - 5 * k, cy - 5 * k, cx + 5 * k, cy - 5 * k, cx + shiver, cy - (15 - low * 6) * k);
    f.fillStyle(0xfffbe6, 0.9).fillEllipse(cx, cy + 2.4 * k, 9 * k, 9 * k);
    const blink = Math.sin(t * 0.9 + 1) > 0.985 || low > 0.75;
    const wide = 1 + threat * 0.8;
    f.fillStyle(0x17151d, 1);
    for (const e of [-1, 1]) {
      if (joy) f.lineStyle(1.7 * k, 0x17151d, 1).beginPath().arc(cx + e * 3.4 * k + lx * 0.4, cy + 0.6 * k, 1.9 * k, Math.PI, 0).strokePath();
      else f.fillEllipse(cx + e * 3.4 * k + lx * 0.4, cy + ly * 0.4, 2.4 * k * wide, (blink ? 0.8 : 3.6 * wide) * k);
    }
    if (joy) f.fillEllipse(cx + lx * 0.4, cy + 4.6 * k, 4 * k, 3 * k);
    else if (threat > 0.4) f.fillEllipse(cx + lx * 0.4, cy + 5 * k, 2.4 * k, 3.2 * k);
    else f.fillRect(cx - 1.4 * k + lx * 0.4, cy + 4.2 * k, 2.8 * k, 1.1 * k);
  }

  /** The streak of warm paint a thrown lantern leaves in the air. */
  private trail: { x: number; y: number; t: number }[] = [];
  private ribbon(t: number): void {
    if (this.flight) this.trail = this.flight.trail;
    this.trail = this.trail.filter((p) => t - p.t < 0.42);
    if (this.flight) this.flight.trail = this.trail;
    for (let i = 1; i < this.trail.length; i++) {
      const p = this.trail[i - 1];
      const q = this.trail[i];
      const k = 1 - (t - q.t) / 0.42;
      this.over.lineStyle(20 * k, 0xff9d3c, 0.3 * k).lineBetween(p.x, p.y, q.x, q.y);
      this.over.lineStyle(9 * k, 0xffe39a, 0.75 * k).lineBetween(p.x, p.y, q.x, q.y);
    }
  }

  private drawWorld(s: { a: Snap; b: Snap; k: number }, t: number, dt: number): void {
    const g = this.view;
    const lv = g.level;
    const l = g.lantern;
    const cur = currentObstacle(g);
    const halfW = this.scale.width / this.cam.zoom / 2 + 190;
    if (this.game.loop.frame % 12 === 0) this.cull(halfW, this.half.y + 230);
    const r = ambientRadius(g);

    for (const b of this.brambles) {
      if (!b.img.visible) continue;
      const open = dist(b.x, b.y, l.x, l.y) < r * 0.95;
      // Briars curl away from the light and creep back when it leaves.
      const full = this.sheet.get('bramble0')!.scale * b.k;
      const ease = 1 - Math.exp(-dt * 7);
      b.img.setScale(full * (open ? 0.75 : 1), lerp(b.img.scaleY, full * (open ? 0.16 : 1), ease)).setAlpha(lerp(b.img.alpha, open ? 0.3 : 1, ease));
    }
    for (const w of this.tides) w.setAlpha(tideAt(lv.region, g.t) * (0.5 + Math.sin(t * 1.4) * 0.05)).setY(Math.sin(t * 0.9) * 3);

    this.view.pickups.forEach((k, i) => {
      const im = this.items[i];
      const show = !k.taken && (!k.hidden || k.seen > 0);
      im.setVisible(show);
      if (show) im.setPosition(k.x, k.y + Math.sin(t * 2.4 + i) * 3).setDepth(k.y).setAlpha(k.kind === 'plank' && pieceLocked(g, lv.pickups[k.i].note) ? 0.45 : 1);
    });

    for (const m of this.pads) {
      const d = lv.obstacles[m.o];
      const o = g.obstacles[m.o];
      if (Math.abs(m.img.x - this.cam.x) > halfW) continue;
      if (d.kind === 'plates') {
        const on = o.solved || o.on[m.i];
        m.img.setScale(this.sheet.get('plate')!.scale * (on ? 0.93 : 1)).setTint(on ? 0xffe39a : 0xffffff);
      } else if (d.kind === 'bridge') m.img.setRotation(!o.solved && o.on[m.i] && o.planks >= d.planks ? Math.sin(t * 22) * 0.06 : 0);
      else if (d.kind === 'chimes') m.img.setRotation(!o.solved && o.on[m.i] ? Math.sin(t * 26) * 0.14 : 0);
      else if (d.kind === 'code') m.img.setTint(o.solved || o.on[m.i] ? 0xffe39a : o.fed ? 0xffffff : 0xb9b3aa).setScale(this.sheet.get('stone0')!.scale * (o.on[m.i] ? 0.94 : 1));
      else if (d.kind === 'chain') {
        const lit = o.solved || (m.i === 0 ? o.on[0] : o.fed);
        m.img.setTint(lit ? 0xffffff : 0xb9b3aa).setScale(this.sheet.get(m.i ? 'seal' : 'font')!.scale * (lit ? 1.06 + Math.sin(t * 8) * 0.03 : 1));
      } else if (d.kind === 'mirrors') {
        const lit = o.solved || (o.fed && Math.abs(angleDiff(o.ma, d.sealAngle)) < 0.17);
        m.img.setTint(lit ? 0xffffff : 0xb9b3aa).setScale(this.sheet.get('seal')!.scale * (lit ? 1.12 + Math.sin(t * 9) * 0.04 : 1));
      }
    }
    for (const [o, im] of this.heavy) {
      const st = g.obstacles[o];
      const hx = lerp(s.a.h[o][0], s.b.h[o][0], s.k);
      const hy = lerp(s.a.h[o][1], s.b.h[o][1], s.k);
      const up = !st.solved && st.grabbers >= 2 ? 8 + Math.sin(t * 8) * 1.5 : 0;
      im.setPosition(hx, hy + 18 - up).setDepth(hy);
    }
    for (const [o, decks] of this.decks) {
      const st = g.obstacles[o];
      decks.forEach((d, i) => {
        const k = st.solved ? 1 : clamp(st.progress * 5.4 - i, 0, 1);
        d.setVisible(k > 0.02).setY(lv.obstacles[o].y + (1 - k) * 40).setAlpha(k);
      });
    }

    // The line of light, hand to hand.
    const cd = lv.obstacles[cur];
    if (cd?.kind === 'chain' && g.obstacles[cur].on[0] && l.holder >= 0) {
      const ids = chainFrom(g, l.holder);
      for (let i = 1; i < ids.length; i++) {
        const q = this.actors.get(ids[i])!;
        const from = ids.slice(0, i).map((k) => this.actors.get(k)!).sort((a, b) => dist(a.x, a.y, q.x, q.y) - dist(b.x, b.y, q.x, q.y))[0];
        this.thread(from, q, t);
      }
      const end = ids.map((k) => this.actors.get(k)!).sort((a, b) => dist(a.x, a.y, cd.seals[0].x, cd.seals[0].y) - dist(b.x, b.y, cd.seals[0].x, cd.seals[0].y))[0];
      if (g.obstacles[cur].fed) this.thread(end, { x: cd.seals[0].x, y: cd.seals[0].y + 20 }, t);
    }
    for (const [i, im] of this.bowls) this.swap(im, `bowl_${g.bowls[i]}`);
    this.marks.forEach((im, i) => {
      const live = g.boss.mode === 'roam' && (Math.round(g.boss.ma[0]) === i || Math.round(g.boss.ma[1]) === i);
      im.setTint(live ? 0xffd46b : 0x9a94a0).setScale(this.sheet.get('plate')!.scale * (live ? 1.12 + Math.sin(t * 8) * 0.05 : 0.95));
    });
    if (lv.region === 'carnival') {
      // Chevrons run along the boards the way they are moving.
      const c0 = Math.max(0, Math.floor((this.cam.x - halfW) / TILE));
      const c1 = Math.min(lv.w - 1, Math.ceil((this.cam.x + halfW) / TILE));
      for (let r0 = 0; r0 < lv.h; r0++) {
        const v = beltAt(g.t, r0);
        if (!v) continue;
        for (let c = c0; c <= c1; c++) {
          if (lv.tiles[r0 * lv.w + c] !== T.BELT) continue;
          const px = c * TILE + ((((t * 62 * v) % TILE) + TILE) % TILE);
          const py = (r0 + 0.5) * TILE;
          this.gfx.lineStyle(3, 0x6a2d22, 0.55).beginPath().moveTo(px - 5 * v, py - 7).lineTo(px + 4 * v, py).lineTo(px - 5 * v, py + 7).strokePath();
        }
      }
    }
    // Light that has been turned: rays from mirrors.
    this.rays = [];
    for (const m of this.mirrors) {
      let angle: number;
      let fed: boolean;
      let p: Pt;
      let two = false;
      if (m.o >= 0) {
        const o = g.obstacles[m.o];
        p = lv.obstacles[m.o].stations[0];
        angle = o.ma;
        fed = o.fed && !o.solved;
        two = true;
        if (m.o === cur && !o.solved) this.ghostRay(p, angle, 200, two);
      } else {
        const i = -1 - m.o;
        p = lv.bossStations[i];
        angle = g.boss.ma[i];
        fed = g.boss.fed[i];
        if (g.boss.mode !== 'sleep' && g.boss.mode !== 'gone' && g.boss.on[i]) this.ghostRay(p, angle, 330, false);
      }
      m.img.setScale(this.sheet.get('mirror')!.scale * (0.72 + 0.28 * Math.abs(Math.sin(angle))), this.sheet.get('mirror')!.scale);
      if (fed) {
        this.rays.push({ x: p.x, y: p.y - 30, a: angle, len: two ? 210 : 420 });
        if (two) this.rays.push({ x: p.x, y: p.y - 30, a: angle + Math.PI / 2, len: 210 });
      }
    }
    for (const q of this.rays) this.cone(q.x, q.y, q.a, q.len, 0.09, 0.26);
    if (l.beam) this.cone(this.lanternAt.x, this.lanternAt.y - 22, l.aim, beamLength(g), BEAM_HALF_ANGLE * 0.8, 0.085);

    for (const p of g.players) {
      const a = this.actors.get(p.id)!;
      if (p.thread >= 0) {
        const q = this.actors.get(p.thread);
        if (q) this.thread(a, q, t);
      }
      if (p.shield > 0) {
        const n = 0.5 + 0.5 * Math.sin(t * 6);
        this.over.lineStyle(3.5, 0x9cc4ff, 0.55 + n * 0.3).strokeEllipse(a.x, a.y - 22, 62 + n * 4, 78 + n * 4);
        this.over.lineStyle(1.5, 0xffffff, 0.7).strokeEllipse(a.x, a.y - 22, 56 + n * 4, 72 + n * 4);
      }
    }
    const bc = lv.beacon;
    const lit = g.phase === 'won' || g.escape >= 0 ? 1.25 : g.beacon * 0.7;
    this.blaze.setVisible(lit > 0.02);
    if (lit > 0.02) {
      this.swap(this.blaze, `blaze${Math.floor(t * 9) % FRAMES}`);
      const f = this.sheet.get('blaze0')!.scale;
      const k = lerp(this.blaze.scaleX / f, lit, 1 - Math.exp(-dt * 5));
      this.blaze.setScale(f * k, f * k * (1 + Math.sin(t * 13) * 0.04));
    }
    this.places.update(t, dt);
    if (g.beacon > 0) this.sparkFx.emitParticleAt(bc.x + (Math.random() - 0.5) * 40, bc.y - 130, 1);
  }
  /** Scenery far away is taken off the list altogether, so a big map costs no more than a small one. */
  private cull(w: number, h: number): void {
    const near = (o: Phaser.GameObjects.Image) => Math.abs(o.x - this.cam.x) < w && Math.abs(o.y - this.cam.y) < h;
    const show = (o: Phaser.GameObjects.Image) => {
      const on = near(o);
      if (on === o.visible) return;
      o.setVisible(on);
      if (on) o.addToDisplayList();
      else o.removeFromDisplayList();
    };
    for (const p of this.props) show(p);
    for (const b of this.brambles) show(b.img);
  }
  private rays: { x: number; y: number; a: number; len: number }[] = [];

  private ghostRay(p: Pt, a: number, len: number, two: boolean): void {
    for (const o of two ? [0, Math.PI / 2] : [0]) {
      for (let d = 40; d < len; d += 22) this.over.fillStyle(0xfff3c4, 0.75).fillCircle(p.x + Math.cos(a + o) * d, p.y - 30 * (1 - d / len) + Math.sin(a + o) * d, 2.4);
    }
  }
  private cone(x: number, y: number, a: number, len: number, half: number, alpha: number): void {
    const g = this.over;
    for (const k of [1, 0.66, 0.36]) {
      g.fillStyle(0xfff0bf, alpha);
      g.fillTriangle(x, y, x + Math.cos(a - half * k) * len, y + Math.sin(a - half * k) * len, x + Math.cos(a + half * k) * len, y + Math.sin(a + half * k) * len);
    }
  }
  private thread(a: Pt, b: Pt, t: number): void {
    const g = this.over;
    for (const [w, c, al] of [[5, 0x17151d, 0.55], [2.6, 0xffe39a, 0.95]] as const) {
      g.lineStyle(w, c, al).beginPath();
      for (let i = 0; i <= 22; i++) {
        const k = i / 22;
        const sag = Math.sin(k * Math.PI) * 20 + Math.sin(k * 16 + t * 5) * 2.4;
        const x = lerp(a.x, b.x, k);
        const y = lerp(a.y, b.y, k) - 26 + sag;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.strokePath();
    }
  }

  private drawShadows(pos: (m: 's', id: number, fb: Pt) => Pt, t: number, dt: number): void {
    const seen = new Set<number>();
    for (const s of this.view.shadows) {
      if (s.kind === 'frog') {
        this.frog(s, pos, t);
        continue;
      }
      if (s.kind === 'tallow' || (s.kind === 'mimic' && this.mask(s, pos, t))) continue;
      seen.add(s.id);
      const p = pos('s', s.id, s);
      let im = this.shades.get(s.id);
      if (!im) {
        im = this.img('s_stalker_0', p.x, p.y).setAlpha(0);
        this.shades.set(s.id, im);
      }
      const look = s.kind === 'snuffer' ? 'snuffer' : 'stalker';
      this.swap(im, `s_${look}_${Math.floor(t * 7 + s.id) % FRAMES}`);
      const f = this.sheet.get(`s_${look}_0`)!;
      const wind = s.mode === 'windup' ? 1 + Math.sin(t * 34) * 0.07 + 0.22 : 1;
      const stretch = s.mode === 'lunge' ? 1.22 : 1;
      im.setPosition(p.x, p.y - 12).setDepth(p.y + 20).setScale(f.scale * wind * stretch, (f.scale * wind) / stretch).setFlipX(Math.cos(s.a) < 0);
      im.setAlpha(lerp(im.alpha, 0.35 + 0.65 * s.hp, 1 - Math.exp(-dt * 6)));
      if (s.mode === 'windup') this.over.lineStyle(3, 0xe2502b, 0.9).strokeCircle(p.x, p.y - 12, 34 + Math.sin(t * 20) * 3);
    }
    for (const [id, im] of this.frogs)
      if (!this.view.shadows.some((s) => s.id === id)) {
        im.destroy();
        this.frogs.delete(id);
      }
    for (const [id, im] of this.shades)
      if (!seen.has(id)) {
        im.destroy();
        this.shades.delete(id);
      }
  }

  private frog(s: ShadowState, pos: (m: 's', id: number, fb: Pt) => Pt, t: number): void {
    let im = this.frogs.get(s.id);
    if (!im) this.frogs.set(s.id, (im = this.img('frog0', s.x, s.y)));
    const p = pos('s', s.id, s);
    const hop = s.mode === 'prowl' && s.tm > 0.35;
    this.swap(im, hop ? 'frog1' : 'frog0');
    im.setVisible(s.mode !== 'windup').setPosition(p.x, p.y - (hop ? 9 : 0)).setDepth(p.y).setFlipX(Math.cos(s.a) < 0).setScale(this.sheet.get('frog0')!.scale * 0.95, this.sheet.get('frog0')!.scale * (0.95 + Math.sin(t * 5) * 0.03));
  }

  /** Draws a false friend as the keeper it copies. Returns false once it has shown itself. */
  private mask(s: ShadowState, pos: (m: 's', id: number, fb: Pt) => Pt, t: number): boolean {
    const who = this.view.players.find((p) => p.id === s.skin);
    const unveiled = this.view.flame === 'blue' && dist(s.x, s.y, this.view.lantern.x, this.view.lantern.y) < ambientRadius(this.view);
    const shown = !who || unveiled || this.evil || s.mode === 'flee' || s.mode === 'stun' || this.view.players.some((p) => p.held === s.id);
    let m = this.masks.get(s.id);
    if (shown) {
      m?.img.destroy();
      m?.grey.destroy();
      this.masks.delete(s.id);
      return false;
    }
    const p = pos('s', s.id, s);
    if (!m) this.masks.set(s.id, (m = { img: this.img(`k_${who.role}_front_0`, p.x, p.y), grey: this.img(`k_${who.role}_front_0`, p.x, p.y).setTintFill(0x6a6872) }));
    if (s.mode === 'windup') {
      // The hood splits from the top.
      const f = this.sheet.get('maw0')!;
      m.img.setTexture(f.page, `maw${Math.min(3, Math.floor((1 - s.tm / 0.55) * 4.5))}`).setOrigin(f.ax, f.ay).setScale(f.scale * 0.95).setPosition(p.x + Math.sin(t * 60) * 2, p.y + 8).setFlipX(false).setDepth(p.y);
      m.grey.setVisible(false);
      return true;
    }
    m.grey.setVisible(true);
    const left = Math.cos(s.a) < 0;
    const view = Math.abs(Math.cos(s.a)) > 0.6 ? 'side' : Math.sin(s.a) < 0 ? 'back' : 'front';
    const key = `k_${who.role}_${view}_${Math.floor(t * 5.2) % FRAMES}`;
    const f = this.sheet.get(key)!;
    for (const i of [m.img, m.grey]) {
      this.swap(i, key);
      // It walks a little too smoothly, and the light never brings its colour back.
      i.setPosition(p.x, p.y + 8).setScale(f.scale * 0.8).setFlipX(view === 'side' && left).setDepth(p.y);
    }
    m.grey.setAlpha(0.82).setDepth(p.y + 0.1);
    return true;
  }

  /** Puddles, Tallow, and everything the dark does to the nerves. */
  private dread(pos: (m: 's', id: number, fb: Pt) => Pt, t: number, dt: number): void {
    const g = this.view;
    const me = this.me();
    const a = this.actors.get(me.id)!;
    const gentle = getSettings().scares === 'gentle' || this.calm;
    g.traps.forEach((q, i) => {
      const lit = isLit(g, q.x, q.y);
      this.puddles[i]?.setVisible(q.cool <= 0).setAlpha(lit || q.seen ? 1 : 0.5).setScale(this.sheet.get('puddle')!.scale * (1 + Math.sin(t * 2 + i) * 0.03));
      if (q.seen && q.cool <= 0) this.over.lineStyle(2.5, 0xffc4d8, 0.9).strokeEllipse(q.x, q.y, 74 + Math.sin(t * 5) * 4, 42);
    });
    for (const [id, m] of this.masks)
      if (!g.shadows.some((s) => s.id === id)) {
        m.img.destroy();
        m.grey.destroy();
        this.masks.delete(id);
      }
    // Tall things turn to glass when this keeper stands behind them.
    for (const o of this.tall) {
      const behind = a.y < o.img.y && a.y > o.img.y - o.h && Math.abs(a.x - o.img.x) < o.half + 20;
      o.img.setAlpha(lerp(o.img.alpha, behind ? 0.4 : 1, 1 - Math.exp(-dt * 9)));
    }
    // The same goes for trees, shelves and crystal in front of anyone.
    if (this.game.loop.frame % 3 === 0)
      for (const o of this.cover) {
        if (!o.visible) continue;
        const h = o.displayHeight * o.originY;
        const w = o.displayWidth * 0.36;
        let hides = false;
        for (const q of this.actors.values()) if (q.y < o.y && q.y > o.y - h + 18 && Math.abs(q.x - o.x) < w) hides = true;
        o.setAlpha(lerp(o.alpha, hides ? 0.34 : 1, 0.3));
      }
    const s = hunter(g);
    const hiddenFromMe = !!s && unseenBy(s, this.you);
    const run = chasing(g);
    const near = s && !hiddenFromMe ? clamp(1 - dist(s.x, s.y, a.x, a.y) / 760, 0, 1) : 0;
    const eerie = s && !hiddenFromMe && s.mode !== 'follow' ? (this.evil ? 0.3 : 0.55 + near * 0.45) : g.shadows.some((q) => q.kind === 'frog' && q.mode === 'windup') ? 0.7 : 0;
    this.hush = lerp(this.hush, eerie, 1 - Math.exp(-dt * (eerie ? 1.4 : 0.8)));
    this.b.sound.hunt(eerie > 0 && !run);
    if (hiddenFromMe && s && t - this.breathAt > 2.6) {
      // The only warning: somebody breathing.
      this.breathAt = t;
      this.b.sound.play('breath', clamp(1.3 - dist(s.x, s.y, a.x, a.y) / 380, 0.15, 1));
    }
    const ghost = this.evil && !s && !!g.hunter;
    this.tallow.setVisible((!!s && !hiddenFromMe) || ghost);
    if (ghost) {
      this.swap(this.tallow, `tallow${Math.floor(t * 5) % FRAMES}`);
      this.tallow.setPosition(a.x, a.y + 10).setDepth(a.y).setAlpha(0.72).setScale(this.sheet.get('tallow0')!.scale * 1.05);
    } else if (s && !hiddenFromMe) {
      const p = s.plan === 'human' && this.evil ? { x: a.x, y: a.y } : pos('s', s.id, s);
      const still = s.mode === 'watched' || s.mode === 'stun' || s.mode === 'windup';
      const reach = g.players.some((q) => awake(q) && dist(q.x, q.y, s.x, s.y) < 190) || s.mode === 'chase' || s.mode === 'follow' || s.mode === 'drag';
      if (!still || !this.tallow.visible || s.mode === 'windup') this.swap(this.tallow, `tallow${reach ? 'r' : ''}${still ? 0 : Math.floor(t * (s.mode === 'chase' ? 12 : 6)) % FRAMES}`);
      const f = this.sheet.get('tallow0')!;
      // While he waits in the dark there is nothing to see but two eyes that do not blink.
      const eyesOnly = s.mode === 'windup' && s.plan === 'watch';
      const tremble = s.mode === 'watched' && !this.calm ? Math.sin(t * 47) * (0.6 + (1 - s.hp) * 3) : 0;
      this.tallow.setPosition(p.x + tremble, p.y + 10).setDepth(p.y).setFlipX(Math.cos(s.a) < 0).setScale(f.scale * 1.05).setAlpha(lerp(this.tallow.alpha, eyesOnly ? 0 : s.mode === 'follow' ? 0.92 : 1, 1 - Math.exp(-dt * (s.mode === 'chase' ? 6 : 2.4))));
      if (s.mode === 'chase' && !this.calm) this.cam.shake = Math.max(this.cam.shake, near * 3);
      this.gfx.fillStyle(0x0a0910, 0.5 * this.tallow.alpha).fillEllipse(p.x, p.y + 6, 74, 24);
      const gap = run ? 0.36 : lerp(1.15, 0.42, near);
      if (t - this.heartAt > gap) {
        this.heartAt = t;
        this.b.sound.play('heart', 0.35 + near * 0.65);
      }
      if (t - this.whisperAt > 5.5 && s.mode === 'prowl') {
        this.whisperAt = t;
        this.b.sound.play('whisper', gentle ? 0.4 : 0.9);
      }
    } else this.tallow.setAlpha(0);
    this.blackout = Math.max(0, this.blackout - dt);
    this.burst = Math.max(0, this.burst - dt * 1.7);
  }

  private drawBoss(s: { a: Snap; b: Snap; k: number }, t: number): void {
    const b = this.view.boss;
    const show = b.mode !== 'sleep' && b.mode !== 'gone';
    this.boss.setVisible(show);
    if (!show) return;
    const kind = this.view.level.boss;
    const x = lerp(s.a.b[0], s.b.b[0], s.k);
    const y = lerp(s.a.b[1], s.b.b[1], s.k);
    const f = this.sheet.get('boss0')!;
    const pace = b.mode === 'charge' ? 16 : b.mode === 'dazed' ? 3 : 7;
    this.swap(this.boss, `boss${Math.floor(t * pace) % 6}`);
    const left = kind === 'moth' || kind === 'master' ? false : Math.cos(b.a) < 0;
    const under = b.mode === 'under';
    const upright = kind === 'moth' || kind === 'master' || kind === 'tallow';
    this.boss
      .setPosition(x + (b.mode === 'windup' ? Math.sin(t * 50) * 3 : 0), y - (kind === 'moth' ? 40 + Math.sin(t * 2) * 8 : kind === 'master' ? 26 + Math.sin(t * 3) * 6 : upright ? 0 : 14))
      .setDepth(under ? -440 : y + 30).setFlipX(left).setScale(f.scale * (kind === 'moth' ? 1.05 : 1.15)).setAlpha(under ? 0.5 : 1)
      .setRotation(b.mode === 'dazed' ? Math.sin(t * 5) * 0.08 : 0);
    if (b.mode === 'windup') {
      const n = 0.4 + 0.4 * Math.sin(t * 18);
      this.gfx.fillStyle(0xe2502b, n);
      const px = Math.cos(b.a + Math.PI / 2) * 34;
      const py = Math.sin(b.a + Math.PI / 2) * 34;
      this.gfx.fillPoints([{ x: x + px, y: y + py }, { x: x - px, y: y - py }, { x: x - px * 0.5 + Math.cos(b.a) * 480, y: y - py * 0.5 + Math.sin(b.a) * 480 }, { x: x + px * 0.5 + Math.cos(b.a) * 480, y: y + py * 0.5 + Math.sin(b.a) * 480 }] as Phaser.Types.Math.Vector2Like[] as Phaser.Math.Vector2[], true);
    }
    if (b.mode === 'charge' && !this.calm) this.inkFx.emitParticleAt(x, y + 20, 2);
    if (under) this.gfx.lineStyle(2.4, 0xe9fbf6, 0.7).strokeEllipse(x, y + 8, 170 + Math.sin(t * 4) * 14, 52);
    if (kind === 'eel' && under && b.on.some(Boolean) && t - this.bellAt > 0.8) {
      this.bellAt = t;
      this.b.sound.play('bell', 0.7);
    }
    if (b.mode === 'dazed' && Math.random() < 0.3) this.paintFx.emitParticleAt(x + (Math.random() - 0.5) * 70, y - 20, 1);
  }

  /** Camera, paint and light for this frame. */
  private look(dt: number, t: number): void {
    const g = this.view;
    const me = this.me();
    const a = this.actors.get(me.id)!;
    let tx = a.x;
    let ty = a.y - 20;
    if (this.b.controls.device === 'keys' && this.b.controls.mouse.moved && !this.b.controls.blocked) {
      tx += clamp((this.b.controls.mouse.x / window.innerWidth - 0.5) * 2, -1, 1) * 70;
      ty += clamp((this.b.controls.mouse.y / window.innerHeight - 0.5) * 2, -1, 1) * 50;
    }
    if (g.boss.mode !== 'sleep' && g.boss.mode !== 'gone') {
      tx = lerp(tx, g.boss.x, this.evil ? 0 : 0.22);
      ty = lerp(ty, g.boss.y, this.evil ? 0 : 0.22);
    }
    const end = g.level.escape?.exit;
    if (g.phase === 'won') {
      tx = end ? end.x - 60 : g.level.beacon.x;
      ty = end ? end.y - 30 : g.level.beacon.y - 80;
    } else if (g.escape >= 0) {
      // Look where they are running, and feel the ground go.
      tx += 130;
      this.cam.shake = Math.max(this.cam.shake, 2.6);
    }
    const ease = 1 - Math.exp(-dt * (g.phase === 'won' ? 1.6 : 6));
    this.cam.x += (tx - this.cam.x) * ease;
    this.cam.y += (ty - this.cam.y) * ease;
    const vw = this.half.x * 2;
    const vh = this.half.y * 2;
    const W = g.level.w * TILE;
    const H = g.level.h * TILE;
    this.cam.x = vw < W ? clamp(this.cam.x, vw / 2, W - vw / 2) : W / 2;
    this.cam.y = vh < H ? clamp(this.cam.y, vh / 2, H - vh / 2) : H / 2;
    this.cam.shake *= Math.exp(-dt * 6);
    const amp = getSettings().shake && !this.calm ? this.cam.shake : 0;
    const cx = this.cam.x + Math.sin(t * 61) * amp;
    const cy = this.cam.y + Math.cos(t * 53) * amp;
    this.cameras.main.centerOn(cx, cy);
    this.air.setPosition(cx, cy);
    const gust = gustAt(g.level.region, g.level.seed, g.t);
    if (gust.s > 0.1) this.streaks(gust, cx, cy, vw, vh, t);

    const u = this.ink.ink;
    u.view = [vw, vh];
    u.origin = [cx - vw / 2, cy - vh / 2];
    u.dt = dt;
    u.time = t;
    const l = g.lantern;
    const want = ambientRadius(g);
    this.radius += (want - this.radius) * (1 - Math.exp(-dt * 5));
    const low = clamp(1 - l.fuel / 24, 0, 1);
    this.flash *= Math.exp(-dt * 5);
    const flick = this.calm ? 1 : 1 + Math.sin(t * 11) * 0.012 + Math.sin(t * 4.3) * 0.014 - low * Math.max(0, Math.sin(t * 7) * Math.sin(t * 13)) * 0.2 - this.flash * 0.3;
    const out = this.blackout > 0.12 ? 0.04 : this.blackout > 0 ? 0.55 : 1;
    const L = this.lanternAt;
    const lights: [number, number, number, number][] = [[L.x, L.y - 12, this.radius * flick * out, 1]];
    if (Math.abs(g.level.start.x - this.cam.x) < vw) lights.push([g.level.start.x, g.level.start.y - 20, LAMP_RADIUS, 1]);
    g.obstacles.forEach((o, i) => {
      const f = g.level.obstacles[i].far;
      if (o.solved && Math.abs(f.x - this.cam.x) < vw) lights.push([f.x, f.y - 20, LAMP_RADIUS * (this.calm ? 1 : 1 + Math.sin(t * 5 + i) * 0.03), 1]);
    });
    for (const p of g.players) {
      const q = this.actors.get(p.id)!;
      if (p.wisp) lights.push([q.x, q.y - 16, 34, 0.7]);
      else if (p.shield > 0) lights.push([q.x, q.y - 16, 58, 0.9]);
      if (p.thread >= 0 && (p.lit || g.players.find((o) => o.id === p.thread)?.lit)) {
        const o = this.actors.get(p.thread);
        if (o) for (const k of [0, 0.5, 1]) lights.push([lerp(q.x, o.x, k), lerp(q.y, o.y, k) - 14, 66, 0.95]);
      }
    }
    for (const q of this.rays) for (const k of [0.35, 0.7, 1]) lights.push([q.x + Math.cos(q.a) * q.len * k, q.y + Math.sin(q.a) * q.len * k, 46, 1]);
    if (g.boss.mode === 'dazed') lights.push([g.boss.x, g.boss.y, 90, 0.85]);
    if (g.beacon > 0 || g.escape >= 0) lights.push([g.level.beacon.x, g.level.beacon.y - 120, g.escape >= 0 ? 280 : 60 + g.beacon * 220, 1]);
    if (end && g.escape >= 0) lights.push([end.x, end.y, 190, 1]);
    lights.push(...this.places.lights(t));
    u.lights.fill(0);
    for (const q of g.level.rooms) {
      if (q.kind !== 'bowl' || Math.abs(q.x - this.cam.x) > vw) continue;
      lights.splice(1, 0, [q.x, q.y - 20, 62 + Math.sin(t * 6) * 3, 0.95]);
    }
    if (g.phase !== 'lost') lights.slice(0, MAX_LIGHTS).forEach((v, i) => u.lights.set(v, i * 4));
    u.beam = l.beam && g.phase === 'play' ? [L.x, L.y - 12, l.aim, beamLength(g)] : [0, 0, 0, 0];
    u.beamHalf = BEAM_HALF_ANGLE;
    u.lamp = [L.x, L.y - 20, this.radius * 1.05, g.phase === 'lost' || this.blackout > 0.1 ? 0 : 0.9 - low * 0.3];
    const tint = { gold: [1.25, 1, 0.66], blue: [0.72, 0.98, 1.4], red: [1.45, 0.72, 0.5], green: [0.86, 1.28, 0.7] }[g.flame] as [number, number, number];
    u.tint = u.tint.map((v, i) => v + (tint[i] - v) * Math.min(1, dt * 3)) as [number, number, number];
    const fade = Math.max(me.wisp ? 0.82 : me.fade, this.hush * 0.34);
    this.fade += ((g.phase === 'won' ? 0 : fade) - this.fade) * (1 - Math.exp(-dt * 4));
    u.fade = this.fade < 0.02 ? 0 : this.fade;
    this.bloom = g.phase === 'won' ? Math.min(1, this.bloom + dt * 0.32) : 0;
    u.bloom = Math.max(this.bloom, this.burst > 0 ? this.burst * 0.85 : 0);
    u.drain = g.phase === 'lost' ? 0.6 : 0.2;
    u.lift = getSettings().contrast ? 0.24 : this.evil ? 0.2 : 0.1 - this.hush * 0.09;
    if (this.blackout > 0.1) u.lift = -0.16;
    else if (g.surprise === 'blackout') u.lift -= 0.1;

    this.b.sound.muffle(g.phase === 'won' ? 0 : clamp(((me.wisp ? 0.82 : me.fade) - 0.12) * 1.1, 0, 0.92));
    const near = g.shadows.some((s) => dist(s.x, s.y, a.x, a.y) < 330) ? 0.35 : 0;
    const boss = g.boss.mode !== 'sleep' && g.boss.mode !== 'gone' ? 1 : 0;
    this.b.sound.tension += (Math.max(near, boss, low * 0.7) - this.b.sound.tension) * dt;
    this.listen(g, a, !!boss, near > 0 || low > 0.75);
  }

  /** Chooses the music and the weather from what is going on around this keeper. */
  private listen(g: GameView, a: { x: number; y: number }, boss: boolean, danger: boolean): void {
    const snd = this.b.sound;
    const o = g.level.obstacles[currentObstacle(g)];
    const guard = o?.kind === 'guard' && g.obstacles[currentObstacle(g)].fed;
    const fire = g.level.camps.reduce((m, c) => Math.max(m, c.from <= g.camped ? 1 - dist(c.x, c.y, a.x, a.y) / (CAMP_RADIUS * 2.2) : 0), 0);
    let at = -1;
    g.level.sites.forEach((d, i) => {
      const c = a.x / TILE - d.c0;
      const r = (a.y / TILE - d.row0) * d.dir;
      if (!g.sites[i].done && c >= 0 && c < SITE_W && r >= -1 && r < SITE_D) at = i;
    });
    const kind = g.level.sites[at]?.kind;
    const want: Scene = g.phase === 'won' ? 'won' : g.phase === 'lost' ? 'lost' : g.escape >= 0 ? 'escape' : boss || guard ? 'boss' : chasing(g) || g.lantern.mode === 'taken' ? 'chase' : g.plan || fire > 0.35 ? 'camp' : danger || g.surprise !== 'none' ? 'tense' : at >= 0 ? 'place' : 'explore';
    // Danger is heard at once; calm has to last a moment before the music believes it.
    const t = this.time.now / 1000;
    const loud = want === 'chase' || want === 'boss' || want === 'escape' || want === 'won' || want === 'lost';
    if (want !== this.want) {
      this.want = want;
      this.wantAt = t;
    }
    if (loud || t - this.wantAt > 1.6) snd.scene(want);
    if (t < this.airAt) return;
    this.airAt = t + 0.25;
    const torch = g.level.torches.reduce((m, q, i) => (g.torches[i] > 0 ? Math.max(m, 0.7 - dist(q.x, q.y, a.x, a.y) / 420) : m), 0);
    snd.weather({
      fire: clamp(Math.max(fire * 1.2, torch), 0, 1),
      rain: g.surprise === 'storm' ? 1 : 0,
      wind: g.surprise === 'storm' ? 0.5 : kind === 'wind' ? 1 : 0,
      water: kind === 'climb' || kind === 'raft' || kind === 'locks' || kind === 'mill' ? 0.9 : 0,
      rumble: g.escape >= 0 && g.phase === 'play' ? 1 : g.lantern.mode === 'taken' ? 0.4 : 0,
    });
  }
  private streaks(g: { s: number; a: number }, cx: number, cy: number, vw: number, vh: number, t: number): void {
    const rn = seeded(5);
    for (let i = 0; i < 26; i++) {
      const along = ((rn() + t * (0.9 + rn() * 0.7)) % 1) * 2 - 1;
      const across = rn() * 2 - 1;
      const R = Math.max(vw, vh) * 0.62;
      const x = cx + Math.cos(g.a) * along * R - Math.sin(g.a) * across * R;
      const y = cy + Math.sin(g.a) * along * R + Math.cos(g.a) * across * R;
      const len = 40 + rn() * 70;
      this.over.lineStyle(1.5 + rn() * 1.6, 0xffffff, g.s * (0.25 + rn() * 0.4)).lineBetween(x, y, x - Math.cos(g.a) * len, y - Math.sin(g.a) * len);
    }
  }

  private finish(t: number, dt: number): void {
    const g = this.view;
    if (g.phase === 'play') return;
    if (!this.endAt) this.endAt = t;
    if (g.phase === 'won' && Math.random() < dt * 24) {
      const b = g.level.escape?.exit ?? g.level.beacon;
      this.paintFx.emitParticleAt(b.x + (Math.random() - 0.5) * 300, b.y - 120 + (Math.random() - 0.5) * 160, 3);
      this.sparkFx.emitParticleAt(b.x, b.y - 140, 3);
    }
    if (t - this.endAt > (g.phase === 'won' ? 4.6 : 2.8)) {
      this.endAt = Infinity;
      this.b.ended();
    }
  }

  /* ---------- things that happen ---------- */

  private happen(e: GameEvent): void {
    this.b.event?.(e);
    const g = this.view;
    if ('p' in e && e.p === this.you) {
      if (AT_ONCE.has(e.k)) this.meter.done();
      if (e.k === 'wrong') this.meter.shake();
    }
    const snd = this.b.sound;
    const name = (id: number) => (id === this.you ? 'You' : id === g.hunter?.id ? 'Tallow' : (g.players.find((p) => p.id === id)?.name ?? 'A friend'));
    const near = 'x' in e ? clamp(1.15 - dist(e.x, e.y, this.cam.x, this.cam.y) / 900, 0, 1) : 1;
    const pan = 'x' in e ? clamp((e.x - this.cam.x) / 600, -0.8, 0.8) : 0;
    const say = (s: string) => this.b.caption(s);
    const squash = (id: number, v: number) => {
      const a = this.actors.get(id);
      if (a) a.squash = v;
    };
    switch (e.k) {
      case 'throw': snd.play('throw', near, pan); squash(e.p, -0.9); this.sparkFx.explode(10, e.x, e.y - 20); break;
      case 'catch': this.cheerAt = this.time.now / 1000; snd.play('catch', near, pan); squash(e.p, 1); this.sparkFx.explode(16, e.x, e.y - 24); this.ring(e.x, e.y - 8, 70, 0xffd46b); this.cam.shake += 2; if (e.p === this.you) say('You caught the lantern'); break;
      case 'chase': snd.play('chase'); this.cam.shake += 14; say('He is not stopping. Run!'); break;
      case 'escaped': snd.play('escaped'); this.cam.shake += 18; say('The gate slams in his face'); break;
      case 'blink': if (!this.evil || g.shadows.every((q) => q.plan !== 'human')) { this.blackout = 1; snd.play('blackout'); say('The flame dips'); } else snd.play('blackout', near); break;
      case 'spotted': snd.play('sent', 0.8); this.inkFx.explode(34, e.x, e.y - 60); this.cam.shake += 6; say('Caught looking! Tallow slips away, and drops a little light'); break;
      case 'slip': snd.play('slip'); this.sparkFx.explode(20, e.x, e.y - 30); say('Slippery! Tallow loses his grip'); break;
      case 'frog': snd.play('croak', 1); this.paintFx.explode(8, e.x, e.y); say('It is a frog'); break;
      case 'strike': snd.play('strike', near, pan); this.paintFx.explode(22, e.x, e.y - 20); this.sparkFx.explode(12, e.x, e.y - 20); this.cam.shake += 4; break;
      case 'flash':
        if (e.x < 0) {
          // Lightning, then the sound of it.
          this.burst = this.calm ? 0.4 : 1;
          snd.play('thunder', 1);
          this.cam.shake += 5;
          break;
        }
        snd.play('flash', 1); this.burst = this.calm ? 0.5 : 1; this.ring(e.x, e.y, 340, 0xfff3c4); this.sparkFx.explode(44, e.x, e.y - 20); this.cam.shake += 7; break;
      case 'dragged':
        snd.play('dragged', e.p === this.you ? 1 : 0.75);
        this.cam.shake += e.p === this.you ? 14 : 6;
        this.inkFx.explode(40, e.x, e.y - 20);
        if (e.p === this.you) {
          this.frightFace = 'face';
          this.frightAt = this.time.now;
        }
        say(e.p === this.you ? 'Tallow has you! Your friends can still pull you back' : this.evil ? `You have ${name(e.p)}. Pull them into the dark` : `Tallow is dragging ${name(e.p)} away. After them!`);
        break;
      case 'letgo': snd.play('slip'); say(e.p === this.you ? 'He looks at your light for a moment, and lets go' : `He lets ${name(e.p)} go`); break;
      case 'unmask': snd.play('unmask', near, pan); if (e.p === this.you) this.cam.shake += 5; break;
      case 'haunt': snd.play('haunt', near, pan); this.ring(e.x, e.y, 60, 0x9cc4ff); say(`${name(e.p)} ${e.p === this.you ? 'get' : 'gets'} in its way`); break;
      case 'press':
        snd.play(this.kindNow() === 'chimes' ? 'bell' : 'press', near, pan);
        if (this.kindNow() === 'map') {
          this.dust(e.x, e.y, 6);
          this.paintFx.explode(14, e.x, e.y - 10);
          say('The right spot. Dig on');
        }
        break;
      case 'wrong':
        snd.play('wrong', near, pan);
        this.cam.shake += 3;
        if (this.kindNow() === 'map') {
          this.dust(e.x, e.y, 10);
          say('Nothing here but something with teeth');
        } else say(isArea(this.kindNow() as 'map') ? `Wrong door. ${name(e.p)} ${e.p === this.you ? 'are' : 'is'} back at the start` : 'Wrong stone. Start again');
        break;
      case 'plan': snd.play('paper'); break;
      case 'storm': snd.play('thunder'); say('A storm breaks. The rain wants the flame'); break;
      case 'blackout': this.blackout = 1; snd.play('blackout'); say('Every torch goes out at once'); break;
      case 'calm': snd.play('memory', 0.6); say('It passes'); break;
      case 'stolen': snd.play('stolen'); this.cam.shake += 16; this.inkFx.explode(50, e.x, e.y - 30); say('Tallow has taken the lantern!'); break;
      case 'wonback': snd.play('wonback'); this.cheerAt = this.time.now / 1000; this.cam.shake += 8; this.paintFx.explode(44, e.x, e.y - 40); this.sparkFx.explode(30, e.x, e.y - 40); say('The lantern is yours again'); break;
      case 'escape': snd.play('quake'); this.cam.shake += 20; say('The beacon is lit, and the ground is letting go. Run!'); break;
      case 'again': snd.play('wisp'); snd.play('revive'); say(e.n > 0 ? `The fire calls you back. It can do that ${e.n === 1 ? 'one more time' : `${e.n} more times`}` : 'The fire calls you back, one last time'); break;
      case 'candle': snd.play('candle', near, pan); this.sparkFx.explode(5, e.x, e.y - 34); break;
      case 'candleout': snd.play('candleout', near, pan); if (e.p === this.you) say('Your candle is out. Get back to a light'); break;
      case 'torch': snd.play('torch', near, pan); this.sparkFx.explode(18, e.x, e.y - 46); this.ring(e.x, e.y - 10, 135, 0xffc95e); break;
      case 'piece': {
        snd.play('piece', 1);
        const d = g.level.sites[e.n ?? 0];
        const n = siteName(g.level.region, d.kind);
        this.paintFx.explode(34, e.x, e.y - 14);
        this.ring(e.x, e.y - 10, 150, 0xffd46b);
        this.cam.shake += 5;
        squash(e.p, 1);
        say(`${name(e.p)} ${e.p === this.you ? 'have' : 'has'} the ${n.piece}. Something heard that`);
        break;
      }
      case 'tumble': snd.play('tumble', near, pan); squash(e.p, 1); this.dust(e.x, e.y, 8); if (e.p === this.you) this.cam.shake += 6; break;
      case 'splash': snd.play('splash', near, pan); this.splash(e.x, e.y); break;
      case 'lever': snd.play(e.n === 2 ? 'stone' : 'lever', near, pan); if (e.n === 1) say('Somewhere a store of fuel opens'); break;
      case 'door': snd.play(e.n ? 'door' : 'doorshut', near * 0.9, pan); break;
      case 'wheel': snd.play(e.n ? 'wheelstop' : 'wheelgo', near, pan); break;
      case 'yank': snd.play('yank', near, pan); if (e.n !== undefined) squash(e.n, 1); this.sparkFx.explode(12, e.x, e.y - 20); break;
      case 'sign': snd.play('sign', near, pan); this.ring(e.x, e.y, 300, 0xffc4d8); break;
      case 'grip': snd.play('grip', near, pan); this.cam.shake += 5; this.splash(e.x, e.y); say('Hands on the raft!'); break;
      case 'row': snd.play('row', near * 0.8, pan); break;
      case 'gutter': snd.play('gutter', near, pan); if (e.p === this.you) say('The wind is eating the flame. Somebody stand in front of it'); break;
      case 'brazier': snd.play('torch', 1, pan); this.sparkFx.explode(40, e.x, e.y - 40); this.burst = 0.3; say('The brazier burns. The frost lets go'); break;
      case 'combo':
        snd.play('combo', 1, pan);
        this.cam.shake += 6;
        this.burst = Math.max(this.burst, this.calm ? 0.2 : 0.45);
        this.ring(e.x, e.y - 10, 220, 0xffd46b);
        this.paintFx.explode(30, e.x, e.y - 20);
        say(['A wall of fire!', 'A dome of light!', 'Dust on the thread. Everybody is quick'][e.n] ?? '');
        break;
      case 'guardwake': snd.play('guardwake'); this.cam.shake += 16; this.inkFx.explode(60, e.x, e.y); say('The Gatekeeper wakes'); break;
      case 'guardhit': snd.play('guardhit', 1, pan); this.cam.shake += 12; this.paintFx.explode(50, e.x, e.y - 50); say(e.n === 3 ? 'The last pin! It sinks back into the ground' : `A pin comes loose. ${3 - (e.n ?? 1)} to go`); break;
      case 'guardroar': snd.play('guardroar', near, pan); this.cam.shake += 8; break;
      case 'chime': snd.play('chime', 1); this.ring(e.x, e.y, 120, 0xffd46b); this.paintFx.explode(12, e.x, e.y - 20); break;
      case 'flame': snd.play('flame', 1); this.paintFx.explode(20, e.x, e.y - 24); this.burst = 0.4; say(`${FLAME_INFO[g.flame].name}. ${FLAME_INFO[g.flame].text}`); break;
      case 'campfire': snd.play('camp', 1); break;
      case 'boon': snd.play('boon', 1); for (const a of this.actors.values()) this.sparkFx.explode(8, a.x, a.y - 30); break;
      case 'perfect': this.cheerAt = this.time.now / 1000; snd.play('perfect', 1); this.ring(e.x, e.y - 8, 130, 0xfff3c4); this.paintFx.explode(26, e.x, e.y - 24); say(e.p === this.you ? 'Perfect catch! The flame steadies' : `Perfect catch by ${name(e.p)}`); break;
      case 'hush': snd.play('hush'); say('The music stops'); break;
      case 'hushend': say('He is gone. For now'); break;
      case 'sent': snd.play('sent'); this.paintFx.explode(40, e.x, e.y - 60); this.cam.shake += 8; say('The light sends Tallow away, and the lantern drinks what he dropped'); break;
      case 'taken':
        snd.play('taken', e.p === this.you ? 1 : 0.6);
        this.cam.shake += 16;
        this.inkFx.explode(50, e.x, e.y - 30);
        say(e.p === this.you ? 'The dark has you. Lead them back to where you fell' : `Tallow took ${name(e.p)}`);
        break;
      case 'grabbed':
        snd.play('grabbed', near, pan);
        this.cam.shake += e.p === this.you ? 9 : 3;
        this.inkFx.explode(22, e.x, e.y - 10);
        if (e.p === this.you && e.n) {
          this.frightFace = 'mawface';
          this.frightAt = this.time.now;
        }
        say(e.p === this.you ? (e.n ? 'That was not your friend' : 'Hands! Kick free or call for help') : e.n ? `Something is holding ${name(e.p)}` : `${name(e.p)} is caught in the dark`);
        break;
      case 'freed': snd.play('freed', near, pan); squash(e.p, 1); this.paintFx.explode(16, e.x, e.y - 20); if (e.n) say(`${name(e.p)} ${e.p === this.you ? 'are' : 'is'} free`); break;
      case 'pickup': snd.play('pickup', near, pan); squash(e.p, 0.6); break;
      case 'drop': snd.play('drop', near, pan); if (e.p !== this.you) say(`${name(e.p)} set the lantern down`); break;
      case 'drift': snd.play('drift', near, pan); say('Nobody caught it. The lantern drifts back, dimmer'); this.sparkFx.explode(12, e.x, e.y); break;
      case 'feed': snd.play('feed', near, pan); this.sparkFx.explode(26, e.x, e.y - 24); this.paintFx.explode(8, e.x, e.y - 20); break;
      case 'refuse': if (e.p === this.you) { snd.play('nope'); this.meter.shake(); say(this.whyNot()); } break;
      case 'sweet':
        this.paintFx.explode(12, e.x, e.y - 20);
        this.ring(e.x, e.y - 20, 70, 0xfff3c4);
        if (e.p === this.you) {
          this.meter.sweet();
          snd.play('sweet');
        } else snd.play('sweet', near * 0.6, pan);
        say(`${e.p === this.you ? 'Perfect release' : `Perfect release by ${name(e.p)}`}! ${CLEAN[e.what]}`);
        break;
      case 'need':
        snd.play('ask', 1, pan);
        squash(e.p, 0.8);
        if (e.p !== this.you) say(`${name(e.p)} ${NEED_TEXT[e.need].told}`);
        break;
      case 'flask': snd.play('flask', near, pan); squash(e.p, 0.35); break;
      case 'plank': snd.play('plank', near, pan); squash(e.p, 0.4); if (e.n) this.paintFx.explode(10, e.x, e.y); break;
      case 'memory': snd.play('memory', 1); this.paintFx.explode(26, e.x, e.y - 10); say(`${name(e.p)} found a memory`); break;
      case 'grab': snd.play('grab', near, pan); squash(e.p, 0.8); break;
      case 'wisp': snd.play('wisp', 1); this.inkFx.explode(24, e.x, e.y - 20); this.cam.shake += 5; say(e.p === this.you ? 'You faded. Lead the light to where you fell' : `${name(e.p)} faded. Bring the light to them`); break;
      case 'revive': snd.play('revive', 1); this.paintFx.explode(30, e.x, e.y - 20); squash(e.p, 1); say(e.p === this.you ? 'The light brings you back' : `${name(e.p)} is back`); break;
      case 'ability': {
        const p = g.players.find((q) => q.id === e.p)!;
        snd.play(p.role, near, pan);
        squash(e.p, 0.7);
        if (p.role === 'warden') this.ring(e.x, e.y, 250, 0x9cc4ff);
        if (p.role === 'moth') this.ring(e.x, e.y, 540, 0xffc4d8);
        if (p.role === 'ember') this.sparkFx.explode(14, e.x, e.y - 30);
        break;
      }
      case 'solved': {
        snd.play('solved', 1);
        this.cam.shake += 6;
        const gate = this.gates.get(e.o);
        if (gate) this.tweens.add({ targets: gate, scaleY: 0, alpha: 0, duration: 900, ease: 'Back.In', onComplete: () => gate.setVisible(false) });
        for (let i = 0; i < 5; i++) this.time.delayedCall(i * 110, () => this.paintFx.explode(18, e.x + (Math.random() - 0.5) * 120, e.y - 30 - Math.random() * 80));
        const lamp = this.lamps.get(e.o)!;
        const sc = this.sheet.get('lamp')!.scale;
        this.time.delayedCall(500, () => lamp.setVisible(true).setScale(sc, 0) && this.tweens.add({ targets: lamp, scaleY: sc, duration: 600, ease: 'Back.Out' }));
        say('The way opens');
        break;
      }
      case 'banish': snd.play('banish', near, pan); this.inkFx.explode(26, e.x, e.y); break;
      case 'lunge': snd.play('lunge', near, pan); say('A snuffer lunges at the lantern'); break;
      case 'snuff': snd.play('snuff', near, pan); this.flash = 1; this.cam.shake += 9; this.inkFx.explode(18, e.x, e.y - 20); break;
      case 'bosswake': snd.play('bosswake'); this.cam.shake += 12; break;
      case 'bosscharge': snd.play('bosscharge', near, pan); this.cam.shake += 4; break;
      case 'bossdaze': snd.play('bossdaze'); this.cam.shake += 6; this.paintFx.explode(30, e.x, e.y); break;
      case 'bosshit': snd.play('bosshit'); this.cam.shake += 14; this.paintFx.explode(60, e.x, e.y); this.inkFx.explode(30, e.x, e.y); break;
      case 'bossdown': snd.play('bossdown'); this.cam.shake += 18; for (let i = 0; i < 6; i++) this.time.delayedCall(i * 160, () => this.paintFx.explode(40, e.x + (Math.random() - 0.5) * 120, e.y + (Math.random() - 0.5) * 80)); break;
      case 'ping': {
        this.pings = this.pings.filter((p) => p.by !== e.p);
        this.pings.push({ x: e.x, y: e.y, kind: e.kind, by: e.p, t: this.time.now });
        snd.play(e.kind === 'behind' ? 'shout' : 'ping', 1, pan);
        const said = { here: 'calls you over', danger: 'warns of danger', fuel: 'needs fuel', help: 'needs help', throw: 'wants the lantern', wait: 'asks you to wait', behind: 'shouts: behind you!' }[e.kind];
        if (e.p !== this.you) say(`${name(e.p)} ${said}`);
        break;
      }
      case 'emote':
        this.emotes = this.emotes.filter((p) => p.by !== e.p);
        this.emotes.push({ by: e.p, key: `emote_${e.e}`, t: this.time.now });
        squash(e.p, 0.8);
        snd.play('emote', 1);
        break;
      case 'won': snd.play('won'); this.cam.shake += 10; break;
      case 'lost': snd.play('lost'); break;
    }
  }
  private splash(x: number, y: number): void {
    for (let i = 0; i < 3; i++) this.time.delayedCall(i * 90, () => this.ring(x, y, 40 + i * 26, 0xeafffb));
    this.paintFx.explode(10, x, y);
  }
  /** Why the last press did nothing. */
  private whyNot(): string {
    const g = this.view;
    const me = this.me();
    const holding = g.lantern.holder === me.id;
    if (this.lastPress & BTN.THROW) return 'Stand by the lantern, a torch or a fire to light a candle';
    if (this.lastPress & BTN.ABILITY) {
      if (holding) return g.flashCd > 0 ? 'The flash needs a moment' : 'Not enough fuel for a flash';
      if (me.role === 'weaver') return 'Nobody is close enough for a thread';
      if (me.role === 'ember') return me.flasks ? 'The lantern is too far, or already full' : 'You have no flask to throw';
      return 'Not yet';
    }
    if (g.level.obstacles[currentObstacle(g)]?.kind === 'relay' && g.lantern.mode === 'ground') return 'You cannot lift it from the stones. Step off first';
    return 'The lantern is already full';
  }
  private kindNow(): string {
    return this.view.level.obstacles[currentObstacle(this.view)]?.kind ?? '';
  }
  private ring(x: number, y: number, r: number, color: number): void {
    const c = this.add.ellipse(x, y, 20, 14).setStrokeStyle(6, color, 0.95).setDepth(70_000);
    this.tweens.add({ targets: c, scaleX: r / 10, scaleY: r / 10, alpha: 0, duration: 620, ease: 'Cubic.Out', onComplete: () => c.destroy() });
  }

  toScreen(x: number, y: number): Pt {
    return { x: (x - this.cam.x) * this.cam.zoom + this.scale.width / 2, y: (y - this.cam.y) * this.cam.zoom + this.scale.height / 2 };
  }
  /** From CSS pixels on the page to the world. */
  toWorld(x: number, y: number): Pt {
    return { x: this.cam.x + (x * this.res - this.scale.width / 2) / this.cam.zoom, y: this.cam.y + (y * this.res - this.scale.height / 2) / this.cam.zoom };
  }
}
