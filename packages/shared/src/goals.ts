import type { GameView, PlayerState, Stats } from './state';

/** One small secret each. Only its owner knows until the end. */
export interface Goal { id: string; text: string; need: number; get: (s: Stats) => number }
export const GOALS: Goal[] = [
  { id: 'free', text: 'Pull a friend free twice', need: 2, get: (s) => s.freed },
  { id: 'catch', text: 'Catch the lantern six times', need: 6, get: (s) => s.catches },
  { id: 'throw', text: 'Throw the lantern to a friend six times', need: 6, get: (s) => s.throws },
  { id: 'feed', text: 'Feed the flame four times', need: 4, get: (s) => s.fuel },
  { id: 'fetch', text: 'Lift two of the pieces yourself', need: 2, get: (s) => s.fetched },
  { id: 'help', text: 'Stand by while friends lift two pieces', need: 2, get: (s) => s.helped },
  { id: 'dark', text: 'Spend a minute away from the lantern', need: 60, get: (s) => s.dark },
  { id: 'memory', text: 'Find a memory', need: 1, get: (s) => s.memories },
  { id: 'stare', text: 'Hold Tallow still with your eyes for eight seconds', need: 8, get: (s) => s.watched },
  { id: 'combo', text: 'Join your power with a friend\'s twice', need: 2, get: (s) => s.combos },
];
export const GOAL_BONUS = 300;
/** Which secret each keeper has tonight. No two in a team are the same. */
export function goalOf(seed: number, index: number): Goal {
  const start = (Math.imul(seed + 3, 2246822519) >>> 8) % GOALS.length;
  return GOALS[(start + index * 3) % GOALS.length];
}
export const goalMet = (goal: Goal, s: Stats): boolean => goal.get(s) >= goal.need;
export const goalsMet = (g: GameView): number => (g.level.sites.length ? g.players.filter((p, i) => goalMet(goalOf(g.level.seed, i), p.stats)).length : 0);

export interface Award { id: string; title: string; text: string }
const AWARDS: { title: string; get: (s: Stats) => number; least: number; text: (v: number) => string }[] = [
  { title: 'Bravest', get: (s) => s.dark, least: 15, text: (v) => `${Math.round(v)} seconds away from the light` },
  { title: 'Best thrower', get: (s) => s.throws, least: 2, text: (v) => `${v} throws that found a friend` },
  { title: 'Safest hands', get: (s) => s.catches, least: 2, text: (v) => `${v} catches` },
  { title: 'Most dragged away', get: (s) => s.dragged, least: 1, text: (v) => (v === 1 ? 'Taken once, and came back' : `Taken ${v} times, and came back`) },
  { title: 'Best rescuer', get: (s) => s.freed + s.revives, least: 1, text: (v) => (v === 1 ? 'One friend saved' : `${v} friends saved`) },
  { title: 'Treasure finder', get: (s) => s.fetched, least: 1, text: (v) => (v === 1 ? 'Lifted one piece' : `Lifted ${v} pieces`) },
  { title: 'Steadiest helper', get: (s) => s.helped, least: 1, text: (v) => (v === 1 ? 'Made one rescue of a piece possible' : `Made ${v} pieces possible`) },
  { title: 'Keeper of the flame', get: (s) => s.fuel, least: 1, text: (v) => (v === 1 ? 'Fed the flame once' : `Fed the flame ${v} times`) },
  { title: 'Sharpest eyes', get: (s) => s.watched + s.memories * 5, least: 3, text: () => 'Saw what the others missed' },
  { title: 'Terror of shadows', get: (s) => s.banished, least: 1, text: (v) => (v === 1 ? 'One shadow driven off' : `${v} shadows driven off`) },
  { title: 'Lamplighter', get: (s) => s.torches, least: 1, text: (v) => (v === 1 ? 'Lit one torch' : `Lit ${v} torches`) },
];
/** One award each. Everybody gets the one where they stand out most. */
export function awardsFor(players: Pick<PlayerState, 'id' | 'stats'>[]): Record<number, Award> {
  const out: Record<number, Award> = {};
  const used = new Set<number>();
  const claims = AWARDS.flatMap((a, i) => {
    const vals = players.map((p) => a.get(p.stats));
    const sum = vals.reduce((x, y) => x + y, 0);
    return players.map((p, k) => ({ i, p, v: vals[k], lead: vals[k] >= a.least && vals[k] === Math.max(...vals) ? vals[k] / Math.max(1, sum) : 0 }));
  }).filter((c) => c.lead > 0).sort((a, b) => b.lead - a.lead || a.i - b.i);
  for (const c of claims) {
    if (out[c.p.id] || used.has(c.i)) continue;
    used.add(c.i);
    out[c.p.id] = { id: String(c.i), title: AWARDS[c.i].title, text: AWARDS[c.i].text(c.v) };
  }
  for (const p of players) out[p.id] ??= { id: 'heart', title: 'Good company', text: 'Never let the others walk alone' };
  return out;
}
