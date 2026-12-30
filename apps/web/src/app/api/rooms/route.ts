import { pass, sameSite } from '@/lib/upstream';

/** Opens a room. It goes through our own address because some networks cut direct lines to the game server. */
export async function POST(req: Request): Promise<Response> {
  return sameSite(req) ? pass('/rooms', { method: 'POST' }) : Response.json({ error: 'origin' }, { status: 403 });
}
