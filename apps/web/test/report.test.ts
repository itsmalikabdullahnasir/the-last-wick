import { describe, expect, it } from 'vitest';
import { checkReport } from '../src/lib/report';

const now = 1_800_000_000_000;
const good = () => ({
  runId: '3f2b8c1e-1111-4222-8333-444455556666', at: now, seed: 42, result: { won: true, region: 'forest', seconds: 600, memories: 3, fuel: 40, solved: 7, score: 6000, stars: 3 },
  players: ['a', 'b'].map((c) => ({ guest: `3f2b8c1e-1111-4222-8333-44445555666${c}`, name: 'Pip', role: 'ember', skin: 'plain', memories: 3, revives: 0 })),
});
const check = (edit: (r: ReturnType<typeof good>) => void) => {
  const r = good();
  edit(r);
  return checkReport(JSON.stringify(r), now);
};

describe('run reports', () => {
  it('pass when complete', () => expect(check(() => {})).not.toBeNull());
  it('fail when any field is out of range', () => {
    expect(check((r) => (r.runId = 'x'))).toBeNull();
    expect(check((r) => (r.at = now - 3_600_000))).toBeNull();
    expect(check((r) => (r.result.region = 'moon'))).toBeNull();
    expect(check((r) => (r.result.seconds = 20))).toBeNull();
    expect(check((r) => (r.result.score = 1e9))).toBeNull();
    expect(check((r) => r.players.pop())).toBeNull();
    expect(check((r) => (r.players[0].guest = "'; drop table runs"))).toBeNull();
    expect(checkReport('not json', now)).toBeNull();
    expect(checkReport('null', now)).toBeNull();
  });
  it('clean the names they carry', () => expect(check((r) => (r.players[0].name = '<script>'))!.players[0].name).toBe('script'));
});
