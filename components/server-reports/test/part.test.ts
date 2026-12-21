// The reports inbox's part for a server (1001 §5), through the server fake: it answers that it takes no reports until
// its option says it does, then gives its key and keeps what comes, sealed; its days looked at each hour.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RouteError } from '@kuraa-writer/feature-kit';
import { fakeServer } from '@kuraa-writer/component-fakes';
import reports from '../src/index.js';
import { ReportInbox } from '../src/inbox.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const kept = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-reports-part-'));
  dirs.push(d);
  return d;
};

async function* bytes(n: number) {
  yield new Uint8Array(n);
}

describe('the reports inbox’s part for a server', () => {
  it('takes none until its option says it does; then gives its key and keeps a report as it comes; off again, none', async () => {
    const s = await fakeServer(reports, { kept: kept(), options: { takes: false } });
    await expect(s.route('GET', 'reports/key')).rejects.toMatchObject({ code: 'not-found', message: 'This server takes no reports' });
    s.setOptions({ takes: true });
    const { key } = (await s.route('GET', 'reports/key')) as { key: string };
    expect(key).toBe(await new ReportInbox(s.ctx.kept).key());
    const { id } = (await s.route('POST', 'reports', { stream: bytes(1500) })) as { id: string };
    expect((await new ReportInbox(s.ctx.kept).list()).map((r) => r.id)).toEqual([id]);
    expect(s.logs).toContain(`reports: one kept (${id})`);
    // Too little to be one: refused, nothing kept.
    await expect(s.route('POST', 'reports', { stream: bytes(10) })).rejects.toBeInstanceOf(RouteError);
    s.setOptions({ takes: false });
    await expect(s.route('POST', 'reports', { stream: bytes(1500) })).rejects.toMatchObject({ code: 'not-found' });
    await s.close();
  });

  it('lets go of those past their days each hour', async () => {
    const s = await fakeServer(reports, { kept: kept(), options: { takes: true } });
    const inbox = new ReportInbox(s.ctx.kept);
    const id = await inbox.keep(new Uint8Array(1500));
    const long = new Date(Date.now() - 31 * 24 * 60 * 60_000);
    utimesSync(join(s.ctx.kept, `${id}.sealed`), long, long);
    await s.advance(60 * 60_000);
    expect(await inbox.list()).toEqual([]);
    await s.close();
  });
});
