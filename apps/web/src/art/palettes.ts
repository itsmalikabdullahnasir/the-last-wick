import type { Region, Role } from '@lantern/shared';

export interface Palette {
  name: string;
  line: string;
  ground: string[];
  wall: string[];
  deep: string;
  accent: string;
  accent2: string;
  water: string;
  sky: string;
  inkDeep: [number, number, number];
  inkPale: [number, number, number];
}
export const PALETTES: Record<Region, Palette> = {
  carnival: {
    name: 'Hushed Carnival', line: 'The music has been waiting.',
    ground: ['#f2ddae', '#e9bd8c', '#f6e8c8', '#dd9670'], wall: ['#b8362f', '#e9dcc0', '#2b7f86', '#d9982b'],
    deep: '#16304a', accent: '#d8442a', accent2: '#f2b233', water: '#36a3a0', sky: '#f8cf92',
    inkDeep: [0.055, 0.055, 0.075], inkPale: [0.63, 0.62, 0.6],
  },
  cellar: {
    name: 'Wax Cellar', line: 'He is still sitting there.',
    ground: ['#e3d2a6', '#c9b383', '#f0e3bf', '#b99c70'], wall: ['#8b6a49', '#dccb9f', '#6a4d42', '#b98a45'],
    deep: '#1d1a22', accent: '#c9502b', accent2: '#ffc95e', water: '#a89a72', sky: '#e8c88a',
    inkDeep: [0.05, 0.047, 0.055], inkPale: [0.61, 0.59, 0.55],
  },
  forest: {
    name: 'Ink Forest', line: 'The trees drank the colour first.',
    ground: ['#d9c98a', '#b9c46a', '#8fae5a', '#e6b96a'], wall: ['#1f6f54', '#2c8a5a', '#135a56', '#5a9b3f'],
    deep: '#123c3e', accent: '#d9432f', accent2: '#f2b233', water: '#2f7f86', sky: '#f3dca0',
    inkDeep: [0.05, 0.062, 0.075], inkPale: [0.6, 0.62, 0.6],
  },
  library: {
    name: 'Drowned Library', line: 'Every book remembers the light.',
    ground: ['#e8d3a4', '#d8b98a', '#a9cbbb', '#f0dfba'], wall: ['#a5482f', '#7d3b2d', '#c4763a', '#27606e'],
    deep: '#0e3f57', accent: '#e8604c', accent2: '#e9b949', water: '#1f93a0', sky: '#bfe3d8',
    inkDeep: [0.045, 0.062, 0.085], inkPale: [0.6, 0.63, 0.64],
  },
  mountain: {
    name: 'Glass Mountain', line: 'The wind knows your names.',
    ground: ['#eef0ea', '#cfe4ea', '#f6d9cc', '#b9d8e6'], wall: ['#5fa9c9', '#e38d86', '#8cc9d6', '#3d7ea8'],
    deep: '#1d4a78', accent: '#e8556a', accent2: '#f7c65b', water: '#8fd3e6', sky: '#fbe1cf',
    inkDeep: [0.062, 0.066, 0.085], inkPale: [0.68, 0.69, 0.7],
  },
};

/** Role colours stay distinct for the common kinds of colour blindness, and every role also has its own shape. */
/** The same colours, bright enough to read as a thin line on black. */
export const GLOW: Record<Role, string> = { ember: '#ff7a4a', weaver: '#35d6b6', warden: '#79aaff', moth: '#ffc2dc' };
export const ROLE: Record<Role, { name: string; color: string; dark: string; shape: 'flame' | 'spool' | 'shield' | 'wing'; can: string; ability: string }> = {
  ember: { name: 'Ember', color: '#e2502b', dark: '#7d2016', shape: 'flame', can: 'Carries extra fuel flasks', ability: 'Light torches, or throw fuel from afar' },
  weaver: { name: 'Weaver', color: '#119a83', dark: '#0b4c4a', shape: 'spool', can: 'Works bridge ropes twice as fast', ability: 'Thread a friend, then pull them to you' },
  warden: { name: 'Warden', color: '#2f63c4', dark: '#16305f', shape: 'shield', can: 'Stands firm against shadows', ability: 'Push shadows back and draw a safe ring' },
  moth: { name: 'Moth', color: '#eab0c8', dark: '#8d4a6d', shape: 'wing', can: 'Fast, and lasts longest in the dark', ability: 'Show hidden signs and things to everyone' },
};
