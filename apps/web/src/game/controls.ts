import { BTN } from '@lantern/shared';
import { getSettings, type Action } from '@/lib/settings';

export interface TouchState { mx: number; my: number; aim: number | null; btn: number }
export type Device = 'keys' | 'pad' | 'touch';

/** Merges keyboard, mouse, gamepad and touch into one simple state, read 20 times a second. */
export class Controls {
  device: Device = 'keys';
  mouse = { x: 0, y: 0, moved: false };
  touch: TouchState = { mx: 0, my: 0, aim: null, btn: 0 };
  /** Set while a menu or the signal wheel owns the input. */
  blocked = false;
  holder = false;
  onWheel: ((open: boolean) => void) | null = null;
  onShout: (() => void) | null = null;
  onHelp: (() => void) | null = null;
  onMap: (() => void) | null = null;
  onDevice: ((d: Device) => void) | null = null;
  private down = new Set<string>();
  private latch = 0;
  private mouseBtn = 0;
  private padWheel = false;
  private padShout = false;
  private padMap = false;
  private padHelp = false;
  private off: (() => void)[] = [];

  constructor(private el: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f as EventListener, o);
      this.off.push(() => t.removeEventListener(k, f as EventListener, o));
    };
    on(window, 'keydown', (e) => {
      if (e.repeat || (e.target as HTMLElement)?.closest?.('input,select,dialog')) return;
      const a = this.action(e.code);
      if (!a) return;
      e.preventDefault();
      this.use('keys');
      this.down.add(e.code);
      if (a === 'wheel') this.onWheel?.(true);
      if (a === 'shout') this.onShout?.();
      if (a === 'help') this.onHelp?.();
      if (a === 'map') this.onMap?.();
      this.latch |= this.bit(a);
    });
    on(window, 'keyup', (e) => {
      this.down.delete(e.code);
      if (this.action(e.code) === 'wheel') this.onWheel?.(false);
    });
    on(window, 'blur', () => {
      this.down.clear();
      this.mouseBtn = 0;
    });
    on(window, 'pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.mouse = { x: e.clientX, y: e.clientY, moved: true };
    }, { passive: true });
    on(el, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') return this.use('touch');
      this.use('keys');
      this.mouse = { x: e.clientX, y: e.clientY, moved: true };
      if (e.button === 0) this.mouseBtn |= 1;
      if (e.button === 2) this.latch |= BTN.THROW;
      if (e.button === 0) this.latch |= this.holder ? 0 : BTN.ACT;
    });
    on(window, 'pointerup', (e) => {
      if (e.button === 0) this.mouseBtn = 0;
    });
    on(el, 'contextmenu', (e) => e.preventDefault());
  }

  block(on: boolean): void {
    this.blocked = on;
  }
  use(d: Device): void {
    if (this.device === d) return;
    this.device = d;
    this.onDevice?.(d);
  }
  private action(code: string): Action | null {
    const k = getSettings().keys;
    const hit = (Object.keys(k) as Action[]).find((a) => k[a] === code);
    if (hit) return hit;
    // Arrow keys always walk, whatever else is mapped.
    return ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, Action>)[code] ?? null;
  }
  private bit(a: Action): number {
    return { act: BTN.ACT, ability: BTN.ABILITY, throw: BTN.THROW, drop: BTN.DROP, beam: BTN.BEAM, up: 0, down: 0, left: 0, right: 0, wheel: 0, shout: 0, help: 0, map: 0 }[a];
  }

  /** `toAim` turns the mouse position into an angle from the keeper. */
  read(toAim: (x: number, y: number) => number): { mx: number; my: number; aim: number | null; btn: number; free: boolean } {
    let mx = 0;
    let my = 0;
    let btn = this.latch;
    let aim: number | null = null;
    let free = true;
    this.latch = 0;
    for (const code of this.down) {
      const a = this.action(code);
      if (a === 'up') my -= 1;
      else if (a === 'down') my += 1;
      else if (a === 'left') mx -= 1;
      else if (a === 'right') mx += 1;
      else if (a) btn |= this.bit(a);
    }
    if (this.mouseBtn) btn |= this.holder ? BTN.BEAM : BTN.ACT;
    if (this.device === 'keys' && this.mouse.moved) {
      aim = toAim(this.mouse.x, this.mouse.y);
      free = false;
    }
    const pad = navigator.getGamepads?.().find((g) => g?.connected);
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.2 ? 0 : v);
      const [lx, ly, rx, ry] = [dz(pad.axes[0] ?? 0), dz(pad.axes[1] ?? 0), dz(pad.axes[2] ?? 0), dz(pad.axes[3] ?? 0)];
      const b = (i: number) => pad.buttons[i]?.pressed ?? false;
      if (lx || ly || rx || ry || pad.buttons.some((x) => x.pressed)) this.use('pad');
      if (this.device === 'pad') {
        mx += lx;
        my += ly;
        aim = rx || ry ? Math.atan2(ry, rx) : null;
        free = aim === null;
        if (b(0)) btn |= BTN.ACT;
        if (b(2)) btn |= BTN.ABILITY;
        if (b(1)) btn |= BTN.THROW;
        if (b(3)) btn |= BTN.DROP;
        if (b(7) || b(6)) btn |= BTN.BEAM;
        if (b(5) && !this.padShout) this.onShout?.();
        this.padShout = b(5);
        if (b(8) && !this.padMap) this.onMap?.();
        this.padMap = b(8);
        if (b(12) && !this.padHelp) this.onHelp?.();
        this.padHelp = b(12);
        if (b(4) !== this.padWheel) {
          this.padWheel = b(4);
          this.onWheel?.(this.padWheel);
        }
      }
    }
    if (this.device === 'touch') {
      mx += this.touch.mx;
      my += this.touch.my;
      btn |= this.touch.btn;
      aim = this.touch.aim;
      free = aim === null;
    }
    if (this.blocked) return { mx: 0, my: 0, aim: null, btn: 0, free: true };
    return { mx, my, aim, btn, free };
  }
  tap(btn: number): void {
    this.latch |= btn;
  }
  destroy(): void {
    this.off.forEach((f) => f());
  }
}
