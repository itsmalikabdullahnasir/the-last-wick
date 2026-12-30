import { Bot, createGame, createTutorial, step, type Cmd, type Emote, type GameEvent, type GameState, type PingKind, type Region, type Seat } from '@lantern/shared';
import type { Source } from './room';

/** Runs the same rules inside this tab, with echoes (bots) as companions. Used by practice and the tutorial. */
export class LocalSource implements Source {
  view: GameState;
  you = 0;
  remote = false;
  events: GameEvent[] = [];
  onState: (() => void) | null = null;
  private paused = false;
  /** The tutorial can hold its echo still until the lesson needs it. */
  private gate: ((cmd: Cmd) => Cmd) | null = null;
  private bots: Bot[];

  constructor(kind: 'practice' | 'tutorial', region: Region, seed: number, seats: Seat[]) {
    this.view = kind === 'tutorial' ? createTutorial(seats) : createGame(region, seed, seats);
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
      cmds.set(b.slot, this.gate ? this.gate(c) : c);
    }
    step(this.view, (p) => cmds.get(p.id) ?? null);
    this.events.push(...this.view.events);
    this.view.events = [];
    this.onState?.();
    return false;
  }
  ping(kind: PingKind, x: number, y: number): void {
    this.events.push({ k: 'ping', p: this.you, kind, x, y });
  }
  emote(e: Emote): void {
    this.events.push({ k: 'emote', p: this.you, e });
    // Echoes are polite.
    const b = this.bots[0];
    if (b) window.setTimeout(() => this.events.push({ k: 'emote', p: b.slot, e: e === 'sorry' ? 'thanks' : e }), 700);
  }
}
