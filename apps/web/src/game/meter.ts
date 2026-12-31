import { SWEET, holdFor, holdsOf, type GameView, type Hold, type PlayerState } from '@lantern/shared';

/** One circle as it should look right now, on the thing and round the button. */
export interface Circle {
  hold: Hold;
  /** Smoothed progress, and how much of it each keeper gave. */
  v: number;
  parts: { id: number; v: number }[];
  hands: number[];
  /** Seconds since it was last seen in the world. */
  gone: number;
  /** When this keeper last had a hand on it. */
  mineAt: number;
}
export type FaceMode = 'tap' | 'hold' | 'spin' | 'wait' | 'no';
/** What the button itself shows. Read by the page every frame, so it is one object that never changes identity. */
export interface Face {
  mode: FaceMode;
  v: number;
  parts: { id: number; v: number }[];
  sweet: boolean;
  /** Inside the bright part at this moment. */
  bright: boolean;
  held: boolean;
  /** Moments, in seconds of `now`, when something last happened. */
  doneAt: number;
  sweetAt: number;
  shakeAt: number;
  now: number;
}
/** The part drawn bright is a little smaller than the part that counts, so what looks right is right. */
export const BRIGHT = [SWEET[0] + 0.03, SWEET[1] - 0.03] as const;

/**
 * Follows everything that is being held. The server speaks twenty times a second and a little late, so the circle runs on
 * by itself in between, and for this keeper's own hands it runs ahead by as long as a message takes there and back.
 */
export class Meter {
  readonly circles = new Map<string, Circle>();
  readonly face: Face = { mode: 'tap', v: 0, parts: [], sweet: false, bright: false, held: false, doneAt: -9, sweetAt: -9, shakeAt: -9, now: 0 };
  /** Circles that were just finished, for a burst where they stood. */
  finished: { x: number; y: number; r: number; at: number; hands: number[]; sweet: boolean }[] = [];
  /** The thing in this keeper's reach, if any. */
  mine: Circle | null = null;
  private since = 0;
  private onDone: (c: Circle, mine: boolean) => void;

  constructor(onDone: (c: Circle, mine: boolean) => void) {
    this.onDone = onDone;
  }

  /** `lead` is how many seconds pass between letting go here and the server hearing of it. */
  update(g: GameView, me: PlayerState, pressed: boolean, lead: number, dt: number): void {
    const f = this.face;
    f.now += dt;
    this.since = pressed ? this.since + dt : 0;
    const reach = holdFor(g, me);
    const list = holdsOf(g);
    this.mine = null;
    for (const h of list) {
      let c = this.circles.get(h.id);
      if (!c) this.circles.set(h.id, (c = { hold: h, v: h.v, parts: [], hands: [], gone: 0, mineAt: -9 }));
      const own = reach?.id === h.id;
      const at = own && pressed && !reach!.tap && !me.held;
      c.hold = own ? { ...h, tap: reach!.tap } : h;
      c.gone = 0;
      c.hands = h.hands.filter((id) => id !== me.id || at || (h.kind === 'mirror' && g.lantern.holder === me.id) || (h.kind === 'wing' && g.lantern.holder === me.id));
      if (at && !c.hands.includes(me.id)) c.hands = [...c.hands, me.id];
      if (own && (at || (reach!.tap && pressed))) c.mineAt = f.now;
      const rate = at && !h.wait && !h.hands.includes(me.id) ? Math.max(h.rate, h.solo) : h.rate;
      const ahead = at && !h.wait ? Math.min(0.985, h.v + rate * Math.min(this.since, lead)) : h.v;
      const was = c.v;
      if (ahead > c.v) c.v = Math.min(ahead, c.v + Math.max(rate * dt, (ahead - c.v) * Math.min(1, dt * 14)));
      else c.v += (ahead - c.v) * Math.min(1, dt * 8);
      share(c, was);
      if (own) this.mine = c;
    }
    for (const [id, c] of this.circles) {
      if (list.some((h) => h.id === id)) continue;
      // It is not there any more: finished if it was nearly full, otherwise just gone.
      if (c.gone === 0 && c.v > 0.6 && !c.hold.endless) {
        const own = f.now - c.mineAt < 0.7;
        const sweet = own && f.now - f.sweetAt < 0.7;
        this.finished.push({ x: c.hold.x, y: c.hold.y, r: c.hold.r, at: f.now, hands: c.parts.map((p) => p.id), sweet });
        if (own) f.doneAt = f.now;
        this.onDone(c, own);
      }
      c.gone += dt;
      this.circles.delete(id);
    }
    this.finished = this.finished.filter((d) => f.now - d.at < 0.6);

    const m = this.mine;
    f.held = pressed;
    if (!m) {
      f.v = 0;
      f.parts = [];
      f.sweet = f.bright = false;
      f.mode = 'tap';
      return;
    }
    f.v = m.v;
    f.parts = m.parts;
    f.sweet = m.hold.sweet && !m.hold.tap;
    f.bright = f.sweet && pressed && m.v >= BRIGHT[0] && m.v <= BRIGHT[1];
    f.mode = m.hold.wait === 'rest' ? 'no' : m.hold.tap ? 'tap' : m.hold.endless ? 'spin' : m.hold.wait && pressed ? 'wait' : 'hold';
  }
  /** A press that did its work at once. */
  done(): void {
    this.face.doneAt = this.face.now;
  }
  sweet(): void {
    this.face.sweetAt = this.face.doneAt = this.face.now;
  }
  /** A press that could not do anything. */
  shake(): void {
    this.face.shakeAt = this.face.now;
  }
}

/** New progress belongs to whoever has a hand on it; what drains away is taken from everybody alike. */
function share(c: Circle, was: number): void {
  const d = c.v - was;
  if (d > 0) {
    const who = c.hands.length ? c.hands : c.parts.length ? c.parts.map((p) => p.id) : [-1];
    for (const id of who) {
      const p = c.parts.find((q) => q.id === id);
      if (p) p.v += d / who.length;
      else c.parts.push({ id, v: d / who.length });
    }
  }
  const sum = c.parts.reduce((a, p) => a + p.v, 0);
  if (c.v < 0.004) c.parts = [];
  else if (sum > 0) for (const p of c.parts) p.v *= c.v / sum;
  else c.parts = [{ id: -1, v: c.v }];
}
