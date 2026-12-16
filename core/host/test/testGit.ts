// The git program as the tests' own repository (programRepository.ts) asks it, beyond what the host's GitProgram asks
// of Git (run, out, gitDir, spawn): staging, what the folder is, and a git of its own for merging (0025), kept here as
// nothing in the host asks them of the program since libgit2 became its git (0346).
import { existsSync, realpathSync } from 'node:fs';
import { copyFile, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Git, gitEnv, NO_NESTED, NOTHING, spawnGit } from '../src/git.js';
import type { Program } from '../src/programs.js';
import { existsExactly, nestedRepos } from '../src/worktree-paths.js';

/**
 * Settings a merge is made with, whatever this computer's or this repository's
 * settings say, and whatever another git takes them to be by default: the same
 * merge everywhere (0025). No attributes file of anyone's (`*.md merge=union`
 * in someone's ~/.gitconfig would merge what others keep as a conflict).
 */
const MERGE_SETTINGS = [
  '-c', 'merge.renames=true', '-c', 'merge.directoryRenames=conflict', '-c', 'merge.renameLimit=7000',
  '-c', 'merge.conflictStyle=merge', '-c', 'i18n.commitEncoding=UTF-8', '-c', 'i18n.logOutputEncoding=UTF-8',
  '-c', `core.attributesFile=${NOTHING}`,
];

/** Git's empty tree, by object format: attributes are read from it, so there are none. */
const EMPTY_TREE: Record<string, string> = {
  sha1: '4b825dc642cb6eb9a060e54bf8d69288fbee4904',
  sha256: '6ef19b41225c5369f1c104d45d8d85efa9b057b53b14b4b9b939dd74decc5321',
};

/** No settings from the system's or this person's git files, nor any passed down by a git that started this process. */
const NO_SETTINGS: Record<string, string> = { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: NOTHING, GIT_CONFIG_PARAMETERS: '', GIT_CONFIG_COUNT: '0' };

/**
 * For a git command given files by name (0136): each names that file (or folder) alone. Git otherwise
 * reads `[`, `*` and `?` in a name as a pattern, so `notes[1].md` named `notes1.md` too, which was
 * staged and committed with it. Not for a command that means a pattern, or leaves paths out
 * (`:(exclude)`), which this would read as names.
 */
export const LITERAL_PATHS: Record<string, string> = { GIT_LITERAL_PATHSPECS: '1' };

export class TestGit extends Git {
  /**
   * Put these paths in the index (`env` may name another index) as they are in
   * the working tree: those there are added, those gone are taken out. Unlike
   * `git add -A -- <paths>`, a path in neither the index nor the working tree
   * (a file moved away that the index had already let go of) is no error.
   */
  async stage(paths: string[], opts: { env?: Record<string, string> } = {}): Promise<void> {
    const present = paths.filter((p) => existsExactly(resolve(this.dir, p)));
    const gone = paths.filter((p) => !present.includes(p));
    // Taken out first: after a rename in case alone (drama to Drama), git, ignoring case as the file
    // system does, would take the new name's entries out with the old one's.
    if (gone.length) await this.run(['rm', '-r', '-q', '--cached', '--ignore-unmatch', '--', ...gone], { ...opts, env: { ...opts.env, ...LITERAL_PATHS } });
    // A repository inside the workspace is left out (0136): staged, it would be a link to a commit
    // nobody else has, and from then on git would run what that repository's settings name.
    const nested = nestedRepos(this.dir, present);
    const mine = present.filter((p) => !nested.includes(p.replace(/\/+$/, '')));
    // Each by its name alone (0136; said on each, as the ones left out need a word of their own).
    if (mine.length) await this.run(['add', '-A', '--', ...mine.map((p) => `:(literal)${p}`), ...nested.map((n) => `:(exclude,literal)${n}`)], opts);
  }

  async isRepo(): Promise<boolean> {
    return (await this.run(['rev-parse', '--is-inside-work-tree'], { allowFail: true })).code === 0;
  }

  /**
   * Whether the folder is a repository's top: not only inside one. A
   * workspace made inside another repository (a dev workspace in a checkout
   * of Kuraa, in a git worktree) is a repository of its own, never the one
   * around it.
   */
  async isRepoTop(): Promise<boolean> {
    const r = await this.run(['rev-parse', '--show-toplevel'], { allowFail: true });
    if (r.code !== 0) return false;
    try {
      return realpathSync(r.stdout.trim()) === realpathSync(this.dir);
    } catch {
      return false;
    }
  }

  async branch(): Promise<string> {
    const r = await this.run(['symbolic-ref', '--short', 'HEAD'], { allowFail: true });
    return r.code === 0 ? r.stdout.trim() : 'HEAD';
  }

  async head(): Promise<string | null> {
    const r = await this.run(['rev-parse', '--verify', '-q', 'HEAD'], { allowFail: true });
    return r.code === 0 ? r.stdout.trim() : null;
  }

  /**
   * This repository's git as merges use it (merging.ts), the same on every
   * device (0025): nothing of this computer's or this repository's settings, nor
   * of attributes (the person's, the system's, `.git/info/attributes`, the working
   * tree's `.gitattributes`), nor replaced objects. It runs in a git folder of its
   * own under `tmpDir` that has only this repository's objects (and its shallow
   * commits, if any); what it writes goes into those objects. Commits are named
   * by id: it has no branches.
   */
  async forMerging(tmpDir: string): Promise<TestGit> {
    const [objects, shallow, format = 'sha1'] = (await this.out(['rev-parse', '--git-path', 'objects', '--git-path', 'shallow', '--show-object-format'])).split('\n');
    const own = join(tmpDir, `merge-git-${format}`);
    if (!existsSync(join(own, 'config'))) {
      await mkdir(join(own, 'refs'), { recursive: true });
      await mkdir(join(own, 'objects'), { recursive: true });
      await writeFile(join(own, 'HEAD'), 'ref: refs/heads/main\n');
      const config = `[core]\n\trepositoryformatversion = ${format === 'sha1' ? 0 : 1}\n\tbare = true\n${format === 'sha1' ? '' : `[extensions]\n\tobjectformat = ${format}\n`}`;
      // Whole or not at all: another merge may be reading it.
      const tmp = join(own, `config.${process.pid}-${Math.random().toString(36).slice(2)}`);
      await writeFile(tmp, config);
      await rename(tmp, join(own, 'config'));
    }
    const shallowAt = resolve(this.dir, shallow!);
    if (existsSync(shallowAt)) await copyFile(shallowAt, join(own, 'shallow'));
    else await rm(join(own, 'shallow'), { force: true });
    return new TestGit(own, {
      ...NO_SETTINGS,
      GIT_DIR: own,
      GIT_OBJECT_DIRECTORY: resolve(this.dir, objects!),
      GIT_ATTR_NOSYSTEM: '1',
      GIT_ATTR_SOURCE: EMPTY_TREE[format] ?? EMPTY_TREE.sha1!,
      GIT_NO_REPLACE_OBJECTS: '1',
    }, MERGE_SETTINGS);
  }

  /** Start git to keep running (a reader of objects), with this git's settings and environment, as `run` would. */
  start(args: string[]): Program {
    return spawnGit([...NO_NESTED, ...this.settings, ...args], { cwd: this.dir, env: gitEnv(this.env) });
  }
}
