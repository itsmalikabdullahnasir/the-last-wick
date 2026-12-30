import { SITE_WORDS, areaOf, awake, dist, siteAt, siteFor, siteName, sees, undone, type GameView, type PlayerState, type Role, type SiteDef, type SiteKind } from '@lantern/shared';
import { SIGNS } from '@/art/icons';
import { ROLE } from '@/art/palettes';
import { doorSigns, pieceOf } from './PlacesView';

/** What each keeper is for, said the way a friend would say it. */
export const JOB: Record<Role, { job: string; power: string; does: string; needs: Partial<Record<Role, string>> }> = {
  ember: {
    job: 'Keep the flame alive and light the road', does: 'feeds the light',
    power: 'Light a torch, or toss fuel into the lantern from afar. Beside a thread, it sets the thread on fire',
    needs: { weaver: 'whose thread your fire can run along', warden: 'to hold the dark off while you light torches', moth: 'to find fuel for you' },
  },
  weaver: {
    job: 'Tie your friends together so nobody is lost', does: 'ties you together',
    power: 'Throw a thread to a friend. Press again to pull them to you, out of danger',
    needs: { ember: 'to set your thread alight', warden: 'to guard you while you pull', moth: 'to go where you can pull them back from' },
  },
  warden: {
    job: 'Keep Tallow away from the others', does: 'guards',
    power: 'Push shadows back, and draw a ring they cannot cross',
    needs: { moth: 'to find what is hidden', ember: 'to flash the lantern inside your ring', weaver: 'to pull friends into your ring' },
  },
  moth: {
    job: 'Go ahead and find what is hidden', does: 'scouts',
    power: 'Show hidden signs, fuel and traps to everybody for a few seconds',
    needs: { warden: 'to guard you while you scout', weaver: 'to pull you out when it goes wrong', ember: 'to light torches behind you' },
  },
};
export function needOf(role: Role, team: Role[]): string {
  const hit = (Object.entries(JOB[role].needs) as [Role, string][]).find(([r]) => team.includes(r));
  return hit ? `${ROLE[hit[0]].name}, ${hit[1]}` : 'Somebody close by';
}
/** "Moth scouts, you guard, Ember feeds the light" */
export function planOf(g: GameView, you: number): string {
  const all = [...g.players].sort((a, b) => ['moth', 'warden', 'weaver', 'ember'].indexOf(a.role) - ['moth', 'warden', 'weaver', 'ember'].indexOf(b.role));
  const said = { ember: 'feed the light', weaver: 'tie everyone together', warden: 'guard', moth: 'scout' };
  const out = all.map((p) => (p.id === you ? `you ${said[p.role]}` : `${p.name} ${JOB[p.role].does}`)).join(', ');
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** Who goes in and who makes that possible, best suited first. */
const GOES: Record<SiteKind, Role[]> = {
  tower: ['weaver', 'moth', 'ember', 'warden'], hall: ['moth', 'weaver', 'ember', 'warden'], mill: ['moth', 'weaver', 'ember', 'warden'], split: ['moth', 'weaver', 'ember', 'warden'], climb: ['moth', 'ember', 'warden', 'weaver'],
  raft: ['moth', 'weaver', 'ember', 'warden'], wind: ['warden', 'moth', 'weaver', 'ember'], maze: ['moth', 'weaver', 'ember', 'warden'], locks: ['moth', 'warden', 'weaver', 'ember'],
};
export const teamAt = (g: GameView, site: number): PlayerState[] => g.players.filter((p) => siteFor(g, p)?.i === site);
export function partAt(g: GameView, p: PlayerState, s: SiteDef): 'fetch' | 'help' {
  const team = teamAt(g, s.i);
  const crew = team.length ? team : [p];
  const w = GOES[s.kind];
  // Whoever carries the lantern stays with it, unless they are here alone.
  const first = [...crew].sort((a, b) => Number(g.lantern.holder === a.id) - Number(g.lantern.holder === b.id) || w.indexOf(a.role) - w.indexOf(b.role) || a.id - b.id)[0];
  if (s.kind === 'wind') return g.lantern.holder === p.id ? 'help' : 'fetch';
  return first.id === p.id ? 'fetch' : 'help';
}

/** The signs to walk through in a hall, first door first. */
export const hallSigns = (g: GameView, s: SiteDef): number[] => { const signs = doorSigns(s, g.level.seed); return s.code.map((k, row) => signs[row * 3 + k]); };
/** Can this keeper read the board now? Echoes cannot speak, so what they read is shown to everyone. */
export function readsBoard(g: GameView, me: PlayerState, s: SiteDef): boolean {
  if (g.sign > 0) return true;
  return g.players.some((p) => (p.id === me.id || p.bot) && awake(p) && p.acting && dist(p.x, p.y, s.post.x, s.post.y) < 62) && dist(me.x, me.y, s.mid.x, s.mid.y) < 900;
}
/** What this keeper's scrap of the map says: a sign from the top, from the side, or both. */
export function scrapOf(g: GameView, me: PlayerState): { top: number | null; side: number | null } {
  const d = areaOf(g)!;
  const k = d.code[Math.min(2, Math.round(g.obstacles[d.i].progress * 3))];
  const other = g.players.filter((p) => p.id !== me.id && sees(g, p.id) !== sees(g, me.id) && p.connected);
  // With nobody real holding the other half, both halves are here.
  const all = g.sign > 0 || other.every((p) => p.bot);
  const mine = sees(g, me.id);
  return { top: all || mine === 'column' ? k % 4 : null, side: all || mine === 'row' ? 4 + Math.floor(k / 4) : null };
}
export const signName = (i: number): string => SIGNS[i].name;

/** Something is after them, or the grey nearly has them. */
export const inDanger = (g: GameView, p: PlayerState): boolean => awake(p) && (!!p.held || p.fade > 0.55 || (p.candle > 0 && p.candle < 10) || g.shadows.some((s) => s.kind !== 'frog' && dist(s.x, s.y, p.x, p.y) < 230 && !(s.mode === 'follow' && s.skin === p.id)));

/** The road's task for one keeper while pieces are missing. */
export function errand(g: GameView, me: PlayerState): { id: string; title: string; text: string } | null {
  const d = areaOf(g);
  if (!d) return null;
  const o = g.obstacles[d.i];
  if (o.planks >= d.planks) return null;
  const r = g.level.region;
  const got = (p: PlayerState) => { const k = pieceOf(g, p); return k < 0 ? 'piece' : siteName(r, g.level.sites[k].kind).piece; };
  const left = d.planks - o.planks;
  if (me.plank) return { id: `carry:${me.id}`, title: `You have the ${got(me)}`, text: 'It is heavy and slow. Bring it to the big gate, with a friend to guard you' };
  const hauler = g.players.filter((p) => p.plank && p.id !== me.id && awake(p)).sort((a, b) => dist(a.x, a.y, me.x, me.y) - dist(b.x, b.y, me.x, me.y))[0];
  const s = siteFor(g, me);
  if (hauler && (!undone(g).length || dist(hauler.x, hauler.y, me.x, me.y) < 520)) return { id: `guard:${hauler.id}`, title: `Guard ${hauler.name}`, text: `${hauler.name} has the ${got(hauler)}. Walk with them to the big gate` };
  if (!s) return { id: `bring:${left}`, title: 'The big gate', text: `It still needs ${left} ${left > 1 ? 'pieces' : 'piece'}` };
  const n = siteName(r, s.kind);
  const team = teamAt(g, s.i).filter((p) => p.id !== me.id);
  const here = dist(me.x, me.y, s.door.x, s.door.y) < 330 || siteAt(g, me.x, me.y)?.i === s.i;
  const part = partAt(g, me, s);
  if (!here) return { id: `go:${s.i}`, title: n.name, text: `Go there${team.length > 1 ? ' together' : team[0] ? ` with ${team[0].name}` : ''} and bring back the ${n.piece}. The gate needs ${left} more` };
  const who = team[0]?.name ?? 'a friend';
  return { id: `at:${s.i}:${part}`, title: part === 'fetch' ? `Fetch the ${n.piece}` : `Help ${who}`, text: SITE_WORDS[s.kind][part].replace('your friend', who) };
}
