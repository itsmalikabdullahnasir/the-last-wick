'use client';
import { useEffect, useRef, useState } from 'react';
import { BOONS, GOAL_BONUS, PLAN_SECONDS, REGION_STORY, SITE_WORDS, VOTE_SECONDS, areaOf, campNow, goalOf, siteName, undone, type GameView, type Region, type Role, type SiteDef, type SiteKind, type Vote } from '@lantern/shared';
import { seeded } from '@/art/brush';
import { BOON_ICON } from '@/art/icons';
import { drawKeeper } from '@/art/keepers';
import { PALETTES, ROLE } from '@/art/palettes';
import { drawCamp, drawLandmark, drawPiece } from '@/art/places';
import type { Device } from '@/game/controls';
import { JOB, needOf, planOf } from '@/game/jobs';
import type { Source } from '@/game/room';
import { keyLabel } from '@/lib/settings';
import { InkButton, InkTitle, RoleMark, Sheet } from './Ink';
import { useSettings } from './SettingsPanel';

/** A small painting with the same brush as the world. */
function Picture({ w, h, id, draw, className = '' }: { w: number; h: number; id: string; draw: (c: CanvasRenderingContext2D) => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paint = useRef(draw);
  useEffect(() => {
    paint.current = draw;
  });
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, w, h);
    paint.current(c);
  }, [w, h, id]);
  return <canvas ref={ref} width={w * 2} height={h * 2} className={className} aria-hidden="true" />;
}
const Portrait = ({ role }: { role: Role }) => <Picture id={role} w={120} h={132} className="portrait" draw={(c) => { c.translate(60, 122); c.scale(1.12, 1.12); drawKeeper(c, role, 'front'); }} />;
const Building = ({ kind, region }: { kind: SiteKind; region: Region }) => <Picture id={kind + region} w={150} h={170} className="building" draw={(c) => { c.translate(75, 160); c.scale(0.7, 0.7); drawLandmark(c, kind, region, seeded(5)); }} />;
const Piece = ({ name }: { name: string }) => <Picture id={name} w={44} h={44} className="piece" draw={(c) => { c.translate(22, 32); c.scale(0.8, 0.8); drawPiece(c, name, seeded(3)); }} />;

/** Reads something from the running game a few times a second. */
function useGame<A>(source: Source, get: (g: GameView) => A, every = 120): A {
  const [v, set] = useState<A>(() => get(source.view));
  const f = useRef(get);
  useEffect(() => {
    f.current = get;
  });
  useEffect(() => {
    let last = '';
    const id = window.setInterval(() => {
      const next = f.current(source.view);
      const s = JSON.stringify(next);
      if (s === last) return;
      last = s;
      set(next);
    }, every);
    return () => window.clearInterval(id);
  }, [source, every]);
  return v;
}

/** Between dangers the group rests, and chooses one of three gifts together. */
export function CampVote({ source }: { source: Source }) {
  const vote = useGame<Vote | null>(source, (g) => (g.vote ? { ...g.vote } : null), 100);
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

/** Before the first step: who you are tonight, who the others are, and a secret of your own. */
export function JobCard({ source, region, onClose }: { source: Source; region: Region; onClose: () => void }) {
  const g = source.view;
  const { keys } = useSettings();
  const at = g.players.findIndex((p) => p.id === source.you);
  const me = g.players[at];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === keys.act) onClose();
    };
    window.addEventListener('keydown', key);
    const t = window.setTimeout(onClose, 24_000);
    return () => {
      window.removeEventListener('keydown', key);
      window.clearTimeout(t);
    };
  }, [onClose, keys.act]);
  if (!me) return null;
  const others = g.players.filter((p) => p !== me);
  const secret = goalOf(g.level.seed, at);
  return (
    <div className="camp jobs" role="dialog" aria-labelledby="job-title">
      <p className="night"><b>{PALETTES[region].name}.</b> {REGION_STORY[region].intro} <em>{g.level.omen.name}. {g.level.omen.text}</em></p>
      <div className="jobs-in">
        <Sheet seed={me.id + 4} className="job">
          <Portrait role={me.role} />
          <div>
            <h2 id="job-title">You are the {ROLE[me.role].name}</h2>
            <dl>
              <div><dt>Your job</dt><dd>{JOB[me.role].job}</dd></div>
              <div><dt>Your power <kbd>{keyLabel(keys.ability)}</kbd></dt><dd>{JOB[me.role].power}</dd></div>
              <div><dt>You need</dt><dd>{needOf(me.role, others.map((p) => p.role))}</dd></div>
              <div className="secret"><dt>Your secret</dt><dd>{secret.text}, for {GOAL_BONUS} points. Tell nobody</dd></div>
            </dl>
          </div>
        </Sheet>
        <ul className="crew" aria-label="Your team tonight">
          {others.map((p) => <li key={p.id}><RoleMark role={p.role} size={26} /><b>{p.name}</b><span>{ROLE[p.role].name}. {JOB[p.role].job}</span></li>)}
          <li className="plan"><b>Tonight&apos;s plan</b><span>{planOf(g, source.you)}</span></li>
        </ul>
      </div>
      <InkButton tone="teal" size="l" onClick={onClose}>To the fire</InkButton>
    </div>
  );
}

const spotOf = (g: GameView, s: SiteDef) => {
  const c = campNow(g)!;
  return { x: s.door.x < c.x ? 0 : 1, y: s.dir < 0 ? 0 : 1 };
};
/** The map at a campfire. Everybody says where they will go; it can be opened again on the way. */
export function PlanMap({ source, again, onClose, device }: { source: Source; again: boolean; onClose: () => void; device: Device }) {
  const st = useGame(source, (g) => ({
    t: g.plan ? Math.ceil(g.plan.t * 4) / 4 : -1, picks: g.players.map((p) => (g.plan ? g.plan.picks[p.id] ?? -1 : p.site)), area: areaOf(g)?.i ?? -1, done: g.level.sites.map((s) => g.sites[s.i].done), vote: !!g.vote, planks: areaOf(g) ? g.obstacles[areaOf(g)!.i].planks : 0,
  }));
  const g = source.view;
  const evil = g.hunter?.id === source.you;
  const planning = st.t >= 0 && !st.vote;
  // Tallow is not at the fire. He can look at their map if he wants to, and walk about meanwhile.
  const open = st.area >= 0 && ((planning && !evil) || again);
  // Numbered the way they lie on the map: down the left side, then the right.
  const place = (s: SiteDef) => { const q = spotOf(g, s); return q.x * 2 + q.y; };
  const mineAll = open ? g.level.sites.filter((s) => s.area === st.area).sort((a, b) => place(a) - place(b)) : [];
  const waiting = open ? undone(g) : [];
  const left = mineAll.filter((s) => waiting.includes(s)).map((s) => s.i);
  const ids = left.join();
  useEffect(() => {
    if (!open || evil) return;
    const key = (e: KeyboardEvent) => {
      const i = Math.max(['Digit1', 'Digit2', 'Digit3'].indexOf(e.code), ['Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code));
      const s = ids.split(',')[i];
      if (i >= 0 && s) source.site(Number(s));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, evil, source, ids]);
  if (!open) return null;
  const r = g.level.region;
  const mine = st.picks[g.players.findIndex((p) => p.id === source.you)];
  const need = mineAll.length - st.planks;
  const pairs = g.players.length >= 4 && left.length > 1;
  const at = g.players.findIndex((p) => p.id === source.you);
  return (
    <div className="camp plan" role="dialog" aria-label="Choose where to go">
      <InkTitle as="h2">{planning ? 'Round the fire' : 'The map'}</InkTitle>
      <p className="camp-say">
        {evil ? 'They are choosing where to go. Watch closely' : !need ? 'Every piece is at the big gate. Go there together' : planning && mine >= 0 ? 'Chosen. Waiting for the others'
          : `The big gate needs ${need} ${need > 1 ? 'pieces' : 'piece'}. ${pairs ? 'Go in pairs: two places at once' : g.players.length === 3 ? 'Go all together, or send two and one' : g.players.length === 2 ? 'Go together: one fetches, one helps' : 'Choose a place'}`}
      </p>
      <div className="map">
        <Sheet seed={st.area + 9} className="map-sheet">
          <Picture id="camp" w={96} h={76} className="map-fire" draw={(c) => { c.translate(48, 58); c.scale(0.74, 0.74); drawCamp(c, seeded(6), 0.2); }} />
          <div className="map-gate" aria-label={`The big gate, ${st.planks} of ${mineAll.length} pieces`}>{mineAll.map((s, i) => <i key={s.i} data-on={i < st.planks} />)}<b>Big gate</b></div>
          <svg className="map-ways" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {mineAll.map((s) => { const q = spotOf(g, s); return <path key={s.i} d={q.x ? `M47 ${q.y ? 60 : 40} L50 ${q.y ? 70 : 30}` : `M40 ${q.y ? 58 : 42} L33 ${q.y ? 66 : 34}`} />; })}
            <path d="M55 50 H90" />
          </svg>
          {mineAll.map((s) => {
            const n = siteName(r, s.kind);
            const q = spotOf(g, s);
            const k = left.indexOf(s.i);
            const by = g.players.filter((_, i) => st.picks[i] === s.i);
            return (
              <button key={s.i} type="button" className="place" style={{ gridColumn: q.x + 1, gridRow: q.y + 1 }} disabled={evil || st.done[s.i]} aria-pressed={mine === s.i && !st.done[s.i]} data-done={st.done[s.i]} onClick={() => source.site(s.i)}>
                <Building kind={s.kind} region={r} />
                <span className="place-say">
                  <b>{n.name}</b>
                  <small><Piece name={n.piece} />{st.done[s.i] ? `The ${n.piece} is found` : `Bring the ${n.piece}`}</small>
                  {!st.done[s.i] && <small className="suits">{SITE_WORDS[s.kind].suits}</small>}
                  <i aria-label={by.length ? `Going: ${by.map((p) => p.name).join(' and ')}` : undefined}>{!st.done[s.i] && by.map((p) => <span key={p.id}><RoleMark role={p.role} size={18} />{p.id === source.you ? 'You' : p.name}</span>)}</i>
                </span>
                {k >= 0 && device === 'keys' && <kbd aria-hidden="true">{k + 1}</kbd>}
              </button>
            );
          })}
        </Sheet>
      </div>
      {planning ? <div className="wick" aria-hidden="true"><i style={{ width: `${Math.max(0, (st.t / PLAN_SECONDS) * 100)}%` }} /></div> : (
        <div className="map-foot">
          {!evil && <p><b>Your job.</b> {JOB[g.players[at].role].job}. <b>Your secret.</b> {goalOf(g.level.seed, at).text}</p>}
          <InkButton tone="teal" size="s" onClick={onClose}>Close the map</InkButton>
        </div>
      )}
    </div>
  );
}
