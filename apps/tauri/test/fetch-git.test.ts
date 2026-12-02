// The git the app ships (scripts/fetch-git.mjs): what is fetched is kept, and
// fetched again when the build pinned changes, as Node is (fetch-node.mjs). Its
// stamp was only looked for, not read, so a checkout that had fetched an older
// git went on staging that one once the pinned build had moved on.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a script, not typed
import { fetched } from '../scripts/fetch-git.mjs';

const SCRIPT = resolve(import.meta.dirname, '../scripts/fetch-git.mjs');

describe('fetching git', () => {
  it('keeps the git fetched only while it is the build pinned', () => {
    const pinned = /const BUILD = '([^']+)'/.exec(readFileSync(SCRIPT, 'utf8'))![1];
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-git-'));
    expect(fetched(dir)).toBe(false);
    // Another build's: fetched again.
    writeFileSync(join(dir, '.kuraa-git'), 'dugite-native-v2.0.0-0000000\n');
    expect(fetched(dir)).toBe(false);
    writeFileSync(join(dir, '.kuraa-git'), `${pinned}\n`);
    expect(fetched(dir)).toBe(true);
  });
});
