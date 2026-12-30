import type { Emote, PingKind } from '@lantern/shared';

/** Signal drawings on a 24 x 24 sheet. The wheel (SVG) and the world (canvas) share them. */
export const PING_ICON: Record<PingKind, { d: string; label: string; color: string }> = {
  here: { label: 'Come here', color: '#f0ae34', d: 'M7 22 L8 3 M8 4 C12 1 14 7 20 4 L19 13 C14 15 12 9 8 12' },
  danger: { label: 'Danger', color: '#e2502b', d: 'M2 12 C6 5 18 5 22 12 C18 19 6 19 2 12Z M12 8 C14 10 14 14 12 16 C10 14 10 10 12 8Z' },
  fuel: { label: 'Need fuel', color: '#ff9d2e', d: 'M9 2 H15 M10 3 L10 8 C6 11 4 14 5 18 C7 23 17 23 19 18 C20 14 18 11 14 8 L14 3 M7 15 C10 13 14 17 17 15' },
  help: { label: 'Help me', color: '#7cc4ff', d: 'M8 22 L7 13 C4 11 4 8 6 9 L8 11 L8 4 C8 2 10 2 10 4 L11 9 L11 3 C11 1 13 1 13 3 L14 9 L15 4 C15 2 17 2 17 5 L17 14 L15 22' },
  throw: { label: 'Throw it', color: '#ffd46b', d: 'M3 18 C7 4 15 3 20 10 M20 10 L20 4 M20 10 L14 9 M3 18 L6 21 L8 18 L5 15Z' },
  wait: { label: 'Wait', color: '#d9cdb4', d: 'M6 2 H18 M6 22 H18 M7 2 C7 8 11 10 12 12 C13 10 17 8 17 2 M7 22 C7 16 11 14 12 12 C13 14 17 16 17 22 M9 20 H15' },
};
export const EMOTE_ICON: Record<Emote, { d: string; label: string }> = {
  cheer: { label: 'Cheer', d: 'M12 2 L14 9 L21 8 L15 12 L19 19 L12 15 L5 19 L9 12 L3 8 L10 9Z' },
  thanks: { label: 'Thanks', d: 'M12 21 C2 14 2 6 7 4 C10 3 12 6 12 8 C12 6 14 3 17 4 C22 6 22 14 12 21Z' },
  sorry: { label: 'Sorry', d: 'M12 2 C16 9 19 12 19 16 C19 24 5 24 5 16 C5 12 8 9 12 2Z M9 17 C10 15 14 15 15 17' },
  laugh: { label: 'Laugh', d: 'M3 11 C3 1 21 1 21 11 C21 24 3 24 3 11Z M7 9 L10 10 M17 9 L14 10 M7 13 C9 19 15 19 17 13Z' },
};
