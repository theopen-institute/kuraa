// Finding a program (findExecutable, through `which`): one that may be run, on PATH or in the folders given; a
// path taken as it is if it names one.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { findExecutable } from '../src/index.js';

describe.skipIf(process.platform === 'win32')('findExecutable', () => {
  let dir: string;
  let path: string | undefined;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-which-'));
    for (const d of ['bin', 'extra', 'plain']) mkdirSync(join(dir, d));
    writeFileSync(join(dir, 'bin', 'kuraa-tool'), '#!/bin/sh\n', { mode: 0o755 });
    writeFileSync(join(dir, 'extra', 'kuraa-other'), '#!/bin/sh\n', { mode: 0o755 });
    // There, but not to be run.
    writeFileSync(join(dir, 'plain', 'kuraa-other'), 'text');
    chmodSync(join(dir, 'plain', 'kuraa-other'), 0o644);
    path = process.env.PATH;
    process.env.PATH = [join(dir, 'plain'), join(dir, 'bin')].join(delimiter);
  });
  afterEach(() => {
    process.env.PATH = path;
    rmSync(dir, { recursive: true, force: true });
  });

  it('finds a program on PATH, or in the folders given, and only one that may be run', () => {
    expect(findExecutable('kuraa-tool')).toBe(join(dir, 'bin', 'kuraa-tool'));
    expect(findExecutable('kuraa-other')).toBeNull();
    expect(findExecutable('kuraa-other', [join(dir, 'extra')])).toBe(join(dir, 'extra', 'kuraa-other'));
    expect(findExecutable('kuraa-none', [join(dir, 'extra')])).toBeNull();
  });

  it('takes a whole path if it names a program', () => {
    expect(findExecutable(join(dir, 'bin', 'kuraa-tool'))).toBe(join(dir, 'bin', 'kuraa-tool'));
    expect(findExecutable(join(dir, 'plain', 'kuraa-other'))).toBeNull();
    expect(findExecutable(join(dir, 'gone'))).toBeNull();
  });
});
