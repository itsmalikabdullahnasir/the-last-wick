'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { REGIONS, ROLES, summarize, type Difficulty, type Region, type Role } from '@lantern/shared';
import { PALETTES, ROLE } from '@/art/palettes';
import { campVista } from '@/art/vistas';
import { LocalSource } from '@/game/local';
import type { Over } from '@/game/room';
import { savedHat, savedName } from '@/lib/api';
import { GameShell } from './GameShell';
import { Hard } from './Hard';
import { InkBackdrop } from './InkBackdrop';
import { InkButton, InkLink, InkTitle, RoleMark, TallowMark } from './Ink';
import { Results } from './Results';

const ECHOES = ['Echo', 'Murmur', 'Hush'];
const ECHO_HATS = ['pot', 'none', 'mushroom'];

export function Practice() {
  const router = useRouter();
  const [region, setRegion] = useState<Region>('forest');
  const [hard, setHard] = useState<Difficulty>('normal');
  const [role, setRole] = useState<Role>('ember');
  const [bots, setBots] = useState(2);
  const [evil, setEvil] = useState(false);
  const [run, setRun] = useState<LocalSource | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const others = ROLES.filter((r) => evil || r !== role).slice(0, evil ? Math.max(2, bots) : bots);

  const begin = () => {
    const echoes = others.map((r, i) => ({ id: evil ? i : i + 1, name: ECHOES[i], role: r, skin: 'plain', hat: ECHO_HATS[i], bot: true }));
    const seats = evil ? echoes : [{ id: 0, name: savedName(), role, skin: 'plain', hat: savedHat() }, ...echoes];
    const seed = Number(new URLSearchParams(window.location.search).get('seed')) || Math.floor(Math.random() * 1e6);
    setOver(null);
    setRun(new LocalSource('practice', region, seed, seats, evil ? { id: 3, name: savedName() } : null, hard));
  };
  const end = () => {
    const g = run!.view;
    setOver({ t: 'over', result: summarize(g), why: g.loss, save: 'off', runId: 'practice', players: g.players.map((p) => ({ id: p.id, name: p.name, role: p.role, skin: p.skin, hat: p.hat, stats: p.stats })), hunter: g.hunter && { id: g.hunter.id, name: g.hunter.name, caught: g.hunter.caught } });
    setRun(null);
  };

  if (run) return <GameShell source={run} region={region} onEnd={end} onLeave={() => router.push('/')} pausable={(on) => run.pause(on)} leaveLabel="Stop practising" />;
  if (over) return <Results over={over} you={over.hunter?.id ?? 0} practice onAgain={() => setOver(null)} onLeave={() => router.push('/')} />;
  return (
    <>
      <InkBackdrop sceneKey={region + role + bots + evil} paint={(w, h, d) => campVista(w, h, d, region, [{ role, ready: true, id: 0, hat: savedHat(), tallow: evil }, ...others.map((r, i) => ({ role: r, ready: true, id: i + 1, hat: ECHO_HATS[i] }))])} lights={(m, t) => (m.seat0 ? [{ x: m.seat0[0], y: m.seat0[1], r: 120 + Math.sin(t * 2) * 4, s: 1 }] : [])} options={{ lift: 0.16 }} />
      <main className="screen lobby practice">
        <header>
          <div className="roomcode"><InkTitle>Practice</InkTitle></div>
          <p className="tag">Echoes are quiet companions who know the way. Learn the rules with them before you bring friends.</p>
          <InkLink className="leave" href="/">Back</InkLink>
        </header>
        <div className="where">
        <fieldset className="regions">
          <legend>Where to?</legend>
          {REGIONS.map((r) => <button key={r} type="button" data-ink aria-pressed={region === r} onClick={() => setRegion(r)}>{PALETTES[r].name}</button>)}
        </fieldset>
        <Hard value={hard} onPick={setHard} />
        </div>
        <section className="choose">
          {evil && <p className="beast"><b>You are Tallow.</b> Drag the echoes out of the light before they reach the beacon. You cannot move while they look at you.</p>}
          {!evil && <div className="roles" role="radiogroup" aria-label="Role">
            {ROLES.map((r) => <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)} data-ink><RoleMark role={r} size={30} dry={role !== r} /><b>{ROLE[r].name}</b></button>)}
          </div>}
          {!evil && <p className="can"><b>{ROLE[role].can}.</b> {ROLE[role].ability}.</p>}
          <div className="ready-row">
            <label className="namebox">Echoes
              <select value={evil ? Math.max(2, bots) : bots} onChange={(e) => setBots(+e.target.value)}><option value={1} disabled={evil}>One</option><option value={2}>Two</option><option value={3}>Three</option></select>
            </label>
            <button type="button" className="betallow" aria-pressed={evil} onClick={() => setEvil(!evil)}><TallowMark />{evil ? 'Be a keeper again' : 'Be Tallow'}</button>
            <InkButton size="l" onClick={begin}>Set out</InkButton>
          </div>
        </section>
      </main>
    </>
  );
}
