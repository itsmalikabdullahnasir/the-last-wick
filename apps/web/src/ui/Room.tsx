'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { HATS, REGIONS, ROLES, SKINS, type Region, type Role } from '@lantern/shared';
import { PALETTES, ROLE } from '@/art/palettes';
import { campVista } from '@/art/vistas';
import { RoomClient } from '@/game/room';
import { guest, saveName, savedHat, savedName, savedSkin, type Profile } from '@/lib/api';
import { GameShell } from './GameShell';
import { Hard } from './Hard';
import { InkBackdrop } from './InkBackdrop';
import { InkButton, InkLink, InkTitle, RoleMark, TallowMark } from './Ink';
import { Results } from './Results';
import { Tune } from './Tune';

const WHY: Record<string, [string, string]> = {
  missing: ['This fire has gone out', 'No room has this code any more. Rooms close a minute after everyone leaves.'],
  full: ['The circle is full', 'Four keepers are already here. Ask them to start another room with you.'],
  running: ['They have already set out', 'This group is in the middle of a run. Try again when they are back at the fire.'],
  version: ['A newer page is waiting', 'The game was updated. Reload this page to join.'],
  token: ['Your guest pass has expired', 'Reload this page to get a new one.'],
  rate: ['Too many messages', 'Your connection was closed for sending too fast. Reload to come back.'],
  bad: ['This seat is open elsewhere', 'You joined from another tab. Carry on there, or reload to take the seat back.'],
  offline: ['The line went quiet', 'We could not reach the room. Check your connection, then reload.'],
};

export function Room({ code }: { code: string }) {
  const router = useRouter();
  const [client, setClient] = useState<RoomClient | null>(null);
  useEffect(() => {
    const c = new RoomClient(code);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one connection per mounted page
    setClient(c);
    void c.connect();
    return () => c.close();
  }, [code]);
  if (!client) return <Waiting text="Finding the fire" />;
  return <RoomView client={client} onLeave={() => { client.leave(); router.push('/'); }} />;
}

function Waiting({ text }: { text: string }) {
  return <main className="screen plainwait"><p role="status">{text}</p></main>;
}

function RoomView({ client, onLeave }: { client: RoomClient; onLeave: () => void }) {
  const s = useSyncExternalStore(client.subscribe, client.get, client.get);
  const [shown, setShown] = useState(-1);
  const end = useCallback(() => setShown(client.get().round), [client]);

  if (s.status === 'refused') {
    const [title, text] = WHY[s.error ?? 'offline'];
    return (
      <>
        <InkBackdrop paint={(w, h, d) => campVista(w, h, d, 'forest', [])} sceneKey="out" />
        <main className="screen center">
          <InkTitle>{title}</InkTitle>
          <p className="tag">{text}</p>
          <div className="stack"><InkButton size="l" onClick={() => window.location.reload()}>Try again</InkButton><InkLink href="/">Back to the start</InkLink></div>
        </main>
      </>
    );
  }
  if (!s.lobby) return <Waiting text="Finding the fire" />;
  const inRun = client.view && (s.status === 'playing' || ((s.status === 'over' || s.status === 'lost' || s.status === 'connecting') && s.round > 0 && shown !== s.round));
  if (inRun) {
    return (
      <GameShell key={s.round} source={client} region={client.view.level.region} onEnd={end} onLeave={onLeave} notice={s.status === 'lost' || s.status === 'connecting' ? 'The line went quiet. Finding your way back. Your place is kept for a minute' : undefined} />
    );
  }
  if (s.status === 'over' || shown === s.round) {
    if (s.over) return <Results over={s.over} you={s.you} onAgain={() => client.playAgain()} onLeave={onLeave} />;
    if (s.status !== 'lobby') return <Waiting text="Writing it in the ledger" />;
  }
  return <Lobby client={client} onLeave={onLeave} />;
}

function Lobby({ client, onLeave }: { client: RoomClient; onLeave: () => void }) {
  const s = useSyncExternalStore(client.subscribe, client.get, client.get);
  const lobby = s.lobby!;
  const me = lobby.seats.find((q) => q.id === s.you);
  const [name, setName] = useState(savedName);
  const [copied, setCopied] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    guest().then(setProfile, () => {});
  }, []);
  const host = me?.host ?? false;
  const seats = lobby.seats;
  const keepers = seats.filter((q) => !q.tallow);
  const tallow = seats.find((q) => q.tallow);
  const everyone = keepers.length >= 2 && seats.every((q) => q.ready);
  const key = useMemo(() => `${lobby.region}|${seats.map((q) => `${q.id}${q.role}${q.hat}${q.tallow}`).join()}`, [lobby.region, seats]);

  const share = async () => {
    const url = window.location.href.split('?')[0];
    const touch = window.matchMedia('(pointer: coarse)').matches;
    try {
      if (touch && navigator.share) await navigator.share({ title: 'The Last Wick', text: `Join my fire. Room ${lobby.code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied('Link copied');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setCopied(url);
    }
    window.setTimeout(() => setCopied(''), 4000);
  };
  const taken = (r: Role) => seats.find((q) => q.role === r && q.id !== s.you);
  const waiting = seats.length < 2 ? 'You need at least one friend. Send them the link' : keepers.length < 2 ? 'Tallow needs at least two keepers to haunt. Invite another friend' : everyone ? '' : `Waiting for ${seats.filter((q) => !q.ready).map((q) => (q.id === s.you ? 'you' : q.name)).join(' and ')}`;

  return (
    <>
      <InkBackdrop
        sceneKey={key}
        paint={(w, h, d) => campVista(w, h, d, lobby.region, seats)}
        lights={(m, t) => {
          const out = seats.filter((q) => q.ready && !q.tallow && m[`seat${q.id}`]).map((q) => ({ x: m[`seat${q.id}`][0], y: m[`seat${q.id}`][1], r: 118 + Math.sin(t * 2 + q.id) * 4, s: 1 }));
          if (everyone && m.fire) out.push({ x: m.fire[0], y: m.fire[1], r: 520 + Math.sin(t * 9) * 14, s: 1 });
          return out;
        }}
        reach={95}
        options={{ lift: 0.16 }}
      />
      <Tune />
      {everyone && <Campfire />}
      <main className="screen lobby">
        <header>
          <div className="roomcode">
            <p>Room</p>
            <InkTitle>{lobby.code}</InkTitle>
          </div>
          <div className="invite">
            <InkButton tone="gold" size="s" onClick={share}>Invite friends</InkButton>
            <p role="status">{copied}</p>
          </div>
          <InkLink className="leave" onClick={onLeave}>Leave</InkLink>
        </header>

        <div className="where">
        <fieldset className="regions" disabled={!host || lobby.countdown !== null}>
          <legend>{host ? 'Where to tonight?' : 'Tonight we walk to'}</legend>
          {REGIONS.map((r: Region) => (
            <button key={r} type="button" data-ink aria-pressed={lobby.region === r} onClick={() => client.region(r)}>{PALETTES[r].name}</button>
          ))}
        </fieldset>
        <Hard value={lobby.difficulty} onPick={(d) => client.difficulty(d)} locked={!host || lobby.countdown !== null} host={host} />
        </div>

        <ul className="names" aria-label="Keepers here">
          {seats.map((q) => (
            <li key={q.id} data-ready={q.ready}>{q.tallow ? <TallowMark /> : <RoleMark role={q.role} size={18} dry={!q.ready} />}{q.name}{q.id === s.you ? ' (you)' : ''}<span>{!q.connected ? 'away' : q.tallow ? 'is Tallow tonight' : q.ready ? 'ready' : 'getting ready'}</span></li>
          ))}
        </ul>

        <section className="choose" aria-label="Your keeper">
          {me?.tallow && <p className="beast"><b>You are Tallow tonight.</b> Drag your friends out of the light before they reach the beacon. You cannot move while they look at you.</p>}
          {!me?.tallow && <div className="roles" role="radiogroup" aria-label="Role">
            {ROLES.map((r) => {
              const by = taken(r);
              return (
                <button key={r} type="button" role="radio" aria-checked={me?.role === r} disabled={!!by || me?.ready} onClick={() => client.role(r)} data-ink>
                  <RoleMark role={r} size={30} dry={me?.role !== r} />
                  <b>{ROLE[r].name}</b>
                  <small>{by ? `Taken by ${by.name}` : ''}</small>
                </button>
              );
            })}
          </div>}
          {me && !me.tallow && <p className="can"><b>{ROLE[me.role].can}.</b> {ROLE[me.role].ability}.</p>}
          <div className="ready-row">
            <label className="namebox">Your name<input value={name} maxLength={14} onChange={(e) => setName(e.target.value)} onBlur={() => { const n = name.trim(); if (n) { saveName(n); client.name(n); } else setName(savedName()); }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
            {profile && profile.skins.length > 1 && (
              <label className="namebox">Lantern glass
                <select value={me?.skin ?? savedSkin()} onChange={(e) => { savedSkin(e.target.value); client.skin(e.target.value); }}>
                  {SKINS.filter((k) => profile.skins.includes(k.id)).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              </label>
            )}
            {profile && !me?.tallow && (
              <label className="namebox">Hat
                <select value={me?.hat ?? savedHat()} onChange={(e) => { savedHat(e.target.value); client.hat(e.target.value); }}>
                  {HATS.map((k) => <option key={k.id} value={k.id} disabled={!profile.hats.includes(k.id)}>{profile.hats.includes(k.id) ? k.name : `${k.name}: ${k.how.toLowerCase()}`}</option>)}
                </select>
              </label>
            )}
            {(!tallow || me?.tallow) && <button type="button" className="betallow" aria-pressed={me?.tallow ?? false} disabled={me?.ready} onClick={() => client.tallow(!me?.tallow)}><TallowMark />{me?.tallow ? 'Be a keeper again' : 'Be Tallow'}</button>}
            <InkButton size="l" tone={me?.ready ? 'teal' : 'ember'} label="ready" data-wet={me?.ready} aria-pressed={me?.ready} onClick={() => client.ready(!me?.ready)}>{me?.ready ? 'Ready' : 'I am ready'}</InkButton>
          </div>
          <p className="say" role="status">{s.status === 'lost' ? 'The line went quiet. Finding your way back' : lobby.countdown !== null ? `The fire catches. ${lobby.countdown}` : waiting}</p>
        </section>
      </main>
    </>
  );
}

/** Flames drawn as ink strokes over the painted logs. */
function Campfire() {
  return (
    <svg className="campfire" viewBox="-60 -110 120 120" aria-hidden="true">
      <path className="f1" d="M-34 4 C-48 -30 -20 -44 -18 -74 C0 -60 4 -92 0 -106 C28 -84 22 -58 32 -46 C48 -26 38 -4 30 4Z" />
      <path className="f2" d="M-22 4 C-30 -20 -10 -32 -8 -54 C6 -44 6 -58 6 -70 C24 -50 18 -34 24 -24 C32 -10 24 0 20 4Z" />
      <path className="f3" d="M-11 4 C-16 -10 -4 -18 -1 -34 C10 -24 14 -12 11 4Z" />
    </svg>
  );
}
