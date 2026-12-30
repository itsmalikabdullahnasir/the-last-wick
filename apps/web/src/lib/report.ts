import { REGIONS, ROLES, cleanName, type RunReport } from '@lantern/shared';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const int = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b;

/** Even a signed report is checked field by field before it reaches the database. */
export function checkReport(raw: string, now: number): RunReport | null {
  let r: RunReport;
  try {
    r = JSON.parse(raw) as RunReport;
  } catch {
    return null;
  }
  const s = r?.result;
  if (!s || !UUID.test(r.runId) || !int(r.at, now - 10 * 60_000, now + 60_000) || !int(r.seed, 0, 1e6)) return null;
  if (!REGIONS.includes(s.region) || typeof s.won !== 'boolean' || !int(s.seconds, 0, 4 * 3600) || !int(s.memories, 0, 20) || !int(s.solved, 0, 20) || !int(s.score, 0, 100_000)) return null;
  // Nobody can walk a whole region this fast, so such a win would mean something is broken.
  if (s.won && s.seconds < 60) return null;
  if (!Array.isArray(r.players) || r.players.length < 2 || r.players.length > 4) return null;
  for (const p of r.players) {
    if (!UUID.test(p.guest) || !ROLES.includes(p.role) || !int(p.memories, 0, 20)) return null;
    p.name = cleanName(p.name) || 'Keeper';
  }
  return r;
}
