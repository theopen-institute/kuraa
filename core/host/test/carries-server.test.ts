// A server's carries (0754, 1001): run in its own folder as it starts, each from the state alone; carried twice, the
// second time nothing is needed and nothing changes. The reports inbox (0936) into its component's folder, every report
// kept, and whether it took them into the component's option.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carryServer, forgetCarried } from '../src/carries/run.js';
import serverReportsMoved from '../src/carries/server-reports-moved.js';
import serverPushMoved from '../src/carries/server-push-moved.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  forgetCarried();
});

function folder(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-server-carries-'));
  dirs.push(d);
  return d;
}

/** Every file under a folder, by its path from it, with its bytes. */
function files(dir: string, at = ''): Record<string, string> {
  if (!existsSync(dir)) return {};
  const out: Record<string, string> = {};
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) Object.assign(out, files(p, `${at}${e.name}/`));
    else out[`${at}${e.name}`] = readFileSync(p, 'hex');
  }
  return out;
}

const KEY = 'ab'.repeat(32);
const REPORTS = ['2026-12-01T10-00-00-aaaaa.sealed', '2026-12-19T15-41-44-k2f9a.sealed'];

/** A server's folder as one before 1001 kept its reports: its key, two reports, one still coming, and its settings. */
function before(takes: boolean): { data: string; log: string[] } {
  const data = folder();
  mkdirSync(join(data, 'reports'));
  writeFileSync(join(data, 'reports', 'key.json'), JSON.stringify({ secretKey: KEY, takes }));
  for (const [i, n] of REPORTS.entries()) writeFileSync(join(data, 'reports', n), Buffer.alloc(1500 + i, i + 1));
  writeFileSync(join(data, 'reports', '.coming-0123456789abcdef'), 'half');
  writeFileSync(join(data, 'settings.json'), JSON.stringify({ v: 1, settings: { name: 'Field server', components: { other: true } }, changes: [{ at: 1, by: { id: 'x', name: 'Ada' }, what: ['name'] }] }));
  return { data, log: [] };
}

describe('a server’s carries (0754, 1001)', () => {
  it('moves its reports inbox into its component’s folder, every report kept, and its taking them into the component’s option; twice, nothing needed, nothing changed', async () => {
    const { data, log } = before(true);
    const was = files(join(data, 'reports'));
    const ctx = { data, server: true, log: (m: string) => log.push(m) };
    expect(await serverReportsMoved.needed(ctx)).toBe(true);
    expect((await carryServer(ctx, [serverReportsMoved])).map((c) => c.carried)).toEqual([true]);
    expect(existsSync(join(data, 'reports'))).toBe(false);
    // Every file as it was, in the component's folder.
    expect(files(join(data, 'components', 'server-reports'))).toEqual(was);
    // Taken: the component's option; the rest of its settings as they were.
    const settings = JSON.parse(readFileSync(join(data, 'settings.json'), 'utf8'));
    expect(settings.settings).toEqual({ name: 'Field server', components: { other: true }, componentOptions: { 'server-reports': { takes: true } } });
    expect(settings.changes).toHaveLength(1);
    expect(log.some((l) => l.startsWith('carried (1001, server-reports-moved)'))).toBe(true);

    // Again: nothing needed, nothing changed.
    const after = files(data);
    expect(await carryServer(ctx, [serverReportsMoved])).toEqual([]);
    expect(files(data)).toEqual(after);
  });

  it('carries an inbox that took none as taking none, and leaves an option said since as it is', async () => {
    const off = before(false);
    await carryServer({ data: off.data, server: true, log: () => undefined }, [serverReportsMoved]);
    expect(JSON.parse(readFileSync(join(off.data, 'settings.json'), 'utf8')).settings.componentOptions).toBeUndefined();
    expect(Object.keys(files(join(off.data, 'components', 'server-reports')))).toContain('key.json');

    const said = before(true);
    const s = JSON.parse(readFileSync(join(said.data, 'settings.json'), 'utf8'));
    writeFileSync(join(said.data, 'settings.json'), JSON.stringify({ ...s, settings: { ...s.settings, componentOptions: { 'server-reports': { takes: false } } } }));
    await carryServer({ data: said.data, server: true, log: () => undefined }, [serverReportsMoved]);
    expect(JSON.parse(readFileSync(join(said.data, 'settings.json'), 'utf8')).settings.componentOptions).toEqual({ 'server-reports': { takes: false } });
  });

  it('cut short, or with reports come since to the folder before (an older server run again): moves the rest, writes over none', async () => {
    const { data, log } = before(true);
    const ctx = { data, server: true, log: (m: string) => log.push(m) };
    await carryServer(ctx, [serverReportsMoved]);
    // An older server run again meanwhile: its folder made again with the same key, a report kept there.
    mkdirSync(join(data, 'reports'));
    writeFileSync(join(data, 'reports', 'key.json'), JSON.stringify({ secretKey: KEY, takes: true }));
    writeFileSync(join(data, 'reports', '2026-12-22T09-00-00-bbbbb.sealed'), Buffer.alloc(1300, 9));
    // And one moved already, the same.
    writeFileSync(join(data, 'reports', REPORTS[0]!), Buffer.alloc(1500, 1));
    await carryServer(ctx, [serverReportsMoved]);
    expect(existsSync(join(data, 'reports'))).toBe(false);
    expect(Object.keys(files(join(data, 'components', 'server-reports'))).sort()).toEqual(['.coming-0123456789abcdef', '2026-12-22T09-00-00-bbbbb.sealed', ...REPORTS, 'key.json'].sort());
  });

  it('leaves where they are, and says so, the reports sealed to a key other than the one the component has: none lost', async () => {
    const { data, log } = before(true);
    mkdirSync(join(data, 'components', 'server-reports'), { recursive: true });
    writeFileSync(join(data, 'components', 'server-reports', 'key.json'), JSON.stringify({ secretKey: 'cd'.repeat(32) }));
    const r = await carryServer({ data, server: true, log: (m) => log.push(m) }, [serverReportsMoved]);
    expect(r[0]).toMatchObject({ carried: false, why: 'still needed after carrying' });
    for (const n of ['key.json', ...REPORTS]) expect(existsSync(join(data, 'reports', n))).toBe(true);
    expect(log.some((l) => l.includes('left in') && l.includes('a key of its own'))).toBe(true);
  });

  it('moves its wake relay’s registrations into its component’s folder; where it has its own, adds those it lacks, none written over; twice, nothing changed', async () => {
    const data = folder();
    const kept = { tokens: { ['a'.repeat(32)]: { device: 'a1'.repeat(32), sandbox: false, made: 1, used: 2 } } };
    writeFileSync(join(data, 'push-relay.json'), JSON.stringify(kept));
    const ctx = { data, server: true, log: () => undefined };
    expect((await carryServer(ctx, [serverPushMoved])).map((c) => c.carried)).toEqual([true]);
    expect(existsSync(join(data, 'push-relay.json'))).toBe(false);
    expect(JSON.parse(readFileSync(join(data, 'components', 'server-push', 'push-relay.json'), 'utf8'))).toEqual(kept);
    const after = files(data);
    expect(await carryServer(ctx, [serverPushMoved])).toEqual([]);
    expect(files(data)).toEqual(after);

    // An older server run again since, registering one more phone, and the same phone again by another token.
    writeFileSync(join(data, 'push-relay.json'), JSON.stringify({ tokens: { ['b'.repeat(32)]: { device: 'b2'.repeat(32), sandbox: true, made: 3, used: 3 }, ['c'.repeat(32)]: { device: 'a1'.repeat(32), sandbox: false, made: 4, used: 4 } } }));
    await carryServer(ctx, [serverPushMoved]);
    expect(existsSync(join(data, 'push-relay.json'))).toBe(false);
    expect(Object.keys(JSON.parse(readFileSync(join(data, 'components', 'server-push', 'push-relay.json'), 'utf8')).tokens).sort()).toEqual(['a'.repeat(32), 'b'.repeat(32)]);
  });
});
