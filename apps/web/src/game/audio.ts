import { getSettings, onSettings } from '@/lib/settings';
import { bakeAir, bakeDrum, bakeNote, type Air, type Sample } from './bake';
import { ARRANGE, MAJOR, MINOR, PACE, SONG, WICK, WICK_FORM, WICK_HOME, notes, semis, type Drum, type Inst, type Layer, type Mood, type Phrase, type Scene } from './score';

export type { Scene } from './score';

export type Fx =
  | 'throw' | 'catch' | 'pickup' | 'drop' | 'feed' | 'refuse' | 'wisp' | 'revive' | 'solved' | 'banish' | 'lunge' | 'snuff' | 'plank' | 'memory' | 'grab' | 'flask'
  | 'ember' | 'weaver' | 'warden' | 'moth' | 'bosswake' | 'bosshit' | 'bossdaze' | 'bossdown' | 'bosscharge' | 'drift' | 'ping' | 'emote' | 'won' | 'lost' | 'bell' | 'ui' | 'hush' | 'heart' | 'whisper' | 'taken' | 'grabbed' | 'freed' | 'perfect' | 'sent' | 'thud' | 'chase' | 'escaped' | 'dragged' | 'unmask' | 'flash' | 'strike' | 'blackout' | 'croak' | 'breath' | 'boon' | 'press' | 'wrong' | 'chime' | 'haunt' | 'flame' | 'shout' | 'slip'
  | 'paper' | 'thunder' | 'stolen' | 'wonback' | 'quake' | 'candle' | 'candleout' | 'torch' | 'piece' | 'tumble' | 'splash' | 'lever' | 'stone' | 'door' | 'doorshut' | 'wheelstop' | 'wheelgo' | 'yank' | 'sign' | 'grip' | 'row' | 'gutter' | 'combo' | 'guardwake' | 'guardhit' | 'guardroar' | 'camp' | 'pop' | 'sweet' | 'nope' | 'ask';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const LAYERS: Layer[] = ['pad', 'arp', 'lead', 'bass', 'pulse', 'drum', 'hot'];
/** How long each place rings. */
const ROOM: Record<Mood, number> = { menu: 2.4, forest: 1.7, library: 2.8, mountain: 2.6, carnival: 1.9, cellar: 2.8 };
/** What the place itself sounds like when nothing is happening. */
const AIR: Record<Mood, Partial<Record<Air, number>>> = { menu: { fire: 0.12 }, forest: { wind: 0.1, night: 0.5 }, library: { water: 0.16 }, mountain: { wind: 0.34 }, carnival: { wind: 0.12 }, cellar: { rumble: 0.12 } };
const AIR_GAIN: Record<Air, number> = { fire: 0.5, rain: 0.42, wind: 0.5, water: 0.4, rumble: 0.8, night: 0.35 };

/**
 * Everything you hear is made here, from the instruments up, so there are no audio files to load or license.
 * The music is one written piece per region whose players join and leave with the scene; see score.ts.
 */
export class Sound {
  private ctx: BaseAudioContext | null = null;
  private out!: BiquadFilterNode;
  private music!: GainNode;
  private dip!: GainNode;
  private fx!: GainNode;
  private air!: GainNode;
  private verb!: ConvolverNode;
  private echo!: DelayNode;
  private layer = {} as Record<Layer, GainNode>;
  private noise!: AudioBuffer;
  private timer = 0;
  private next = 0;
  private mood: Mood = 'menu';
  private off: () => void;
  private hunted = false;
  private now: Scene = 'explore';
  /** Where the tune is: the half beat within the phrase, and the place in the form. */
  private pos = 0;
  private turn = 0;
  private samples = new Map<string, Sample>();
  private drums = new Map<Drum, AudioBuffer>();
  private beds = new Map<Air, GainNode>();
  private strides = 0;
  /** Instruments still to be made ready, one at a time, so that a chase never has to wait for its strings. */
  private todo: (() => void)[] = [];
  tension = 0;

  constructor() {
    this.off = onSettings(() => this.levels());
  }
  /** Browsers only allow sound after a tap or key press. */
  start(mood: Mood, scene?: Scene): void {
    this.mood = mood;
    if (scene) this.now = scene;
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) void (this.ctx as AudioContext).resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.wire(new AC());
    const song = SONG[mood];
    const near = (from: number, to: number, inst: Inst) => {
      for (let m = Math.ceil((song.root + from) / 3) * 3; m <= song.root + to; m += 3) this.todo.push(() => this.sample(inst, m));
    };
    near(-6, 20, 'strings');
    near(-2, 14, 'brass');
    near(-12, 2, 'sub');
    for (const d of ['taiko', 'frame', 'boom', 'shaker', 'tek', 'swell', 'wood'] as const) this.todo.push(() => this.drum(d));
    near(20, 40, 'strings');
    near(10, 24, 'choir');
    near(20, 44, 'box');
    this.timer = window.setInterval(() => this.compose(), 120);
  }
  private wire(c: BaseAudioContext): void {
    this.ctx = c;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -11;
    limit.knee.value = 9;
    limit.ratio.value = 9;
    limit.attack.value = 0.003;
    limit.release.value = 0.22;
    limit.connect(c.destination);
    this.out = c.createBiquadFilter();
    this.out.type = 'lowpass';
    this.out.frequency.value = 18000;
    this.out.Q.value = 0.4;
    this.out.connect(limit);
    this.music = c.createGain();
    this.dip = c.createGain();
    this.fx = c.createGain();
    this.air = c.createGain();
    // A room with a short gap before it answers, a few early walls, and a tail that loses its brightness first.
    this.verb = c.createConvolver();
    const secs = ROOM[this.mood];
    const len = Math.floor(c.sampleRate * secs);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      const gap = Math.floor(c.sampleRate * 0.018);
      let lp = 0;
      for (let i = gap; i < len; i++) {
        const x = (i - gap) / (len - gap);
        lp += (Math.random() * 2 - 1 - lp) * (0.62 * (1 - x) ** 2 + 0.05);
        d[i] = lp * 10 ** (-3 * x) * Math.min(1, (i - gap) / 400) * (1 - x);
      }
      for (let k = 0; k < 6; k++) d[gap + Math.floor(c.sampleRate * (0.004 + 0.011 * k + 0.003 * ch * (k + 1)))] += (k % 2 ? -0.5 : 0.6) / (k + 1);
    }
    this.verb.buffer = ir;
    const wet = c.createGain();
    wet.gain.value = 0.55;
    this.verb.connect(wet).connect(this.out);
    this.echo = c.createDelay(1.5);
    this.echo.delayTime.value = Math.min(1.4, (60 / SONG[this.mood].bpm) * 0.75);
    const back = c.createGain();
    back.gain.value = 0.32;
    const dull = c.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 2200;
    this.echo.connect(dull).connect(back).connect(this.echo);
    const echoed = c.createGain();
    echoed.gain.value = 0.26;
    dull.connect(echoed).connect(this.dip);
    for (const l of LAYERS) {
      const g = (this.layer[l] = c.createGain());
      g.gain.value = ARRANGE[this.now][l];
      g.connect(this.dip);
      if (l === 'lead' || l === 'arp') g.connect(this.echo);
    }
    this.dip.connect(this.music);
    // Room for the effects underneath, and some air on top.
    const low = c.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 130;
    low.gain.value = -3.5;
    const high = c.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 1900;
    high.gain.value = 6;
    this.music.connect(low).connect(high);
    high.connect(this.out);
    high.connect(this.verb);
    this.fx.connect(this.out);
    const fxWet = c.createGain();
    fxWet.gain.value = 0.6;
    this.fx.connect(fxWet).connect(this.verb);
    this.air.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const s = getSettings();
    this.music.gain.value = s.music * 1.05;
    this.fx.gain.value = s.effects * 0.9;
    this.air.gain.value = s.effects;
    this.next = c.currentTime + 0.25;
    this.weather({});
  }
  private levels(): void {
    if (!this.ctx) return;
    const s = getSettings();
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(s.music * (this.hunted ? 0.035 : 1.05), t, this.hunted ? 0.5 : 0.7);
    this.fx.gain.setTargetAtTime(s.effects * 0.9, t, 0.05);
    this.air.gain.setTargetAtTime(s.effects * (this.hunted ? 0.35 : 1), t, 0.6);
  }
  /** While Tallow walks, the music stops. Silence is his. */
  hunt(on: boolean): void {
    if (this.hunted === on) return;
    this.hunted = on;
    this.levels();
  }
  /** Which part of the story the music is telling. */
  scene(to: Scene): void {
    if (to === this.now) return;
    const was = this.now;
    this.now = to;
    if (!this.ctx) return;
    const hot = to === 'chase' || to === 'boss' || to === 'escape' || to === 'won' || to === 'lost';
    const t = this.ctx.currentTime;
    for (const l of LAYERS) this.layer[l].gain.setTargetAtTime(ARRANGE[to][l], t, hot ? 0.12 : 1.1);
    const own = (s: Scene) => (s in PACE ? s : '');
    // A new piece starts on its first beat; the quiet scenes all share one, and simply thin out or fill in.
    if (own(to) !== own(was)) {
      this.pos = 0;
      this.turn = 0;
      if (hot) this.next = Math.max(t + 0.06, Math.min(this.next, t + 0.12));
    }
  }
  /** How near fire, rain, wind and water are, 0..1. */
  weather(w: Partial<Record<Air, number>>): void {
    const c = this.ctx;
    if (!c) return;
    const base = AIR[this.mood];
    for (const k of ['fire', 'rain', 'wind', 'water', 'rumble', 'night'] as const) {
      const v = Math.min(1, Math.max(w[k] ?? 0, (base[k] ?? 0) * (w.rain && k === 'night' ? 0 : 1))) * AIR_GAIN[k];
      let g = this.beds.get(k);
      if (!g) {
        if (v < 0.01) continue;
        g = c.createGain();
        g.gain.value = 0;
        const s = c.createBufferSource();
        s.buffer = bakeAir(c, k);
        s.loop = true;
        s.connect(g).connect(this.air);
        s.start(c.currentTime, Math.random() * 5);
        this.beds.set(k, g);
      }
      g.gain.setTargetAtTime(v, c.currentTime, 0.35);
    }
  }
  /** 0 = in the light, 1 = nearly gone. The world sounds as if heard under water. */
  muffle(v: number): void {
    if (!this.ctx) return;
    this.out.frequency.setTargetAtTime(17600 * (1 - v) ** 2.4 + 400, this.ctx.currentTime, 0.18);
  }
  suspend(on: boolean): void {
    const c = this.ctx as AudioContext | null;
    if (c) void (on ? c.suspend() : c.resume());
  }
  stop(): void {
    window.clearInterval(this.timer);
    this.off();
    const c = this.ctx as AudioContext | null;
    this.ctx = null;
    if (!c) return;
    this.out.frequency.cancelScheduledValues(c.currentTime);
    this.music.gain.setTargetAtTime(0, c.currentTime, 0.12);
    this.fx.gain.setTargetAtTime(0, c.currentTime, 0.12);
    this.air.gain.setTargetAtTime(0, c.currentTime, 0.12);
    window.setTimeout(() => void c.close(), 700);
  }
  /** Plays a scene, or one effect, into memory instead of the speakers, so its sound can be checked. */
  static async bounce(mood: Mood, what: Scene | Fx, secs: number, rate = 32000): Promise<AudioBuffer> {
    const s = new Sound();
    s.off();
    s.mood = mood;
    s.now = what in ARRANGE && what !== 'chase' ? (what as Scene) : 'explore';
    const c = new OfflineAudioContext(2, Math.floor(secs * rate), rate);
    if (what in ARRANGE) s.now = what as Scene;
    s.wire(c);
    if (what in ARRANGE) s.fill(secs);
    else s.fire(what as Fx, 0.05, 1, 0);
    return c.startRendering();
  }

  /* ---------- playing one sound ---------- */

  private sample(inst: Inst, midi: number): Sample {
    // One recording serves three neighbouring notes.
    const base = Math.round(midi / 3) * 3;
    const key = `${inst}${base}`;
    let s = this.samples.get(key);
    if (!s) this.samples.set(key, (s = bakeNote(this.ctx!, inst, base)));
    return s;
  }
  private drum(name: Drum): AudioBuffer {
    let b = this.drums.get(name);
    if (!b) this.drums.set(name, (b = bakeDrum(this.ctx!, name)));
    return b;
  }
  private route(node: AudioNode, bus: AudioNode, pan = 0): void {
    const c = this.ctx!;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p).connect(bus);
    } else node.connect(bus);
  }
  /** One note on one instrument. */
  private note(inst: Inst, midi: number, t: number, dur: number, vol: number, o: { bus?: AudioNode; pan?: number; attack?: number; release?: number; cut?: number; to?: number } = {}): void {
    const c = this.ctx!;
    if (vol < 0.002) return;
    const s = this.sample(inst, midi);
    const src = c.createBufferSource();
    src.buffer = s.buf;
    src.loop = s.loop;
    const rate = 2 ** ((midi - s.base) / 12);
    src.playbackRate.setValueAtTime(rate, t);
    if (o.to !== undefined) src.playbackRate.exponentialRampToValueAtTime(rate * 2 ** ((o.to - midi) / 12), t + dur);
    const g = c.createGain();
    const rel = o.release ?? (s.loop ? 0.25 : 0.4);
    const att = Math.min(o.attack ?? (s.loop ? 0.06 : 0), dur * 0.8);
    // Set before the clock reaches the note too, or its first sample slips out at full volume as a click.
    g.gain.value = att > 0 ? 0 : vol;
    if (att > 0) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + att);
    } else g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + Math.max(att, dur));
    g.gain.setTargetAtTime(0, t + Math.max(att, dur), rel / 3.5);
    let node: AudioNode = src;
    if (o.cut) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.cut;
      node = src.connect(lp);
    }
    node.connect(g);
    this.route(g, o.bus ?? this.fx, o.pan);
    src.start(t, s.loop ? Math.random() * 3 : 0);
    src.stop(t + Math.max(att, dur) + rel * 1.6);
  }
  private hit(name: Drum, t: number, vol: number, rate = 1, bus: AudioNode = this.fx, pan = 0): void {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.drum(name);
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(g);
    this.route(g, bus, pan);
    src.start(t);
  }
  private tone(f: number, at: number, dur: number, vol: number, o: { type?: OscillatorType; to?: number; bus?: AudioNode; attack?: number; cut?: number; pan?: number } = {}): void {
    const c = this.ctx!;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(f, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), at + dur);
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + (o.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let node: AudioNode = osc;
    if (o.cut) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.cut;
      node = osc.connect(lp);
    }
    node.connect(g);
    this.route(g, o.bus ?? this.fx, o.pan);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }
  private hiss(at: number, dur: number, vol: number, f: number, o: { to?: number; q?: number; type?: BiquadFilterType; attack?: number; bus?: AudioNode; pan?: number } = {}): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const b = c.createBiquadFilter();
    b.type = o.type ?? 'bandpass';
    b.Q.value = o.q ?? 1;
    // A narrow band of noise carries little of its loudness, and a low one still less.
    if (!o.type) vol *= 2.6;
    b.frequency.setValueAtTime(f, at);
    if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + (o.attack ?? 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(b).connect(g);
    this.route(g, o.bus ?? this.fx, o.pan);
    s.start(at, Math.random() * 1.5);
    s.stop(at + dur + 0.05);
  }
  /** The music steps back for a moment so that something else can be heard. */
  private duck(t: number, secs: number, to = 0.3): void {
    const g = this.dip.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, 0.05);
    g.setTargetAtTime(1, t + secs, 0.5);
  }

  /* ---------- the music ---------- */

  private compose(): void {
    const c = this.ctx;
    if (!c) return;
    this.todo.shift()?.();
    if (c.state !== 'running') return;
    // After a pause in the page, carry on from now rather than rushing to catch up.
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    this.fill(c.currentTime + 0.42);
  }
  private fill(until: number): void {
    while (this.next < until) {
      const bpm = PACE[this.now] ?? SONG[this.mood].bpm * (1 + Math.min(1, this.tension) * 0.06);
      const half = 30 / bpm;
      this.half(this.next, half);
      this.next += half;
    }
  }
  /** Writes out the next half beat for everybody. */
  private half(t: number, len: number): void {
    const song = SONG[this.mood];
    const sc = this.now;
    const mix = ARRANGE[sc];
    const wick = sc === 'camp' || sc === 'escape' || sc === 'won' || sc === 'chase' || sc === 'boss';
    const scale = sc === 'won' ? MAJOR : sc === 'escape' || (sc === 'camp' && this.mood !== 'mountain') ? MINOR : sc === 'camp' ? MAJOR : song.scale;
    const bright = scale === MAJOR;
    const book: Phrase[] = wick ? (bright ? WICK_HOME : WICK) : song.phrases;
    const form = wick ? WICK_FORM : song.form;
    const beats = wick ? 4 : song.beats;
    const [at, voice] = form[this.turn % form.length];
    const phrase = book[at];
    const per = beats * 2;
    const bar = Math.floor(this.pos / per);
    const h = this.pos % per;
    const chord = phrase.ch[bar];
    const root = song.root;
    const deg = (d: number) => root + semis(scale, d);
    const L = this.layer;

    if (h === 0) {
      const barLen = len * per;
      if (mix.pad) {
        // Three notes of the chord, each in whichever octave keeps the hands nearly still.
        const inst: Inst = sc === 'boss' ? 'choir' : sc === 'camp' || sc === 'escape' ? 'strings' : song.pad;
        [0, 2, 4].forEach((k, i) => {
          let m = deg(chord + k);
          while (m < root + 10) m += 12;
          while (m >= root + 22) m -= 12;
          this.note(inst, m, t, barLen * 0.94, 0.085, { bus: L.pad, attack: Math.min(1.1, barLen * 0.35), release: 1.1, pan: (i - 1) * 0.35, cut: sc === 'tense' ? 1500 : undefined });
        });
      }
      if (mix.bass) {
        let m = deg(chord) - 12;
        if (m < 31) m += 12;
        this.note('sub', m, t, barLen * 0.8, sc === 'chase' || sc === 'boss' || sc === 'escape' ? 0.13 : 0.14, { bus: L.bass, attack: 0.03, release: 0.5 });
        if (sc === 'tense' || sc === 'place') this.note('strings', m, t, barLen * 0.95, 0.09, { bus: L.bass, attack: 0.8, release: 0.9, cut: 500 });
      }
    }
    if (mix.arp) this.arp(t, len, h, per, chord, deg, sc === 'camp' || sc === 'won');
    if (mix.lead && voice >= 0) this.lead(t, len, phrase, voice as 0 | 1, deg, per);
    if (mix.pulse) this.pulse(t, len, h, per, chord, deg);
    if (mix.drum) this.beat(t, len, h, per, bar);
    if (mix.hot) this.hot(t, len, h, per, bar, phrase, chord, deg);
    this.life(t);

    if (++this.pos >= phrase.ch.length * per) {
      this.pos = 0;
      this.turn++;
    }
  }
  private arp(t: number, len: number, h: number, per: number, chord: number, deg: (d: number) => number, camp: boolean): void {
    const song = SONG[this.mood];
    const pat = camp ? [0, 2, 4, 7, 9, 7, 4, 2] : song.pat;
    const p = pat[h % pat.length];
    const inst: Inst = camp ? 'guitar' : song.arp;
    const bus = this.layer.arp;
    if (camp) {
      // A guitar by the fire: thumb on the low note, fingers rolling above it.
      this.note(inst, deg(chord + p), t + rand(0, 0.012), len * 3, h === 0 ? 0.2 : 0.11 + 0.02 * (h % 2), { bus, pan: 0.18, release: 0.9 });
      return;
    }
    if (p === 9) {
      for (const k of [0, 2, 4]) this.note(inst, fold(deg(chord + k), song.root + 10), t + rand(0, 0.01), len * 0.7, 0.045, { bus, pan: -0.25, attack: 0.012, release: 0.12 });
      return;
    }
    if (p < 0 || (h && Math.random() < 0.08)) return;
    // Chord notes count up in thirds; past the fifth they start again an octave higher.
    const d = chord + (p % 3) * 2 + Math.floor(p / 3) * 7;
    const lift = inst === 'box' ? 12 : inst === 'piano' ? 0 : 12;
    this.note(inst, deg(d) + lift, t + rand(0, 0.014), len * 4, (h === 0 ? 0.13 : 0.085) * rand(0.8, 1.1) * (inst === 'harp' ? 1.15 : 1), { bus, pan: -0.3 + (h / per) * 0.6, release: 0.9 });
  }
  private lead(t: number, len: number, phrase: Phrase, voice: 0 | 1, deg: (d: number) => number, per: number): void {
    const song = SONG[this.mood];
    const sc = this.now;
    const theme = sc === 'camp' || sc === 'won';
    const run = sc === 'escape';
    const [inst, up]: [Inst, number] = run ? ['strings', 24] : theme ? (voice ? ['strings', 12] : [sc === 'won' ? 'piano' : 'flute', 24]) : [song.lead[voice], song.up[voice]];
    const from = this.pos / 2;
    const total = phrase.ch.length * (per / 2);
    for (const n of notes(phrase.mel)) {
      if (n.at < from || n.at >= from + 0.5) continue;
      const at = t + (n.at - from) * 2 * len + rand(0, 0.012);
      const dur = n.len * 2 * len;
      const x = n.at / total;
      // Each phrase leans in towards its middle and lets go at the end.
      const vol = (0.75 + 0.35 * Math.sin(x * Math.PI)) * (inst === 'flute' ? 0.15 : inst === 'strings' ? 0.17 : inst === 'organ' ? 0.1 : inst === 'piano' ? 0.26 : 0.2);
      const m = fold(deg(n.deg), 0) + up;
      const bus = this.layer.lead;
      this.note(inst, m, at, dur * (inst === 'organ' ? 0.86 : 0.96), vol, { bus, pan: voice ? 0.22 : -0.1, attack: inst === 'strings' ? Math.min(0.14, dur * 0.3) : inst === 'flute' ? 0.05 : inst === 'organ' ? 0.02 : 0, release: inst === 'strings' ? 0.35 : inst === 'flute' ? 0.2 : inst === 'organ' ? 0.09 : 1.2 });
      if (run) this.note('brass', m - 12, at, dur * 0.9, vol * 0.7, { bus, attack: 0.05, cut: 3000, pan: -0.2 });
      // The second time round somebody joins in underneath.
      if (theme && voice) this.note('flute', deg(n.deg - 2) + 24, at, dur * 0.94, vol * 0.5, { bus, pan: -0.3, attack: 0.07 });
    }
  }
  /** Low strings, short and insistent. */
  private pulse(t: number, len: number, h: number, per: number, chord: number, deg: (d: number) => number): void {
    const bus = this.layer.pulse;
    const sc = this.now;
    const low = fold(deg(chord), SONG[this.mood].root - 5);
    const spic = (m: number, at: number, vol: number, pan: number) => this.note('strings', m, at, 0.07, vol, { bus, attack: 0.008, release: 0.16, pan, cut: 4200 });
    if (sc === 'place') {
      if (h % 4 === 0) this.note('strings', low + 12, t, len * 0.8, 0.12, { bus, attack: 0.02, release: 0.3, cut: 2000 });
      return;
    }
    if (sc === 'tense') {
      spic(low, t, h % 2 ? 0.1 : 0.17, -0.2);
      if (h === per - 1) spic(low + 1, t + len / 2, 0.12, 0.2);
      return;
    }
    // Sixteenths that climb out of the root and fall back into it.
    const fig = [0, 0, 7, 0, 12, 0, 7, 3];
    const third = deg(chord + 2) - deg(chord);
    for (let i = 0; i < 2; i++) {
      const s = fig[(h * 2 + i) % 8];
      spic(low + (s === 3 ? third : s), t + i * len * 0.5, (h * 2 + i) % 4 === 0 ? 0.24 : 0.15, i ? 0.25 : -0.25);
      if (sc === 'escape' && !i) spic(low + 12 + (h % 2 ? 7 : 0), t, 0.1, 0);
    }
  }
  private beat(t: number, len: number, h: number, per: number, bar: number): void {
    const b = this.layer.drum;
    const sc = this.now;
    if (sc === 'place') {
      if (h === 0 && bar % 2 === 0) this.hit('frame', t, 0.34, 0.8, b);
      return;
    }
    if (sc === 'tense') {
      if (h === 0) this.hit('frame', t, 0.6, 0.82, b);
      if (h === 1) this.hit('frame', t, 0.4, 0.76, b);
      if (h === per - 2 && bar % 2) this.hit('tek', t, 0.12, 0.8, b, 0.4);
      return;
    }
    const big = sc === 'boss' ? [0, 3, 4, 7] : sc === 'chase' ? [0, 3, 6] : [0, 3, 4, 6];
    if (big.includes(h)) this.hit('taiko', t, (h === 0 ? 0.62 : 0.42) * rand(0.92, 1.05), h === 0 ? 1 : 1.12, b, h % 2 ? 0.2 : -0.1);
    if (h % 2 || sc === 'escape') this.hit('shaker', t, 0.12, rand(0.95, 1.05), b, 0.35);
    this.hit('shaker', t + len / 2, 0.06, 1.1, b, 0.35);
    if (h === 2 || h === 6) this.hit('tek', t, 0.24, 1, b, -0.3);
    if (bar % 4 === 3 && h >= per - 2) for (const i of [0, 0.5]) this.hit('taiko', t + i * len, 0.3 + (h - per + 2) * 0.1 + i * 0.1, 1.3 - i * 0.1, b, 0.3 - i);
    if (bar % 4 === 3 && h === 0) this.hit('swell', t + len * per - 1.9, 0.16, 1, b);
  }
  /** Horns and voices, for when it has stopped being a walk. */
  private hot(t: number, len: number, h: number, per: number, bar: number, phrase: Phrase, chord: number, deg: (d: number) => number): void {
    const bus = this.layer.hot;
    const sc = this.now;
    const root = SONG[this.mood].root;
    if (sc === 'chase') {
      if (h === 0) for (const k of [0, 4]) this.note('brass', fold(deg(chord + k), root - 2), t, len * 1.4, 0.2, { bus, attack: 0.02, release: 0.25, cut: 2600, pan: k ? 0.2 : -0.2 });
      if (h === 3) this.note('brass', fold(deg(chord), root - 2), t, len * 0.7, 0.16, { bus, attack: 0.02, release: 0.15, cut: 2200 });
      // A half step that never resolves, high up, every other bar.
      if (h === 0 && bar % 2) this.note('strings', deg(5) + 25, t, len * per * 0.9, 0.05, { bus, attack: len * per * 0.7, release: 0.1, to: deg(5) + 24 });
      return;
    }
    if (h === 0 && sc === 'boss') for (const k of [0, 2, 4]) this.note('choir', fold(deg(chord + k), root + 12), t, len * per * 0.8, 0.1, { bus, attack: 0.12, release: 0.5, pan: (k - 2) * 0.2 });
    if (sc !== 'boss') return;
    const from = this.pos / 2;
    for (const n of notes(phrase.mel)) {
      if (n.at < from || n.at >= from + 0.5) continue;
      const at = t + (n.at - from) * 2 * len;
      this.note('brass', fold(deg(n.deg), root - 1), at, n.len * 2 * len * 0.85, 0.24, { bus, attack: 0.03, release: 0.2, cut: 2600 });
    }
  }
  /** Small sounds of the place, now and then. */
  private life(t: number): void {
    const sc = this.now;
    if (sc !== 'explore' && sc !== 'place' && sc !== 'camp') return;
    const r = Math.random();
    const bus = this.air;
    const pan = rand(-0.9, 0.9);
    if (this.mood === 'forest' && r < 0.012) {
      // An owl, twice.
      for (const [o, d] of [[0, 0.22], [0.34, 0.5]]) this.tone(395, t + o, d, 0.045, { to: 372, attack: 0.05, pan, bus });
    } else if (this.mood === 'forest' && r < 0.03) for (let i = 0; i < 4; i++) this.hiss(t + i * 0.05, 0.05, 0.05, rand(2500, 5000), { pan, bus });
    else if ((this.mood === 'library' || this.mood === 'cellar') && r < 0.05) {
      const f = rand(900, 1700);
      this.tone(f, t, 0.09, 0.06, { to: f * 1.7, pan, bus });
      this.tone(f * 1.2, t + rand(0.1, 0.2), 0.06, 0.03, { to: f * 1.9, pan, bus });
    } else if (this.mood === 'library' && r < 0.062) for (let i = 0; i < 5; i++) this.hiss(t + i * 0.09, 0.08, 0.03, 1600 + i * 200, { pan, bus });
    else if (this.mood === 'cellar' && r < 0.058) this.tone(74, t, 2.6, 0.07, { type: 'sawtooth', to: 61, cut: 260, attack: 0.9, pan, bus });
    else if (this.mood === 'mountain' && r < 0.014) this.tone(rand(160, 260), t, 0.7, 0.05, { type: 'sawtooth', to: rand(90, 140), cut: 700, attack: 0.25, pan, bus });
    else if (this.mood === 'carnival' && r < 0.012) for (let i = 0; i < 6; i++) this.note('box', 70 + [0, 4, 7, 12, 7, 4][i] - i * 0.25, t + i * 0.2, 0.2, 0.03, { pan, bus });
  }

  /* ---------- everything that happens ---------- */

  /** A footfall on whatever this region is made of. */
  step(near: number, pan = 0, wet = false): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || near <= 0.05) return;
    const t = c.currentTime + 0.005;
    const v = near * rand(0.75, 1.05);
    const alt = this.strides++ % 2 ? 1 : 0.9;
    if (wet) {
      this.hiss(t, 0.16, 0.09 * v, 900 * alt, { to: 2200, q: 0.9, pan });
      return this.tone(rand(380, 520), t + 0.03, 0.07, 0.03 * v, { to: 900, pan });
    }
    switch (this.mood) {
      case 'mountain': for (let i = 0; i < 3; i++) this.hiss(t + i * 0.022, 0.05, 0.06 * v, rand(1800, 3200) * alt, { q: 1.6, pan }); return;
      case 'carnival': this.hit('wood', t, 0.085 * v, 0.62 * alt * rand(0.96, 1.04), this.fx, pan); return;
      case 'library': this.hiss(t, 0.06, 0.07 * v, 700 * alt, { to: 380, q: 1, pan }); return this.tone(150 * alt, t, 0.05, 0.05 * v, { to: 90, pan });
      case 'cellar': this.hiss(t, 0.11, 0.06 * v, 420 * alt, { to: 760, q: 1.2, pan }); return;
      default: this.hiss(t, 0.05, 0.05 * v, 520 * alt, { q: 0.8, pan }); for (let i = 0; i < 2; i++) this.hiss(t + rand(0.01, 0.06), 0.03, 0.04 * v, rand(2400, 4600), { q: 2, pan });
    }
  }
  private creakAt = 0;
  /** One creak after another, higher and quicker as the work gets on. Called every frame while something is being pulled. */
  creak(v: number, near = 1, endless = false): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + 0.005;
    if (t < this.creakAt) return;
    this.creakAt = t + (endless ? 0.42 : 0.17 - v * 0.105);
    if (endless) {
      this.hit('wood', t, 0.05 * near, rand(0.95, 1.05), this.fx);
      return this.hiss(t, 0.05, 0.03 * near, 1500, { q: 3 });
    }
    const f = 170 + v * 330 + rand(-9, 9);
    this.tone(f, t, 0.075, 0.075 * near, { type: 'sawtooth', to: f * 1.16, cut: 700 + v * 1500 });
    this.hiss(t, 0.045, 0.07 * near, 520 + v * 1500, { q: 7 });
    if (Math.random() < 0.4) this.hit('wood', t, 0.06 * near, 0.6 + v * 0.7, this.fx);
  }
  /** `near` 0..1 is how close it is; `pan` -1..1 is where. */
  play(name: Fx, near = 1, pan = 0): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || near <= 0.03) return;
    this.fire(name, c.currentTime + 0.005, near, pan);
  }
  private fire(name: Fx, t: number, v: number, pan: number): void {
    const song = SONG[this.mood];
    const scale = this.now === 'won' ? MAJOR : song.scale;
    // Written around A; heard in whatever key the region is in, so nothing ever clashes with the music.
    const key = (n: number) => {
      const off = (((song.root - 69) % 12) + 18) % 12 - 6;
      const rel = (((n - 69) % 12) + 12) % 12;
      let best = scale[0];
      for (const s of [...scale, 12]) if (Math.abs(s - rel) < Math.abs(best - rel)) best = s;
      return n + off + best - rel;
    };
    const run = (inst: Inst, ns: number[], gap = 0.08, vol = 0.2, dur = 0.8, at = 0) => ns.forEach((n, i) => this.note(inst, key(n), t + at + i * gap, dur, vol * v, { pan: pan + (i / ns.length - 0.5) * 0.3, release: 0.9 }));
    const both = (ns: number[], gap = 0.08, vol = 0.2, at = 0) => {
      run('box', ns, gap, vol * 0.8, 0.8, at);
      run('harp', ns.map((n) => n - 12), gap, vol, 0.9, at);
    };
    const chord = (inst: Inst, ns: number[], dur: number, vol: number, attack = 0.05, at = 0, cut?: number) => ns.forEach((n, i) => this.note(inst, key(n), t + at, dur, vol * v, { attack, release: 0.6, cut, pan: (i / Math.max(1, ns.length - 1) - 0.5) * 0.5 }));
    const drum = (d: Drum, vol: number, rate = 1, at = 0) => this.hit(d, t + at, vol * v, rate * rand(0.97, 1.03), this.fx, pan);
    const air = (dur: number, vol: number, f: number, o: Parameters<Sound['hiss']>[4] = {}, at = 0) => this.hiss(t + at, dur, vol * v, f, { pan, ...o });
    const sine = (f: number, dur: number, vol: number, o: Parameters<Sound['tone']>[4] = {}, at = 0) => this.tone(f, t + at, dur, vol * v, { pan, ...o });
    const soft = getSettings().scares === 'gentle' ? 0.4 : 1;
    const crackle = (n: number, over: number, vol: number, at = 0) => {
      for (let i = 0; i < n; i++) air(rand(0.008, 0.03), vol * rand(0.3, 1), rand(1500, 5200), { q: 2, attack: 0.002 }, at + Math.random() * over);
    };
    switch (name) {
      case 'throw': air(0.34, 0.26, 420, { to: 2400, q: 1.6 }); return void air(0.2, 0.1, 1800, { to: 700, q: 2 }, 0.3);
      case 'catch': drum('frame', 0.3, 1.5); run('box', [76, 81, 88], 0.045, 0.24, 0.6); return run('harp', [69], 0, 0.22);
      case 'pickup': return run('harp', [69, 76], 0.06, 0.24, 0.5);
      case 'drop': drum('frame', 0.4, 1.1); return void sine(1900, 0.18, 0.04, { to: 1500 });
      case 'flask': air(0.05, 0.1, 3200, { q: 3 }); return run('box', [81, 88], 0.055, 0.18, 0.4);
      case 'feed': air(0.7, 0.3, 500, { to: 3000, attack: 0.05 }); crackle(8, 0.6, 0.16); return both([69, 73, 76, 81], 0.055, 0.17);
      case 'refuse': drum('wood', 0.2, 0.7); return drum('wood', 0.16, 0.6, 0.09);
      case 'plank': drum('wood', 0.5, 0.75); drum('frame', 0.28, 1.2); return void air(0.09, 0.14, 1300);
      case 'memory': this.duck(t, 1.6, 0.45); run('box', [69, 73, 76, 81, 85, 88], 0.12, 0.22, 1.6); return chord('choir', [57, 64, 69], 1.6, 0.08, 0.5);
      case 'pop': sine(330, 0.1, 0.3, { to: 980 }); drum('wood', 0.42, 1.25); air(0.05, 0.16, 2600, { q: 1.4 }); return run('box', [81, 88], 0.05, 0.17, 0.45, 0.04);
      case 'sweet': sine(440, 0.09, 0.24, { to: 1300 }); drum('frame', 0.3, 1.6); return run('box', [76, 81, 85, 88, 93], 0.04, 0.22, 0.8, 0.03);
      case 'nope': drum('wood', 0.26, 0.62); return drum('wood', 0.2, 0.52, 0.1);
      case 'ask': run('flute', [76, 81], 0.13, 0.2, 0.22); return run('box', [76, 81, 81], 0.13, 0.2, 0.3);
      case 'grab': return void air(0.2, 0.2, 340, { to: 170 });
      case 'wisp': air(1.4, 0.14, 2600, { to: 300, attack: 0.1 }); [76, 72, 69].forEach((n, i) => this.note('flute', key(n), t + i * 0.2, 0.5, 0.15 * v, { to: key(n) - 1.5, release: 0.6, pan })); return void sine(110, 1.4, 0.2, { to: 46 });
      case 'revive': air(0.9, 0.18, 600, { to: 4200, attack: 0.5 }); both([57, 64, 69, 73, 76, 81], 0.07, 0.2); return chord('strings', [57, 64, 69, 73], 1.1, 0.08, 0.3);
      case 'solved': this.duck(t, 2, 0.3); drum('taiko', 0.45); both([57, 61, 64, 69, 73, 76, 81], 0.075, 0.2); chord('strings', [57, 64, 69, 73], 1.7, 0.1, 0.15); return chord('brass', [45, 57, 64], 1.2, 0.09, 0.1, 0, 1500);
      case 'banish': air(0.55, 0.28, 3400, { to: 260 }); sine(440, 0.45, 0.12, { to: 80, type: 'sawtooth', cut: 1000 }); return run('box', [88, 93], 0.05, 0.1, 0.3);
      case 'lunge': return void air(0.8, 0.34, 260, { to: 1700, q: 3, attack: 0.32 });
      case 'snuff': air(0.55, 0.42, 1800, { to: 240 }); return void sine(110, 0.5, 0.34, { to: 42 });
      case 'candle': air(0.1, 0.16, 2600, { to: 5000, q: 1.5 }); air(0.4, 0.13, 700, { to: 1900, attack: 0.05 }, 0.07); return run('box', [81], 0, 0.1, 0.4, 0.1);
      case 'candleout': air(0.3, 0.2, 2200, { to: 400 }); air(0.5, 0.05, 5200, { to: 7000, q: 4 }, 0.12); return void sine(240, 0.35, 0.12, { to: 110 });
      case 'torch': air(0.9, 0.42, 300, { to: 1900, attack: 0.06, q: 0.7 }); sine(96, 0.5, 0.25, { to: 60, attack: 0.04 }); crackle(12, 0.9, 0.2, 0.1); return both([69, 76], 0.09, 0.13, 0.05);
      case 'ember': air(0.6, 0.36, 380, { to: 2600, q: 0.8 }); sine(120, 0.35, 0.22, { to: 62 }); return crackle(9, 0.5, 0.2, 0.05);
      case 'weaver': run('harp', [69, 73, 76, 81, 85, 88], 0.035, 0.18, 0.5); return void sine(700, 0.4, 0.04, { to: 1500 });
      case 'warden': drum('taiko', 0.8, 0.92); chord('brass', [45, 52, 57], 0.5, 0.17, 0.02, 0, 1700); return void air(0.5, 0.28, 900, { to: 180 });
      case 'moth': for (let i = 0; i < 9; i++) air(0.045, 0.13, 1500 + i * 190, {}, i * 0.04); return run('box', [81, 85, 88, 93], 0.08, 0.13, 0.7);
      case 'yank': sine(170, 0.24, 0.2, { to: 620, type: 'triangle' }); air(0.26, 0.26, 500, { to: 2600, q: 2 }); return run('harp', [64, 69, 76], 0.03, 0.22, 0.5, 0.16);
      case 'sign': run('box', [88, 85, 81, 76], 0.09, 0.14, 0.9); return void chord('choir', [69, 76], 1.1, 0.07, 0.3);
      case 'combo': this.duck(t, 1.2, 0.5); drum('taiko', 0.8); drum('swell', 0.14, 3); air(1, 0.4, 300, { to: 3600, attack: 0.05, q: 0.6 }); both([69, 73, 76, 81, 88], 0.045, 0.22, 0.08); return chord('brass', [57, 64, 69], 0.7, 0.14, 0.03, 0.06, 2200);
      case 'piece': this.duck(t, 3, 0.15); drum('taiko', 0.5); both([57, 64, 69, 73, 76, 81, 85], 0.06, 0.2); chord('strings', [57, 64, 69, 76], 0.9, 0.11, 0.08);
        // And then the answer, from somewhere in the dark.
        sine(61, 2.2, 0.5 * soft, { type: 'sawtooth', to: 44, cut: 300, attack: 0.5 }, 1.25); this.hit('boom', t + 1.25, 0.6 * soft, 0.9); return void air(1.8, 0.14, 240, { to: 560, attack: 0.8 }, 1.3);
      case 'camp': this.duck(t, 1.4, 0.5); air(1, 0.34, 280, { to: 1700, attack: 0.1, q: 0.7 }); crackle(16, 1.2, 0.22, 0.1); chord('guitar', [57, 64, 69, 73, 76], 1.6, 0.2, 0, 0.1); return run('flute', [76, 81], 0.24, 0.1, 0.5, 0.5);
      case 'paper': for (let i = 0; i < 4; i++) air(rand(0.05, 0.12), 0.13, rand(1800, 3800), { to: rand(1200, 5000), q: 0.9 }, i * 0.07); return;
      case 'lever': drum('wood', 0.4, 0.8); air(0.2, 0.12, 900, { to: 500, q: 4 }); drum('wood', 0.5, 0.55, 0.19); return void sine(1400, 0.2, 0.05, { to: 1200 }, 0.2);
      case 'stone': drum('taiko', 0.4, 1.3); return void air(0.5, 0.3, 240, { to: 130, q: 1.2, attack: 0.03 });
      case 'door': air(0.9, 0.3, 170, { to: 260, q: 2.2, attack: 0.12 }); for (let i = 0; i < 5; i++) drum('wood', 0.14, 0.45 + i * 0.03, i * 0.15); return drum('taiko', 0.45, 0.85, 0.85);
      case 'doorshut': air(0.4, 0.26, 260, { to: 150, q: 2 }); drum('taiko', 0.6, 0.8, 0.34); return drum('wood', 0.4, 0.4, 0.35);
      case 'wheelgo': for (let i = 0; i < 6; i++) drum('wood', 0.13, 0.6 + i * 0.02, i * 0.12 * (1 - i * 0.05)); return void sine(130, 0.9, 0.08, { type: 'sawtooth', to: 190, cut: 700, attack: 0.3 });
      case 'wheelstop': sine(210, 0.6, 0.1, { type: 'sawtooth', to: 90, cut: 800 }); return drum('taiko', 0.4, 1, 0.5);
      case 'splash': air(0.6, 0.36, 700, { to: 2600, q: 0.6 }); air(0.7, 0.16, 3600, { to: 900, q: 0.7 }, 0.12); sine(180, 0.25, 0.26, { to: 70 }); for (let i = 0; i < 4; i++) sine(rand(400, 700), 0.08, 0.06, { to: rand(900, 1500) }, 0.2 + i * rand(0.06, 0.12)); return;
      case 'tumble': air(0.7, 0.2, 1500, { to: 300, attack: 0.05 }); sine(420, 0.6, 0.1, { to: 110 }); return drum('taiko', 0.5, 1.2, 0.55);
      case 'row': air(0.5, 0.17, 420, { to: 1100, q: 0.9, attack: 0.15 }); drum('wood', 0.12, 0.5); for (let i = 0; i < 2; i++) sine(rand(300, 480), 0.09, 0.05, { to: rand(700, 1100) }, 0.3 + i * 0.12); return;
      case 'grip': drum('taiko', 0.5, 1.1); air(0.5, 0.36, 500, { to: 2000 }); return chord('strings', [57, 58, 63], 0.4, 0.14 * soft, 0.02);
      case 'gutter': for (let i = 0; i < 4; i++) air(0.14, 0.2, 700 + i * 150, { to: 360, attack: 0.03 }, i * 0.13); return void air(0.9, 0.16, 420, { to: 900, q: 2, attack: 0.4 });
      case 'stolen': this.duck(t, 3, 0.05); chord('strings', [69, 70, 75, 76], 0.9, 0.17 * soft, 0.01); drum('boom', 0.9 * soft); air(1.6, 0.4 * soft, 3200, { to: 180, q: 0.6 }); return [81, 76, 72, 69].forEach((n, i) => this.note('box', key(n), t + 0.9 + i * 0.24, 0.6, 0.18 * v, { to: key(n) - 1 }));
      case 'wonback': this.duck(t, 2.2, 0.2); drum('taiko', 0.8); drum('swell', 0.2, 2.4); both([57, 64, 69, 73, 76, 81, 85, 88], 0.055, 0.22); chord('brass', [57, 64, 69, 73], 1.1, 0.14, 0.04, 0.1, 2300); return chord('strings', [69, 76, 81], 1.6, 0.1, 0.1, 0.2);
      case 'thunder': air(0.12, 0.5 * soft, 4200, { to: 1200, q: 0.5 }); this.hit('boom', t + 0.1, 0.9 * soft, 0.8); for (let i = 0; i < 6; i++) air(rand(0.5, 1.1), 0.34 * soft * (1 - i * 0.13), rand(90, 260), { to: 70, q: 0.6, attack: 0.05 }, 0.12 + i * rand(0.22, 0.4)); return;
      case 'quake': this.duck(t, 0.8, 0.1); this.hit('boom', t, 1); this.hit('boom', t + 0.7, 0.7, 0.8); air(2.6, 0.5, 120, { to: 70, q: 0.6, attack: 0.2 }); for (let i = 0; i < 7; i++) drum('wood', 0.2, rand(0.35, 0.7), 0.3 + i * rand(0.15, 0.3)); return;
      case 'guardwake': this.duck(t, 2.4, 0.05); this.hit('boom', t, 1); chord('brass', [33, 45, 46], 2.2, 0.26, 0.5, 0.1, 900); sine(58, 2.8, 0.5, { type: 'sawtooth', to: 38, cut: 340, attack: 0.5 }); air(2.2, 0.3, 200, { to: 700, attack: 0.9 }); return drum('swell', 0.22);
      case 'guardroar': sine(86, 1.1, 0.5 * soft, { type: 'sawtooth', to: 48, cut: 700, attack: 0.08 }); sine(91, 1.1, 0.4 * soft, { type: 'sawtooth', to: 52, cut: 620, attack: 0.08 }); return void air(1, 0.4 * soft, 420, { to: 180, q: 0.7, attack: 0.06 });
      case 'guardhit': this.duck(t, 1, 0.35); drum('taiko', 0.9, 0.9); air(0.5, 0.4, 2600, { to: 300 }); this.note('bell', key(57), t, 2, 0.3 * v); return chord('brass', [57, 64, 69], 0.8, 0.16, 0.02, 0.05, 2000);
      case 'bosswake': this.duck(t, 2.2, 0.05); this.hit('boom', t, 1); chord('brass', [33, 40, 45], 2.4, 0.24, 0.6, 0, 1000); sine(82, 2.4, 0.4, { type: 'sawtooth', to: 41, cut: 380, attack: 0.4 }); return void air(2, 0.24, 200, { to: 600, attack: 0.8 });
      case 'bosscharge': drum('taiko', 0.6, 0.85); return void air(0.9, 0.4, 180, { to: 760, q: 0.7 });
      case 'bossdaze': this.note('bell', key(57), t, 2, 0.26 * v); return both([57, 64, 69, 73], 0.05, 0.2);
      case 'bosshit': drum('taiko', 1, 0.85); sine(160, 0.7, 0.4, { type: 'sawtooth', to: 50, cut: 900 }); both([64, 69, 76, 81], 0.05, 0.22); return chord('brass', [57, 64, 69], 0.9, 0.17, 0.02, 0, 2200);
      case 'bossdown': this.duck(t, 3.4, 0.1); this.hit('boom', t, 0.9); drum('swell', 0.24); chord('brass', [45, 57, 64, 69, 73], 2.4, 0.13, 0.2, 0, 2200); chord('strings', [57, 64, 69, 73, 76], 2.8, 0.11, 0.3); return both([57, 61, 64, 69, 73, 76, 81, 85, 88], 0.12, 0.2, 0.2);
      case 'bell': return this.note('bell', key(69) - 12, t, 3.6, 0.42 * v, { pan, release: 1 });
      case 'drift': return void air(0.9, 0.2, 1400, { to: 400, attack: 0.2 });
      case 'ping': return run('box', [81, 88], 0.07, 0.2, 0.3);
      case 'emote': return run('box', [76, 81], 0.06, 0.14, 0.25);
      case 'shout': run('brass', [81, 81, 88], 0.1, 0.13, 0.08); return run('box', [81, 81, 88], 0.1, 0.24, 0.25);
      case 'won': this.duck(t, 3.2, 0.12); drum('swell', 0.24); this.hit('taiko', t, 0.6); this.hit('taiko', t + 1.9, 1, 0.9); run('harp', [45, 49, 52, 57, 61, 64, 69, 73, 76, 81, 85, 88], 0.15, 0.2, 1.4); chord('strings', [57, 61, 64, 69], 1.8, 0.12, 1); chord('brass', [57, 61, 64, 69, 73], 2.6, 0.14, 0.05, 1.9, 2600); chord('choir', [69, 73, 76, 81], 3, 0.12, 0.3, 1.9); return run('box', [81, 85, 88, 93], 0.1, 0.2, 1.4, 1.95);
      case 'lost': this.duck(t, 4, 0.25); this.hit('boom', t, 0.8); [69, 65, 62, 57].forEach((n, i) => this.note('piano', key(n), t + i * 0.55, 2, 0.34 * v)); return chord('strings', [45, 52, 57], 3, 0.1, 1.2, 0.4, 900);
      case 'hush': sine(55, 3.4, 0.34, { type: 'sawtooth', to: 49, cut: 260, attack: 1.6 }); sine(58.5, 3.4, 0.26, { type: 'sawtooth', to: 50, cut: 240, attack: 1.8 }); [81, 82].forEach((n) => this.note('strings', n, t, 2.6, 0.028 * v, { attack: 2.2, release: 0.5 })); return void air(3, 0.16, 3000, { to: 240, attack: 2.2 });
      case 'heart': this.hit('frame', t, 0.8 * v, 0.55); return this.hit('frame', t + 0.19, 0.55 * v, 0.48);
      case 'whisper': for (let i = 0; i < 9; i++) air(rand(0.08, 0.2), 0.08, rand(1700, 4300), { q: 5, attack: 0.03, pan: rand(-0.9, 0.9) }, i * 0.12 + Math.random() * 0.05); return;
      case 'breath': air(0.9, 0.06, 900, { to: 500, q: 1.6, attack: 0.4 }); return void air(1.1, 0.05, 520, { to: 340, q: 1.6, attack: 0.3 }, 1);
      case 'taken': this.duck(t, 2, 0.05); this.hit('boom', t, 0.9 * soft); for (const n of [70, 71, 76, 77, 82]) this.note('strings', n, t, 0.9, 0.16 * v * soft, { attack: 0.004, release: 0.5, to: n - 9 }); return void air(1.1, 0.42 * soft, 2600, { to: 180, q: 0.6 });
      case 'grabbed': drum('taiko', 0.7 * soft, 0.9); air(0.4, 0.4 * soft, 240, { to: 1500, q: 0.8 }); for (const n of [62, 63]) this.note('strings', n, t, 0.35, 0.16 * v * soft, { attack: 0.005, release: 0.2, to: n - 5 }); return;
      case 'freed': air(0.3, 0.2, 700, { to: 2600 }); return both([69, 76, 81], 0.05, 0.2);
      case 'perfect': run('box', [81, 85, 88, 93, 97], 0.035, 0.22, 0.8); return chord('strings', [69, 76], 0.5, 0.07, 0.04);
      case 'sent': air(1.6, 0.26, 400, { to: 3400, attack: 0.5 }); both([57, 64, 69, 73, 76, 81], 0.09, 0.2, 0.3); return chord('brass', [57, 64], 0.9, 0.1, 0.1, 0.3, 1600);
      case 'chase': this.hit('boom', t, 1); chord('brass', [45, 46, 52], 1.3, 0.24 * soft, 0.3, 0, 1800); for (const n of [57, 58, 63]) this.note('strings', n, t, 1.7, 0.13 * v * soft, { attack: 0.4, to: n + 9, release: 0.1 }); return void air(1.8, 0.34, 300, { to: 3200, attack: 1.4 });
      case 'escaped': this.hit('boom', t, 0.9); drum('wood', 0.8, 0.35); air(0.5, 0.5, 900, { to: 120 }); chord('strings', [57, 64, 69, 73], 1.8, 0.1, 0.5, 0.5); return both([57, 64, 69, 73], 0.11, 0.18, 0.6);
      case 'dragged': air(1.6, 0.38 * soft, 420, { to: 1500, q: 0.7, attack: 0.05 }); for (const n of [63, 64, 70]) this.note('strings', n, t, 0.9, 0.13 * v * soft, { attack: 0.01, to: n - 8, release: 0.4 }); return drum('taiko', 0.7, 0.8);
      case 'unmask': air(0.5, 0.34, 700, { to: 3600, attack: 0.3 }); for (const n of [64, 65]) this.note('strings', n, t, 0.5, 0.15 * v * soft, { to: n + 12, attack: 0.05 }); return drum('taiko', 0.6, 1, 0.45);
      case 'flash': air(0.9, 0.45, 5200, { to: 700, q: 0.5 }); drum('taiko', 0.4, 1.3); return both([76, 81, 88, 93], 0.02, 0.22);
      case 'strike': drum('taiko', 0.6, 1.3); sine(520, 0.22, 0.24, { to: 140 }); air(0.3, 0.34, 3200, { to: 500 }); return run('box', [88], 0, 0.14, 0.3);
      case 'blackout': air(0.35, 0.36, 1700, { to: 160 }); this.duck(t, 1.2, 0.15); return this.hit('boom', t + 0.08, 0.7 * v);
      case 'croak': for (const o of [0, 0.26]) sine(190, 0.16, 0.24, { type: 'square', to: 120, cut: 760 }, o); return;
      case 'boon': this.duck(t, 1.6, 0.4); both([57, 61, 64, 69, 76], 0.09, 0.2); return chord('choir', [57, 64, 73], 1.4, 0.09, 0.4);
      case 'press': drum('frame', 0.3, 1.4); return run('harp', [69 + [0, 4, 7][Math.floor(Math.random() * 3)]], 0, 0.3, 0.7);
      case 'wrong': drum('taiko', 0.4, 1.1); return [57, 58].forEach((n) => this.note('brass', n, t, 0.3, 0.16 * v, { to: n - 1.5, cut: 900, attack: 0.02, pan }));
      case 'chime': return [69, 76, 81].forEach((n, i) => this.note('bell', key(n), t + i * 0.03, 2, 0.17 * v, { pan }));
      case 'haunt': return [74, 77, 80].forEach((n, i) => this.note('flute', n, t + i * 0.08, 0.5, 0.12 * v, { to: n + 5, pan, attack: 0.1 }));
      case 'flame': air(0.8, 0.32, 420, { to: 3000, attack: 0.08 }); crackle(7, 0.6, 0.15); return both([69, 73, 76, 81], 0.06, 0.16);
      case 'slip': return run('box', [73, 69, 76, 81], 0.05, 0.2, 0.4);
      case 'thud': drum('frame', 0.55, 0.9); air(0.1, 0.12, 2400, { q: 3 }); return void sine(1700, 0.24, 0.035, { to: 1500 });
      case 'ui': return void air(0.09, 0.1, 2400, { to: 1000 });
    }
  }
}
/** Moves a note by octaves until it sits in the twelve above `from`. */
function fold(m: number, from: number): number {
  if (!from) return m;
  while (m < from) m += 12;
  while (m >= from + 12) m -= 12;
  return m;
}
