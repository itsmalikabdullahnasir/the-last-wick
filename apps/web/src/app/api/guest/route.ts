import { eq } from 'drizzle-orm';
import { hatsFor, signGuest, skinsFor, verifyGuest } from '@lantern/shared';
import { db, secret } from '@/db';
import { profiles } from '@/db/schema';

const YEAR = 365 * 24 * 3600 * 1000;
const EMPTY = { runs: 0, wins: 0, forest: 0, library: 0, mountain: 0, carnival: 0, cellar: 0, memories: 0 };

/** Issues or renews a signed guest pass. Reads the profile for unlocks; never writes. */
export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { token?: unknown };
  const now = Date.now();
  const old = typeof body.token === 'string' && body.token.length < 1200 ? await verifyGuest(secret(), body.token, now) : null;
  const id = old?.id ?? crypto.randomUUID();
  let career = EMPTY;
  let name = '';
  if (old) {
    try {
      const [p] = await db().select().from(profiles).where(eq(profiles.id, id)).limit(1);
      if (p) {
        career = { runs: p.runs, wins: p.wins, forest: p.forest, library: p.library, mountain: p.mountain, carnival: p.carnival, cellar: p.cellar, memories: p.memories };
        name = p.name;
      }
    } catch (e) {
      // The database may be asleep or over its limit. Playing must still work, with the unlocks already in the pass.
      console.error('Profile lookup failed', e);
      return Response.json({ token: body.token, name, skins: old.skins, hats: old.hats, career });
    }
  }
  const skins = skinsFor(career);
  const hats = hatsFor(career);
  return Response.json({ token: await signGuest(secret(), { id, skins, hats, exp: now + YEAR }), name, skins, hats, career });
}
