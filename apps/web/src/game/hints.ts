import {
  CAMP_RADIUS, FLAME_INFO, FUEL_MAX, REACH, ROLE_WEIGHT, SCALE_GOAL, WISP_HAUNT, areaOf, awake, awayFromGuard, campNow, currentObstacle, dist, handleNear, holdFor, hunter, isArea, lampless, pieceLocked, scaleWeight, siteAt, siteFor, siteName, unseenBy,
  type GameView, type PlayerState,
} from '@lantern/shared';
import { GLYPHS } from '@/art/icons';
import { errand, partAt, scrapOf, signName } from './jobs';

export type HintKey = 'act' | 'hold' | 'throw' | 'beam' | 'none' | 'ability';
/** `no`: the button has nothing to do here yet, and the text says why. Pressing it shakes the circle. */
export interface Hint { key: HintKey; text: string; no?: boolean }
/** Something is here, but not yet. */
const notYet = (text: string): Hint => ({ key: 'none', text, no: true });

/** What the act button would do right now, in a few words. Keyboard prompts and the touch button share this. */
export function hintFor(g: GameView, me: PlayerState): Hint | null {
  if (g.hunter?.id === me.id) return evilHint(g, g.hunter);
  if (me.wisp) {
    if (me.cd <= 0 && g.shadows.some((s) => s.kind !== 'frog' && dist(s.x, s.y, me.x, me.y) < WISP_HAUNT)) return { key: 'act', text: 'Get in its way' };
    return { key: 'none', text: 'You are a wisp. Slow monsters down, show what is hidden, and lead the light to where you fell' };
  }
  if (me.held > 0 && g.shadows.find((s) => s.id === me.held)?.kind === 'tallow') return { key: 'act', text: 'Kick! Tallow is dragging you away. Tap fast, and ask for help' };
  if (me.held) return { key: 'act', text: me.held > 0 ? 'Kick! It is not your friend. Tap fast, or ask for help' : 'Kick! Something has your feet. Tap fast, or ask for help' };
  if (g.escape >= 0) return null;
  const stuck = g.players.find((p) => p.id !== me.id && p.held && awake(p) && dist(p.x, p.y, me.x, me.y) < REACH + 8);
  if (stuck) return { key: 'hold', text: `Pull ${stuck.name} free` };
  const l = g.lantern;
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  const o = g.obstacles[cur];
  const holding = l.holder === me.id;
  const near = (x: number, y: number, r: number) => dist(me.x, me.y, x, y) < r;
  if (me.grab) return o.grabbers < 2 ? { key: 'none', text: 'Too heavy alone. A friend must take the other side' } : { key: 'act', text: 'Let go' };

  const place = placeHint(g, me);
  if (place) return place;
  if (holding) {
    const i = g.level.rooms.findIndex((q) => q.kind === 'bowl' && near(q.x, q.y, REACH + 6));
    if (i >= 0) return { key: 'act', text: `Swap flames: ${FLAME_INFO[g.bowls[i]].name}. ${FLAME_INFO[g.bowls[i]].text}` };
  }

  const bc = g.level.beacon;
  const beaconReady = g.level.tutorial ? !def : g.boss.mode === 'gone';
  if (beaconReady && near(bc.x, bc.y, 135)) {
    if (dist(l.x, l.y, bc.x, bc.y) >= 150) return notYet('The beacon needs the lantern. Bring it here');
    const here = g.players.filter((p) => awake(p) && dist(p.x, p.y, bc.x, bc.y) < 135).length;
    if (here < Math.min(2, g.players.filter((p) => p.connected).length)) return notYet('It needs a friend. It takes two to light a beacon');
    return { key: 'hold', text: me.acting && holdFor(g, me)?.wait === 'friend' ? 'Keep holding. A friend must hold too' : 'Light the beacon together' };
  }

  if (def?.kind === 'heavy') {
    if (me.grab) return { key: 'act', text: o.grabbers < 2 ? 'Let go. It needs a friend on the other side' : 'Let go. Walk the same way to carry it' };
    const dh = dist(me.x, me.y, o.hx, o.hy) - 24;
    if (!holding && dh < REACH - 10 && !(l.mode === 'ground' && dist(me.x, me.y, l.x, l.y) < dh)) return { key: 'act', text: 'Lift with a friend' };
  }
  if (!holding && l.mode === 'ground' && near(l.x, l.y, REACH)) return { key: 'act', text: me.flasks > 0 && l.fuel < 60 ? 'Pour fuel into the lantern' : 'Take the lantern' };
  if (def && o.planks >= def.planks) {
    if (def.kind === 'bridge' && def.stations.some((s) => near(s.x, s.y, 58))) return { key: 'hold', text: !me.acting ? 'Haul the rope. Both ropes at once' : o.on.every(Boolean) ? 'Pull! It is coming' : 'Keep holding. It needs a friend on the other rope' };
    if (def.kind === 'code') {
      if (near(def.stations[0].x, def.stations[0].y, 62)) return { key: 'hold', text: me.acting ? 'It works! Keep holding, and tell them the signs' : 'Read the tablet' };
      const i = def.stations.findIndex((s, k) => k > 0 && near(s.x, s.y, 46));
      if (i > 0) return o.fed ? { key: 'act', text: `Press the ${GLYPHS[i - 1].name}` } : notYet(`The ${GLYPHS[i - 1].name} sleeps until a friend holds the tablet and reads`);
    }
    if (def.kind === 'chimes' && def.stations.some((s) => near(s.x, s.y, 58))) return { key: 'act', text: 'Ring it. Count to three together' };
    if (def.kind === 'mirrors' && !holding && near(def.stations[0].x, def.stations[0].y, REACH + 10)) {
      const w = me.acting ? holdFor(g, me)?.wait : 'aim';
      return { key: 'hold', text: w === 'beam' ? 'Keep holding. It needs the beam from a friend' : w === 'aim' ? 'Turn the mirror to the suns. You steer it with your aim' : 'Hold it still. The suns are waking' };
    };
  }
  const b = g.boss;
  if (!def && b.mode !== 'sleep' && b.mode !== 'gone') {
    if (g.level.boss === 'stag' && b.mode === 'dazed' && !holding && near(b.x, b.y, 96)) return { key: 'hold', text: 'Pull the stolen colour free' };
    if (g.level.boss === 'eel' && b.mode === 'under' && g.level.bossStations.some((s) => near(s.x, s.y, 60))) return { key: 'hold', text: !me.acting ? 'Ring the bell. Both bells at once' : b.on.every(Boolean) ? 'Keep ringing! It is rising' : 'Keep holding. It needs a friend on the other bell' };
    if (g.level.boss === 'moth' && !holding && g.level.bossStations.some((s) => near(s.x, s.y, REACH + 10))) return { key: 'hold', text: me.acting && !b.fed.some(Boolean) ? 'Keep holding. It needs the beam from a friend' : 'Turn the mirror on the moth' };
  }
  if (me.role === 'ember' && me.cd <= 0 && !holding && g.surprise !== 'blackout' && g.level.torches.some((t, i) => g.torches[i] <= 0 && near(t.x, t.y, 90))) return { key: 'ability', text: 'Light the torch. It keeps this spot safe' };
  if (me.flasks > 0 && l.mode !== 'air' && (holding || near(l.x, l.y, REACH + 10)) && l.fuel < FUEL_MAX - 22) return { key: 'act', text: 'Pour fuel into the lantern' };
  if (!holding && g.level.sites.length && me.candle < 15 && !g.plan) {
    // Leaving the light is easier with a flame of your own.
    const camp = campNow(g);
    const s = siteFor(g, me);
    const fire = (camp && near(camp.x, camp.y, CAMP_RADIUS * 0.7)) || g.level.torches.some((t, i) => g.torches[i] > 0 && near(t.x, t.y, REACH));
    // Only where the lantern will not be: some places part you from it, and a thief takes it away.
    const need = l.mode === 'taken' || (s && !g.sites[s.i].done && ['hall', 'mill', 'split', 'maze', 'locks', 'climb'].includes(s.kind) && partAt(g, me, s) === 'fetch');
    if (!need) return null;
    const lamp = l.mode !== 'air' && l.mode !== 'taken' && near(l.x, l.y, REACH + 14);
    if ((fire || lamp) && (fire || (s && near(s.door.x, s.door.y, 330)))) return { key: 'throw', text: me.candle > 0 ? 'Light a fresh candle' : 'Light a candle. It burns for a minute' };
  }
  return null;
}

/** Prompts for the places and the big gates. */
function placeHint(g: GameView, me: PlayerState): Hint | null {
  if (!g.level.sites.length) return null;
  const l = g.lantern;
  const holding = l.holder === me.id;
  const near = (q: { x: number; y: number }, r: number) => dist(q.x, q.y, me.x, me.y) < r;
  if (l.mode === 'taken') return near(l, 82) ? { key: 'hold', text: 'Pull the lantern out of his hands' } : null;
  if (me.ride) {
    const q = g.sites[me.ride - 1];
    const s = g.level.sites[me.ride - 1];
    if (q.step > 0) return { key: 'act', text: 'Hands! Everybody tap to shake them off' };
    const crew = g.players.filter((p) => p.ride === me.ride).length;
    if (crew < Math.min(2, g.players.filter(awake).length)) return notYet('Wait for a friend to get on');
    if (near(s.prize, 240) && !q.done) return { key: 'act', text: 'Step off' };
    if (near(s.post, 250) && q.done) return { key: 'act', text: 'Step off' };
    return { key: 'none', text: 'Steer the same way together' };
  }
  const link = g.level.links.find((k) => !g.doors[k.door] && near(k.lever, 46));
  if (link) return { key: 'act', text: 'Pull the lever. It opens a store of fuel at another place' };
  const d = areaOf(g);
  if (!d) return null;
  for (const s of g.level.sites) {
    if (s.area !== d.i) continue;
    const q = g.sites[s.i];
    if (s.kind === 'raft' && near(q, 84)) return { key: 'act', text: q.done ? 'Get on, and row back' : 'Get on the raft' };
    if (q.done) continue;
    if (s.kind === 'hall' && near(s.post, 62)) return { key: 'hold', text: me.acting ? 'It works! Keep holding, and tell them the signs' : 'Read the board' };
    if (s.kind === 'mill' && near(s.post, 62)) return { key: 'hold', text: me.acting ? 'It works! Keep holding. The wheel stands still' : 'Stop the wheel with the crank' };
    if (s.kind === 'locks' && s.stations.some((p) => near(p, 54))) return { key: 'act', text: 'Pull the lever. Water moves from one basin to another' };
    if (s.kind === 'wind' && near(s.prize, 74) && pieceLocked(g, s.i)) return notYet(`The ${siteName(g.level.region, s.kind).piece} is frozen fast. Light the brazier first`);
  }
  const at = siteAt(g, me.x, me.y);
  if (holding && at?.kind === 'hall' && !g.sites[at.i].done && lampless(g, me.x, me.y - at.dir * -60)) return { key: 'none', text: 'The lantern cannot go in there. Stay with it, or leave it with a friend' };
  const o = g.obstacles[d.i];
  if (o.planks < d.planks) return null;
  if (d.kind === 'map' && !holding && handleNear(g, me)) return { key: 'act', text: 'Dig here' };
  if (d.kind === 'scale') {
    const k = d.stations.findIndex((s, i) => i > 0 && near(s, 50));
    if (k > 0) return { key: 'act', text: o.on[k] ? 'Take this stone off the scale' : 'Put this stone on the scale' };
  }
  if (d.kind === 'shadow' && holding) return near({ x: d.limitX - 300, y: d.y }, 330) ? { key: 'none', text: 'Stand still. The nearer you are to a friend, the bigger their shadow' } : null;
  if (d.kind === 'guard' && o.fed && dist(me.x, me.y, o.hx, o.hy) < 100) {
    if (holding) return notYet('Your hands are full of light. A friend must pull the pins');
    if (!awayFromGuard(me, o)) return notYet('Not the front! Get behind it');
    const h = holdFor(g, me);
    if (!h) return null;
    if (h.wait === 'rest') return notYet('Wait. It is awake and shaking itself');
    return { key: 'hold', text: h.hands.length > 1 ? 'Pull together!' : me.acting ? 'Let go in the bright part for a bonus' : 'Pull the pin out of its back' };
  }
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
  if (g.vote && g.hunter?.id !== you) return { id: 'vote', title: 'A quiet fire', text: 'Nothing can hurt you here. Choose together' };
  if (g.plan && g.hunter?.id !== you) return { id: 'plan', title: 'Round the fire', text: 'Choose who goes where' };
  const t = hunter(g);
  if (g.hunter?.id === you) return { id: `evil:${g.hunter.caught}${g.plan || g.vote ? ':rest' : ''}`, title: 'You are Tallow', text: g.plan || g.vote ? 'They are resting by the fire. Find a good dark place to wait' : 'Drag them out of the light. You cannot move while they look at you' };
  if (g.escape >= 0) return { id: 'escape', title: 'Run!', text: 'The ground is falling behind you. Get everybody and the light to the far lamp' };
  if (g.lantern.mode === 'taken') return { id: 'thief', title: 'Tallow has the lantern!', text: 'He walks round the fire with it. Get close and pull it back, two of you if you can' };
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
  if (g.surprise === 'storm') return { id: 'storm', title: 'A storm', text: 'Rain eats the flame. Keep feeding it, and move when lightning freezes the monsters' };
  if (g.surprise === 'blackout') return { id: 'blackout', title: 'Every torch went out', text: 'The light is small now. Stay close together until it passes' };
  const cur = currentObstacle(g);
  const def = g.level.obstacles[cur];
  const me = g.players.find((p) => p.id === you);
  if (def && me && isArea(def.kind)) return errand(g, me) ?? gateGoal(g, me);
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
/** The puzzle at a big gate, told from where this keeper stands. */
function gateGoal(g: GameView, me: PlayerState): Goal {
  const d = areaOf(g)!;
  const o = g.obstacles[d.i];
  const holding = g.lantern.holder === me.id;
  switch (d.kind) {
    case 'map': {
      const round = Math.round(o.progress * 3);
      const { top, side } = scrapOf(g, me);
      const text = top !== null && side !== null ? `Dig where the ${signName(top)} from the top meets the ${signName(side)} from the side`
        : top !== null ? `Your scrap shows the ${signName(top)}, from the top row. Ask a friend which sign is on the side`
        : `Your scrap shows the ${signName(side!)}, from the side. Ask a friend which sign is on the top row`;
      return { id: `map:${round}:${top}:${side}`, title: `The torn map, ${round + 1} of 3`, text };
    }
    case 'scale': {
      const w = scaleWeight(g, d, o);
      return { id: `scale:${w.total === SCALE_GOAL}`, title: w.total === SCALE_GOAL ? 'Stand still' : `Make it weigh ${SCALE_GOAL}`, text: `Two keepers stand on the pan, and stones make up the rest. You weigh ${ROLE_WEIGHT[me.role]}` };
    }
    case 'shadow':
      return { id: `shadow:${holding}`, title: 'Shadows on the wall', text: holding ? 'Stand back and hold the light still, so your friends throw shadows on the wall' : `Stand between the light and the wall, so your shadow fills ${d.seals.length > 2 ? 'one of the three marks' : 'a mark'}` };
    default:
      return holding ? { id: 'guard:h', title: 'The Gatekeeper', text: 'It cannot take its eyes off the light. Walk round it slowly and keep it facing you' } : { id: `guard:p:${Math.round(o.progress * 3)}`, title: 'The Gatekeeper', text: `It watches the lantern. Get behind it and pull out ${3 - Math.round(o.progress * 3)} more ${o.progress > 0.5 ? 'pin' : 'pins'}` };
  }
}
export const mates = (g: GameView, you: number): PlayerState[] => g.players.filter((p) => p.id !== you && awake(p));
