'use client';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { dist } from '@lantern/shared';
import { LocalSource } from '@/game/local';
import { savedName } from '@/lib/api';
import { keyLabel } from '@/lib/settings';
import { GameShell } from './GameShell';
import { useSettings } from './SettingsPanel';
import { InkButton, InkLink, InkTitle } from './Ink';

type Step = 'walk' | 'take' | 'beam' | 'throw' | 'fuel' | 'feed' | 'relay' | 'beacon';
const ORDER: Step[] = ['walk', 'take', 'beam', 'throw', 'fuel', 'feed', 'relay', 'beacon'];

const watchPointer = (f: () => void) => {
  const m = window.matchMedia('(pointer: coarse)');
  m.addEventListener('change', f);
  return () => m.removeEventListener('change', f);
};

/** Eight short lessons in a real, tiny level, with one echo as the partner. */
export function Tutorial() {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const src = useMemo(() => {
    void round;
    return new LocalSource('tutorial', 'forest', 7, [{ id: 0, name: savedName(), role: 'moth', skin: 'plain' }, { id: 1, name: 'Echo', role: 'warden', skin: 'plain', bot: true }]);
  }, [round]);
  const [step, setStep] = useState<Step>('walk');
  const [done, setDone] = useState(0);
  const now = useRef<Step>('walk');
  const begun = useRef(0);
  const { keys } = useSettings();
  const touch = useSyncExternalStore(watchPointer, () => window.matchMedia('(pointer: coarse)').matches, () => false);

  useEffect(() => {
    now.current = 'walk';
    begun.current = performance.now();
    const x0 = src.view.players[0].x;
    const y0 = src.view.players[0].y;
    let beam = 0;
    const go = (s: Step) => {
      now.current = s;
      setStep(s);
    };
    // The echo waits politely until a lesson needs it.
    src.holdEchoes((c) => {
      const l = src.view.lantern;
      const s = now.current;
      const free = s === 'relay' || s === 'beacon' || (s === 'feed' && l.holder !== 1);
      if (free) return c;
      return { ...c, mx: 0, my: 0, btn: 0 };
    });
    const id = window.setInterval(() => {
      const g = src.view;
      const me = g.players[0];
      const l = g.lantern;
      const s = now.current;
      if (s === 'walk' && dist(me.x, me.y, x0, y0) > 70) go('take');
      else if (s === 'take' && l.holder === 0) go('beam');
      else if (s === 'beam') {
        if (l.beam) beam++;
        if (beam > 9) go('throw');
      } else if (s === 'throw' && l.holder === 1) go('fuel');
      else if (s === 'fuel' && me.flasks > 0) go('feed');
      else if (s === 'feed' && me.flasks === 0) go('relay');
      else if (s === 'relay' && g.obstacles[0].solved) go('beacon');
      if (s === 'feed' || s === 'fuel') g.lantern.fuel = Math.min(g.lantern.fuel, 60);
    }, 100);
    return () => window.clearInterval(id);
  }, [src]);

  const k = (code: string) => `[${keyLabel(code)}]`;
  const text: Record<Step, string> = {
    walk: touch ? 'Slide your left thumb to walk' : `Walk with ${k(keys.up)} ${k(keys.left)} ${k(keys.down)} ${k(keys.right)}`,
    take: touch ? 'Go to the lantern and tap Use' : `Go to the lantern and press ${k(keys.act)}`,
    beam: touch ? 'Hold Beam and drag to aim. Shadows hate it, but it burns fuel faster' : `Hold the left mouse button or ${k(keys.beam)} to focus the beam. Shadows hate it, but it burns fuel faster`,
    throw: touch ? 'You are slow while you carry it. Tap Throw to pass it to Echo' : `You are slow while you carry it. Aim at Echo and press ${k(keys.throw)} to throw`,
    fuel: 'Fuel lies in the dark above you. Fetch it, and watch your colour drain outside the light',
    feed: touch ? 'Hurry back and tap Use beside the lantern' : `Hurry back and press ${k(keys.act)} beside the lantern`,
    relay: 'The stones are too narrow for the lantern. Cross them, and Echo will throw it to you',
    beacon: touch ? 'Carry it to the beacon. Hold Use together' : `Carry it to the beacon. Hold ${k(keys.act)} together`,
  };

  if (done) {
    return (
      <main className="screen center lit">
        <InkTitle>You are a keeper</InkTitle>
        <p className="tag">Lesson finished in {done} seconds. Remember: one light, and nobody gets there alone.</p>
        <div className="stack"><InkButton size="l" onClick={() => router.push('/')}>Find friends</InkButton><InkButton tone="teal" onClick={() => router.push('/practice')}>Practise with echoes</InkButton><InkLink onClick={() => { setDone(0); setStep('walk'); setRound((r) => r + 1); }}>Again</InkLink></div>
      </main>
    );
  }
  return (
    <GameShell key={round} source={src} region="forest" intro={false} onEnd={() => setDone(Math.round((performance.now() - begun.current) / 1000))} onLeave={() => router.push('/')} pausable={(on) => src.pause(on)} leaveLabel="Leave the lesson">
      <div className="lesson" role="status" key={step}>
        <p>{text[step].split(/\[(.+?)\]/).map((part, i) => (i % 2 ? <kbd key={i}>{part}</kbd> : <Fragment key={i}>{part}</Fragment>))}</p>
        <ol aria-label={`Lesson ${ORDER.indexOf(step) + 1} of ${ORDER.length}`}>{ORDER.map((s, i) => <li key={s} data-done={i < ORDER.indexOf(step)} data-now={s === step} />)}</ol>
      </div>
    </GameShell>
  );
}
