import { Bot, askHelp, castPlan, castVote, createGame, createTutorial, step, type Cmd, type Difficulty, type Emote, type GameEvent, type GameState, type PingKind, type HunterSeat, type Region, type Seat } from '@lantern/shared';
import type { Source } from './room';

/** Runs the same rules inside this tab, with echoes (bots) as companions. Used by practice and the tutorial. */
export class LocalSource implements Source {
  view: GameState;
  you = 0;
  remote = false;
  events: GameEvent[] = [];
  onState: (() => void) | null = null;
  private paused = false;
  private warned = 0;
  private shoutAt = 0;
  /** The tutorial can hold its echo still until the lesson needs it. */
  private gate: ((cmd: Cmd) => Cmd) | null = null;
  private bots: Bot[];

  constructor(kind: 'practice' | 'tutorial', region: Region, seed: number, seats: Seat[], hunter: HunterSeat | null = null, difficulty: Difficulty = 'normal') {
    if (hunter) this.you = hunter.id;
    this.view = kind === 'tutorial' ? createTutorial(seats) : createGame(region, seed, seats, undefined, hunter, difficulty);
    this.bots = seats.filter((s) => s.bot).map((s) => new Bot(s.id));
  }
  pause(on: boolean): void {
    this.paused = on;
  }
  holdEchoes(gate: (cmd: Cmd) => Cmd): void {
    this.gate = gate;
  }
  tick(cmd: Cmd): boolean {
    if (this.paused || this.view.phase !== 'play') {
      this.onState?.();
      return false;
    }
    const cmds = new Map<number, Cmd>([[this.you, cmd]]);
    for (const b of this.bots) {
      const c = b.think(this.view);
      const f = this.view.shadows.find((s) => s.mode === 'follow' && s.skin === b.slot);
      if (f && this.view.tick < this.warned) {
        const p = this.view.players.find((q) => q.id === b.slot)!;
        c.aim = Math.atan2(f.y - p.y, f.x - p.x);
      }
      cmds.set(b.slot, this.gate ? this.gate(c) : c);
    }
    const f = this.view.shadows.find((s) => s.mode === 'follow' && s.skin === this.you);
    if (f && f.cool < 9 && this.view.tick >= this.shoutAt) {
      const b = this.view.players.find((p) => p.bot && !p.wisp);
      if (b) this.events.push({ k: 'ping', p: b.id, kind: 'behind', x: this.view.players.find((p) => p.id === this.you)!.x, y: this.view.players.find((p) => p.id === this.you)!.y });
      this.shoutAt = this.view.tick + 60;
    }
    step(this.view, (p) => cmds.get(p.id) ?? null);
    this.events.push(...this.view.events);
    this.view.events = [];
    this.onState?.();
    return false;
  }
  ping(kind: PingKind, x: number, y: number): void {
    this.events.push({ k: 'ping', p: this.you, kind, x, y });
    // Echoes listen: the one he follows turns round.
    if (kind === 'behind') this.warned = this.view.tick + 26;
  }
  need(): void {
    askHelp(this.view, this.you);
  }
  lag(): number {
    return 0.02;
  }
  vote(option: number): void {
    castVote(this.view, this.you, option);
  }
  site(i: number): void {
    castPlan(this.view, this.you, i);
  }
  emote(e: Emote): void {
    this.events.push({ k: 'emote', p: this.you, e });
    // Echoes are polite.
    const b = this.bots[0];
    if (b) window.setTimeout(() => this.events.push({ k: 'emote', p: b.slot, e: e === 'sorry' ? 'thanks' : e }), 700);
  }
}
