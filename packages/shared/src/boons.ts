/** Gifts chosen together at campfires, or found in side rooms. They last for the run. */
export interface Boon { id: string; name: string; text: string }
export const BOONS: Boon[] = [
  { id: 'beam', name: 'Long beam', text: 'The beam reaches a third further' },
  { id: 'glow', name: 'Wide glow', text: 'The lantern lights more ground' },
  { id: 'thrift', name: 'Slow wick', text: 'Fuel burns a fifth slower' },
  { id: 'spring', name: 'Spring heels', text: 'The dash after a catch lasts much longer' },
  { id: 'luck', name: 'Slippery', text: 'The first time Tallow grabs somebody, he loses his grip' },
  { id: 'strong', name: 'Strong hands', text: 'Pull friends free and bring them back twice as fast' },
  { id: 'pockets', name: 'Deep pockets', text: 'Everyone carries one more flask, and gets one now' },
  { id: 'comet', name: 'Comet', text: 'A thrown lantern hits wider and stuns for longer' },
  { id: 'spark', name: 'Cheap sparks', text: 'The flash costs half the fuel' },
  { id: 'soft', name: 'Soft soles', text: 'Everyone walks a little faster' },
];
export const boonIndex = (id: string): number => BOONS.findIndex((b) => b.id === id);

export const FLAMES = ['gold', 'blue', 'red', 'green'] as const;
export type Flame = (typeof FLAMES)[number];
export const FLAME_INFO: Record<Flame, { name: string; text: string; color: string }> = {
  gold: { name: 'Gold flame', text: 'Burns a little slower', color: '#ffc95e' },
  blue: { name: 'Blue flame', text: 'Shows hidden things and unmasks false friends', color: '#7cc4ff' },
  red: { name: 'Red flame', text: 'Burns shadows in its light, but eats more fuel', color: '#ff6b4a' },
  green: { name: 'Green flame', text: 'Brings colour back twice as fast, and its paint lasts longer', color: '#8fdc7a' },
};

/** Things to wear, earned by playing. */
export interface Hat { id: string; name: string; how: string }
export const HATS: Hat[] = [
  { id: 'none', name: 'Bare hood', how: 'Everyone starts with this' },
  { id: 'acorn', name: 'Acorn cap', how: 'Finish a run, won or lost' },
  { id: 'pot', name: 'Cooking pot', how: 'Finish 3 runs' },
  { id: 'frog', name: 'Small frog', how: 'Finish 6 runs' },
  { id: 'crown', name: 'Paper crown', how: 'Win a run' },
  { id: 'mushroom', name: 'Mushroom', how: 'Relight the Ink Forest' },
  { id: 'fish', name: 'Surprised fish', how: 'Relight the Drowned Library' },
  { id: 'icicle', name: 'Icicles', how: 'Relight the Glass Mountain' },
  { id: 'party', name: 'Party hat', how: 'Relight the Hushed Carnival' },
  { id: 'candle', name: 'Lit candle', how: 'Sit with Tallow in the Wax Cellar' },
];
