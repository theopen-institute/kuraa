// A change credited to whoever made it, with or without an email: one with a name alone (a phone's, a browser's,
// whose settings give none) was left out of its commit, which then read as the device's own, its git author's
// (a set's Created by, 0166, said the device's name for documents others had made).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creditFor, withTrailers } from '../src/committer.js';
import { coAuthors } from '../src/history.js';
import { startHost, type RunningHost } from './kuraa-host.js';

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const color = '#000000';

describe('credit without an email', () => {
  it('credits a person by name, email or both, and nobody for neither', () => {
    expect(creditFor({ name: 'Mateo', email: '' })).toEqual([{ name: 'Mateo', email: '' }]);
    expect(creditFor({ name: '', email: 'ana@example.org' })).toEqual([{ name: '', email: 'ana@example.org' }]);
    expect(creditFor({ name: '  ', email: '' })).toEqual([]);
    expect(creditFor(null)).toEqual([]);
  });

  it('writes a co-author with no email as `<>`, and reads it back', () => {
    const message = withTrailers('Add Image cropping to Issues', [{ name: 'Mateo', email: '', color }, { name: 'Ana Lima', email: 'ana@example.org', color }, { name: '', email: '', color }], []);
    expect(message).toBe('Add Image cropping to Issues\n\nCo-authored-by: Mateo <>\nCo-authored-by: Ana Lima <ana@example.org>');
    expect(coAuthors(message)).toEqual([{ name: 'Mateo', email: '' }, { name: 'Ana Lima', email: 'ana@example.org' }]);
  });

  let dir: string;
  let running: RunningHost;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-credit-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'this-device');
    git(dir, 'config', 'user.email', 'host@kuraa.invalid');
    writeFileSync(join(dir, 'Inbox.md'), '# Inbox\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('credits a person with no email in the commit of a new document', async () => {
    const r = await fetch(`${running.url}/api/files/append`, {
      method: 'POST',
      body: JSON.stringify({ path: 'Ideas.md', text: 'A thought', by: { name: 'Mateo', email: '' } }),
      headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' },
    });
    expect(r.status).toBe(200);
    expect(coAuthors(git(dir, 'log', '-1', '--format=%B'))).toEqual([{ name: 'Mateo', email: '' }]);
  });
});
