'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { cleanCode, validCode } from '@lantern/shared';
import { landingVista } from '@/art/vistas';
import { createRoom, roomInfo } from '@/lib/api';
import { InkBackdrop } from './InkBackdrop';
import { InkButton, InkLink, InkTitle } from './Ink';
import { SettingsPanel } from './SettingsPanel';
import { Tune } from './Tune';
import { underline } from './brushPath';

export function Landing() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'' | 'create' | 'join'>('');
  const [say, setSay] = useState('');
  const [settings, setSettings] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => router.prefetch('/practice'), [router]);

  const create = async () => {
    setBusy('create');
    setSay('');
    try {
      router.push(`/r/${await createRoom()}`);
    } catch {
      setSay('The room could not be made. Check your connection and try again.');
      setBusy('');
    }
  };
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = cleanCode(code);
    if (!validCode(c)) {
      setSay('A room code has five letters.');
      input.current?.focus();
      return;
    }
    setBusy('join');
    setSay('');
    try {
      const info = await roomInfo(c);
      if (!info) setSay(`No room is called ${c}. Ask your friend to read it again.`);
      else return router.push(`/r/${c}`);
    } catch {
      setSay('The room could not be reached. Check your connection and try again.');
    }
    setBusy('');
  };

  return (
    <>
      <InkBackdrop paint={landingVista} sceneKey="landing" options={{ lift: 0.16 }} reach={210} />
      <main className="screen landing">
        <div className="landing-main">
          <InkTitle>The Last Wick</InkTitle>
          <p className="tag">One light, two to four friends, and something made of cold wax that only moves when you look away. Nobody gets home alone. A night takes about 15 minutes.</p>
          <div className="start">
            <InkButton size="l" tone="ember" onClick={create} disabled={!!busy}>{busy === 'create' ? 'Making a room' : 'Create room'}</InkButton>
            <form className="join" onSubmit={join}>
              <div className="codebox">
                <label htmlFor="code">Have a code?</label>
                <input id="code" ref={input} value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="ABCDE" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={5} aria-describedby="say" />
                <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d={underline(4)} /></svg>
              </div>
              <InkButton tone="teal" type="submit" disabled={!!busy}>{busy === 'join' ? 'Knocking' : 'Join room'}</InkButton>
            </form>
            <p id="say" className="say" role="status">{say}</p>
          </div>
        </div>
        <nav className="landing-foot" aria-label="More">
          <InkLink href="/tutorial">Learn in 80 seconds</InkLink>
          <InkLink href="/practice">Practise with echoes</InkLink>
          <InkLink href="/journal">The story and its monsters</InkLink>
          <InkLink href="/ledger">The ledger</InkLink>
          <InkLink onClick={() => setSettings(true)}>Settings</InkLink>
        </nav>
      </main>
      <Tune />
      {settings && <SettingsPanel onClose={() => setSettings(false)} />}
    </>
  );
}
