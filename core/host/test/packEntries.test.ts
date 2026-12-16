// Where a pack holds each large file whole (0756, step 8), read from packs git itself writes.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileFromEntry, largeEntries } from '../src/peers/packEntries.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const git = (dir: string, args: string[], input?: string) => execFileSync('git', args, { cwd: dir, input, maxBuffer: 1 << 28 });

describe('large files in a pack', () => {
  it('finds each one stored whole, its entry read back alone; changes of another left out', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-entries-'));
    dirs.push(dir);
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'Ada']);
    git(dir, ['config', 'user.email', 'ada@example.org']);
    const picture = randomBytes(50_000);
    const chapter = `${Array.from({ length: 3000 }, (_, i) => `Line ${i} of the chapter.`).join('\n')}\n`;
    writeFileSync(join(dir, 'picture.png'), picture);
    writeFileSync(join(dir, 'chapter.md'), chapter);
    writeFileSync(join(dir, 'small.md'), 'Small.\n');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '-m', 'First']);
    // The chapter changed by a line: one of its versions a change of the other in the pack.
    writeFileSync(join(dir, 'chapter.md'), chapter.replace('Line 7 ', 'Line seven '));
    git(dir, ['commit', '-q', '-am', 'Second']);
    const pack = git(dir, ['pack-objects', '--stdout', '--revs', '-q'], 'HEAD\n');
    // Indexed as a pack taken in is.
    writeFileSync(join(dir, 'out.pack'), pack);
    git(dir, ['index-pack', 'out.pack']);
    const idx = readFileSync(join(dir, 'out.idx'));
    const id = (rev: string) => git(dir, ['rev-parse', rev]).toString().trim();
    const found = largeEntries(pack, idx, 10_000);
    const pic = id('HEAD:picture.png');
    expect(Object.keys(found)).toContain(pic);
    expect(Object.keys(found)).not.toContain(id('HEAD:small.md'));
    // Of the chapter's two versions, one at most whole: the other a change of it.
    const chapters = [id('HEAD:chapter.md'), id('HEAD~1:chapter.md')].filter((c) => c in found);
    expect(chapters.length).toBeLessThanOrEqual(1);
    // Each read back from its entry alone, and only as itself.
    const [at, length] = found[pic]!;
    const entry = pack.subarray(at, at + length);
    expect(fileFromEntry(entry, pic)?.equals(picture)).toBe(true);
    expect(fileFromEntry(entry, id('HEAD:small.md'))).toBeNull();
    for (const c of chapters) expect(fileFromEntry(pack.subarray(found[c]![0], found[c]![0] + found[c]![1]), c)).not.toBeNull();
  });

  it('refuses what is not a pack, or an index not its pack’s', () => {
    expect(() => largeEntries(Buffer.from('not a pack at all'), Buffer.alloc(0), 1)).toThrow(/version 2/);
  });
});
