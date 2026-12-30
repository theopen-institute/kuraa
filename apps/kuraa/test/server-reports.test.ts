// `kuraa server reports` with a reader's own key (1108), run as a program: made on their computer, its public half given
// to the server, which then hands out what it cannot read, opened where the key is.
import { afterEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeReport, packReport, sealReport } from '@kuraa-writer/host';
import { serverPartFolder } from '@kuraa-writer/server';
import { ReportInbox } from '@kuraa-writer/server-reports/inbox';

const dirs: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-reports-key-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const run = (words: string[], input = '') => {
  const r = spawnSync(join(import.meta.dirname, '../../../node_modules/.bin/tsx'), ['apps/kuraa/src/main.ts', 'reports', ...words], { cwd: join(import.meta.dirname, '../../..'), encoding: 'utf8', input });
  return { code: r.status, out: r.stdout, said: r.stderr };
};

it('opens on its reader’s computer alone what is sealed to their key', async () => {
  const data = temp();
  const file = join(temp(), 'reports.key');
  const made = run(['new-key', file]);
  expect(made).toMatchObject({ code: 0, out: expect.stringMatching(/^[0-9a-f]{2432}\n$/), said: expect.stringContaining('keep a copy') });
  expect(run(['new-key', file]).code).not.toBe(0);

  const inbox = new ReportInbox(serverPartFolder(data, 'server-reports'));
  const send = async (what: string) => inbox.keep(sealReport(await inbox.key(), await packReport(await makeReport([], { why: 'asked', what, console: [], device: { name: 'Laptop', release: null, platform: 'linux', system: '' }, workspaces: [] }))));
  const before = await send('It froze before.');
  expect(run(['key', '-', '--data', data], made.out).code).toBe(0);
  const after = await send('It froze after.');

  const listed = run(['--data', data]).out;
  expect(listed).toMatch(new RegExp(`${before}  Laptop.*It froze before\\.`));
  expect(listed).toContain(`${after}  (opens with its reader’s own key)`);
  expect(run([after, '--data', data]).code).not.toBe(0);

  const all = run(['sealed', '--data', data]).out;
  const here = run(['open', file], all).out;
  expect(here).toContain(`${before}  (does not open with this key)`);
  expect(here).toMatch(new RegExp(`${after}  Laptop.*It froze after\\.`));
  expect(run(['open', file, after], run(['sealed', after, '--data', data]).out).out).toContain('What happened:\nIt froze after.');
}, 180_000);
