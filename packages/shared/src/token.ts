/** Signed, stateless tokens. The web app issues them and the game server verifies them with the same secret. */
import { HATS } from './boons';
import type { Region, Role } from './constants';
import type { RunResult } from './sim';

const enc = new TextEncoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function signText(secret: string, text: string): Promise<string> {
  return b64(new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(text))));
}
export async function verifyText(secret: string, text: string, sig: string): Promise<boolean> {
  try {
    return await crypto.subtle.verify('HMAC', await key(secret), unb64(sig), enc.encode(text));
  } catch {
    return false;
  }
}

export interface GuestClaims { id: string; skins: string[]; hats: string[]; exp: number }
export async function signGuest(secret: string, c: GuestClaims): Promise<string> {
  const body = b64(enc.encode(JSON.stringify(c)));
  return `${body}.${await signText(secret, `guest:${body}`)}`;
}
export async function verifyGuest(secret: string, token: string, now: number): Promise<GuestClaims | null> {
  const [body, sig] = token.split('.');
  if (!body || !sig || !(await verifyText(secret, `guest:${body}`, sig))) return null;
  try {
    const c = JSON.parse(new TextDecoder().decode(unb64(body))) as GuestClaims;
    return typeof c.id === 'string' && Array.isArray(c.skins) && c.exp > now ? { ...c, hats: Array.isArray(c.hats) ? c.hats : ['none'] } : null;
  } catch {
    return null;
  }
}

/** What the game server reports when a run ends. */
export interface RunReport {
  runId: string;
  at: number;
  seed: number;
  result: RunResult;
  players: { guest: string; name: string; role: Role; skin: string; memories: number; revives: number }[];
}
export type { Region };

/** Cosmetic lantern-glass colours, earned by finishing runs. */
export interface Skin { id: string; name: string; how: string; color: string }
export const SKINS: Skin[] = [
  { id: 'plain', name: 'Amber glass', how: 'Every keeper starts with this', color: '#ffb84d' },
  { id: 'fern', name: 'Fern glass', how: 'Relight the Ink Forest', color: '#9ed45a' },
  { id: 'tide', name: 'Tide glass', how: 'Relight the Drowned Library', color: '#5cd0c4' },
  { id: 'frost', name: 'Frost glass', how: 'Relight the Glass Mountain', color: '#9cc8ff' },
  { id: 'petal', name: 'Petal glass', how: 'Gather 10 memories', color: '#ff8fa8' },
  { id: 'dawn', name: 'Dawn glass', how: 'Relight the Forest, the Library and the Mountain', color: '#fff0b8' },
];
export interface Career { forest: number; library: number; mountain: number; carnival: number; cellar: number; memories: number; runs: number; wins: number }
export function skinsFor(c: Career): string[] {
  const out = ['plain'];
  if (c.forest > 0) out.push('fern');
  if (c.library > 0) out.push('tide');
  if (c.mountain > 0) out.push('frost');
  if (c.memories >= 10) out.push('petal');
  if (c.forest > 0 && c.library > 0 && c.mountain > 0) out.push('dawn');
  return out;
}
export function hatsFor(c: Career): string[] {
  const earned: Record<string, boolean> = {
    none: true, acorn: c.runs >= 1, pot: c.runs >= 3, frog: c.runs >= 6, crown: c.wins >= 1, mushroom: c.forest > 0, fish: c.library > 0, icicle: c.mountain > 0, party: c.carnival > 0, candle: c.cellar > 0,
  };
  return HATS.filter((h) => earned[h.id]).map((h) => h.id);
}
