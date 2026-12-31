import { DurableObject } from 'cloudflare:workers';
import {
  Bot, DT, MAX_PLAYERS, PROTOCOL_VERSION, askHelp, castPlan, castVote, MIN_PLAYERS, RECONNECT_SECONDS, ROLES, RateLimit, clamp, createGame, encodeSnapshot, levelFor, parseClient,
  reviveGame, serializeGame, signText, step, summarize, verifyGuest,
  type ClientMsg, type Cmd, type Difficulty, type ErrorCode, type GameState, type LobbyInfo, type Region, type Role, type RunReport, type SaveState, type ServerMsg,
} from '@lantern/shared';
import type { Env } from './env';

interface Seat {
  id: number;
  guest: string;
  rk: string;
  name: string;
  role: Role;
  skin: string;
  skins: string[];
  hat: string;
  hats: string[];
  /** Wants to play Tallow. At most one seat at a time. */
  tallow: boolean;
  ready: boolean;
  /** When the seat lost its connection, or 0 while connected. */
  leftAt: number;
}
interface Saved { code: string; region: Region; difficulty: Difficulty; phase: 'lobby' | 'play' | 'over'; seats: Seat[]; over?: ServerMsg; version?: number }
interface Link { seat: number }
interface Feed { queue: Cmd[]; last: Cmd | null; starve: number }

const idleCmd = (c: Cmd): Cmd => ({ ...c, mx: 0, my: 0, btn: 0 });

/** One live room: lobby, authoritative game loop and results. */
export class Room extends DurableObject<Env> {
  private room: Saved | null = null;
  private game: GameState | null = null;
  private loop: ReturnType<typeof setInterval> | null = null;
  private count: ReturnType<typeof setInterval> | null = null;
  private countdown: number | null = null;
  private clock = 0;
  private lag = 0;
  private sentRev = -1;
  private needFull = true;
  private savedAt = 0;
  private solved = 0;
  private feeds = new Map<number, Feed>();
  private bots = new Map<number, Bot>();
  private limits = new WeakMap<WebSocket, RateLimit>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Heartbeats are answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'o'));
    void ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<Saved>('room')) ?? null;
      const saved = await ctx.storage.get<string>('game');
      if (this.room && this.room.version !== PROTOCOL_VERSION) {
        // Saved by an older version of the rules: the people keep their places, the run starts over.
        this.room.version = PROTOCOL_VERSION;
        this.room.phase = 'lobby';
        delete this.room.over;
        this.room.difficulty ??= 'normal';
        for (const s of this.room.seats) Object.assign(s, { hat: s.hat ?? 'none', hats: s.hats ?? ['none'], tallow: false, ready: false });
        await ctx.storage.delete('game');
      }
      if (this.room?.phase === 'play') {
        if (saved) this.game = reviveGame(saved, levelFor);
        else this.room.phase = 'lobby';
        if (this.game && this.sockets().length) this.run();
      }
      // Everybody was ready when the object went to sleep: start counting again. People in a lobby send nothing that would.
      if (this.room?.phase === 'lobby' && this.sockets().length) this.lobbyChanged();
    });
  }

  /* ---------- called by the Worker ---------- */

  async open(code: string): Promise<boolean> {
    if (this.room) return false;
    this.room = { code, region: 'forest', difficulty: 'normal', phase: 'lobby', seats: [], version: PROTOCOL_VERSION };
    await this.persist();
    await this.ctx.storage.setAlarm(Date.now() + 120_000);
    return true;
  }

  async info(): Promise<{ code: string; players: number; running: boolean; full: boolean } | null> {
    if (!this.room) return null;
    return { code: this.room.code, players: this.room.seats.length, running: this.room.phase === 'play', full: this.room.seats.length >= MAX_PLAYERS };
  }

  override async fetch(): Promise<Response> {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ seat: -1 } satisfies Link);
    if (!this.room) this.refuse(pair[1], 'missing');
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /* ---------- socket events ---------- */

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const now = Date.now();
    let limit = this.limits.get(ws);
    if (!limit) this.limits.set(ws, (limit = new RateLimit(30, 60, now)));
    if (!limit.take(now)) {
      if (limit.strikes > 200) this.refuse(ws, 'rate');
      return;
    }
    const msg = parseClient(raw);
    if (!msg) {
      limit.strikes += 5;
      const link = ws.deserializeAttachment() as Link;
      if (link.seat < 0) this.refuse(ws, 'version');
      else if (limit.strikes > 200) this.refuse(ws, 'bad');
      return;
    }
    if (msg.t === 'hello') return this.hello(ws, msg);
    const seat = this.seatOf(ws);
    if (seat) await this.handle(seat, msg);
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    await this.dropped(ws);
    try {
      // Answer the goodbye so the browser can let go of the socket.
      ws.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000);
    } catch {
      // Already closed.
    }
  }
  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  private async hello(ws: WebSocket, msg: Extract<ClientMsg, { t: 'hello' }>): Promise<void> {
    const room = this.room;
    if (!room) return this.refuse(ws, 'missing');
    if (this.seatOf(ws)) return;
    const claims = await verifyGuest(this.env.SHARED_SECRET, msg.token, Date.now());
    if (!claims) return this.refuse(ws, 'token');

    // A soft key comes from another tab of the same browser: it may reclaim an empty place, never an occupied one.
    let seat = room.seats.find((s) => s.rk === msg.rk && s.guest === claims.id && (!msg.soft || s.leftAt > 0));
    if (seat) {
      for (const old of this.sockets()) {
        if (old !== ws && (old.deserializeAttachment() as Link).seat === seat.id) {
          old.serializeAttachment({ seat: -1 } satisfies Link);
          old.close(4001, 'replaced');
        }
      }
      seat.leftAt = 0;
      const p = this.game?.players.find((q) => q.id === seat!.id);
      if (p) {
        p.connected = true;
        p.bot = false;
        p.idle = 0;
        this.bots.delete(seat.id);
      }
      if (this.game?.hunter?.id === seat.id) this.game.hunter.connected = true;
    } else {
      if (room.phase === 'play') return this.refuse(ws, 'running');
      if (room.seats.length >= MAX_PLAYERS) return this.refuse(ws, 'full');
      const id = [0, 1, 2, 3].find((i) => room.seats.every((s) => s.id !== i))!;
      const taken = room.seats.map((s) => s.role);
      seat = {
        id, guest: claims.id, rk: hex(16), name: this.freeName(msg.name || `Keeper ${id + 1}`, id), role: ROLES.find((r) => !taken.includes(r))!,
        skin: claims.skins.includes(msg.skin) ? msg.skin : 'plain', skins: claims.skins,
        hat: claims.hats.includes(msg.hat) ? msg.hat : 'none', hats: claims.hats, tallow: false, ready: false, leftAt: 0,
      };
      room.seats.push(seat);
    }
    ws.serializeAttachment({ seat: seat.id } satisfies Link);
    this.feeds.set(seat.id, { queue: [], last: null, starve: 0 });
    this.send(ws, { t: 'welcome', you: seat.id, rk: seat.rk, lobby: this.lobby(), playing: room.phase === 'play' });
    if (room.phase === 'play' && this.game) {
      this.send(ws, this.startMsg(this.game));
      this.needFull = true;
      if (!this.loop) this.run();
    } else if (room.phase === 'over' && room.over) this.send(ws, room.over);
    await this.persist();
    this.lobbyChanged();
  }

  private async handle(seat: Seat, msg: ClientMsg): Promise<void> {
    const room = this.room!;
    switch (msg.t) {
      case 'role':
        if (room.phase === 'lobby' && !seat.ready && room.seats.every((s) => s.role !== msg.role)) seat.role = msg.role;
        else return;
        break;
      case 'name':
        if (room.phase !== 'lobby') return;
        seat.name = this.freeName(msg.name, seat.id);
        break;
      case 'skin':
        if (room.phase !== 'lobby' || !seat.skins.includes(msg.skin)) return;
        seat.skin = msg.skin;
        break;
      case 'hat':
        if (room.phase !== 'lobby' || !seat.hats.includes(msg.hat)) return;
        seat.hat = msg.hat;
        break;
      case 'tallow':
        if (room.phase !== 'lobby' || seat.ready || (msg.on && room.seats.some((s) => s.tallow && s !== seat))) return;
        seat.tallow = msg.on;
        break;
      case 'vote':
        if (this.game) castVote(this.game, seat.id, msg.i);
        return;
      case 'site':
        if (this.game) castPlan(this.game, seat.id, msg.i);
        return;
      case 'region':
        if (room.phase === 'lobby' && this.host() === seat.id && this.countdown === null) room.region = msg.region;
        else return;
        break;
      case 'difficulty':
        if (room.phase === 'lobby' && this.host() === seat.id && this.countdown === null) room.difficulty = msg.difficulty;
        else return;
        break;
      case 'ready':
        if (room.phase !== 'lobby') return;
        seat.ready = msg.ready;
        break;
      case 'again':
        if (room.phase !== 'over') return;
        room.phase = 'lobby';
        delete room.over;
        this.game = null;
        for (const s of room.seats) s.ready = false;
        room.seats = room.seats.filter((s) => !s.leftAt);
        await this.ctx.storage.delete('game');
        break;
      case 'leave':
        if (room.phase === 'play') {
          // Their place is kept, but an echo steps in at once.
          seat.leftAt = Date.now() - RECONNECT_SECONDS * 1000;
        } else room.seats = room.seats.filter((s) => s !== seat);
        for (const ws of this.sockets()) if ((ws.deserializeAttachment() as Link).seat === seat.id) ws.close(1000, 'bye');
        break;
      case 'in': {
        if (room.phase !== 'play') return;
        // After a server restart the sockets survive but the input queues do not.
        let feed = this.feeds.get(seat.id);
        if (!feed) this.feeds.set(seat.id, (feed = { queue: [], last: null, starve: 0 }));
        const newest = feed.queue.at(-1)?.seq ?? feed.last?.seq ?? -1;
        for (const c of msg.c) if (c.seq > newest) feed.queue.push(c);
        while (feed.queue.length > 6) {
          const old = feed.queue.shift()!;
          feed.queue[0] = { ...feed.queue[0], btn: feed.queue[0].btn | old.btn };
        }
        return;
      }
      case 'ping': {
        const g = this.game;
        if (!g) return;
        g.events.push({ k: 'ping', p: seat.id, kind: msg.kind, x: clamp(Math.round(msg.x), 0, g.level.w * 48), y: clamp(Math.round(msg.y), 0, g.level.h * 48) });
        return;
      }
      case 'need':
        if (this.game) askHelp(this.game, seat.id);
        return;
      case 'emote':
        this.game?.events.push({ k: 'emote', p: seat.id, e: msg.e });
        return;
      default:
        return;
    }
    await this.persist();
    this.lobbyChanged();
  }

  private async dropped(ws: WebSocket): Promise<void> {
    const seat = this.seatOf(ws);
    ws.serializeAttachment({ seat: -1 } satisfies Link);
    const room = this.room;
    if (!seat || !room) return;
    if (!seat.leftAt) seat.leftAt = Date.now();
    seat.ready = false;
    const p = this.game?.players.find((q) => q.id === seat.id);
    if (p && !p.bot) p.connected = false;
    if (this.game?.hunter?.id === seat.id) this.game.hunter.connected = false;
    if (room.seats.every((s) => s.leftAt)) {
      this.stop();
      if (this.game && room.phase === 'play') await this.ctx.storage.put('game', serializeGame(this.game));
    }
    await this.ctx.storage.setAlarm(Date.now() + RECONNECT_SECONDS * 1000 + 500);
    await this.persist();
    this.lobbyChanged();
  }

  /** Clears seats and rooms that nobody came back to. */
  override async alarm(): Promise<void> {
    const room = this.room;
    if (!room) return;
    const cutoff = Date.now() - RECONNECT_SECONDS * 1000;
    if (this.sockets().every((ws) => (ws.deserializeAttachment() as Link).seat < 0)) {
      if (room.seats.every((s) => s.leftAt && s.leftAt <= cutoff)) {
        this.stop();
        for (const ws of this.sockets()) ws.close(1000, 'closed');
        this.room = null;
        this.game = null;
        await this.ctx.storage.deleteAll();
        return;
      }
      await this.ctx.storage.setAlarm(Date.now() + 15_000);
      return;
    }
    if (room.phase !== 'play') {
      room.seats = room.seats.filter((s) => !s.leftAt || s.leftAt > cutoff);
      await this.persist();
      this.lobbyChanged();
    }
    if (room.seats.some((s) => s.leftAt)) await this.ctx.storage.setAlarm(Date.now() + 20_000);
  }

  /* ---------- lobby ---------- */

  private host(): number {
    return this.room?.seats.find((s) => !s.leftAt)?.id ?? -1;
  }
  /** Two friends called Dew become Dew and Dew 2. */
  private freeName(name: string, id: number): string {
    const used = this.room!.seats.filter((s) => s.id !== id).map((s) => s.name);
    let out = name;
    for (let n = 2; used.includes(out); n++) out = `${name.slice(0, 12)} ${n}`;
    return out;
  }
  private lobby(): LobbyInfo {
    const host = this.host();
    return {
      code: this.room!.code, phase: this.room!.phase, region: this.room!.region, difficulty: this.room!.difficulty, countdown: this.countdown,
      seats: this.room!.seats.map((s) => ({ id: s.id, name: s.name, role: s.role, ready: s.ready, connected: !s.leftAt, skin: s.skin, hat: s.hat, tallow: s.tallow, host: s.id === host })),
    };
  }
  private lobbyChanged(): void {
    const room = this.room;
    if (!room) return;
    const here = room.seats.filter((s) => !s.leftAt);
    const go = room.phase === 'lobby' && here.filter((s) => !s.tallow).length >= MIN_PLAYERS && here.length === room.seats.length && here.every((s) => s.ready);
    if (go && !this.count) {
      this.countdown = 3;
      this.count = setInterval(() => {
        this.countdown = (this.countdown ?? 1) - 1;
        if (this.countdown <= 0) {
          this.cancelCount();
          void this.begin();
        } else this.broadcast({ t: 'lobby', lobby: this.lobby() });
      }, 1000);
      // Timers are lost when the object restarts, for example during a deployment. An alarm is not, and wakes it up.
      void this.ctx.storage.setAlarm(Date.now() + 4500);
    } else if (!go && this.count) this.cancelCount();
    this.broadcast({ t: 'lobby', lobby: this.lobby() });
  }
  private cancelCount(): void {
    if (this.count) clearInterval(this.count);
    this.count = null;
    this.countdown = null;
  }

  /* ---------- play ---------- */

  private startMsg(g: GameState): ServerMsg {
    return { t: 'start', region: g.region, difficulty: g.difficulty, seed: g.seed, n: g.level.n, seats: g.players.map((p) => ({ id: p.id, name: p.name, role: p.role, skin: p.skin, hat: p.hat })), hunter: g.hunter ? { id: g.hunter.id, name: g.hunter.name } : null };
  }

  private async begin(): Promise<void> {
    const room = this.room;
    if (!room || room.phase !== 'lobby') return;
    const keepers = room.seats.filter((s) => !s.tallow);
    const evil = room.seats.find((s) => s.tallow);
    if (keepers.length < MIN_PLAYERS) return;
    room.phase = 'play';
    const seed = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
    this.game = createGame(room.region, seed, keepers.map((s) => ({ id: s.id, name: s.name, role: s.role, skin: s.skin, hat: s.hat })), undefined, evil ? { id: evil.id, name: evil.name } : null, room.difficulty);
    this.bots.clear();
    this.solved = 0;
    for (const s of room.seats) this.feeds.set(s.id, { queue: [], last: null, starve: 0 });
    this.broadcast(this.startMsg(this.game));
    this.needFull = true;
    await this.persist();
    await this.ctx.storage.put('game', serializeGame(this.game));
    this.run();
  }

  private run(): void {
    if (this.loop) return;
    this.clock = Date.now();
    this.lag = 0;
    this.loop = setInterval(() => this.frame(), DT * 1000);
  }
  private stop(): void {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
    this.cancelCount();
  }

  private frame(): void {
    const g = this.game;
    const room = this.room;
    if (!g || !room) return this.stop();
    const now = Date.now();
    this.lag = Math.min(this.lag + (now - this.clock) / 1000, DT * 4);
    this.clock = now;
    let stepped = false;
    while (this.lag >= DT * 0.98) {
      this.lag -= DT;
      this.tick(g, now);
      stepped = true;
      if (g.phase !== 'play') break;
    }
    if (!stepped) return;
    const full = this.needFull || g.rev !== this.sentRev;
    this.broadcast({ t: 's', d: encodeSnapshot(g, full) });
    this.sentRev = g.rev;
    this.needFull = false;
    g.events = [];
    if (g.phase !== 'play') {
      this.stop();
      this.ctx.waitUntil(this.finish(g));
      return;
    }
    const solved = g.obstacles.filter((o) => o.solved).length;
    if (solved !== this.solved || now - this.savedAt > 30_000) {
      this.solved = solved;
      this.savedAt = now;
      void this.ctx.storage.put('game', serializeGame(g));
    }
  }

  private tick(g: GameState, now: number): void {
    for (const s of this.room!.seats) {
      if (s.leftAt && now - s.leftAt > RECONNECT_SECONDS * 1000 && !this.bots.has(s.id)) {
        const p = g.players.find((q) => q.id === s.id);
        if (p) {
          p.bot = true;
          p.connected = true;
          this.bots.set(s.id, new Bot(s.id));
        } else if (g.hunter?.id === s.id) {
          // A Tallow who does not come back is played by the dark itself again.
          g.hunter = null;
          g.shadows = g.shadows.filter((q) => q.plan !== 'human');
          g.nextHunt = g.t + 20;
        }
      }
    }
    const cmds = new Map<number, Cmd | null>();
    for (const p of g.hunter ? [...g.players, g.hunter] : g.players) {
      const bot = this.bots.get(p.id);
      if (bot) {
        const c = bot.think(g);
        cmds.set(p.id, { ...c, seq: p.seq });
        continue;
      }
      const feed = this.feeds.get(p.id);
      if (!feed) {
        cmds.set(p.id, null);
        continue;
      }
      const next = feed.queue.shift();
      if (next) {
        feed.last = next;
        feed.starve = 0;
      } else if (feed.last && ++feed.starve > 12) feed.last = idleCmd(feed.last);
      cmds.set(p.id, feed.last);
    }
    step(g, (p) => cmds.get(p.id) ?? null);
  }

  private async finish(g: GameState): Promise<void> {
    const room = this.room!;
    room.phase = 'over';
    const result = summarize(g);
    const runId = crypto.randomUUID();
    const humans = g.players.filter((p) => !p.bot);
    const report: RunReport = {
      runId, at: Date.now(), seed: g.seed, result,
      players: humans.map((p) => {
        const s = room.seats.find((q) => q.id === p.id)!;
        return { guest: s.guest, name: s.name, role: p.role, skin: p.skin, memories: g.memories, revives: p.stats.revives };
      }),
    };
    // A night with a friend as Tallow is played for fun, not for the ledger.
    const save = g.hunter || room.seats.some((s) => s.tallow) ? 'off' : await this.save(report);
    room.over = { t: 'over', result, why: g.loss, runId, save, players: g.players.map((p) => ({ id: p.id, name: p.name, role: p.role, skin: p.skin, hat: p.hat, stats: p.stats })), hunter: g.hunter ? { id: g.hunter.id, name: g.hunter.name, caught: g.hunter.caught } : null };
    await this.persist();
    await this.ctx.storage.delete('game');
    this.broadcast(room.over);
    this.broadcast({ t: 'lobby', lobby: this.lobby() });
  }

  /** Only this server can sign a result, so the web app never trusts a browser's score. */
  private async save(report: RunReport): Promise<SaveState> {
    if (report.players.length < MIN_PLAYERS) return 'off';
    const body = JSON.stringify(report);
    const sig = await signText(this.env.SHARED_SECRET, `run:${body}`);
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch(`${this.env.WEB_URL}/api/runs`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Lantern-Signature': sig }, signal: AbortSignal.timeout(6000) });
        if (res.ok) return 'saved';
        if (res.status < 500) break;
      } catch {
        // Try again below.
      }
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
    console.error('Run could not be saved', report.runId);
    return 'failed';
  }

  /* ---------- helpers ---------- */

  private sockets(): WebSocket[] {
    return this.ctx.getWebSockets();
  }
  private seatOf(ws: WebSocket): Seat | undefined {
    const link = ws.deserializeAttachment() as Link | null;
    return link && link.seat >= 0 ? this.room?.seats.find((s) => s.id === link.seat) : undefined;
  }
  private send(ws: WebSocket, msg: ServerMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // The close event will follow.
    }
  }
  private broadcast(msg: ServerMsg): void {
    const text = JSON.stringify(msg);
    for (const ws of this.sockets()) {
      if ((ws.deserializeAttachment() as Link).seat < 0) continue;
      try {
        ws.send(text);
      } catch {
        // The close event will follow.
      }
    }
  }
  private refuse(ws: WebSocket, code: ErrorCode): void {
    this.send(ws, { t: 'err', code });
    ws.close(4000, code);
  }
  private async persist(): Promise<void> {
    if (this.room) await this.ctx.storage.put('room', this.room);
  }
}

function hex(n: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
}
