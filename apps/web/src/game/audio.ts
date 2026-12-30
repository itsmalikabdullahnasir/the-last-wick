import type { Region } from '@lantern/shared';
import { getSettings, onSettings } from '@/lib/settings';

type Fx =
  | 'step' | 'throw' | 'catch' | 'pickup' | 'drop' | 'feed' | 'refuse' | 'wisp' | 'revive' | 'solved' | 'banish' | 'lunge' | 'snuff' | 'plank' | 'memory' | 'grab' | 'flask'
  | 'ember' | 'weaver' | 'warden' | 'moth' | 'bosswake' | 'bosshit' | 'bossdaze' | 'bossdown' | 'bosscharge' | 'drift' | 'ping' | 'emote' | 'won' | 'lost' | 'bell' | 'ui' | 'hush' | 'heart' | 'whisper' | 'taken' | 'grabbed' | 'freed' | 'perfect' | 'sent' | 'thud' | 'chase' | 'escaped' | 'dragged' | 'unmask' | 'flash' | 'strike' | 'blackout' | 'croak' | 'breath' | 'boon' | 'press' | 'wrong' | 'chime' | 'haunt' | 'flame' | 'shout' | 'slip';

const MOOD: Record<Region | 'menu', { root: number; scale: number[]; bpm: number; pad: OscillatorType; pluck: OscillatorType; dark: number }> = {
  menu: { root: 50, scale: [0, 3, 5, 7, 10], bpm: 58, pad: 'triangle', pluck: 'sine', dark: 900 },
  forest: { root: 45, scale: [0, 2, 3, 7, 9], bpm: 70, pad: 'triangle', pluck: 'triangle', dark: 1100 },
  library: { root: 43, scale: [0, 2, 3, 5, 7, 10], bpm: 54, pad: 'sine', pluck: 'sine', dark: 700 },
  carnival: { root: 46, scale: [0, 2, 4, 6, 7, 11], bpm: 84, pad: 'triangle', pluck: 'square', dark: 1300 },
  cellar: { root: 41, scale: [0, 1, 3, 7, 8], bpm: 48, pad: 'sine', pluck: 'triangle', dark: 620 },
  mountain: { root: 48, scale: [0, 2, 4, 7, 11], bpm: 62, pad: 'sawtooth', pluck: 'sine', dark: 1500 },
};
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Everything you hear is synthesised here, so there are no audio files to load or license. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: BiquadFilterNode;
  private music!: GainNode;
  private fx!: GainNode;
  private verb!: ConvolverNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private next = 0;
  private beat = 0;
  private mood: Region | 'menu' = 'menu';
  private walk = 0;
  private off: () => void;
  tension = 0;
  private hunted = false;

  constructor() {
    this.off = onSettings(() => this.levels());
  }
  /** Browsers only allow sound after a tap or key press. */
  start(mood: Region | 'menu'): void {
    this.mood = mood;
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.connect(c.destination);
    this.out = c.createBiquadFilter();
    this.out.type = 'lowpass';
    this.out.frequency.value = 16000;
    this.out.Q.value = 0.4;
    this.out.connect(comp);
    this.music = c.createGain();
    this.fx = c.createGain();
    this.verb = c.createConvolver();
    const len = c.sampleRate * 2.6;
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    this.verb.buffer = ir;
    const wet = c.createGain();
    wet.gain.value = 0.5;
    this.verb.connect(wet).connect(this.out);
    this.music.connect(this.out);
    this.music.connect(this.verb);
    this.fx.connect(this.out);
    this.fx.connect(this.verb);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    this.levels();
    this.next = c.currentTime + 0.2;
    this.timer = window.setInterval(() => this.compose(), 180);
  }
  private levels(): void {
    if (!this.ctx) return;
    const s = getSettings();
    this.music.gain.setTargetAtTime(s.music * (this.hunted ? 0.04 : 0.5), this.ctx.currentTime, this.hunted ? 0.7 : 0.4);
    this.fx.gain.setTargetAtTime(s.effects * 0.9, this.ctx.currentTime, 0.05);
  }
  /** While Tallow walks, the music stops. Silence is his. */
  hunt(on: boolean): void {
    if (this.hunted === on) return;
    this.hunted = on;
    this.levels();
  }
  /** 0 = in the light, 1 = nearly gone. The world sounds as if heard under water. */
  muffle(v: number): void {
    if (!this.ctx) return;
    this.out.frequency.setTargetAtTime(16000 * (1 - v) ** 2.4 + 320, this.ctx.currentTime, 0.18);
  }
  suspend(on: boolean): void {
    if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume());
  }
  stop(): void {
    window.clearInterval(this.timer);
    this.off();
    void this.ctx?.close();
    this.ctx = null;
  }

  private tone(f: number, at: number, dur: number, vol: number, o: { type?: OscillatorType; to?: number; bus?: AudioNode; attack?: number; cut?: number; pan?: number } = {}): void {
    const c = this.ctx!;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(f, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + (o.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let node: AudioNode = osc;
    if (o.cut) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.cut;
      node = osc.connect(lp);
    }
    if (o.pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = o.pan;
      node = node.connect(p);
    }
    node.connect(g).connect(o.bus ?? this.fx);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }
  private hiss(at: number, dur: number, vol: number, f: number, o: { to?: number; q?: number; type?: BiquadFilterType; attack?: number; bus?: AudioNode } = {}): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const b = c.createBiquadFilter();
    b.type = o.type ?? 'bandpass';
    b.Q.value = o.q ?? 1;
    b.frequency.setValueAtTime(f, at);
    if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + (o.attack ?? 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(b).connect(g).connect(o.bus ?? this.fx);
    s.start(at, Math.random() * 0.5);
    s.stop(at + dur + 0.05);
  }

  private compose(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const m = MOOD[this.mood];
    const spb = 60 / (m.bpm * (1 + this.tension * 0.35));
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.5) {
      const t = this.next;
      const bar = Math.floor(this.beat / 8);
      if (this.beat % 8 === 0) {
        const deg = [0, 3, 1, 4][bar % 4] % m.scale.length;
        for (const [i, k] of [0, 2, 4].entries()) {
          const n = m.root + m.scale[(deg + k) % m.scale.length] + (deg + k >= m.scale.length ? 12 : 0);
          for (const d of [-0.05, 0.05]) this.tone(hz(n + d + (i ? 12 : 0)), t, spb * 9.5, 0.05, { type: m.pad, attack: spb * 3, bus: this.music, cut: m.dark * (1 + this.tension) });
        }
        this.tone(hz(m.root - 12 + m.scale[deg]), t, spb * 8, 0.09, { type: 'sine', attack: 0.4, bus: this.music });
      }
      if (Math.random() < 0.42 + this.tension * 0.2) {
        this.walk = Math.max(-3, Math.min(7, this.walk + Math.round((Math.random() - 0.5) * 4)));
        const L = m.scale.length;
        const deg = ((this.walk % L) + L) % L;
        this.tone(hz(m.root + 24 + m.scale[deg] + 12 * Math.floor(this.walk / L)), t + (this.beat % 2 ? 0.02 : 0), 1.7, 0.06, { type: m.pluck, bus: this.music, pan: (Math.random() - 0.5) * 0.8 });
      }
      if (this.mood === 'mountain' && this.beat % 4 === 2) this.hiss(t, spb * 4, 0.035, 500, { to: 1400, q: 2, attack: spb * 2, bus: this.music });
      if (this.mood === 'library' && Math.random() < 0.22) this.tone(700 + Math.random() * 500, t, 0.2, 0.025, { to: 1700, bus: this.music });
      if (this.mood === 'forest' && Math.random() < 0.08) for (let i = 0; i < 3; i++) this.tone(2100 + Math.random() * 300, t + i * 0.09, 0.08, 0.014, { to: 2700, bus: this.music });
      if (this.tension > 0.45) {
        this.tone(68, t, 0.24, 0.24 * this.tension, { to: 38, bus: this.music });
        if (this.beat % 2) this.hiss(t, 0.09, 0.05, 5200, { type: 'highpass', bus: this.music });
      }
      this.beat++;
      this.next += spb;
    }
  }

  /** `near` 0..1 is how close it is; `pan` -1..1 is where. */
  play(name: Fx, near = 1, pan = 0): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || near <= 0.03) return;
    const t = c.currentTime + 0.005;
    const v = near;
    const chime = (notes: number[], gap = 0.08, vol = 0.16, dur = 0.9) => notes.forEach((n, i) => this.tone(hz(n), t + i * gap, dur, vol * v, { type: 'triangle', pan }));
    switch (name) {
      case 'step': return this.hiss(t, 0.07, 0.05 * v, 500 + Math.random() * 300, { q: 0.8 });
      case 'throw': return this.hiss(t, 0.35, 0.22 * v, 500, { to: 2200, q: 1.4 });
      case 'catch': this.tone(300, t, 0.12, 0.2 * v, { to: 520, pan }); return chime([76, 83], 0.05, 0.13);
      case 'pickup': return chime([64, 71], 0.06, 0.14);
      case 'drop': return this.tone(190, t, 0.2, 0.25 * v, { to: 90, pan });
      case 'flask': return chime([79, 84], 0.05, 0.09, 0.4);
      case 'feed': this.hiss(t, 0.6, 0.2 * v, 900, { to: 3200, attack: 0.05 }); return chime([57, 64, 69, 76], 0.05, 0.13);
      case 'refuse': return this.tone(150, t, 0.13, 0.16 * v, { type: 'square', to: 120, cut: 600 });
      case 'plank': this.tone(240, t, 0.08, 0.3 * v, { type: 'square', to: 130, cut: 900 }); return this.hiss(t, 0.06, 0.2 * v, 1500);
      case 'memory': return chime([72, 76, 79, 83, 88], 0.09, 0.12, 1.6);
      case 'grab': return this.hiss(t, 0.18, 0.18 * v, 300, { to: 160 });
      case 'wisp': return [0, 1, 2].forEach((i) => this.tone(hz(72 - i * 5), t + i * 0.16, 1.2, 0.15 * v, { to: hz(66 - i * 5), pan }));
      case 'revive': return chime([60, 67, 72, 76, 79], 0.08, 0.16, 1.3);
      case 'solved': return chime([57, 61, 64, 69, 73, 76], 0.07, 0.14, 2);
      case 'banish': this.hiss(t, 0.5, 0.22 * v, 2600, { to: 300 }); return this.tone(420, t, 0.4, 0.1 * v, { to: 90, type: 'sawtooth', cut: 900 });
      case 'lunge': return this.hiss(t, 0.8, 0.3 * v, 300, { to: 1700, q: 3, attack: 0.3 });
      case 'snuff': this.hiss(t, 0.5, 0.4 * v, 1600, { to: 250 }); return this.tone(110, t, 0.5, 0.3 * v, { to: 45 });
      case 'ember': return this.hiss(t, 0.4, 0.24 * v, 700, { to: 2600 });
      case 'weaver': return chime([69, 74, 78, 81], 0.045, 0.1, 0.7);
      case 'warden': this.tone(130, t, 0.6, 0.4 * v, { to: 55 }); return this.hiss(t, 0.5, 0.25 * v, 900, { to: 200 });
      case 'moth': for (let i = 0; i < 7; i++) this.hiss(t + i * 0.045, 0.05, 0.12 * v, 1800 + i * 160); return chime([84, 88, 91], 0.09, 0.07);
      case 'bosswake': this.tone(82, t, 2.4, 0.4 * v, { type: 'sawtooth', to: 41, cut: 380, attack: 0.4 }); return this.hiss(t, 2, 0.2 * v, 200, { to: 600, attack: 0.8 });
      case 'bosscharge': return this.hiss(t, 0.9, 0.35 * v, 180, { to: 700, q: 0.7 });
      case 'bossdaze': return chime([45, 52, 57, 64], 0.05, 0.2, 1.4);
      case 'bosshit': this.tone(160, t, 0.7, 0.4 * v, { type: 'sawtooth', to: 50, cut: 900 }); return chime([52, 59, 64, 71], 0.06, 0.16, 1.5);
      case 'bossdown': return chime([45, 52, 57, 61, 64, 69, 73, 76], 0.13, 0.17, 3);
      case 'bell': this.tone(hz(64), t, 2.4, 0.2 * v, { pan }); return this.tone(hz(64) * 2.76, t, 1.2, 0.08 * v, { pan });
      case 'drift': return this.hiss(t, 0.9, 0.16 * v, 1400, { to: 400, attack: 0.2 });
      case 'ping': return chime([81, 86], 0.07, 0.12, 0.35);
      case 'emote': return chime([76, 79], 0.06, 0.08, 0.3);
      case 'won': return chime([45, 57, 64, 69, 73, 76, 81, 85, 88], 0.17, 0.18, 4);
      case 'lost': return [57, 53, 50, 45].forEach((n, i) => this.tone(hz(n), t + i * 0.42, 2.4, 0.2, { type: 'triangle' }));
      case 'hush':
        this.tone(55, t, 3.4, 0.34 * v, { type: 'sawtooth', to: 49, cut: 260, attack: 1.6 });
        this.tone(58.5, t, 3.4, 0.26 * v, { type: 'sawtooth', to: 50, cut: 240, attack: 1.8 });
        return this.hiss(t, 3, 0.16 * v, 3000, { to: 240, attack: 2.2 });
      case 'heart':
        this.tone(62, t, 0.16, 0.5 * v, { to: 38 });
        return this.tone(54, t + 0.19, 0.2, 0.38 * v, { to: 34 });
      case 'whisper':
        for (let i = 0; i < 7; i++) this.hiss(t + i * 0.13 + Math.random() * 0.05, 0.1 + Math.random() * 0.1, 0.07 * v, 1700 + Math.random() * 2600, { q: 5, attack: 0.03 });
        return;
      case 'taken': {
        const soft = getSettings().scares === 'gentle' ? 0.35 : 1;
        for (const f of [233, 247, 262, 370, 392]) this.tone(f, t, 1.3, 0.13 * v * soft, { type: 'sawtooth', to: f * 0.42, cut: 2400 });
        return this.hiss(t, 1.1, 0.42 * v * soft, 2600, { to: 180, q: 0.6 });
      }
      case 'grabbed': {
        const soft = getSettings().scares === 'gentle' ? 0.45 : 1;
        this.hiss(t, 0.4, 0.4 * v * soft, 240, { to: 1500, q: 0.8 });
        return this.tone(196, t, 0.5, 0.26 * v * soft, { type: 'sawtooth', to: 70, cut: 1100 });
      }
      case 'freed': return chime([64, 71, 76], 0.05, 0.15, 0.7);
      case 'perfect': return chime([84, 88, 91, 96], 0.04, 0.13, 0.9);
      case 'sent': this.hiss(t, 1.6, 0.24 * v, 400, { to: 3400, attack: 0.5 }); return chime([52, 57, 64, 69, 76], 0.1, 0.15, 2);
      case 'chase':
        for (const f of [98, 104, 147]) this.tone(f, t, 2.2, 0.24 * v, { type: 'sawtooth', to: f * 1.5, cut: 1500, attack: 0.5 });
        return this.hiss(t, 2, 0.3 * v, 300, { to: 3200, attack: 1.4 });
      case 'escaped': this.tone(70, t, 0.7, 0.6 * v, { to: 32 }); this.hiss(t, 0.5, 0.45 * v, 900, { to: 120 }); return [57, 64, 69, 73].forEach((n, i) => this.tone(hz(n), t + 0.6 + i * 0.1, 1.6, 0.14 * v, { type: 'triangle' }));
      case 'dragged': {
        const soft = getSettings().scares === 'gentle' ? 0.4 : 1;
        this.hiss(t, 1.6, 0.36 * v * soft, 420, { to: 1500, q: 0.7, attack: 0.05 });
        for (const f of [311, 330, 466]) this.tone(f, t, 1.1, 0.12 * v * soft, { type: 'sawtooth', to: f * 0.6, cut: 2200 });
        return;
      }
      case 'unmask': this.hiss(t, 0.5, 0.34 * v, 700, { to: 3600, attack: 0.3 }); return this.tone(150, t, 0.5, 0.2 * v, { type: 'sawtooth', to: 420, cut: 1300 });
      case 'flash': this.hiss(t, 0.9, 0.45 * v, 5200, { to: 700, q: 0.5 }); return chime([76, 81, 88, 93], 0.02, 0.16, 1.4);
      case 'strike': this.tone(520, t, 0.22, 0.24 * v, { to: 140, pan }); return this.hiss(t, 0.3, 0.32 * v, 3200, { to: 500 });
      case 'blackout': this.hiss(t, 0.35, 0.34 * v, 1700, { to: 160 }); return this.tone(48, t + 0.1, 1.2, 0.34 * v, { to: 40 });
      case 'croak': for (const o of [0, 0.26]) this.tone(190, t + o, 0.16, 0.24 * v, { type: 'square', to: 120, cut: 760 }); return;
      case 'breath': this.hiss(t, 0.9, 0.06 * v, 900, { to: 500, q: 1.6, attack: 0.4 }); return this.hiss(t + 1, 1.1, 0.05 * v, 520, { to: 340, q: 1.6, attack: 0.3 });
      case 'boon': return chime([60, 64, 67, 72, 79], 0.09, 0.15, 1.8);
      case 'press': return chime([69 + Math.floor(Math.random() * 3) * 2], 0, 0.2, 0.8);
      case 'wrong': this.tone(138, t, 0.35, 0.24 * v, { type: 'square', to: 92, cut: 700 }); return this.tone(146, t, 0.35, 0.2 * v, { type: 'square', to: 97, cut: 700 });
      case 'chime': return chime([69, 76, 81], 0.03, 0.17, 1.9);
      case 'haunt': return [0, 1, 2].forEach((i) => this.tone(hz(74 + i * 3), t + i * 0.07, 0.6, 0.11 * v, { to: hz(79 + i * 3), pan }));
      case 'flame': this.hiss(t, 0.7, 0.24 * v, 600, { to: 3000, attack: 0.08 }); return chime([62, 69, 74, 81], 0.06, 0.12, 1.2);
      case 'shout': return chime([88, 88, 91], 0.09, 0.2, 0.3);
      case 'slip': return chime([72, 67, 74, 79], 0.05, 0.13, 0.6);
      case 'thud': this.tone(120, t, 0.16, 0.32 * v, { to: 58, pan }); return this.hiss(t, 0.12, 0.16 * v, 700, { to: 240 });
      case 'ui': return this.hiss(t, 0.08, 0.1, 2200, { to: 900 });
    }
  }
}
