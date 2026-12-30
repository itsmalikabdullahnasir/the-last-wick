import { CODE_ALPHABET, cleanCode, validCode } from '@lantern/shared';
import type { Env } from './env';

export { Room } from './room';

function allowedOrigin(req: Request, env: Env): string | null {
  const origin = req.headers.get('Origin');
  if (!origin) return null;
  return env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(origin) ? origin : null;
}

function newCode(): string {
  const raw = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(raw, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const origin = allowedOrigin(req, env);
    const cors: Record<string, string> = origin
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
      : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

    if (url.pathname === '/health') return json({ ok: true });
    if (!origin) return json({ error: 'origin' }, 403);

    if (url.pathname === '/rooms' && req.method === 'POST') {
      for (let i = 0; i < 4; i++) {
        const code = newCode();
        if (await env.ROOMS.get(env.ROOMS.idFromName(code)).open(code)) return json({ code });
      }
      return json({ error: 'busy' }, 503);
    }

    const m = /^\/rooms\/([A-Za-z0-9]{1,8})(\/ws)?$/.exec(url.pathname);
    if (m && req.method === 'GET') {
      const code = cleanCode(m[1]);
      if (!validCode(code)) return json({ error: 'missing' }, 404);
      const room = env.ROOMS.get(env.ROOMS.idFromName(code));
      if (m[2]) {
        if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'upgrade' }, 426);
        return room.fetch(req);
      }
      const info = await room.info();
      return info ? json(info) : json({ error: 'missing' }, 404);
    }
    return json({ error: 'not found' }, 404);
  },
} satisfies ExportedHandler<Env>;
