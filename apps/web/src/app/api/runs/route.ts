import { sql } from 'drizzle-orm';
import { verifyText } from '@lantern/shared';
import { db, secret } from '@/db';
import { profiles, runPlayers, runs } from '@/db/schema';
import { checkReport } from '@/lib/report';

/** Saves a finished run. Only the game server can sign one. */
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  if (raw.length > 8000) return Response.json({ error: 'size' }, { status: 413 });
  if (!(await verifyText(secret(), `run:${raw}`, req.headers.get('x-lantern-signature') ?? ''))) return Response.json({ error: 'signature' }, { status: 401 });
  const r = checkReport(raw, Date.now());
  if (!r) return Response.json({ error: 'report' }, { status: 422 });
  const s = r.result;
  const won = s.won ? 1 : 0;
  const people = new Map(r.players.map((p) => [p.guest, p]));
  const d = db();
  const seen = await d.select({ id: runs.id }).from(runs).where(sql`${runs.id} = ${r.runId}`).limit(1);
  if (seen.length) return Response.json({ ok: true, repeat: true });
  // One transaction: a repeat of the same run fails on its primary key and changes nothing.
  const add = (region: string) => (won && s.region === region ? 1 : 0);
  try {
    await d.batch([
      d.insert(runs).values({ id: r.runId, region: s.region, seed: r.seed, won, seconds: s.seconds, memories: s.memories, solved: s.solved, score: s.score, team: r.players.length }),
      ...[...people.values()].map((p) =>
        d
          .insert(profiles)
          .values({ id: p.guest, name: p.name, runs: 1, wins: won, forest: add('forest'), library: add('library'), mountain: add('mountain'), carnival: add('carnival'), cellar: add('cellar'), memories: s.memories })
          .onConflictDoUpdate({
            target: profiles.id,
            set: {
              name: p.name, runs: sql`${profiles.runs} + 1`, wins: sql`${profiles.wins} + ${won}`, forest: sql`${profiles.forest} + ${add('forest')}`, library: sql`${profiles.library} + ${add('library')}`,
              mountain: sql`${profiles.mountain} + ${add('mountain')}`, carnival: sql`${profiles.carnival} + ${add('carnival')}`, cellar: sql`${profiles.cellar} + ${add('cellar')}`, memories: sql`${profiles.memories} + ${s.memories}`, seenAt: sql`now()`,
            },
          }),
      ),
      d.insert(runPlayers).values(r.players.map((p, slot) => ({ runId: r.runId, slot, guest: p.guest, name: p.name, role: p.role }))),
    ]);
  } catch (e) {
    console.error('Run not saved', r.runId, e);
    return Response.json({ error: 'database' }, { status: 503 });
  }
  return Response.json({ ok: true });
}
