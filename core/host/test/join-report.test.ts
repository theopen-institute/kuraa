// A join's report (0996, joinReport.ts): each way tried, when, and how it ended, as one block; said where the join fell
// back on another way or failed; and kept for a report of what went wrong (0936).
import { describe, expect, it } from 'vitest';
import { failedJoins, JoinReport, keepFailedJoin } from '../src/peers/joinReport.js';
import { makeReport, packReport, unpackReport } from '../src/reports.js';

/** A clock moved by hand. */
function clock() {
  let t = 1_000_000;
  return { now: () => t, go: (ms: number) => void (t += ms) };
}

describe('a join report', () => {
  it('says each try, when it began, and how it ended, or that it was still trying', () => {
    const c = clock();
    const r = new JoinReport(c.now);
    const dht = r.tried('DHT', '48e7ebcd…, relay 4f825741… at hand');
    c.go(100);
    const tcp = r.tried('TCP', '11.0.0.20:5872 (b962cc16…)');
    c.go(200);
    tcp(true, '');
    r.saw('b962cc16… connected (11.0.0.20:5872, TCP)');
    c.go(200);
    r.letIn('11.0.0.20', '11.0.0.20:5872, TCP');
    r.tried('local network', '192.168.1.4:4100 (11aa22bb…)');
    c.go(1500);
    dht(false, 'nothing answers there any more (PEER_NOT_FOUND)');
    // A try's end said once: the first.
    dht(true, 'later');
    expect(r.lines('joined, let in by 11.0.0.20', ['This computer: offline, as far as the network can tell'])).toEqual([
      'join report: joined, let in by 11.0.0.20, after 2.0 s',
      '    0.0 s  DHT to 48e7ebcd…, relay 4f825741… at hand: failed at 2.0 s, nothing answers there any more (PEER_NOT_FOUND)',
      '    0.1 s  TCP to 11.0.0.20:5872 (b962cc16…): connected at 0.3 s',
      '    0.3 s  b962cc16… connected (11.0.0.20:5872, TCP)',
      '    0.5 s  let in by 11.0.0.20 (11.0.0.20:5872, TCP)',
      '    0.5 s  local network to 192.168.1.4:4100 (11aa22bb…): still trying',
      '  This computer: offline, as far as the network can tell',
    ]);
  });

  it('counts a join as fallen back where a try failed first, or it got in over a server\'s TCP address; not where it got in the first way', () => {
    const direct = new JoinReport();
    direct.tried('DHT', '48e7ebcd…')(true, 'at 11.0.1.1:40000');
    direct.letIn('owner', '11.0.1.1:40000, UDP');
    expect(direct.fellBack()).toBe(false);

    const afterFailure = new JoinReport();
    afterFailure.tried('DHT', '48e7ebcd…')(false, 'no connection could be made to it (PEER_CONNECTION_FAILED)');
    afterFailure.tried('DHT', '48e7ebcd…, relay 4f825741… at hand')(true, '');
    afterFailure.letIn('owner', '11.0.0.20:5872, UDP');
    expect(afterFailure.fellBack()).toBe(true);

    const overTcp = new JoinReport();
    overTcp.tried('TCP', '11.0.0.20:5872 (b962cc16…)')(true, '');
    overTcp.letIn('server', '11.0.0.20:5872, TCP');
    expect(overTcp.fellBack()).toBe(true);
  });

  it('keeps so many entries, and says how many more', () => {
    const r = new JoinReport();
    for (let i = 0; i < 100; i++) r.tried('DHT', `${String(i).padStart(8, '0')}…`)(false, 'x');
    const lines = r.lines('failed: Could not join');
    expect(lines).toHaveLength(1 + 80 + 1);
    expect(lines.at(-1)).toBe('  and 20 more');
  });

  it('is kept, the last five, for a report of what went wrong, and goes in it', async () => {
    for (let i = 1; i <= 7; i++) keepFailedJoin(`join report: failed: ${i}, after 120.0 s`);
    expect(failedJoins()).toEqual([3, 4, 5, 6, 7].map((i) => `join report: failed: ${i}, after 120.0 s`));
    const given = { why: 'asked' as const, console: [], device: { name: 'Mac', release: null, platform: 'darwin arm64', system: 'Darwin' }, workspaces: [] };
    const r = await makeReport([], { ...given, joins: failedJoins() });
    expect((await unpackReport(await packReport(r)))?.joins).toEqual(failedJoins());
    // None failed: no field.
    expect((await makeReport([], given)).joins).toBeUndefined();
  });
});
