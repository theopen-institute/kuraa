// Files' hashes remembered from one start to the next (0986, 1158): a file whose size and times are as they were when it
// was hashed is not read again, as git's own index spares the workspace's own. For the files of spaces, which git's
// index does not hold, looked at whole at every start.
import { lstat, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writeAtomic } from './base/files.js';
import type { Repository } from './repository.js';

/** A file changed this shortly before it was looked at may change again within the same tick of its disk's clock: not remembered. */
const SETTLED_MS = 2_000;

/** Each file's size, times and number on its disk, in one text, and its hash. */
type Remembered = { [path: string]: [stat: string, hash: string] };

export class HashedFiles {
  constructor(private readonly git: Pick<Repository, 'hashFiles'>, private readonly dir: string, private readonly file: () => string) {}

  /** Each file's hash, null for one not there; those as they were when last hashed, not read. What is asked replaces what was remembered. */
  async of(paths: readonly string[]): Promise<(string | null)[]> {
    if (!paths.length) return [];
    const was = await this.read();
    const began = Date.now();
    const stats = await Promise.all(paths.map(async (p) => {
      // eslint-disable-next-line kuraa/read-not-absent -- hashed as any, which says what it is
      const s = await lstat(join(this.dir, p)).catch(() => null);
      return s?.isFile() ? { said: [s.size, s.mtimeMs, s.ctimeMs, s.ino].join(' '), settled: Math.max(s.mtimeMs, s.ctimeMs) < began - SETTLED_MS } : null;
    }));
    const known = paths.map((p, i) => (stats[i] && Object.hasOwn(was, p) && was[p]![0] === stats[i].said ? was[p]![1] : undefined));
    const todo = paths.filter((_, i) => known[i] === undefined);
    const hashed = new Map((await this.git.hashFiles(todo)).map((h, i) => [todo[i]!, h]));
    const out = paths.map((p, i) => known[i] ?? hashed.get(p) ?? null);
    const next: Remembered = {};
    paths.forEach((p, i) => {
      if (out[i] && stats[i]?.settled) next[p] = [stats[i].said, out[i]];
    });
    if (todo.length || Object.keys(was).length !== Object.keys(next).length) await this.write(next);
    return out;
  }

  private async read(): Promise<Remembered> {
    try {
      const v = JSON.parse(await readFile(this.file(), 'utf8')) as unknown;
      return v && typeof v === 'object' ? (v as Remembered) : {};
      // eslint-disable-next-line kuraa/read-not-absent -- every file hashed again
    } catch {
      return {};
    }
  }

  private async write(next: Remembered): Promise<void> {
    await mkdir(dirname(this.file()), { recursive: true }).catch(() => undefined);
    await writeAtomic(this.file(), JSON.stringify(next)).catch(() => undefined);
  }
}
