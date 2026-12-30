import 'server-only';

/** The game server, as reached from our own functions. */
export const UPSTREAM = process.env.NEXT_PUBLIC_REALTIME_URL ?? 'http://127.0.0.1:8787';
export const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://127.0.0.1:3100';

/** Browsers name the page that is calling. Only our own pages may use these routes. */
export function sameSite(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return req.headers.get('sec-fetch-site') === 'same-origin';
  try {
    return new URL(origin).host === (req.headers.get('x-forwarded-host') ?? req.headers.get('host'));
  } catch {
    return false;
  }
}
export async function pass(path: string, init?: RequestInit): Promise<Response> {
  try {
    const r = await fetch(`${UPSTREAM}${path}`, { ...init, headers: { Origin: SITE }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    return new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('Game server unreachable', e);
    return Response.json({ error: 'unreachable' }, { status: 502 });
  }
}
