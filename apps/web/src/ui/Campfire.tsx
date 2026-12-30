'use client';
import { useEffect, useState } from 'react';
import { BOONS, VOTE_SECONDS, type Vote } from '@lantern/shared';
import { BOON_ICON } from '@/art/icons';
import type { Source } from '@/game/room';
import { InkTitle, RoleMark, Sheet } from './Ink';

/** Between dangers the group rests, and chooses one of three gifts together. */
export function CampVote({ source }: { source: Source }) {
  const [vote, setVote] = useState<Vote | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => setVote(source.view.vote ? { ...source.view.vote } : null), 100);
    return () => window.clearInterval(id);
  }, [source]);
  const open = vote !== null;
  const evil = source.view.hunter?.id === source.you;
  useEffect(() => {
    if (!open || evil) return;
    const key = (e: KeyboardEvent) => {
      const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      const j = ['Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code);
      if (i >= 0 || j >= 0) source.vote(Math.max(i, j));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, evil, source]);
  if (!vote) return null;
  const mine = vote.picks[source.you];
  return (
    <div className="camp" role="dialog" aria-label="Choose a gift">
      <InkTitle as="h2">A quiet fire</InkTitle>
      <p className="camp-say">{evil ? 'They are resting by the fire. You wait outside it' : mine === undefined ? 'Choose one gift for everybody' : 'Chosen. Waiting for the others'}</p>
      <div className="gifts">
        {vote.opts.map((o, i) => {
          const b = BOONS[o];
          const by = source.view.players.filter((p) => vote.picks[p.id] === i);
          return (
            <button key={o} type="button" className="gift" disabled={evil} aria-pressed={mine === i} onClick={() => source.vote(i)}>
              <Sheet seed={o + 3}>
                <svg className="gift-pic" viewBox="0 0 24 24" aria-hidden="true"><path d={BOON_ICON[b.id]} /></svg>
                <b>{b.name}</b>
                <span>{b.text}</span>
                <i aria-label={by.length ? `Chosen by ${by.map((p) => p.name).join(' and ')}` : undefined}>{by.map((p) => <RoleMark key={p.id} role={p.role} size={20} />)}</i>
              </Sheet>
              <kbd aria-hidden="true">{i + 1}</kbd>
            </button>
          );
        })}
      </div>
      <div className="wick" aria-hidden="true"><i style={{ width: `${Math.max(0, (vote.t / VOTE_SECONDS) * 100)}%` }} /></div>
    </div>
  );
}
