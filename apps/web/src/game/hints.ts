import { FUEL_MAX, REACH, awake, currentObstacle, dist, hunter, type GameView, type PlayerState } from '@lantern/shared';

export type HintKey = 'act' | 'hold' | 'throw' | 'beam' | 'none' | 'ability';
export interface Hint { key: HintKey; text: string }

/** What the act button would do right now, in a few words. Keyboard prompts and the touch button share this. */
export function hintFor(g: GameView, me: PlayerState): Hint | null {
  if (me.wisp) return { key: 'none', text: 'You are a wisp. Scout, then guide the light to where you fell' };
  if (me.held) return { key: 'act', text: me.held > 0 ? 'It is not your friend! Tap to fight loose, or call for help' : 'Something has your feet! Tap to kick free, or call for help' };
  const stuck = g.players.find((p) => p.id !== me.id && p.held && awake(p) && dist(p.x, p.y, me.x, me.y) < REACH + 8);
  if (stuck) return { key: 'hold', text: `Pull ${stuck.name} free` };
  const l = g.lantern;
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  const o = g.obstacles[cur];
  const holding = l.holder === me.id;
  const near = (x: number, y: number, r: number) => dist(me.x, me.y, x, y) < r;
  if (me.grab) return o.grabbers < 2 ? { key: 'none', text: 'Too heavy alone. A friend must take the other side' } : { key: 'act', text: 'Let go' };

  const bc = g.level.beacon;
  const beaconReady = g.level.tutorial ? !def : g.boss.mode === 'gone';
  if (beaconReady && near(bc.x, bc.y, 135)) {
    if (dist(l.x, l.y, bc.x, bc.y) >= 150) return { key: 'none', text: 'The beacon needs the lantern. Bring it here' };
    const here = g.players.filter((p) => awake(p) && dist(p.x, p.y, bc.x, bc.y) < 135).length;
    if (here < Math.min(2, g.players.filter((p) => p.connected).length)) return { key: 'none', text: 'Wait for a friend. It takes two to light a beacon' };
    return { key: 'hold', text: 'Hold together to light the beacon' };
  }

  if (def?.kind === 'heavy') {
    const dh = dist(me.x, me.y, o.hx, o.hy) - 24;
    if (!holding && dh < REACH - 10 && !(l.mode === 'ground' && dist(me.x, me.y, l.x, l.y) < dh)) return { key: 'act', text: 'Lift with a friend' };
  }
  if (!holding && l.mode === 'ground' && near(l.x, l.y, REACH)) return { key: 'act', text: me.flasks > 0 && l.fuel < 60 ? 'Pour fuel into the lantern' : 'Take the lantern' };
  if (def && o.planks >= def.planks) {
    if (def.kind === 'bridge' && def.stations.some((s) => near(s.x, s.y, 58))) return { key: 'hold', text: 'Haul the rope. Both ropes at once' };
    if (def.kind === 'mirrors' && !holding && near(def.stations[0].x, def.stations[0].y, REACH + 10)) return { key: 'hold', text: 'Hold and aim the mirror at both suns' };
  }
  const b = g.boss;
  if (!def && b.mode !== 'sleep' && b.mode !== 'gone') {
    if (g.level.boss === 'stag' && b.mode === 'dazed' && !holding && near(b.x, b.y, 100)) return { key: 'hold', text: 'Pull the stolen colour free' };
    if (g.level.boss === 'eel' && b.mode === 'under' && g.level.bossStations.some((s) => near(s.x, s.y, 60))) return { key: 'hold', text: 'Ring the bell. Both bells at once' };
    if (g.level.boss === 'moth' && !holding && g.level.bossStations.some((s) => near(s.x, s.y, REACH + 10))) return { key: 'hold', text: 'Hold and turn the mirror on the moth' };
  }
  if (me.flasks > 0 && l.mode !== 'air' && (holding || near(l.x, l.y, REACH + 10)) && l.fuel < FUEL_MAX - 22) return { key: 'act', text: 'Pour fuel into the lantern' };
  return null;
}

export interface Goal { id: string; title: string; text: string }
/** The current task as one plain instruction. */
export function goalFor(g: GameView): Goal {
  const t = hunter(g);
  if (t) return t.mode === 'windup' ? { id: 'hush', title: 'Hush', text: 'Stay close. Somebody is here' } : { id: 'hunt', title: 'Tallow is here', text: 'He only moves when nobody is looking. One of you must keep facing him' };
  if (g.lantern.fuel < 24 && !g.level.tutorial && g.boss.mode !== 'gone') return { id: 'fuel', title: 'The light is failing', text: 'Bring a flask of fuel to the lantern, quickly' };
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  if (def) {
    const o = g.obstacles[cur];
    const left = def.planks - o.planks;
    if (left > 0) {
      const what = def.kind === 'bridge' ? (left > 1 ? 'planks' : 'plank') : left > 1 ? 'rune shards' : 'rune shard';
      return { id: `${cur}:parts:${left}`, title: def.kind === 'bridge' ? 'The broken bridge' : 'A sleeping gate', text: `Find ${left} more ${what} in the dark and bring ${left > 1 ? 'them' : 'it'} to the ${def.kind === 'bridge' ? 'bridge' : 'gate with the sleeping eye'}` };
    }
    switch (def.kind) {
      case 'plates':
        return { id: `${cur}:plates`, title: `${def.stations.length === 3 ? 'Three' : 'Two'} footprints`, text: `Stand on ${def.stations.length === 3 ? 'all three stones' : 'both stones'} at the same time` };
      case 'bridge':
        return { id: `${cur}:bridge`, title: 'The broken bridge', text: 'Two keepers haul the two ropes together' };
      case 'relay':
        return { id: `${cur}:relay`, title: 'Stepping stones', text: 'The lantern cannot cross. Send a friend over, then throw it to them' };
      case 'heavy':
        return { id: `${cur}:heavy`, title: 'A heavy thing', text: 'Two keepers lift it together and carry it to the hollow' };
      case 'mirrors':
        return { id: `${cur}:mirrors`, title: 'Two paper suns', text: 'One holds the mirror, one shines the beam into it. Wake both suns' };
    }
  }
  if (g.level.tutorial) return { id: 'beacon', title: 'The beacon', text: 'Bring the lantern and hold together' };
  const b = g.boss;
  if (b.mode === 'gone') return { id: 'beacon', title: 'The Great Beacon', text: 'Gather at the beacon and light it together' };
  if (b.mode === 'sleep') return { id: 'approach', title: 'The last clearing', text: 'Something waits by the beacon. Stay close' };
  const boss = {
    stag: b.mode === 'dazed' ? ['Pull its colours free', 'Everyone but the light: hold on to the stag'] : ['The Hollow Stag', 'Keep the beam on it until it stumbles. Step aside when it charges'],
    eel: b.mode === 'dazed' ? ['It has surfaced', 'Beam! Burn the ink away'] : ['The Page Eel', 'Ring both bells at the same time to call it up'],
    moth: ['The Unlit Moth', 'Its wings turn plain light aside. Bounce the beam off a held mirror'],
  }[g.level.boss];
  return { id: `boss:${b.mode === 'dazed' ? 'd' : 'r'}${b.round}`, title: boss[0], text: boss[1] };
}
export const mates = (g: GameView, you: number): PlayerState[] => g.players.filter((p) => p.id !== you && awake(p));
