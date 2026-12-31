import {
  PROTOCOL_VERSION, applySnapshot, createGame, packCmd, type Cmd, type Emote, type ErrorCode, type GameEvent, type GameView, type LobbyInfo,
  type Difficulty, type PingKind, type Region, type Role, type ServerMsg,
} from '@lantern/shared';
import { REALTIME, guest, saveRoute, savedHat, savedName, savedRoute, savedSkin, type Route } from '@/lib/api';

/** What the Phaser scene needs, whether the world runs on the server or in this tab. */
export interface Source {
  view: GameView;
  you: number;
  /** True when moves must be predicted ahead of the server. */
  remote: boolean;
  events: GameEvent[];
  /** Set by the scene; called after each new state. */
  onState: (() => void) | null;
  /** Called 20 times a second with this keeper's input. Returns true if the server will acknowledge it. */
  tick(cmd: Cmd): boolean;
  ping(kind: PingKind, x: number, y: number): void;
  /** Puts a mark over this keeper that says what they need. */
  need(): void;
  /** Seconds between doing something here and seeing its effect. */
  lag(): number;
  emote(e: Emote): void;
  /** Chooses one of three gifts at a campfire. */
  vote(option: number): void;
  /** Chooses which place to go to, at the fire or on the way. */
  site(i: number): void;
}

export type Status = 'connecting' | 'lobby' | 'playing' | 'over' | 'lost' | 'refused';
export type Over = Extract<ServerMsg, { t: 'over' }>;
export interface RoomState { status: Status; lobby: LobbyInfo | null; you: number; error: ErrorCode | 'offline' | null; over: Over | null; retryIn: number; round: number; rtt: number }

/** Relays live for at most five minutes, so a fresh one takes over a little earlier. */
const RELAY_RENEW = 270_000;
/** A direct line that has not opened by now is not going to. */
const OPEN_WITHIN = 5000;

const TEST_LAG = typeof window === 'undefined' ? 0 : Math.min(400, Number(new URLSearchParams(window.location.search).get('lag') ?? 0) || 0);

/** Keeps one room connection alive through lobby, play and results, and reconnects without losing the seat. */
export class RoomClient implements Source {
  view!: GameView;
  you = -1;
  remote = true;
  events: GameEvent[] = [];
  onState: (() => void) | null = null;
  state: RoomState = { status: 'connecting', lobby: null, you: -1, error: null, over: null, retryIn: 0, round: 0, rtt: 0 };
  private ws: WebSocket | null = null;
  private subs = new Set<() => void>();
  private closed = false;
  private tries = 0;
  private lostAt = 0;
  private batch: Cmd[] = [];
  private last: Cmd | null = null;
  private beat = 0;
  private beatAt = 0;
  private retry = 0;
  private welcomed = false;
  private route: Route = 'direct';
  private opened = false;
  /** The relay that is about to take over from the current one. */
  private next: WebSocket | null = null;
  private renewal = 0;
  private patience = 0;
  private mismatchAt = 0;

  constructor(readonly code: string) {
    this.route = savedRoute();
  }
  private address(): string {
    return this.route === 'relay' ? `${window.location.origin.replace(/^http/, 'ws')}/api/relay/${this.code}` : `${REALTIME.replace(/^http/, 'ws')}/rooms/${this.code}/ws`;
  }

  subscribe = (f: () => void): (() => void) => {
    this.subs.add(f);
    return () => this.subs.delete(f);
  };
  get = (): RoomState => this.state;
  private set(p: Partial<RoomState>): void {
    this.state = { ...this.state, ...p };
    this.subs.forEach((f) => f());
  }

  async connect(): Promise<void> {
    if (this.closed) return;
    let token: string;
    try {
      token = (await guest()).token;
    } catch {
      return this.again();
    }
    if (this.closed) return;
    const ws = new WebSocket(this.address());
    this.ws = ws;
    this.welcomed = false;
    this.opened = false;
    window.clearTimeout(this.patience);
    this.patience = window.setTimeout(() => !this.opened && this.gone(ws), OPEN_WITHIN);
    this.wire(ws, token);
  }

  private wire(ws: WebSocket, token: string): void {
    ws.onopen = () => {
      if (ws === this.ws) this.opened = true;
      const [rk, soft] = this.key();
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token, name: savedName(), rk, soft, skin: savedSkin(), hat: savedHat() }));
      if (ws !== this.ws) return;
      window.clearInterval(this.beat);
      this.beat = window.setInterval(() => {
        const line = this.ws;
        if (!line || line.readyState !== WebSocket.OPEN) return;
        // No answer to the last beat means the line is dead even if the browser has not noticed.
        if (this.beatAt && performance.now() - this.beatAt > 7000) return this.gone(line);
        if (!this.beatAt) {
          this.beatAt = performance.now();
          line.send('p');
        }
      }, 4000);
    };
    ws.onmessage = (e) => {
      if (e.data === 'o') {
        this.state.rtt = Math.round(performance.now() - this.beatAt) + TEST_LAG;
        this.beatAt = 0;
        return;
      }
      if (TEST_LAG) window.setTimeout(() => this.receive(ws, e.data as string), TEST_LAG / 2);
      else this.receive(ws, e.data as string);
    };
    ws.onclose = (e) => this.gone(ws, e.code);
  }

  /** The line is lost. Never waits for a goodbye, because a dead network will not send one. */
  private gone(ws: WebSocket, code = 0): void {
    if (this.next === ws) {
      this.next = null;
      // The takeover failed. If the old line is still up, try again shortly; otherwise reconnect as usual.
      if (this.ws) this.renewLater(8000);
      else if (!this.closed) this.again();
      return;
    }
    if (this.ws !== ws) return;
    if (this.next) {
      // The old relay ended a moment before the new one was ready.
      this.ws = null;
      return;
    }
    window.clearTimeout(this.patience);
    window.clearTimeout(this.renewal);
    window.clearInterval(this.beat);
    this.beatAt = 0;
    this.ws = null;
    ws.onmessage = ws.onclose = null;
    if (ws.readyState < WebSocket.CLOSING) ws.close();
    if (this.closed || this.state.status === 'refused') return;
    if (code === 4001) return this.set({ status: 'refused', error: 'bad' });
    if (!this.opened) {
      // It never opened at all: this network may block that way in, so take the other one at once.
      const first = this.tries === 0;
      this.route = this.route === 'direct' ? 'relay' : 'direct';
      if (first && !this.lostAt) {
        this.tries = 1;
        void this.connect();
        return;
      }
    }
    this.again();
  }

  private renewLater(ms: number): void {
    window.clearTimeout(this.renewal);
    this.renewal = window.setTimeout(() => void this.renew(), ms);
  }
  /** Opens a second relay and lets it take the seat before the first one runs out, so play never pauses. */
  private async renew(): Promise<void> {
    if (this.closed || !this.ws || this.next) return;
    try {
      const { token } = await guest();
      if (this.closed || !this.ws) return;
      const ws = new WebSocket(this.address());
      this.next = ws;
      this.wire(ws, token);
      window.setTimeout(() => this.next === ws && this.gone(ws), OPEN_WITHIN * 2);
    } catch {
      this.renewLater(8000);
    }
  }

  private again(): void {
    if (this.closed) return;
    if (!this.lostAt) this.lostAt = Date.now();
    this.tries++;
    if (Date.now() - this.lostAt > 75_000) return this.set({ status: 'refused', error: 'offline' });
    const wait = Math.min(5000, 400 * 1.7 ** (this.tries - 1));
    this.set({ status: this.state.lobby ? 'lost' : 'connecting', retryIn: Math.ceil(wait / 1000) });
    window.clearTimeout(this.retry);
    this.retry = window.setTimeout(() => void this.connect(), wait);
  }

  /** A soft key comes from an earlier tab; the server only honours it if that place is empty. */
  private key(): [string | null, boolean] {
    try {
      const mine = sessionStorage.getItem(`lk.rk.${this.code}`);
      if (mine) return [mine, false];
      return [localStorage.getItem(`lk.rk.${this.code}`), true];
    } catch {
      return [null, false];
    }
  }

  private receive(ws: WebSocket, text: string): void {
    const m = JSON.parse(text) as ServerMsg;
    if (this.next === ws && m.t === 'welcome') {
      const old = this.ws;
      this.next = null;
      this.ws = ws;
      this.beatAt = 0;
      if (old) {
        old.onclose = old.onmessage = null;
        old.close(1000);
      }
    }
    if (this.ws !== ws) return;
    switch (m.t) {
      case 'welcome':
        this.you = m.you;
        this.tries = 0;
        this.lostAt = 0;
        this.welcomed = true;
        this.mismatchAt = 0;
        // Written only when it changes, so a relay is given up after a few hours and the direct line gets another chance.
        if (savedRoute() !== this.route) saveRoute(this.route);
        if (this.route === 'relay') this.renewLater(RELAY_RENEW);
        try {
          sessionStorage.setItem(`lk.rk.${this.code}`, m.rk);
          localStorage.setItem(`lk.rk.${this.code}`, m.rk);
        } catch {
          // Reconnecting still works while this page stays open.
        }
        if (this.state.status === 'playing' && m.playing) this.set({ lobby: m.lobby, you: m.you });
        else if (this.state.status === 'over' && !this.wantLobby) this.set({ lobby: m.lobby, you: m.you });
        else this.set({ status: m.playing ? 'connecting' : 'lobby', lobby: m.lobby, you: m.you, error: null, over: null });
        break;
      case 'lobby':
        // Friends may already be back at the fire; this keeper stays on the results until they choose to go.
        this.set({ lobby: m.lobby, ...(this.state.status === 'over' && m.lobby.phase === 'lobby' && this.wantLobby ? { status: 'lobby', over: null } : {}) });
        break;
      case 'start': {
        const { level, ...rest } = createGame(m.region, m.seed, m.seats, undefined, m.hunter, m.difficulty);
        const fresh = !this.view || this.view.level.seed !== m.seed || this.view.level.region !== m.region;
        this.view = { ...rest, level };
        this.batch = [];
        this.last = null;
        this.set({ status: 'playing', over: null, round: this.state.round + (fresh || this.state.round === 0 ? 1 : 0) });
        break;
      }
      case 's':
        if (!this.view) return;
        applySnapshot(this.view, m.d);
        if (m.d.e) this.events.push(...m.d.e);
        this.onState?.();
        break;
      case 'over':
        this.wantLobby = false;
        this.set({ over: m, status: 'over' });
        break;
      case 'err':
        // Just after an update a room may still run the old server for a moment. Keep knocking before asking for a reload.
        if (m.code === 'version') {
          this.mismatchAt ||= Date.now();
          if (Date.now() - this.mismatchAt < 40_000) return this.gone(ws);
        }
        this.set({ status: 'refused', error: m.code });
        break;
    }
  }
  private wantLobby = false;

  private send(o: unknown): void {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const text = JSON.stringify(o);
    if (TEST_LAG) window.setTimeout(() => ws.readyState === WebSocket.OPEN && ws.send(text), TEST_LAG / 2);
    else ws.send(text);
  }

  /** Commands are grouped in pairs, and nothing is sent while a keeper stands still. */
  tick(cmd: Cmd): boolean {
    const p = this.last;
    const still = !cmd.mx && !cmd.my && !cmd.btn;
    if (p && still && !p.mx && !p.my && !p.btn && Math.abs(cmd.aim - p.aim) < 0.12) {
      this.flush();
      return false;
    }
    const edge = !p || p.btn !== cmd.btn;
    this.last = cmd;
    this.batch.push(cmd);
    if (edge || this.batch.length >= 2) this.flush();
    return this.ws !== null;
  }
  private flush(): void {
    if (!this.batch.length) return;
    this.send({ t: 'in', c: this.batch.map(packCmd) });
    this.batch = [];
  }

  ping(kind: PingKind, x: number, y: number): void {
    this.send({ t: 'ping', kind, x: Math.round(x), y: Math.round(y) });
  }
  need(): void {
    this.send({ t: 'need' });
  }
  lag(): number {
    // The trip there and back, and the moment a command waits for its turn.
    return Math.min(0.45, this.state.rtt / 1000 + 0.07);
  }
  emote(e: Emote): void {
    this.send({ t: 'emote', e });
  }
  vote(i: number): void {
    this.send({ t: 'vote', i });
  }
  site(i: number): void {
    this.send({ t: 'site', i });
  }
  hat(hat: string): void {
    this.send({ t: 'hat', hat });
  }
  tallow(on: boolean): void {
    this.send({ t: 'tallow', on });
  }
  role(role: Role): void {
    this.send({ t: 'role', role });
  }
  ready(ready: boolean): void {
    this.send({ t: 'ready', ready });
  }
  region(region: Region): void {
    this.send({ t: 'region', region });
  }
  difficulty(difficulty: Difficulty): void {
    this.send({ t: 'difficulty', difficulty });
  }
  name(name: string): void {
    this.send({ t: 'name', name });
  }
  skin(skin: string): void {
    this.send({ t: 'skin', skin });
  }
  playAgain(): void {
    this.wantLobby = true;
    if (this.state.lobby?.phase === 'lobby') this.set({ status: 'lobby', over: null });
    else this.send({ t: 'again' });
  }
  leave(): void {
    if (this.welcomed) this.send({ t: 'leave' });
    try {
      sessionStorage.removeItem(`lk.rk.${this.code}`);
      localStorage.removeItem(`lk.rk.${this.code}`);
    } catch {
      // Nothing to forget.
    }
    this.close();
  }
  close(): void {
    this.closed = true;
    window.clearInterval(this.beat);
    window.clearTimeout(this.retry);
    window.clearTimeout(this.patience);
    window.clearTimeout(this.renewal);
    this.next?.close(1000);
    this.next = null;
    this.ws?.close(1000);
    this.ws = null;
  }
  /** Used by tests to cut the line without warning. */
  cut(): void {
    if (this.ws) this.gone(this.ws);
  }
}
