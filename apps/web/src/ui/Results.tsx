'use client';
import { useEffect, useMemo, useState } from 'react';
import { GOAL_BONUS, HATS, REGION_STORY, SKINS, awardsFor, goalMet, goalOf, type Region } from '@lantern/shared';
import { ROLE } from '@/art/palettes';
import { beaconVista } from '@/art/vistas';
import type { Over } from '@/game/room';
import { guest } from '@/lib/api';
import { HARD } from './Hard';
import { HatMark } from './Hat';
import { InkBackdrop } from './InkBackdrop';
import { InkButton, InkLink, InkTitle, RoleMark, Sheet, TallowMark } from './Ink';
import { Tune } from './Tune';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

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
  const awards = useMemo(() => awardsFor(players), [players]);
  const why = over.why === 'dark' ? 'The lantern went out. Feed it before it drops low, and set it down only when you must.' : 'Every keeper faded. Stay within a few steps of the light, or tie a thread between you.';
  return (
    <>
      <InkBackdrop sceneKey={region + players.length} paint={(w, h, d) => beaconVista(w, h, d, region, folk, r.won)} bloom={r.won ? 1 : 0} lights={(m, t) => (r.won && m.beacon ? [{ x: m.beacon[0], y: m.beacon[1], r: 300 + Math.sin(t * 3) * 10, s: 1 }] : [])} options={{ lift: 0.12 }} />
      <Tune />
      <main className="screen results" data-won={r.won}>
        <div>
          <InkTitle>{r.won ? 'The beacon burns' : 'The light went out'}</InkTitle>
          <p className="tag">{mine ? (r.won ? 'They lit it anyway. You could go and stand beside it. They left a space.' : 'It is dark, and quiet, and it is all yours. You had forgotten how quiet.') : r.won ? REGION_STORY[region].ending : why}</p>
        </div>
        <Sheet seed={r.won ? 5 : 9} className="tally">
          <dl>
            <div><dt>Time</dt><dd>{clock(r.seconds)}</dd></div>
            <div><dt>Ways opened</dt><dd>{r.solved} of {r.total}</dd></div>
            <div><dt>Pieces found</dt><dd>{r.pieces ?? 0} of {r.places ?? 7}</dd></div>
            <div><dt>Memories</dt><dd>{r.memories} of 7</dd></div>
            {r.difficulty && <div><dt>Night</dt><dd>{HARD[r.difficulty].name}</dd></div>}
            <div><dt>Score</dt><dd>{r.score.toLocaleString('en')}</dd></div>
          </dl>
          <ul>
            {players.map((p, i) => {
              const secret = goalOf(r.seed, i);
              const met = goalMet(secret, p.stats);
              return (
                <li key={p.id} className="award">
                  <RoleMark role={p.role} size={24} /><b>{p.name}{p.id === you ? ' (you)' : ''}</b><span>{ROLE[p.role].name}</span>
                  <i><strong>{awards[p.id].title}</strong>{awards[p.id].text}</i>
                  <em data-met={met}>Secret: {secret.text}. {met ? `Done, ${GOAL_BONUS} points` : 'Not this time'}</em>
                </li>
              );
            })}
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
