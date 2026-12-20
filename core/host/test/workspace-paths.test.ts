// A workspace file opened never through a link put in its path between the check and the open (0792 F6): a folder
// made a link, the file swapped for another, either put back before the handle is looked at. The swaps are made at the
// start and the end of each check (resolve), the moments a process racing the host would have: the end of the first is
// between the check and the open, the start of the second between the open and the look at what was opened.
import { afterEach, describe, expect, it } from 'vitest';
import { linkSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorkspacePaths } from '../src/workspace-paths.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

type Step = (() => void) | null;

/** Paths whose checks do the next step at each start and each end, in turn: what a process racing the host does. */
class Raced extends WorkspacePaths {
  readonly steps: Step[] = [];
  override resolve(path: string, o: { link?: 'self' } = {}): string {
    this.steps.shift()?.();
    const abs = super.resolve(path, o);
    this.steps.shift()?.();
    return abs;
  }
}

/** A workspace with chapters/one.md in it, and beside it a folder of secrets with a file of the same name. */
function workspace() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-paths-')));
  dirs.push(base);
  const dir = join(base, 'workspace');
  const chapters = join(dir, 'chapters');
  const secrets = join(base, 'secrets');
  mkdirSync(chapters, { recursive: true });
  mkdirSync(secrets);
  writeFileSync(join(chapters, 'one.md'), '# One\n');
  writeFileSync(join(secrets, 'one.md'), 'the secret');
  const paths = new Raced(dir);
  paths.realDir = realpathSync(dir);
  const file = join(chapters, 'one.md');
  return {
    paths,
    /** chapters made a link to the secrets, the folder itself kept aside. */
    linkFolder: () => {
      renameSync(chapters, `${chapters}.aside`);
      symlinkSync(secrets, chapters, 'dir');
    },
    /** chapters put back as it was. */
    putBack: () => {
      rmSync(chapters);
      renameSync(`${chapters}.aside`, chapters);
    },
    /** The file swapped for the secret itself (a hard link: no symbolic link anywhere), the file kept aside. */
    swapFile: () => {
      renameSync(file, `${file}.aside`);
      linkSync(join(secrets, 'one.md'), file);
    },
    /** The file put back. */
    fileBack: () => {
      rmSync(file);
      renameSync(`${file}.aside`, file);
    },
  };
}

const notSecret = (b: Buffer | null) => expect(b?.toString()).not.toBe('the secret');

describe('a workspace file opened', () => {
  it('is read as it is, where nothing moves', async () => {
    const w = workspace();
    expect((await w.paths.readBytes('chapters/one.md')).toString()).toBe('# One\n');
    expect((await w.paths.readPlainBytes('chapters/one.md'))?.toString()).toBe('# One\n');
    expect(w.paths.head('chapters/one.md')).toBe('# One\n');
  });

  it.skipIf(process.platform === 'win32')('is refused where a folder in its path is made a link after the check, still one as the handle is looked at', async () => {
    const w = workspace();
    w.paths.steps.push(null, w.linkFolder);
    await expect(w.paths.readBytes('chapters/one.md')).rejects.toMatchObject({ status: 403 });
    w.putBack();
    w.paths.steps.push(null, w.linkFolder);
    expect(await w.paths.readPlainBytes('chapters/one.md')).toBeNull();
  });

  it.skipIf(process.platform === 'win32')('is refused where a folder is made a link after the check and put back before the handle is looked at', async () => {
    const w = workspace();
    w.paths.steps.push(null, w.linkFolder, w.putBack);
    await expect(w.paths.readBytes('chapters/one.md')).rejects.toMatchObject({ status: 403 });
    expect(w.paths.steps).toEqual([]);
    // As it is, it reads again.
    expect((await w.paths.readBytes('chapters/one.md')).toString()).toBe('# One\n');
    w.paths.steps.push(null, w.linkFolder, w.putBack);
    expect(w.paths.head('chapters/one.md')).toBe('');
  });

  it('is refused where the file itself is swapped for another after the check and put back before the handle is looked at', async () => {
    const w = workspace();
    w.paths.steps.push(null, w.swapFile, w.fileBack);
    await expect(w.paths.readBytes('chapters/one.md')).rejects.toMatchObject({ status: 403 });
    w.paths.steps.push(null, w.swapFile, w.fileBack);
    expect(await w.paths.readPlainBytes('chapters/one.md')).toBeNull();
  });

  it.skipIf(process.platform === 'win32')('is refused where the file itself is made a link after the check', async () => {
    const w = workspace();
    const file = join(w.paths.dir, 'chapters', 'one.md');
    w.paths.steps.push(null, () => {
      rmSync(file);
      symlinkSync(join(w.paths.dir, '..', 'secrets', 'one.md'), file);
    });
    await expect(w.paths.readBytes('chapters/one.md')).rejects.toThrow();
  });

  it.skipIf(process.platform === 'win32')('never reads what a link reaches, at whatever moment it is put there or taken away', async () => {
    for (let at = 0; at < 4; at++) {
      for (const back of [false, true]) {
        const w = workspace();
        w.paths.steps.push(...Array.from({ length: at }, () => null), w.linkFolder, ...(back ? [w.putBack] : []));
        notSecret(await w.paths.readBytes('chapters/one.md').catch(() => null));
        const v = workspace();
        v.paths.steps.push(...Array.from({ length: at }, () => null), v.swapFile, ...(back ? [v.fileBack] : []));
        // A file swapped for another and left so is that file, the workspace's now (a hard link is not followed: it is there).
        if (back) notSecret(await v.paths.readBytes('chapters/one.md').catch(() => null));
      }
    }
  });
});

describe('a workspace path', () => {
  // 0966: a backslash was taken for a slash, so that a space's `\Chapter 1.md` or `protected\doc.md`, a name a tree may
  // hold on a Mac, was written over the workspace's own Chapter 1.md or protected/doc.md.
  it('with a backslash or a control character is refused, never taken for another', () => {
    const w = workspace();
    for (const path of ['\\one.md', 'chapters\\one.md', 'chapters/one\nmd', 'chapters/one\x7f.md']) {
      expect(() => w.paths.resolve(path), JSON.stringify(path)).toThrow(/backslash or a control character/);
    }
    expect(w.paths.resolve('chapters/one.md')).toBe(join(w.paths.dir, 'chapters', 'one.md'));
  });
});
