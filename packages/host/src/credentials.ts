// A person's credentials for what they reach outside Kuraa (decisions 0177, 0181, 0298):
// a reference library's key, a device's pairing, a voice's key, a site's token. Settings of
// theirs, not workspace data: each kept on this computer beside their key
// (`<folder>/<id>.json`, readable only by its owner, written whole), never in a workspace,
// a commit, a log or a page. Beside each, a folder of the component's own for what it
// remembers (`<folder>/cache/<id>/`), removed with it. On their other computers where they
// say so: shared-credentials.ts.
import { join } from 'node:path';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { writePrivate } from './keys.js';

/** What is kept for a credential: it, whose account it reaches, and whether it came from the person's other computers. */
export interface KeptCredential {
  credential: string;
  account: { name: string };
  /** Taken from the person's settings' store (0206): forgotten here when it is taken out there. */
  fromStore?: boolean;
}

/**
 * Where a kind of credential is kept (0298): the same four calls for every kind, each kind's own where it keeps more
 * beside the credential (which libraries are switched on, a device's pages written) or opens what it reaches.
 */
export interface CredentialKeeper {
  read(id: string): Promise<KeptCredential | null>;
  /** Kept as checked (or as taken from the store, `fromStore`), what the kind keeps beside it staying as it was. */
  keep(id: string, checked: { credential: string; account: { name: string } }, o?: { fromStore?: boolean }): Promise<void>;
  remove(id: string): Promise<void>;
  /** The ids something is kept for here. */
  ids(): Promise<string[]>;
  /** The component's own folder beside it, made when asked for. */
  cacheDir(id: string): Promise<string>;
}

export class PersonCredentials<T extends { credential: string }> implements Pick<CredentialKeeper, 'remove' | 'ids' | 'cacheDir'> {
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

/** A keeper that keeps nothing beside the credential (a voice's key, a site's token). */
export function plainKeeper(dir: string): CredentialKeeper {
  const store = new PersonCredentials<KeptCredential>(dir, (v) => !!v.account && typeof v.account.name === 'string');
  return {
    read: (id) => store.read(id),
    keep: (id, c, o) => store.keep(id, { credential: c.credential, account: { name: c.account.name }, ...(o?.fromStore ? { fromStore: true } : {}) }),
    remove: (id) => store.remove(id),
    ids: () => store.ids(),
    cacheDir: (id) => store.cacheDir(id),
  };
}
