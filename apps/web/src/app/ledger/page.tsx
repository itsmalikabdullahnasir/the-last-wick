import type { Metadata } from 'next';
import { REGIONS, type Region } from '@lantern/shared';
import { topRuns, type Entry } from '@/lib/ledger';
import { Ledger } from '@/ui/Ledger';

export const metadata: Metadata = { title: 'The ledger', description: 'The brightest runs in every region.' };
/** Cached for a minute, so the page costs the database almost nothing. */
export const revalidate = 60;

export default async function Page() {
  let boards: Record<Region, Entry[]> | null = null;
  try {
    const all = await Promise.all(REGIONS.map((r) => topRuns(r)));
    boards = Object.fromEntries(REGIONS.map((r, i) => [r, all[i]])) as Record<Region, Entry[]>;
  } catch (e) {
    console.error('Ledger unavailable', e);
  }
  return <Ledger boards={boards} />;
}
