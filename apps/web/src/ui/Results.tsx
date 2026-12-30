'use client';
import { useEffect, useMemo, useState } from 'react';
import { HATS, REGION_STORY, SKINS, type Region, type Role } from '@lantern/shared';
import { ROLE } from '@/art/palettes';
import { beaconVista } from '@/art/vistas';
import type { Over } from '@/game/room';
import { guest } from '@/lib/api';
import { HatMark } from './Hat';
import { InkBackdrop } from './InkBackdrop';
import { InkButton, InkLink, InkTitle, RoleMark, Sheet, TallowMark } from './Ink';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** One kind sentence about what each keeper did best. */
function deed(role: Role, st: Over['players'][number]['stats']): string {
  const best = Object.entries({ revives: st.revives * 3, catches: st.catches * 1.6, fuel: st.fuel, banished: st.banished * 1.4, memories: st.memories * 2.2, freed: st.freed * 2.6 }).sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] === 0) return 'Stayed close to the light';
  const n = Math.round(st[best[0] as keyof typeof st]);
  const s = n === 1 ? '' : 's';
  return { revives: `Brought ${n} friend${s} back`, catches: `Caught the lantern ${n} time${s}`, fuel: `Fed the flame ${n} time${s}`, banished: `Drove off ${n} shadow${s}`, memories: `Found ${n} ${n === 1 ? 'memory' : 'memories'}`, freed: `Pulled ${n} friend${s} free` }[best[0]]!;
}

export function Results({ over, you, onAgain, onLeave, practice = false }: { over: Over; you: number; onAgain: () => void; onLeave: () => void; practice?: boolean }) {
  const { result: r, players } = over;
  const region = r.region as Region;
  const evil = over.hunter;
  const mine = evil?.id === you;
  const [fresh, setFresh] = useState<string[]>([]);
  const [hats, setHats] = useState<string[]>([]);
  useEffect(() => {
    if (over.save !== 'saved') return;
    let on = true;
    void (async () => {
      const before = await guest().catch(() => null);
      const after = await guest(true).catch(() => null);
      if (!on || !before || !after) return;
      setFresh(after.skins.filter((s) => !before.skins.includes(s)));
      setHats(after.hats.filter((s) => !before.hats.includes(s)));
    })();
    return () => {
      on = false;
    };
  }, [over]);
  const folk = useMemo(() => players.map((p) => ({ role: p.role })), [players]);
  const why = over.why === 'dark' ? 'The lantern went out. Feed it before it drops low, and set it down only when you must.' : 'Every keeper faded. Stay within a few steps of the light, or tie a thread between you.';
  return (
    <>
      <InkBackdrop sceneKey={region + players.length} paint={(w, h, d) => beaconVista(w, h, d, region, folk, r.won)} bloom={r.won ? 1 : 0} lights={(m, t) => (r.won && m.beacon ? [{ x: m.beacon[0], y: m.beacon[1], r: 300 + Math.sin(t * 3) * 10, s: 1 }] : [])} options={{ lift: 0.12 }} />
      <main className="screen results" data-won={r.won}>
        <div>
          <InkTitle>{r.won ? 'The beacon burns' : 'The light went out'}</InkTitle>
          <p className="tag">{mine ? (r.won ? 'They lit it anyway. You could go and stand beside it. They left a space.' : 'It is dark, and quiet, and it is all yours. You had forgotten how quiet.') : r.won ? REGION_STORY[region].ending : why}</p>
        </div>
        <Sheet seed={r.won ? 5 : 9} className="tally">
          <dl>
            <div><dt>Time</dt><dd>{clock(r.seconds)}</dd></div>
            <div><dt>Ways opened</dt><dd>{r.solved} of {r.total}</dd></div>
            <div><dt>Memories</dt><dd>{r.memories} of 7</dd></div>
            <div><dt>Score</dt><dd>{r.score.toLocaleString('en')}</dd></div>
          </dl>
          <ul>
            {players.map((p) => (
              <li key={p.id}><RoleMark role={p.role} size={24} /><b>{p.name}{p.id === you ? ' (you)' : ''}</b><span>{ROLE[p.role].name}</span><i>{deed(p.role, p.stats)}</i></li>
            ))}
            {evil && <li><TallowMark /><b>{evil.name}{mine ? ' (you)' : ''}</b><span>Tallow</span><i>{evil.caught ? `Dragged ${evil.caught} away into the dark` : 'Caught nobody'}</i></li>}
          </ul>
          {hats.map((id) => <p className="unlock hat" key={id}><HatMark id={id} />New hat: <b>{HATS.find((h) => h.id === id)?.name}</b></p>)}
          {fresh.map((id) => <p className="unlock" key={id}>New lantern glass: <b>{SKINS.find((s) => s.id === id)?.name}</b></p>)}
          <p className="saved">{practice ? 'Practice runs are not written in the ledger.' : over.save === 'saved' ? 'Written in the ledger.' : evil ? 'Runs with a friend as Tallow are just for fun, so they are not written in the ledger.' : over.save === 'failed' ? 'The ledger could not be reached, so this run was not saved.' : 'Runs with fewer than two keepers at the end are not written in the ledger.'}</p>
        </Sheet>
        <div className="stack"><InkButton size="l" tone="ember" onClick={onAgain}>{practice ? 'Practise again' : 'Back to the fire'}</InkButton><InkLink href="/journal">Read the journal</InkLink><InkLink href="/ledger">See the ledger</InkLink><InkLink onClick={onLeave}>Leave</InkLink></div>
      </main>
    </>
  );
}
