import type { Region } from '@lantern/shared';

/** The memories found on this device. They are story, not score, so they stay in this browser. */
const KEY = 'lk.memories.v1';
let cache: string[] | null = null;
const subs = new Set<() => void>();
const NONE: string[] = [];

export function foundMemories(): string[] {
  if (cache) return cache;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    cache = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    cache = [];
  }
  return cache;
}
export const noMemories = (): string[] => NONE;
export function onMemories(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}
export function rememberMemory(region: Region, index: number): void {
  const id = `${region}:${index}`;
  if (foundMemories().includes(id)) return;
  cache = [...foundMemories(), id];
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Kept until the page closes.
  }
  subs.forEach((f) => f());
}
