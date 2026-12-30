import 'server-only';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Region, Role } from '@lantern/shared';
import { db } from '@/db';
import { runPlayers, runs } from '@/db/schema';

export interface Entry { id: string; score: number; seconds: number; memories: number; team: { name: string; role: Role }[] }

export async function topRuns(region: Region, limit = 12): Promise<Entry[]> {
  const rows = await db().select().from(runs).where(and(eq(runs.region, region), eq(runs.won, 1))).orderBy(desc(runs.score)).limit(limit);
  if (!rows.length) return [];
  const who = await db().select().from(runPlayers).where(inArray(runPlayers.runId, rows.map((r) => r.id))).orderBy(runPlayers.slot);
  return rows.map((r) => ({ id: r.id, score: r.score, seconds: r.seconds, memories: r.memories, team: who.filter((w) => w.runId === r.id).map((w) => ({ name: w.name, role: w.role as Role })) }));
}
