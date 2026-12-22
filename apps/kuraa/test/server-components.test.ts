// `kuraa server components` (1001 §4), run as a program: the server's own components and what runs code (1000 M1), their
// options set in the server's settings.
import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codeOptionsKept } from '../../../core/server/src/codeComponents.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('kuraa server components', () => {
  it('sets the options of what runs code, R’s images, kept for the server’s hub; not whether it is on, nor a program', () => {
    const data = mkdtempSync(join(tmpdir(), 'kuraa-server-components-'));
    dirs.push(data);
    const run = (...words: string[]) => {
      const r = spawnSync(join(import.meta.dirname, '../../../node_modules/.bin/tsx'), ['apps/kuraa/src/main.ts', 'components', ...words, '--data', data], { cwd: join(import.meta.dirname, '../../..'), encoding: 'utf8' });
      return { code: r.status, said: r.stdout + r.stderr };
    };
    const set = run('engine-r', 'images=docker.io/a:1,docker.io/b:2');
    expect(set.said).toContain('images=["docker.io/a:1","docker.io/b:2"]');
    expect(set.code).toBe(0);
    expect(JSON.parse(readFileSync(join(data, 'settings.json'), 'utf8'))).toMatchObject({ settings: { componentOptions: { 'engine-r': { images: ['docker.io/a:1', 'docker.io/b:2'] } } } });
    expect(codeOptionsKept(data)).toEqual({ 'engine-r': { images: ['docker.io/a:1', 'docker.io/b:2'] } });
    expect(run('engine-r', 'images=rm -rf /')).toMatchObject({ code: 2 });
    expect(run('engine-r', 'on')).toMatchObject({ code: 2, said: expect.stringContaining('--engine') });
    expect(run('env-podman', 'podman=/bin/sh')).toMatchObject({ code: 2, said: expect.stringContaining('given only as the server starts') });
    run('env-podman', 'buildMinutes=90');
    const all = run().said;
    for (const line of ['server-push  on (as it comes)', 'engine-r  (runs code', 'buildMinutes=90']) expect(all).toContain(line);
    expect(codeOptionsKept(data)['env-podman']).toEqual({ buildMinutes: 90 });
    run('engine-r', 'images=');
    expect(codeOptionsKept(data)).toEqual({ 'env-podman': { buildMinutes: 90 } });
  }, 120_000);
});
