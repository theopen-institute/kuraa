// What requests send, checked by zod schemas (input.ts, 0162): the shapes routes share, and what a host
// refuses, in its words, or takes leniently, as it did when each route checked by hand.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { HttpError } from '../src/base/errors.js';
import { checked, given, passOver, personOf, query } from '../src/input.js';
import { startHost, type RunningHost } from './kuraa-host.js';

describe('the shapes routes share', () => {
  it('a field that is there, or Missing and its name', () => {
    const Path = z.object({ path: given('path') });
    expect(checked(Path, { path: 'notes.md' })).toEqual({ path: 'notes.md' });
    for (const bad of [{}, { path: '' }, { path: 3 }, { path: null }, { path: ['a'] }]) {
      expect(() => checked(Path, bad)).toThrow(new HttpError(400, 'Missing path'));
    }
  });

  it('a query, its first value for a name given twice', () => {
    expect(query(z.object({ path: given('path') }), new URLSearchParams('path=a.md&path=b.md'))).toEqual({ path: 'a.md' });
    expect(() => query(z.object({ path: given('path') }), new URLSearchParams('other=1'))).toThrow('Missing path');
  });

  it('a list whose items that do not fit are passed over, and anything else none', () => {
    const names = passOver(z.string().min(1).max(5));
    expect(checked(names, ['a', 3, '', 'toolong', null, 'b'])).toEqual(['a', 'b']);
    expect(checked(names, 'a')).toEqual([]);
    expect(checked(names, undefined)).toEqual([]);
  });

  it('who asked: each field as said, on one line, the rest as when not said', () => {
    expect(personOf({ name: 'Ada\nLovelace', email: 'ada@example.org', color: '#123456' })).toEqual({ name: 'Ada Lovelace', email: 'ada@example.org', color: '#123456' });
    expect(personOf({ name: 'Bo', email: 5, color: null })).toEqual({ name: 'Bo', email: '', color: '#888888' });
    expect(personOf({ email: 'x@example.org' })).toBeNull();
    expect(personOf(undefined)).toBeNull();
    expect(personOf(['Ada'])).toBeNull();
    expect(personOf('Ada', 'Anonymous')).toEqual({ name: 'Anonymous', email: '', color: '#888888' });
  });
});

describe('what a host refuses, and in what words', () => {
  let dir: string;
  let running: RunningHost;
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-input-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Test Host');
    git('config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'notes.md'), '---\ntitle: Notes\n---\n\nText.\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    // Invitations on (1000 R2: their routes' gate lets them through to read what is sent), syncing not yet started: only
    // a body that passes would start it, and none here does.
    running = await startHost({ dir, timings: { flushMs: 150, idleCommitMs: 600, gitPollMs: 100 }, invites: {} });
  });
  afterAll(async () => {
    await running?.close();
  });

  const ask = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(running.url + path, {
      method,
      headers: { authorization: `Bearer ${running.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json().catch(() => null)) as { error?: string } | null };
  };

  const refused: [string, string, unknown, number, string][] = [
    ['GET', '/api/files', undefined, 400, 'Missing path'],
    ['GET', '/api/history?path=', undefined, 400, 'Missing path'],
    ['POST', '/api/files', {}, 400, 'Missing path'],
    ['POST', '/api/files', [], 400, 'The request’s body is a JSON object'],
    ['POST', '/api/files', 'notes.md', 400, 'The request’s body is a JSON object'],
    ['PATCH', '/api/files', { from: 'notes.md' }, 400, 'Missing to'],
    ['POST', '/api/documents/header', { path: 'notes.md', fields: {} }, 400, 'fields: the header fields to set'],
    ['POST', '/api/documents/header', { path: 'notes.md', fields: ['a'] }, 400, 'fields: the header fields to set'],
    ['POST', '/api/order', { names: ['a', 'b/c'] }, 400, 'names: the names of the folder’s files and folders'],
    ['POST', '/api/order', { names: 'a' }, 400, 'names: the names of the folder’s files and folders'],
    ['POST', '/api/runs/clear', { path: 'notes.md', chunk: { index: 1 } }, 400, 'Not a chunk'],
    ['POST', '/api/runs/clear', { path: 'notes.md', chunk: 'one' }, 400, 'Not a chunk'],
    ['POST', '/api/peers/links', { hours: 0 }, 400, 'A link lasts some hours (up to a year), or has no expiry (null)'],
    ['POST', '/api/peers/links', {}, 400, 'A link lasts some hours (up to a year), or has no expiry (null)'],
    ['POST', '/api/peers/links', { hours: 24 * 367 }, 400, 'A link lasts some hours (up to a year), or has no expiry (null)'],
    ['PATCH', '/api/features/marks', { on: 'yes' }, 400, '“on” is true or false'],
    ['PATCH', '/api/features/marks', { settings: [] }, 400, 'Settings are an object'],
    ['GET', '/api/companions?path=notes.md&suffix=.x&commit=zz', undefined, 400, 'Not a commit'],
    ['POST', '/api/renders', { path: 'notes.md', format: 'R T F' }, 400, 'Not a format: html, docx, pdf, epub, or one a renderer here makes'],
    ['POST', '/api/renders', { format: 'html' }, 400, 'Missing path'],
  ];
  it.each(refused)('%s %s %j: %i, %s', async (method, path, body, status, error) => {
    expect(await ask(method, path, body)).toEqual({ status, body: { error } });
  });

  it('takes what was always taken leniently', async () => {
    // Content not text: an empty file; a title not text: none.
    expect((await ask('POST', '/api/files', { path: 'empty.md', content: 5 })).status).toBe(201);
    // A message of spaces: none; a path that is no text: every open document's version.
    expect((await ask('POST', '/api/versions', { message: '   ', path: 7 })).status).toBe(200);
    // Hours as a numeral, a role that is none (a member's): past their checks, to the next field's (a place that is no
    // identity's), which stops it before syncing would start.
    const link = await ask('POST', '/api/peers/links', { hours: '24', role: 'king', place: 'not a key' });
    expect(link.status).toBe(400);
    expect(link.body?.error ?? '').not.toMatch(/link lasts/);
  });
});
