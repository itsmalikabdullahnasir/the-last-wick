import type { Emote, Need, PingKind } from '@lantern/shared';

/** Signal drawings on a 24 x 24 sheet. The wheel (SVG) and the world (canvas) share them. */
export const PING_ICON: Record<PingKind, { d: string; label: string; color: string }> = {
  here: { label: 'Come here', color: '#f0ae34', d: 'M7 22 L8 3 M8 4 C12 1 14 7 20 4 L19 13 C14 15 12 9 8 12' },
  danger: { label: 'Danger', color: '#e2502b', d: 'M2 12 C6 5 18 5 22 12 C18 19 6 19 2 12Z M12 8 C14 10 14 14 12 16 C10 14 10 10 12 8Z' },
  fuel: { label: 'Need fuel', color: '#ff9d2e', d: 'M9 2 H15 M10 3 L10 8 C6 11 4 14 5 18 C7 23 17 23 19 18 C20 14 18 11 14 8 L14 3 M7 15 C10 13 14 17 17 15' },
  help: { label: 'Help me', color: '#7cc4ff', d: 'M8 22 L7 13 C4 11 4 8 6 9 L8 11 L8 4 C8 2 10 2 10 4 L11 9 L11 3 C11 1 13 1 13 3 L14 9 L15 4 C15 2 17 2 17 5 L17 14 L15 22' },
  throw: { label: 'Throw it', color: '#ffd46b', d: 'M3 18 C7 4 15 3 20 10 M20 10 L20 4 M20 10 L14 9 M3 18 L6 21 L8 18 L5 15Z' },
  behind: { label: 'Behind you!', color: '#ff6b4a', d: 'M12 2 C17 2 19 6 18 11 C17 15 15 16 15 19 H9 C9 16 7 15 6 11 C5 6 7 2 12 2Z M9 9 L9 11 M15 9 L15 11 M10 22 H14' },
  wait: { label: 'Wait', color: '#d9cdb4', d: 'M6 2 H18 M6 22 H18 M7 2 C7 8 11 10 12 12 C13 10 17 8 17 2 M7 22 C7 16 11 14 12 12 C13 14 17 16 17 22 M9 20 H15' },
};
/** What the call for help says over a keeper, and what friends are told. */
export const NEED_TEXT: Record<Need, { call: string; told: string }> = {
  friend: { call: 'Need a friend here!', told: 'needs a friend' },
  light: { call: 'Bring the light!', told: 'needs the light' },
  fuel: { call: 'Need fuel!', told: 'needs fuel for the lantern' },
  loose: { call: 'Get me loose!', told: 'is caught. Pull them free' },
  revive: { call: 'Bring the light here!', told: 'is a wisp. Bring the light to where they fell' },
  turn: { call: 'Turn it round!', told: 'needs it to look the other way' },
  behind: { call: 'Get behind it!', told: 'says: get behind it' },
  look: { call: 'Look at him!', told: 'says: look at Tallow' },
};
/** Marks on the reading stones: four shapes nobody can mix up when shouting. */
export const GLYPHS = [
  { name: 'Sun', d: 'M12 7 C15 7 17 9 17 12 C17 15 15 17 12 17 C9 17 7 15 7 12 C7 9 9 7 12 7Z M12 1 V4 M12 20 V23 M1 12 H4 M20 12 H23 M4 4 L6 6 M18 18 L20 20 M4 20 L6 18 M18 6 L20 4' },
  { name: 'Moon', d: 'M16 3 C8 4 5 14 11 19 C14 22 19 21 21 18 C14 18 11 10 16 3Z' },
  { name: 'Fish', d: 'M2 12 C6 5 14 5 18 12 C14 19 6 19 2 12Z M18 12 L23 7 V17Z M7 11 L7 11.2' },
  { name: 'Key', d: 'M7 3 C11 3 12 9 9 11 C6 13 2 10 3 6 C4 4 5 3 7 3Z M9 11 L20 21 M16 17 L19 14 M13 14 L15 12' },
] as const;
/** Nine signs for doors, maps and boards. The first four are the reading stones. */
export const SIGNS = [
  ...GLYPHS,
  { name: 'Star', d: 'M12 2 L14.5 9 L22 9.5 L16 14 L18 21.5 L12 17 L6 21.5 L8 14 L2 9.5 L9.5 9Z' },
  { name: 'Wave', d: 'M2 9 C5 4 8 4 11 9 C14 14 17 14 21 8 M2 17 C5 12 8 12 11 17 C14 22 17 22 21 16' },
  { name: 'House', d: 'M3 11 L12 3 L21 11 M5 10 V21 H19 V10 M10 21 V15 H14 V21' },
  { name: 'Tree', d: 'M12 2 L19 12 H15 L20 18 H4 L9 12 H5Z M12 18 V23' },
  { name: 'Crown', d: 'M3 19 L2 7 L8 12 L12 4 L16 12 L22 7 L21 19Z' },
] as const;
/** Gifts chosen at campfires, by id. */
export const BOON_ICON: Record<string, string> = {
  beam: 'M2 12 L22 4 M2 12 H23 M2 12 L22 20',
  glow: 'M12 8 C15 8 16 10 16 12 C16 15 14 16 12 16 C9 16 8 14 8 12 C8 9 10 8 12 8Z M12 1 C19 2 23 6 23 12 C22 19 18 23 12 23 C5 22 1 18 1 12 C2 5 6 1 12 1Z',
  thrift: 'M12 22 C6 21 5 15 8 11 C9 14 11 12 11 9 C13 11 18 13 17 17 C16 21 15 22 12 22Z M12 2 V5 M4 6 L6 8 M20 6 L18 8',
  spring: 'M4 21 C7 14 9 20 11 13 C13 7 15 14 20 4 M20 4 L13 5 M20 4 L20 11',
  luck: 'M12 12 C6 13 3 8 7 5 C10 3 12 7 12 12 C12 7 14 3 17 5 C21 8 18 13 12 12 C18 11 21 16 17 19 C14 21 12 17 12 12 C12 17 10 21 7 19 C3 16 6 11 12 12Z',
  strong: 'M2 11 L7 6 L12 9 L17 6 L22 11 L17 17 L13 20 L6 16Z M12 9 L9 13 L12 14 L16 11',
  pockets: 'M4 6 H20 L19 20 C14 23 9 23 5 20Z M4 10 H20 M10 14 H14',
  comet: 'M16 12 C19 12 21 14 21 17 C21 20 19 21 16 21 C13 21 12 19 12 17 C12 14 14 12 16 12Z M12 13 L3 3 M15 11 L10 3 M11 17 L3 12',
  spark: 'M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10Z',
  soft: 'M8 3 C12 3 12 9 11 13 C10 16 6 16 6 12 C5 8 5 3 8 3Z M7 18 C10 17 11 19 10 21 C8 23 6 21 7 18Z M17 8 C20 8 20 13 19 16 C18 19 15 18 15 15 C14 12 14 8 17 8Z M16 20 L18 22',
};
export const EMOTE_ICON: Record<Emote, { d: string; label: string }> = {
  cheer: { label: 'Cheer', d: 'M12 2 L14 9 L21 8 L15 12 L19 19 L12 15 L5 19 L9 12 L3 8 L10 9Z' },
  thanks: { label: 'Thanks', d: 'M12 21 C2 14 2 6 7 4 C10 3 12 6 12 8 C12 6 14 3 17 4 C22 6 22 14 12 21Z' },
  sorry: { label: 'Sorry', d: 'M12 2 C16 9 19 12 19 16 C19 24 5 24 5 16 C5 12 8 9 12 2Z M9 17 C10 15 14 15 15 17' },
  laugh: { label: 'Laugh', d: 'M3 11 C3 1 21 1 21 11 C21 24 3 24 3 11Z M7 9 L10 10 M17 9 L14 10 M7 13 C9 19 15 19 17 13Z' },
};
