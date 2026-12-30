'use client';
import { useEffect, useState } from 'react';
import { HATS, REGIONS, SKINS, type Region } from '@lantern/shared';
import { PALETTES, ROLE } from '@/art/palettes';
import { beaconVista } from '@/art/vistas';
import { guest, type Profile } from '@/lib/api';
import type { Entry } from '@/lib/ledger';
import { HatMark } from './Hat';
import { InkBackdrop } from './InkBackdrop';
import { InkLink, InkTitle, RoleMark, Sheet } from './Ink';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Ledger({ boards }: { boards: Record<Region, Entry[]> | null }) {
  const [region, setRegion] = useState<Region>('forest');
  const [me, setMe] = useState<Profile | null>(null);
  useEffect(() => {
    guest().then(setMe, () => {});
  }, []);
  const rows = boards?.[region] ?? [];
  return (
    <>
      <InkBackdrop sceneKey={region} paint={(w, h, d) => beaconVista(w, h, d, region, [])} options={{ lift: 0.12 }} />
      <main className="screen ledger">
        <header><InkTitle>The ledger</InkTitle><InkLink href="/">Back</InkLink></header>
        <fieldset className="regions"><legend className="sr">Region</legend>{REGIONS.map((r) => <button key={r} type="button" data-ink aria-pressed={region === r} onClick={() => setRegion(r)}>{PALETTES[r].name}</button>)}</fieldset>
        <Sheet seed={21} className="book">
          {!boards && <p>The ledger cannot be opened right now. Runs are still being saved. Try again in a minute.</p>}
          {boards && !rows.length && <p>Nobody has relit the {PALETTES[region].name} yet. The first page is yours.</p>}
          {rows.length > 0 && (
            <ol>
              {rows.map((e) => (
                <li key={e.id}>
                  <div className="team">{e.team.map((p, k) => <span key={k}><RoleMark role={p.role} size={18} />{p.name}<span className="sr"> the {ROLE[p.role].name}</span></span>)}</div>
                  <p><b>{e.score.toLocaleString('en')}</b> in {clock(e.seconds)} with {e.memories} {e.memories === 1 ? 'memory' : 'memories'}</p>
                </li>
              ))}
            </ol>
          )}
        </Sheet>
        {me && (
          <section className="mine">
            <h2>Your hats</h2>
            <ul>{HATS.slice(1).map((k) => <li key={k.id} data-have={me.hats.includes(k.id)}><HatMark id={k.id} have={me.hats.includes(k.id)} /><b>{k.name}</b><span>{me.hats.includes(k.id) ? 'Yours' : k.how}</span></li>)}</ul>
            <h2>Your lantern glass</h2>
            <ul>{SKINS.map((k) => <li key={k.id} data-have={me.skins.includes(k.id)}><i style={{ '--glass': k.color } as React.CSSProperties} /><b>{k.name}</b><span>{me.skins.includes(k.id) ? 'Yours' : k.how}</span></li>)}</ul>
          </section>
        )}
      </main>
    </>
  );
}
