// apt's package lists in an image's build (0184): tried again while some could not be fetched,
// then gone on with, as `apt-get update` alone would.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APT_UPDATE } from '../src/index.js';

/** APT_UPDATE run by sh with apt-get failing its first `failures` times; what it called, and how it ended. */
function update(failures: number, prelude = ''): { status: number | null; calls: string[]; slept: string[]; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-apt-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const tool = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  writeFileSync(join(dir, 'calls'), '');
  writeFileSync(join(dir, 'slept'), '');
  tool('apt-get', [
    `echo "$*" >> '${join(dir, 'calls')}'`,
    `[ $(wc -l < '${join(dir, 'calls')}') -gt ${failures} ] || exit 100`,
  ].join('\n'));
  tool('sleep', `echo "$1" >> '${join(dir, 'slept')}'`);
  const r = spawnSync('sh', ['-c', `${prelude}${APT_UPDATE} && echo next`], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8' });
  const lines = (f: string) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean);
  return { status: r.status, calls: lines('calls'), slept: lines('slept'), out: r.stdout };
}

describe('APT_UPDATE', () => {
  it('fetches once when every list comes, with a failed fetch counted as one', () => {
    const r = update(0);
    expect(r.calls).toEqual(['-o APT::Update::Error-Mode=any update']);
    expect(r.slept).toEqual([]);
    expect(r.out).toBe('next\n');
  });

  it('tries again while some could not be fetched, waiting longer each time', () => {
    const r = update(2);
    expect(r.calls).toHaveLength(3);
    expect(r.slept).toEqual(['15', '30']);
    expect(r.out).toContain('trying again');
    expect(r.out).toMatch(/next\n$/);
  });

  it('goes on with what it has after the third, as apt-get update alone would', () => {
    const r = update(5);
    expect(r.calls).toHaveLength(3);
    expect(r.slept).toEqual(['15', '30']);
    expect(r.out).toContain('going on with the rest');
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/next\n$/);
  });

  it('does the same in a script run with set -eu', () => {
    const r = update(5, 'set -eu; ');
    expect(r.calls).toHaveLength(3);
    expect(r.out).toMatch(/next\n$/);
  });
});
