'use client';
import { useEffect, useRef } from 'react';
import { BTN, type PlayerState, type Role } from '@lantern/shared';
import type { Controls } from '@/game/controls';
import type { Hint } from '@/game/hints';
import type { Face } from '@/game/meter';
import { KeyRing } from './KeyRing';

const ABILITY: Record<Role, { d: string; label: string }> = {
  ember: { label: 'Fire', d: 'M12 22 C5 20 4 14 7 10 C8 13 10 12 10 9 C10 6 11 3 13 1 C13 6 19 8 19 14 C19 19 16 22 12 22Z' },
  weaver: { label: 'Thread', d: 'M3 6 C9 1 9 13 13 11 C18 8 14 19 21 18 M3 6 L3 6.1 M21 18 L21 18.1' },
  warden: { label: 'Ring', d: 'M4 4 H20 V12 C20 18 16 21 12 22 C8 21 4 18 4 12Z M12 7 V17 M8 11 H16' },
  moth: { label: 'Reveal', d: 'M12 6 V19 M12 9 C4 0 0 10 11 13 M12 9 C20 0 24 10 13 13 M12 14 C6 12 4 21 12 18 M12 14 C18 12 20 21 12 18' },
};

/** Left thumb walks. Right thumb acts; the lantern buttons can be dragged to aim. */
export function TouchPad({ controls, role, holding, candle, hint, evil, spy, onWheel, onShout, onHelp, face, players }: { controls: Controls; role: Role; holding: boolean; candle: boolean; hint: Hint | null; evil: boolean; spy: boolean; onWheel: () => void; onShout: () => void; onHelp: () => void; face: Face | null; players: PlayerState[] }) {
  const zone = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const z = zone.current!;
    let id = -1;
    let ox = 0;
    let oy = 0;
    const R = 52;
    const down = (e: PointerEvent) => {
      if (id >= 0) return;
      controls.use('touch');
      id = e.pointerId;
      z.setPointerCapture(id);
      ox = e.clientX;
      oy = e.clientY;
      base.current!.style.cssText = `left:${ox}px;top:${oy}px;opacity:1`;
      knob.current!.style.transform = 'translate(-50%,-50%)';
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - ox;
      const dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      const k = Math.min(1, d / R);
      const a = Math.atan2(dy, dx);
      controls.touch.mx = d < 7 ? 0 : Math.cos(a) * k;
      controls.touch.my = d < 7 ? 0 : Math.sin(a) * k;
      knob.current!.style.transform = `translate(calc(-50% + ${Math.cos(a) * k * R}px), calc(-50% + ${Math.sin(a) * k * R}px))`;
      // The stick follows a thumb that wanders.
      if (d > R * 1.5) {
        ox = e.clientX - Math.cos(a) * R * 1.5;
        oy = e.clientY - Math.sin(a) * R * 1.5;
        base.current!.style.left = `${ox}px`;
        base.current!.style.top = `${oy}px`;
      }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      controls.touch.mx = controls.touch.my = 0;
      base.current!.style.cssText = '';
      knob.current!.style.transform = 'translate(-50%,-50%)';
    };
    z.addEventListener('pointerdown', down);
    z.addEventListener('pointermove', move);
    z.addEventListener('pointerup', up);
    z.addEventListener('pointercancel', up);
    return () => {
      controls.touch = { mx: 0, my: 0, aim: null, btn: 0 };
      z.removeEventListener('pointerdown', down);
      z.removeEventListener('pointermove', move);
      z.removeEventListener('pointerup', up);
      z.removeEventListener('pointercancel', up);
    };
  }, [controls]);

  /** A button that holds its bit while pressed, and aims if the thumb is dragged. */
  const hold = (bit: number, aims = false, onRelease = false) => {
    let sx = 0;
    let sy = 0;
    return {
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        controls.use('touch');
        e.currentTarget.setPointerCapture(e.pointerId);
        sx = e.clientX;
        sy = e.clientY;
        e.currentTarget.dataset.sx = String(sx);
        e.currentTarget.dataset.sy = String(sy);
        if (!onRelease) {
          // Remembered until the next read, so even the quickest tap counts.
          controls.touch.btn |= bit;
          controls.tap(bit);
        }
        e.currentTarget.dataset.on = 'true';
      },
      onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
        if (!aims || e.currentTarget.dataset.on !== 'true') return;
        const dx = e.clientX - Number(e.currentTarget.dataset.sx);
        const dy = e.clientY - Number(e.currentTarget.dataset.sy);
        if (Math.hypot(dx, dy) > 14) controls.touch.aim = Math.atan2(dy, dx);
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.currentTarget.dataset.on = 'false';
        controls.touch.btn &= ~bit;
        if (onRelease) controls.tap(bit);
        // Leave the aim in place for one tick so a dragged throw flies where it was pointed.
        window.setTimeout(() => (controls.touch.aim = null), 90);
      },
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.currentTarget.dataset.on = 'false';
        controls.touch.btn &= ~bit;
        controls.touch.aim = null;
      },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    };
  };

  const live = !!hint && hint.key !== 'none';
  const verb = hint?.key === 'hold' ? 'Hold' : hint?.key === 'act' ? 'Tap' : hint?.no ? 'Wait' : 'Use';
  /** The same circle as round the key, drawn round the button. */
  const ring = face && hint && (live || hint.no) && hint.key !== 'throw' && hint.key !== 'ability' ? <KeyRing face={face} players={players} dim={hint.no} className="round" /> : null;
  return (
    <div className="touch">
      <div ref={zone} className="stick-zone" aria-hidden="true">
        <div ref={base} className="stick"><div ref={knob} className="knob" /></div>
      </div>
      {spy && <button type="button" className="tbtn t-shout" onPointerDown={onShout}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9 L8 9 L15 4 V20 L8 15 H3Z M18 8 L22 5 M18 12 H23 M18 16 L22 19" /></svg><span>Behind you!</span></button>}
      <button type="button" className="tbtn t-sig" onClick={onWheel} aria-label="Signals"><svg viewBox="0 0 24 24"><path d="M3 5 C9 2 17 2 21 6 C23 13 18 17 11 16 L6 21 L7 15 C2 13 2 8 3 5Z M8 9 H16 M8 12 H13" /></svg></button>
      {!evil && <button type="button" className="tbtn t-help" onPointerDown={() => { controls.use('touch'); onHelp(); }} aria-label="Ask for help"><svg viewBox="0 0 24 24"><path d="M7 9 C7 3 17 3 17 9 C17 13 12 12 12 16 M12 20.5 L12 20.7" /></svg></button>}
      {evil ? (
        <>
          <button type="button" className="tbtn t-main" data-live={hint?.key === 'act'} aria-label="Grab" {...hold(BTN.ACT)}><svg viewBox="0 0 24 24"><path d="M8 22 L7 13 C4 11 4 8 6 9 L8 11 L8 4 C8 2 10 2 10 4 L11 9 L11 3 C11 1 13 1 13 3 L14 9 L15 4 C15 2 17 2 17 5 L17 14 L15 22" /></svg><span>Grab</span></button>
          <button type="button" className="tbtn t-two" aria-label="Send a shadow" {...hold(BTN.ABILITY)}><svg viewBox="0 0 24 24"><path d="M4 21 C3 8 7 3 12 3 C17 3 21 8 20 21 L16 18 L12 21 L8 18Z M9 10 V12 M15 10 V12" /></svg><span>Shadow</span></button>
          <button type="button" className="tbtn t-three" aria-label="Step through the dark. Drag to aim" {...hold(BTN.THROW, true, true)}><svg viewBox="0 0 24 24"><path d="M3 12 H9 M15 12 H22 M18 8 L22 12 L18 16 M12 3 V6 M12 10 V14 M12 18 V21" /></svg><span>Blink</span></button>
        </>
      ) : holding ? (
        <>
          <button type="button" className="tbtn t-main lamp" aria-label="Focus the beam. Drag to aim" {...hold(BTN.BEAM, true)}><svg viewBox="0 0 24 24"><path d="M3 12 L20 4 M3 12 H22 M3 12 L20 20 M3 12 L3 12.1" /></svg><span>Beam</span></button>
          <button type="button" className="tbtn t-two" aria-label="Throw the lantern. Drag to aim" {...hold(BTN.THROW, true, true)}><svg viewBox="0 0 24 24"><path d="M3 18 C7 4 15 3 20 10 M20 10 L20 4 M20 10 L14 9" /></svg><span>Throw</span></button>
          <button type="button" className="tbtn t-four" aria-label="Flash. Stuns everything near, and costs fuel" {...hold(BTN.ABILITY)}><svg viewBox="0 0 24 24"><path d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10Z" /></svg><span>Flash</span></button>
          <button type="button" className="tbtn t-three" aria-label={hint && hint.key !== 'none' ? hint.text : 'Set the lantern down'} data-live={!!hint && hint.key !== 'none'} {...hold(hint && hint.key !== 'none' ? BTN.ACT : BTN.DROP)}><svg viewBox="0 0 24 24"><path d={hint && hint.key !== 'none' ? 'M8 22 L7 13 C4 11 4 8 6 9 L8 11 L8 4 C8 2 10 2 10 4 L11 9 L11 3 C11 1 13 1 13 3 L14 9 L15 4 C15 2 17 2 17 5 L17 14 L15 22' : 'M12 3 V16 M12 16 L7 11 M12 16 L17 11 M5 21 H19'} /></svg><span>{live ? verb : 'Set down'}</span>{ring}</button>
        </>
      ) : (
        <>
          <button type="button" className="tbtn t-main" data-live={!!hint && hint.key !== 'none'} aria-label={hint?.text ?? 'Use'} {...hold(BTN.ACT)}><svg viewBox="0 0 24 24"><path d="M8 22 L7 13 C4 11 4 8 6 9 L8 11 L8 4 C8 2 10 2 10 4 L11 9 L11 3 C11 1 13 1 13 3 L14 9 L15 4 C15 2 17 2 17 5 L17 14 L15 22" /></svg><span>{verb}</span>{ring}</button>
          <button type="button" className={`tbtn t-two role-${role}`} aria-label={ABILITY[role].label} {...hold(BTN.ABILITY)}><svg viewBox="0 0 24 24"><path d={ABILITY[role].d} /></svg><span>{ABILITY[role].label}</span></button>
          {candle && <button type="button" className="tbtn t-three" data-live={hint?.key === 'throw'} aria-label="Light a candle" {...hold(BTN.THROW)}><svg viewBox="0 0 24 24"><path d="M9 22 V12 H15 V22Z M12 12 V9 M12 9 C9 7 11 4 12 2 C13 4 15 7 12 9Z" /></svg><span>Candle</span></button>}
        </>
      )}
    </div>
  );
}
