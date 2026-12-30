import { FLAME_INFO, FUEL_MAX, REACH, WISP_HAUNT, awake, currentObstacle, dist, hunter, unseenBy, type GameView, type PlayerState } from '@lantern/shared';
import { GLYPHS } from '@/art/icons';

export type HintKey = 'act' | 'hold' | 'throw' | 'beam' | 'none' | 'ability';
export interface Hint { key: HintKey; text: string }

/** What the act button would do right now, in a few words. Keyboard prompts and the touch button share this. */
export function hintFor(g: GameView, me: PlayerState): Hint | null {
  if (g.hunter?.id === me.id) return evilHint(g, g.hunter);
  if (me.wisp) {
    if (me.cd <= 0 && g.shadows.some((s) => s.kind !== 'frog' && dist(s.x, s.y, me.x, me.y) < WISP_HAUNT)) return { key: 'act', text: 'Get in its way' };
    return { key: 'none', text: 'You are a wisp. Slow monsters down, show what is hidden, and lead the light to where you fell' };
  }
  if (me.held > 0 && g.shadows.find((s) => s.id === me.held)?.kind === 'tallow') return { key: 'act', text: 'Tallow is dragging you away! Tap to fight, and call for the light' };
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

  if (holding) {
    const i = g.level.rooms.findIndex((q) => q.kind === 'bowl' && near(q.x, q.y, REACH + 6));
    if (i >= 0) return { key: 'act', text: `Swap flames: ${FLAME_INFO[g.bowls[i]].name}. ${FLAME_INFO[g.bowls[i]].text}` };
  }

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
    if (def.kind === 'code') {
      if (near(def.stations[0].x, def.stations[0].y, 62)) return { key: 'hold', text: 'Keep reading, and tell the others the signs' };
      const i = def.stations.findIndex((s, k) => k > 0 && near(s.x, s.y, 46));
      if (i > 0) return { key: 'act', text: o.fed ? `Press the ${GLYPHS[i - 1].name}` : `The ${GLYPHS[i - 1].name} sleeps until somebody reads the tablet` };
    }
    if (def.kind === 'chimes' && def.stations.some((s) => near(s.x, s.y, 58))) return { key: 'act', text: 'Ring it. Count to three together' };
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

function evilHint(g: GameView, h: NonNullable<GameView['hunter']>): Hint | null {
  const s = g.shadows.find((q) => q.plan === 'human');
  if (h.hide > 0) return { key: 'none', text: 'Nobody can see you yet. Get close to somebody alone' };
  if (!s) return null;
  if (s.mode === 'drag') return { key: 'none', text: 'Drag them away from the light' };
  if (s.mode === 'watched') return h.blinkCd <= 0 ? { key: 'throw', text: 'They see you. Step through the dark' } : { key: 'none', text: 'They see you, so you cannot move. They will tire' };
  const prey = g.players.filter((p) => awake(p) && !p.held && dist(p.x, p.y, h.x, h.y) < 58)[0];
  return prey && h.grabCd <= 0 ? { key: 'act', text: `Grab ${prey.name}` } : null;
}

export interface Goal { id: string; title: string; text: string }
/** The current task as one plain instruction. */
export function goalFor(g: GameView, you: number): Goal {
  if (g.vote) return { id: 'vote', title: 'A quiet fire', text: 'Nothing can hurt you here. Choose together' };
  const t = hunter(g);
  if (g.hunter?.id === you) return { id: `evil:${g.hunter.caught}`, title: 'You are Tallow', text: 'Drag them out of the light. You cannot move while they look at you' };
  const run = g.level.obstacles[currentObstacle(g)];
  if (run?.kind === 'chase' && g.obstacles[currentObstacle(g)].fed) return { id: 'run', title: 'Run', text: 'Get everybody and the lantern to the lamp. Throw it ahead and catch it to go faster' };
  if (g.shadows.some((s) => s.kind === 'frog' && s.mode === 'windup')) return { id: 'hush', title: 'Hush', text: 'Stay close. Somebody is here' };
  if (t?.mode === 'drag') {
    const p = g.players.find((q) => q.held === t.id);
    return { id: 'drag', title: p?.id === you ? 'He has you' : `He has ${p?.name ?? 'somebody'}`, text: p?.id === you ? 'Fight, and shout for help' : 'Go after them. Pull them free, or throw the lantern through him' };
  }
  if (t?.mode === 'follow' && !unseenBy(t, you)) {
    const p = g.players.find((q) => q.id === t.skin);
    return { id: `behind:${t.skin}`, title: `Behind ${p?.name ?? 'them'}`, text: `${p?.name ?? 'Your friend'} cannot see him. Shout, so they turn round` };
  }
  if (t && t.mode !== 'follow') return t.mode === 'windup' ? { id: 'hush', title: 'Hush', text: 'Stay close. Somebody is here' } : { id: 'hunt', title: 'Tallow is here', text: 'He only moves when nobody is looking. One of you must keep facing him' };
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
      case 'code':
        return { id: `${cur}:code`, title: 'The reading stones', text: 'One holds the tablet and reads the signs aloud. The others press the stones in that order' };
      case 'chain':
        return { id: `${cur}:chain`, title: 'Hand in hand', text: 'Hold the lantern on the round stone, then stand in a line so the light can reach the sun' };
      case 'chimes':
        return { id: `${cur}:chimes`, title: 'All at once', text: `Ring ${def.stations.length > 2 ? 'all three bells' : 'both bells'} at the same moment, three times` };
      case 'chase':
        return { id: `${cur}:chase`, title: 'The long road', text: 'It is too quiet. Stay together, and be ready to run' };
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
    master: b.mode === 'dazed' ? ['He has dropped his smile', 'Beam! Burn the ink away'] : ['The Ringmaster', 'Two marks light up on the floor. Two of you must stand on them'],
    tallow: ['Tallow, the first keeper', 'He holds still while watched. Throw the lantern to each other past him, so he can see how'],
  }[g.level.boss];
  return { id: `boss:${b.mode === 'dazed' ? 'd' : 'r'}${b.round}`, title: boss[0], text: boss[1] };
}
export const mates = (g: GameView, you: number): PlayerState[] => g.players.filter((p) => p.id !== you && awake(p));
