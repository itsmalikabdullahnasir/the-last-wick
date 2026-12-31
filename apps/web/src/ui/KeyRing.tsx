'use client';
import { useEffect, useRef } from 'react';
import type { PlayerState } from '@lantern/shared';
import { GLOW } from '@/art/palettes';
import { BRIGHT, type Face } from '@/game/meter';
import { prefersReducedMotion } from '@/lib/settings';

const R = 27;
const ROUND = 2 * Math.PI * R;
const NEAR = 0.45;

/** The circle round the button. It fills while you hold, spins while something without an end is working, and shakes when it cannot work. */
export function KeyRing({ face, players, label, dim = false, className = '' }: { face: Face; players: PlayerState[]; label?: string; dim?: boolean; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const arcs = useRef<(SVGCircleElement | null)[]>([]);
  const zone = useRef<SVGCircleElement>(null);
  const spin = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const still = prefersReducedMotion();
    let raf = 0;
    let last = '';
    const draw = () => {
      // The prompt can leave the page a moment before this stops.
      if (!box.current || !zone.current || !spin.current) return;
      raf = requestAnimationFrame(draw);
      const f = face;
      const done = f.now - f.doneAt < NEAR;
      const state = done ? (f.now - f.sweetAt < NEAR ? 'sweet' : 'done') : f.now - f.shakeAt < 0.4 ? 'no' : f.bright ? 'bright' : f.mode === 'spin' && f.held ? 'spin' : f.mode === 'wait' ? 'wait' : f.held ? 'held' : 'idle';
      if (state !== last) box.current.dataset.state = last = state;
      let from = 0;
      for (let i = 0; i < 4; i++) {
        const el = arcs.current[i];
        const p = done ? undefined : f.parts[i];
        if (!el) continue;
        const v = p?.v ?? (done && i === 0 ? 1 : 0);
        const who = players.find((q) => q.id === p?.id);
        el.style.strokeDasharray = `${Math.max(0, v * ROUND)} ${ROUND}`;
        el.style.strokeDashoffset = `${-from * ROUND}`;
        el.style.opacity = v > 0.004 ? '1' : '0';
        el.style.stroke = who ? GLOW[who.role] : '#ffd46b';
        from += v;
      }
      zone.current.style.opacity = f.sweet && f.mode !== 'no' && !done && (f.held || f.v > 0.02) ? '1' : '0';
      const s = spin.current.style;
      s.opacity = state === 'spin' || state === 'wait' ? (still ? String(0.55 + 0.45 * Math.sin(f.now * 3)) : '1') : '0';
      if (!still) s.transform = `rotate(${(f.now * 150) % 360}deg)`;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [face, players]);
  return (
    <span className={`keyring ${className}`} ref={box} data-state="idle" data-dim={dim} data-still={prefersReducedMotion()}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle className="track" cx="32" cy="32" r={R} />
        <circle className="zone" ref={zone} cx="32" cy="32" r={R} style={{ strokeDasharray: `${(BRIGHT[1] - BRIGHT[0]) * ROUND} ${ROUND}`, strokeDashoffset: -BRIGHT[0] * ROUND }} />
        {[0, 1, 2, 3].map((i) => <circle key={i} className="arc" ref={(e) => { arcs.current[i] = e; }} cx="32" cy="32" r={R} />)}
        <circle className="spin" ref={spin} cx="32" cy="32" r={R} style={{ strokeDasharray: `${ROUND * 0.24} ${ROUND * 0.26}` }} />
      </svg>
      {label && <kbd data-long={label.length > 2}>{label}</kbd>}
      <svg className="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13 L10 18 L19 6" /></svg>
    </span>
  );
}
