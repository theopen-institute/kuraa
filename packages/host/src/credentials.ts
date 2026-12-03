// A person's credentials for what they reach outside Kuraa (decisions 0177, 0181):
// a reference library's key, a device's pairing. Settings of theirs, not workspace
// data: each kept on this computer beside their key (`<kind>/<id>.json`, readable
// only by its owner, written whole), never in a workspace, a commit, a log or a
// page. Beside each, a folder of the component's own for what it remembers
// (`<kind>/cache/<id>/`), removed with it. Keeping them in step across a person's
// computers is a problem of its own (0181), not this one.
import { join } from 'node:path';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { writePrivate } from './keys.js';

export class PersonCredentials<T extends { credential: string }> {
  private readonly kept = new Map<string, Promise<T | null>>();

  /**
   * `dir`: the folder for this kind (`references`, `devices`) beside the person's key. `valid`: whether what was
   * read is one (a file from another version, or broken, is taken as none).
   */
  constructor(private readonly dir: string, private readonly valid: (v: T) => boolean) {}

  private file(id: string): string {
    return join(this.dir, `${id}.json`);
  }

  /** The component's own folder, beside its credential: made when asked for. */
  async cacheDir(id: string): Promise<string> {
    const d = join(this.dir, 'cache', id);
    await mkdir(d, { recursive: true });
    return d;
  }

  /** What is kept for `id`; null if nothing is. */
  read(id: string): Promise<T | null> {
    let k = this.kept.get(id);
    if (!k) {
      k = readFile(this.file(id), 'utf8').then((t) => {
        const v = JSON.parse(t) as T;
        return v && typeof v.credential === 'string' && this.valid(v) ? v : null;
      }).catch(() => null);
      this.kept.set(id, k);
    }
    return k;
  }

  /** The ids something is kept for here. */
  async ids(): Promise<string[]> {
    const names = await readdir(this.dir).catch(() => [] as string[]);
    return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -'.json'.length));
  }

  /** Keep it, readable only by this computer's owner. */
  async keep(id: string, value: T): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writePrivate(this.file(id), JSON.stringify(value));
    this.kept.set(id, Promise.resolve(value));
  }

  /** Removed from this computer, with the component's folder. */
  async remove(id: string): Promise<void> {
    await rm(this.file(id), { force: true });
    await rm(join(this.dir, 'cache', id), { recursive: true, force: true });
    this.kept.set(id, Promise.resolve(null));
  }
}
