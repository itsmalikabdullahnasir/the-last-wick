/** Per-device preferences, kept in this browser only. */
export type Action = 'up' | 'down' | 'left' | 'right' | 'act' | 'ability' | 'throw' | 'drop' | 'beam' | 'wheel' | 'shout' | 'help' | 'map';
export interface Settings {
  music: number;
  effects: number;
  motion: 'auto' | 'reduced' | 'full';
  shake: boolean;
  captions: boolean;
  /** Gentle keeps the monsters but drops the sudden face and loud stings. */
  scares: 'full' | 'gentle';
  contrast: boolean;
  quality: 'auto' | 'low' | 'high';
  keys: Record<Action, string>;
}
export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'up', label: 'Walk up' }, { id: 'left', label: 'Walk left' }, { id: 'down', label: 'Walk down' }, { id: 'right', label: 'Walk right' },
  { id: 'act', label: 'Use / hold' }, { id: 'ability', label: 'Role ability' }, { id: 'throw', label: 'Throw lantern / light candle' }, { id: 'beam', label: 'Focus beam' },
  { id: 'drop', label: 'Set lantern down' }, { id: 'wheel', label: 'Signal wheel' }, { id: 'help', label: 'Ask for help' }, { id: 'shout', label: 'Shout: behind you!' }, { id: 'map', label: 'Map and your job' },
];
export const DEFAULTS: Settings = {
  music: 0.6, effects: 0.8, motion: 'auto', shake: true, captions: true, scares: 'full', contrast: false, quality: 'auto',
  keys: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', act: 'KeyE', ability: 'Space', throw: 'KeyF', drop: 'KeyX', beam: 'ShiftLeft', wheel: 'KeyQ', shout: 'KeyB', help: 'KeyH', map: 'KeyM' },
};
const KEY = 'lk.settings.v1';
let cache: Settings | null = null;
const subs = new Set<() => void>();

export function getSettings(): Settings {
  if (cache) return cache;
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    cache = { ...DEFAULTS, ...raw, keys: { ...DEFAULTS.keys, ...raw.keys } };
  } catch {
    cache = DEFAULTS;
  }
  return cache;
}
export function setSettings(patch: Partial<Settings>): void {
  cache = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Private windows may refuse storage; the setting still applies until the page closes.
  }
  subs.forEach((f) => f());
}
export function onSettings(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}
export function prefersReducedMotion(): boolean {
  const m = getSettings().motion;
  if (m !== 'auto') return m === 'reduced';
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function keyLabel(code: string): string {
  const named: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Enter', Tab: 'Tab' };
  return named[code] ?? code.replace(/^Key|^Digit/, '');
}
