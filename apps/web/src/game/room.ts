import {
  PROTOCOL_VERSION, applySnapshot, createGame, packCmd, type Cmd, type Emote, type ErrorCode, type GameEvent, type GameView, type LobbyInfo,
  type PingKind, type Region, type Role, type ServerMsg,
} from '@lantern/shared';
import { REALTIME, guest, savedName, savedSkin } from '@/lib/api';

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
  emote(e: Emote): void;
}

export type Status = 'connecting' | 'lobby' | 'playing' | 'over' | 'lost' | 'refused';
export type Over = Extract<ServerMsg, { t: 'over' }>;
export interface RoomState { status: Status; lobby: LobbyInfo | null; you: number; error: ErrorCode | 'offline' | null; over: Over | null; retryIn: number; round: number; rtt: number }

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

  constructor(readonly code: string) {}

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
    const ws = new WebSocket(`${REALTIME.replace(/^http/, 'ws')}/rooms/${this.code}/ws`);
    this.ws = ws;
    this.welcomed = false;
    ws.onopen = () => {
      const [rk, soft] = this.key();
      this.send({ t: 'hello', v: PROTOCOL_VERSION, token, name: savedName(), rk, soft, skin: savedSkin() });
      window.clearInterval(this.beat);
      this.beat = window.setInterval(() => {
        if (ws.readyState !== WebSocket.OPEN) return;
        // No answer to the last beat means the line is dead even if the browser has not noticed.
        if (this.beatAt && performance.now() - this.beatAt > 7000) return this.gone(ws);
        if (!this.beatAt) {
          this.beatAt = performance.now();
          ws.send('p');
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
    if (this.ws !== ws) return;
    window.clearInterval(this.beat);
    this.beatAt = 0;
    this.ws = null;
    ws.onmessage = ws.onclose = null;
    if (ws.readyState < WebSocket.CLOSING) ws.close();
    if (this.closed || this.state.status === 'refused') return;
    if (code === 4001) return this.set({ status: 'refused', error: 'bad' });
    this.again();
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
    if (this.ws !== ws) return;
    const m = JSON.parse(text) as ServerMsg;
    switch (m.t) {
      case 'welcome':
        this.you = m.you;
        this.tries = 0;
        this.lostAt = 0;
        this.welcomed = true;
        try {
          sessionStorage.setItem(`lk.rk.${this.code}`, m.rk);
          localStorage.setItem(`lk.rk.${this.code}`, m.rk);
        } catch {
          // Reconnecting still works while this page stays open.
        }
        this.set({ status: m.playing ? 'connecting' : 'lobby', lobby: m.lobby, you: m.you, error: null, over: null });
        break;
      case 'lobby':
        // Friends may already be back at the fire; this keeper stays on the results until they choose to go.
        this.set({ lobby: m.lobby, ...(this.state.status === 'over' && m.lobby.phase === 'lobby' && this.wantLobby ? { status: 'lobby', over: null } : {}) });
        break;
      case 'start': {
        const { level, ...rest } = createGame(m.region, m.seed, m.seats);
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
  emote(e: Emote): void {
    this.send({ t: 'emote', e });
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
    this.ws?.close(1000);
    this.ws = null;
  }
  /** Used by tests to cut the line without warning. */
  cut(): void {
    if (this.ws) this.gone(this.ws);
  }
}
