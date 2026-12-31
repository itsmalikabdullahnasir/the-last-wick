import { DIFFICULTIES, type Difficulty } from '@lantern/shared';

export const HARD: Record<Difficulty, { name: string; text: string }> = {
  story: { name: 'Story', text: 'Relaxed. The last fire always takes you back.' },
  normal: { name: 'Normal', text: 'Room for mistakes. Four second chances.' },
  nightmare: { name: 'Nightmare', text: 'Hungry flame, more to find. Two second chances.' },
};

/** How hard the night will be. Only whoever opened the room can change it. */
export function Hard({ value, onPick, locked = false, host = true }: { value: Difficulty; onPick: (d: Difficulty) => void; locked?: boolean; host?: boolean }) {
  return (
    <fieldset className="regions hard" disabled={locked}>
      <legend>{host ? 'How hard?' : 'The night is'}</legend>
      {DIFFICULTIES.map((d) => <button key={d} type="button" data-ink aria-pressed={value === d} onClick={() => onPick(d)}>{HARD[d].name}</button>)}
      <p>{HARD[value].text}</p>
    </fieldset>
  );
}
