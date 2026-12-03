// The git the app ships (scripts/fetch-git.mjs): what is fetched is kept, and
// fetched again when the build pinned changes, as Node is (fetch-node.mjs), or the
// rule it is pruned by (0280). Its stamp was only looked for, not read, so a checkout
// that had fetched an older git went on staging that one once the pinned build had moved on.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a script, not typed
import { fetched, fetchedStamp, prune } from '../scripts/fetch-git.mjs';

describe('fetching git', () => {
  it('keeps the git fetched only while it is the build pinned, pruned as now', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-git-'));
    expect(fetched(dir)).toBe(false);
    // Another build's: fetched again.
    writeFileSync(join(dir, '.kuraa-git'), 'dugite-native-v2.0.0-0000000\n');
    expect(fetched(dir)).toBe(false);
    // This build, pruned by an older rule (its stamp the build alone): fetched again.
    writeFileSync(join(dir, '.kuraa-git'), `${fetchedStamp().split(' ')[0]}\n`);
    expect(fetched(dir)).toBe(false);
    writeFileSync(join(dir, '.kuraa-git'), `${fetchedStamp()}\n`);
    expect(fetched(dir)).toBe(true);
  });

  it('leaves out what the app never runs, keeps what it does, and has git once (0280)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-git-'));
    const files = [
      'bin/git',
      'bin/scalar',
      'libexec/git-core/git',
      'libexec/git-core/scalar',
      'libexec/git-core/git-daemon',
      'libexec/git-core/git-shell',
      'libexec/git-core/git-imap-send',
      'libexec/git-core/git-http-fetch',
      'libexec/git-core/git-http-push',
      'libexec/git-core/git-http-backend',
      'libexec/git-core/git-remote-http',
      'libexec/git-core/git-lfs',
      'share/locale/de/git.mo',
      'ucrt64/bin/scalar.exe',
      'ucrt64/bin/git.exe',
      'ucrt64/libexec/git-core/git-daemon.exe',
      'ucrt64/libexec/git-core/git.exe',
    ];
    for (const f of files) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), 'a program');
    }
    prune(dir);
    const left = files.filter((f) => existsSync(join(dir, f)));
    expect(left).toEqual([
      'bin/git',
      'libexec/git-core/git',
      'libexec/git-core/git-http-backend',
      'libexec/git-core/git-remote-http',
      'ucrt64/bin/git.exe',
      'ucrt64/libexec/git-core/git.exe',
    ]);
    // The second git a script running the first; Windows's left as they are.
    expect(readFileSync(join(dir, 'libexec/git-core/git'), 'utf8')).toBe('#!/bin/sh\nexec "$(dirname "$0")/../../bin/git" "$@"\n');
    expect(readFileSync(join(dir, 'ucrt64/libexec/git-core/git.exe'), 'utf8')).toBe('a program');
  });
});
