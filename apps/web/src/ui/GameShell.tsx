'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BOONS, EMOTES, MEMORIES, PINGS, REGION_STORY, dist, hunter, unseenBy, type Emote, type Omen, type GameEvent, type PingKind, type Region } from '@lantern/shared';
import { EMOTE_ICON, PING_ICON } from '@/art/icons';
import { PALETTES, ROLE } from '@/art/palettes';
import { Controls, type Device } from '@/game/controls';
import { Sound } from '@/game/audio';
import type { Goal, Hint } from '@/game/hints';
import type { Face } from '@/game/meter';
import type { Source } from '@/game/room';
import type { Running } from '@/game/start';
import { rememberMemory } from '@/lib/journal';
import { keyLabel, prefersReducedMotion } from '@/lib/settings';
import { CampVote, JobCard, PlanMap } from './Campfire';
import { InkButton, InkTitle } from './Ink';
import { KeyRing } from './KeyRing';
import { SettingsPanel, useSettings } from './SettingsPanel';
import { TouchPad } from './TouchPad';

interface Props {
  source: Source;
  region: Region;
  onEnd: () => void;
  onLeave: () => void;
  /** Connection trouble, shown over a dimmed world. */
  notice?: string;
  intro?: boolean;
  children?: React.ReactNode;
  onEvent?: (e: GameEvent) => void;
  onReady?: (r: Running) => void;
  pausable?: (on: boolean) => void;
  leaveLabel?: string;
}

export function GameShell({ source, region, onEnd, onLeave, notice, intro = true, children, onEvent, onReady, pausable, leaveLabel = 'Leave the run' }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const settings = useSettings();
  const [controls, setControls] = useState<Controls | null>(null);
  const [device, setDevice] = useState<Device>('keys');
  const [hint, setHint] = useState<Hint | null>(null);
  const [face, setFace] = useState<Face | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [caption, setCaption] = useState<{ text: string; id: number } | null>(null);
  const [wheel, setWheel] = useState(false);
  const [pause, setPause] = useState(false);
  const [panel, setPanel] = useState(false);
  const [ready, setReady] = useState(false);
  const [holding, setHolding] = useState(false);
  const [story, setStory] = useState<{ title: string; text: string; id: number } | null>(null);
  const [alarm, setAlarm] = useState(0);
  /** Somebody is being followed, and does not know it. */
  const [spy, setSpy] = useState(false);
  /** The card with tonight's job, and the map when somebody opens it on the way. */
  const full = source.view.level.sites.length > 0;
  const [card, setCard] = useState(intro && full && source.view.hunter?.id !== source.you);
  const [map, setMap] = useState(false);
  const closeCard = useCallback(() => setCard(false), []);
  const closeMap = useCallback(() => setMap(false), []);
  const running = useRef<Running | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [stalled, setStalled] = useState(false);
  const cb = useRef({ onEnd, onEvent, onReady });
  useEffect(() => {
    cb.current = { onEnd, onEvent, onReady };
  });

  useEffect(() => {
    const el = host.current!;
    const ctl = new Controls(el);
    const sound = new Sound();
    sound.start(region);
    const wake = () => sound.start(region);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    const hide = () => sound.suspend(document.hidden);
    document.addEventListener('visibilitychange', hide);
    ctl.onDevice = setDevice;
    if (window.matchMedia('(pointer: coarse)').matches) ctl.use('touch');
    ctl.onWheel = (open) => setWheel(open);
    ctl.onMap = () => setMap((m) => !m);
    let quiet = 0;
    ctl.onShout = () => {
      const v = source.view;
      const run = running.current;
      if (!run || v.hunter?.id === source.you || performance.now() - quiet < 700) return;
      quiet = performance.now();
      const t = hunter(v);
      const at = run.play.actors.get(source.you)!;
      // Aimed at the one who needs it, without having to point.
      const who = (t?.mode === 'follow' && v.players.find((p) => p.id === t.skin && p.id !== source.you)) || v.players.filter((p) => p.id !== source.you && !p.wisp).sort((a, b) => dist(a.x, a.y, at.x, at.y) - dist(b.x, b.y, at.x, at.y))[0];
      if (who) source.ping('behind', who.x, who.y);
    };
    let asked = 0;
    ctl.onHelp = () => {
      if (source.view.hunter?.id === source.you || performance.now() - asked < 1200) return;
      asked = performance.now();
      source.need();
    };
    setControls(ctl);
    let dead = false;
    // If the picture has not appeared after a while, build it again; after three tries, say so.
    const guard = window.setTimeout(() => {
      if (dead || running.current?.play.bakeMs) return;
      if (epoch < 2) setEpoch((n) => n + 1);
      else setStalled(true);
    }, 15_000);
    let n = 0;
    void (async () => {
      const [{ startGame }] = await Promise.all([import('@/game/start'), document.fonts?.ready]);
      if (dead) return;
      const run = startGame(el, {
        source, controls: ctl, sound, hint: setHint, goal: setGoal, caption: (text) => setCaption({ text, id: ++n }), ended: () => cb.current.onEnd(),
        ready: () => setReady(true), event: (e) => {
          if (e.k === 'memory' && e.n !== undefined) {
            rememberMemory(region, e.n);
            setStory({ title: 'A memory', text: MEMORIES[region][e.n] ?? '', id: ++n });
          }
          if (e.k === 'boon') setStory({ title: BOONS[e.n].name, text: `${e.from === 'relic' ? 'Found in the dark, for everybody. ' : ''}${BOONS[e.n].text}`, id: ++n });
          if (e.k === 'ping' && e.kind === 'behind' && e.p !== source.you) {
            const me = source.view.players.find((p) => p.id === source.you);
            if (me && dist(me.x, me.y, e.x, e.y) < 150) setAlarm(++n);
          }
          if (e.k === 'bosswake') setStory({ title: 'The last clearing', text: REGION_STORY[region].boss, id: ++n });
          cb.current.onEvent?.(e);
        },
      }, () => {
        if (dead) return;
        setReady(false);
        window.setTimeout(() => !dead && setEpoch((n) => n + 1), 400);
      });
      running.current = run;
      setFace(run.play.meter.face);
      Object.assign(window, { __lk: { source, play: run.play } });
      cb.current.onReady?.(run);
    })().catch((e: unknown) => {
      console.error('The scene could not start', e);
      if (!dead) window.setTimeout(() => !dead && (epoch < 2 ? setEpoch((n) => n + 1) : setStalled(true)), 1200);
    });
    const poll = window.setInterval(() => {
      setHolding(source.view.lantern.holder === source.you);
      const t = hunter(source.view);
      setSpy(t?.mode === 'follow' && !unseenBy(t, source.you) && source.view.hunter?.id !== source.you);
    }, 120);
    return () => {
      dead = true;
      window.clearTimeout(guard);
      window.clearInterval(poll);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
      document.removeEventListener('visibilitychange', hide);
      running.current?.destroy();
      running.current = null;
      ctl.destroy();
      sound.stop();
    };
  }, [source, region, epoch]);

  const openPause = useCallback((on: boolean) => {
    setPause(on);
    pausable?.(on);
  }, [pausable]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || panel) return;
      if (map) setMap(false);
      else openPause(!pause);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [pause, panel, map, openPause]);
  useEffect(() => {
    controls?.block(pause || panel || !!notice);
  }, [controls, pause, panel, notice]);
  useEffect(() => {
    if (!caption) return;
    const t = window.setTimeout(() => setCaption(null), 3400);
    return () => window.clearTimeout(t);
  }, [caption]);

  useEffect(() => {
    if (!alarm) return;
    const t = window.setTimeout(() => setAlarm(0), 1700);
    return () => window.clearTimeout(t);
  }, [alarm]);

  useEffect(() => {
    if (!story) return;
    const t = window.setTimeout(() => setStory(null), 4200 + story.text.length * 42);
    return () => window.clearTimeout(t);
  }, [story]);

  const signal = (k: PingKind | Emote) => {
    setWheel(false);
    const run = running.current;
    if (!run) return;
    // The petal and the key ask for the same thing.
    if (k === 'help') return controls!.onHelp?.();
    if ((PINGS as readonly string[]).includes(k)) {
      const c = controls!;
      const a = run.play.actors.get(source.you)!;
      let x = a.x;
      let y = a.y;
      if (c.device === 'keys' && wheelAt.current) {
        const p = run.play.toWorld(wheelAt.current.x, wheelAt.current.y);
        x = p.x;
        y = p.y;
      }
      source.ping(k as PingKind, x, y);
    } else source.emote(k as Emote);
  };
  // The place under the pointer when the wheel opened is where the mark goes.
  const wheelAt = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (wheel && controls) wheelAt.current = controls.mouse.moved ? { x: controls.mouse.x, y: controls.mouse.y } : null;
  }, [wheel, controls]);

  const role = source.view.players.find((p) => p.id === source.you)?.role ?? 'warden';
  const evil = source.view.hunter?.id === source.you;
  const k = settings.keys;
  const keyName = hint ? { act: keyLabel(k.act), hold: keyLabel(k.act), throw: keyLabel(k.throw), beam: keyLabel(k.beam), ability: keyLabel(k.ability), none: keyLabel(k.act) }[hint.key] : '';
  const padName = hint ? { act: 'A', hold: 'A', throw: 'B', beam: 'RT', ability: 'X', none: 'A' }[hint.key] : '';
  const verb = hint ? { act: 'Tap', hold: 'Hold', throw: 'Tap', beam: 'Hold', ability: 'Tap', none: '' }[hint.key] : '';
  const seats = source.view.players;

  return (
    <div className="game" data-ready={ready} data-device={device}>
      <div ref={host} className="game-host" />
      {!ready && !stalled && <p className="loading" role="status">Grinding the ink</p>}
      {!ready && stalled && (
        <div className="notice" role="alert">
          <p>The picture will not load. Close a few other tabs or programs, then try again. Your place is kept for a minute</p>
          <InkButton tone="ember" onClick={() => window.location.reload()}>Try again</InkButton>
        </div>
      )}
      {intro && ready && epoch === 0 && (evil || !full) && <RegionCard region={region} omen={source.view.level.omen} evil={evil} />}
      {goal && ready && (
        <div className="goal" key={goal.id} role="status">
          <h2>{goal.title}</h2>
          <p>{goal.text}</p>
        </div>
      )}
      {hint && ready && face && device !== 'touch' && (
        <div className="prompt" data-ring={hint.key !== 'none' || !!hint.no}>
          {verb && <b>{verb}</b>}
          {(hint.key !== 'none' || hint.no) && <KeyRing face={face} players={seats} label={device === 'pad' ? padName : keyName} dim={hint.no} />}
          <span>{hint.text}</span>
        </div>
      )}
      {hint && ready && device === 'touch' && <div className={hint.key === 'none' ? 'prompt' : 'prompt touch'}><span>{verb && <b>{verb}. </b>}{hint.text}</span></div>}
      {story && (
        <aside className="story" key={story.id} role="status">
          <h2>{story.title}</h2>
          <p>{story.text}</p>
        </aside>
      )}
      {settings.captions && caption && <p className="caption" key={caption.id} role="log">{caption.text}</p>}
      <div className="corner">
        {full && ready && <button type="button" className="blotbtn" onClick={() => setMap((m) => !m)} aria-label="Map and your job"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5 L9 3 L15 6 L21 4 V19 L15 21 L9 18 L3 20Z M9 3 V18 M15 6 V21" /></svg></button>}
        <button type="button" className="blotbtn" onClick={() => openPause(true)} aria-label="Pause and options"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4 L7.5 20 M16 4 L16.5 20" /></svg></button>
      </div>
      {controls && device === 'touch' && !pause && <TouchPad controls={controls} role={role} evil={evil} spy={spy} onShout={() => controls.onShout?.()} onHelp={() => controls.onHelp?.()} face={face} players={seats} holding={holding} candle={full} hint={hint} onWheel={() => setWheel((w) => !w)} />}
      {device === 'keys' && ready && <KeyStrip holding={holding} role={role} evil={evil} full={full} />}
      {alarm > 0 && <p className="behind" key={alarm} role="alert">Behind you!</p>}
      <CampVote source={source} />
      {full && ready && !card && <PlanMap source={source} again={map} onClose={closeMap} device={device} />}
      {ready && card && <JobCard source={source} region={region} onClose={closeCard} />}
      {wheel && <Wheel onPick={signal} onClose={() => setWheel(false)} />}
      {children}
      {notice && <div className="notice" role="alert"><p>{notice}</p></div>}
      {pause && (
        <div className="pause" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <h2 id="pause-title">{pausable ? 'Resting' : 'The world keeps turning'}</h2>
          {!pausable && <p>Your friends are still out there. Set the lantern down before you go.</p>}
          <InkButton tone="teal" size="l" onClick={() => openPause(false)} autoFocus>Back to the light</InkButton>
          <InkButton tone="gold" onClick={() => setPanel(true)}>Settings</InkButton>
          <InkButton tone="ember" onClick={onLeave}>{leaveLabel}</InkButton>
        </div>
      )}
      {panel && <SettingsPanel onClose={() => setPanel(false)} />}
    </div>
  );
}

function RegionCard({ region, omen, evil }: { region: Region; omen: Omen; evil: boolean }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setShow(false), 7600);
    return () => window.clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="region-card" data-still={prefersReducedMotion()}>
      <InkTitle as="h2">{PALETTES[region].name}</InkTitle>
      <p>{evil ? 'You were the first keeper, and you were cold for a very long time. Tonight they came back with a light. Drag them into the dark before they reach the beacon.' : REGION_STORY[region].intro}</p>
      <p className="omen"><b>{evil ? 'One rule.' : `${omen.name}.`}</b> {evil ? 'You cannot move while any of them is looking at you.' : omen.text}</p>
    </div>
  );
}

/** A short key reminder that leaves once the player has used the controls for a while. */
function KeyStrip({ holding, role, evil, full }: { holding: boolean; role: keyof typeof ROLE; evil: boolean; full: boolean }) {
  const { keys } = useSettings();
  const [old, setOld] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setOld(true), full ? 100_000 : 45_000);
    return () => window.clearTimeout(t);
  }, [full]);
  if (old) return null;
  const rows = evil
    ? [[keyLabel(keys.act), 'Grab somebody close'], [keyLabel(keys.ability), 'Send a shadow'], [`Right click or ${keyLabel(keys.throw)}`, 'Step through the dark']]
    : holding
    ? [['Left click', 'Focus the beam'], [`Right click or ${keyLabel(keys.throw)}`, 'Throw to a friend'], [keyLabel(keys.ability), 'Flash (costs fuel)'], [keyLabel(keys.drop), 'Set it down']]
    : [[keyLabel(keys.act), 'Use: tap or hold'], [keyLabel(keys.ability), ROLE[role].ability], ...(full ? [[`Right click or ${keyLabel(keys.throw)}`, 'Light a candle'], [keyLabel(keys.map), 'Map and your job']] : []), [keyLabel(keys.help), 'Ask for help'], [keyLabel(keys.shout), 'Shout: behind you!'], [keyLabel(keys.wheel), 'Signal']];
  return <ul className="keystrip" aria-label="Controls">{rows.map(([a, b]) => <li key={b}><kbd>{a}</kbd>{b}</li>)}</ul>;
}

function Wheel({ onPick, onClose }: { onPick: (k: PingKind | Emote) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const pick = useRef<PingKind | Emote | null>(null);
  const [over, setOver] = useState<PingKind | Emote | null>(null);
  const latest = useRef(onPick);
  useEffect(() => {
    latest.current = onPick;
    pick.current = over;
  });
  useEffect(() => {
    // Releasing the wheel key over a petal sends it.
    return () => {
      if (pick.current) latest.current(pick.current);
    };
  }, []);
  const choose = (k: PingKind | Emote) => {
    pick.current = null;
    setOver(null);
    onPick(k);
  };
  return (
    <div className="wheel" ref={ref} role="dialog" aria-label="Signals" onPointerDown={(e) => e.target === ref.current && onClose()}>
      <div className="wheel-in">
        {PINGS.map((k, i) => {
          const a = (i / PINGS.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <button key={k} type="button" className="petal" data-over={over === k} style={{ '--x': Math.cos(a), '--y': Math.sin(a) } as React.CSSProperties} onPointerEnter={(e) => e.pointerType !== 'touch' && setOver(k)} onPointerLeave={() => setOver(null)} onClick={() => choose(k)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PING_ICON[k].d} style={{ stroke: PING_ICON[k].color }} /></svg>{PING_ICON[k].label}
            </button>
          );
        })}
        <div className="wheel-core">
          {EMOTES.map((k) => (
            <button key={k} type="button" aria-label={EMOTE_ICON[k].label} data-over={over === k} onPointerEnter={(e) => e.pointerType !== 'touch' && setOver(k)} onPointerLeave={() => setOver(null)} onClick={() => choose(k)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={EMOTE_ICON[k].d} /></svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
