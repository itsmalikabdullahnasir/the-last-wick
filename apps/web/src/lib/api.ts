import type { Career } from '@lantern/shared';

/** Calls to the web app and the game server. */
export const REALTIME = process.env.NEXT_PUBLIC_REALTIME_URL ?? 'http://127.0.0.1:8787';

/** Some networks reset direct lines to the game server. Remember which way worked, for a few hours. */
export type Route = 'direct' | 'relay';
const ROUTE = 'lk.route.v1';
export function savedRoute(): Route {
  try {
    return Number(localStorage.getItem(ROUTE) ?? 0) > Date.now() ? 'relay' : 'direct';
  } catch {
    return 'direct';
  }
}
export function saveRoute(r: Route): void {
  try {
    if (r === 'relay') localStorage.setItem(ROUTE, String(Date.now() + 6 * 3600_000));
    else localStorage.removeItem(ROUTE);
  } catch {
    // It will simply be found out again next time.
  }
}

export async function createRoom(): Promise<string> {
  const r = await fetch('/api/rooms', { method: 'POST' });
  if (!r.ok) throw new Error('create');
  return ((await r.json()) as { code: string }).code;
}
export async function roomInfo(code: string): Promise<{ players: number; running: boolean; full: boolean } | null> {
  const r = await fetch(`/api/rooms/${code}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('info');
  return r.json();
}

export interface Profile { token: string; name: string; skins: string[]; hats: string[]; career: Career }
const KEY = 'lk.guest.v1';
let pending: Promise<Profile> | null = null;

/** The guest pass lives in this browser. The server signs it, so nobody can wear another keeper's name in the ledger. */
export function guest(refresh = false): Promise<Profile> {
  if (pending && !refresh) return pending;
  pending = (async () => {
    let old = '';
    try {
      old = localStorage.getItem(KEY) ?? '';
    } catch {
      // Storage refused: play as a fresh guest.
    }
    const r = await fetch('/api/guest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: old }) });
    if (!r.ok) throw new Error('guest');
    const p = (await r.json()) as Profile;
    try {
      localStorage.setItem(KEY, p.token);
    } catch {
      // As above.
    }
    return p;
  })();
  pending.catch(() => (pending = null));
  return pending;
}

const FIRST = ['Ash', 'Bram', 'Clove', 'Dew', 'Fenn', 'Iris', 'Juno', 'Lark', 'Moss', 'Nettle', 'Odd', 'Pip', 'Quill', 'Rue', 'Sorrel', 'Tamsin', 'Wick', 'Yarrow'];
export function savedName(): string {
  try {
    const n = localStorage.getItem('lk.name');
    if (n) return n;
    const made = FIRST[Math.floor(Math.random() * FIRST.length)];
    localStorage.setItem('lk.name', made);
    return made;
  } catch {
    return FIRST[Math.floor(Math.random() * FIRST.length)];
  }
}
export function saveName(n: string): void {
  try {
    localStorage.setItem('lk.name', n);
  } catch {
    // Not essential.
  }
}
export function savedSkin(set?: string): string {
  try {
    if (set) localStorage.setItem('lk.skin', set);
    return localStorage.getItem('lk.skin') ?? 'plain';
  } catch {
    return 'plain';
  }
}
export function savedHat(set?: string): string {
  try {
    if (set) localStorage.setItem('lk.hat', set);
    return localStorage.getItem('lk.hat') ?? 'none';
  } catch {
    return 'none';
  }
}
