// Text added at a document's end (0391, step 2: a `kuraa://add` link): a paragraph of its own, committed, made where it
// is not there.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appended } from '../src/http.js';
import { startHost, type RunningHost } from '../src/index.js';

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

describe('text added at the end (0391)', () => {
  it('is a paragraph of its own', () => {
    expect(appended('# Inbox\n\n- eggs\n\n\n', 'Milk\r\n')).toBe('# Inbox\n\n- eggs\n\nMilk\n');
    expect(appended('No newline', 'Milk')).toBe('No newline\n\nMilk\n');
    expect(appended(null, 'Milk')).toBe('Milk\n');
    expect(appended('  \n', 'A\nB\n\n')).toBe('A\nB\n');
  });

  let dir: string;
  let running: RunningHost;
  const append = (body: object) =>
    fetch(`${running.url}/api/files/append`, { method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-append-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'Inbox.md'), '# Inbox\n\n- eggs\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir });
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('adds to a document, commits it as the person’s, and makes one not there', async () => {
    const r = await append({ path: 'Inbox.md', text: 'Milk', by: { name: 'Ana Lima', email: 'ana@example.org' } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ path: 'Inbox.md', changed: true });
    expect(readFileSync(join(dir, 'Inbox.md'), 'utf8')).toBe('# Inbox\n\n- eggs\n\nMilk\n');
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/^Add to Inbox.md[\s\S]*Co-authored-by: Ana Lima/);
    expect((await append({ path: 'Ideas.md', text: 'A thought' })).status).toBe(200);
    expect(readFileSync(join(dir, 'Ideas.md'), 'utf8')).toBe('A thought\n');
    expect((await append({ path: '../outside.md', text: 'x' })).status).toBe(400);
    expect((await append({ path: 'Inbox.md', text: '' })).status).toBe(400);
  });

  it('adds only to a document: never into a PDF’s or an image’s bytes', async () => {
    writeFileSync(join(dir, 'paper.pdf'), '%PDF-1.7\n');
    expect((await append({ path: 'paper.pdf', text: 'Milk' })).status).toBe(415);
    expect(readFileSync(join(dir, 'paper.pdf'), 'utf8')).toBe('%PDF-1.7\n');
    expect((await append({ path: 'photo.png', text: 'Milk' })).status).toBe(415);
  });
});
