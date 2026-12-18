// A person's credentials for what they reach outside Kuraa (decisions 0177, 0181, 0298):
// a reference library's key, a device's pairing, a voice's key, a site's token. Settings of
// theirs, not workspace data: each kept on this computer beside their key
// (`<folder>/<id>.json`, readable only by its owner, written whole), never in a workspace,
// a commit, a log or a page. Beside each, a folder of the component's own for what it
// remembers (`<folder>/cache/<id>/`), removed with it. On their other computers where they
// say so: shared-credentials.ts.
//
// Where the device's app offers the system's key store (0391, step 4: the platform's `keyStore`), the credential itself
// is kept there, by its file's path from the person's folder (`features.device-remarkable/pairing`), and its file keeps the rest, saying
// so (`inKeyStore`): another program the person runs reads files, not the store. One kept in its file before is moved
// over as it is first read. Where the store cannot take it, the file keeps it, as it did. Where there is no app (a
// server, the command line's host), files alone: a credential in the store is not read there; but for `pnpm dev`'s
// host on a Mac, given the Keychain the app uses (0575, dev/scripts/dev-keychain.ts).
import { dirname, join } from 'node:path';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import type { KeyStoreService } from '@kuraa-writer/platform-kit';
import { writePrivate } from './base/keys.js';
import { personStore } from './base/personStore.js';

// The system's key store this device's app offers, and where what it does is said, are this process's PersonStore's
// (0792 R3: src/base/personStore.ts), with the device's people whose names it keeps.

/** What a person's credentials are named by in the key store, on a device several people use (0402): by their folder. */
export const keyStorePrefix = (folder: string): string => (folder ? `people/${folder}/` : '');

/**
 * Keep credentials in the system's key store from now on (null: in files): the device's, for everyone on it. Whose a
 * name is, is said by where the credential is kept (person.ts, personHere: each person's folder and prefix, 0479).
 */
export function useKeyStore(store: KeyStoreService | null, log?: (m: string) => void, xwing = false): void {
  personStore().useKeyStore(store, log, xwing);
}

/** Whether the system's key store holds X-Wing keys in the app's signer (0755: platform.keyStore 1.3). */
export const keyStoreHoldsXwing = (): boolean => personStore().keyStoreHoldsXwing();

/**
 * The system's key store as useKeyStore was given it, and where it fails, said (for something kept at `path`: its
 * person's hub's log); null where there is none.
 */
export const systemKeyStore = (path?: string): { store: KeyStoreService; log: (m: string) => void } | null => personStore().systemKeyStore(path);

/** The store a credential kept at `file` goes in: its folder's own (0709), else the device's. */
const storeFor = (file: string): KeyStoreService | null => personStore().storeFor(file);

/** Where what the key store does with something kept at `path` is said: its person's hub's log, else the device's. */
const logFor = (path: string): ((m: string) => void) => personStore().logFor(path);

/**
 * A credential's name in the key store: its file's path from the person's folder, without `.json`, `/` between parts;
 * on a device several people use, after their folder's (`people/<folder>/`), so that no one's is another's. A file of
 * no person's here (a server device's) by its whole path.
 */
export function keyStoreName(file: string): string {
  const base = file.replace(/\.json$/, '');
  const place = personStore().keyStorePlace(base);
  return place ? place.prefix + place.rel.split(/[\\/]/).join('/') : base.split(/[\\/]/).join('/');
}

/** What is kept for a credential: it, whose account it reaches, and whether it came from the person's other computers. */
export interface KeptCredential {
  credential: string;
  /** Whose account it reaches, and what its plan keeps from what Kuraa does there (`limits`), where that matters. */
  account: { name: string; limits?: string; address?: string };
  /** Taken from the person's settings' store (0206): forgotten here when it is taken out there. */
  fromStore?: boolean;
}

/**
 * Where a kind of credential is kept (0298): the same four calls for every kind, each kind's own where it keeps more
 * beside the credential (which libraries are switched on, a device's pages written) or opens what it reaches.
 */
export interface CredentialKeeper {
  read(id: string): Promise<KeptCredential | null>;
  /**
   * As read, but a key store that does not answer (or is not given this host) thrown, never taken as none (0665): for
   * what would take the credential out of your other computers too.
   */
  readSure(id: string): Promise<KeptCredential | null>;
  /** Kept as checked (or as taken from the store, `fromStore`), what the kind keeps beside it staying as it was. */
  keep(id: string, checked: { credential: string; account: { name: string; limits?: string; address?: string } }, o?: { fromStore?: boolean }): Promise<void>;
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
      // What could not be read is asked again next time (a phone's store, locked until it is first unlocked).
      const reading: Promise<T | null> = this.readNow(id).catch(() => {
        if (this.kept.get(id) === reading) this.kept.delete(id);
        return null;
      });
      this.kept.set(id, (k = reading));
    }
    return k;
  }

  /** What is kept for `id`, as read; but a key store that fails thrown, never taken as none (CredentialKeeper.readSure). */
  async readSure(id: string): Promise<T | null> {
    let text: string;
    try {
      text = await readFile(this.file(id), 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
    try {
      JSON.parse(text);
    } catch {
      return null;
    }
    const v = await this.readNow(id, true);
    this.kept.set(id, Promise.resolve(v));
    return v;
  }

  private async readNow(id: string, sure = false): Promise<T | null> {
    const file = this.file(id);
    const v = JSON.parse(await readFile(file, 'utf8')) as T & { inKeyStore?: boolean };
    if (!v || typeof v !== 'object') return null;
    const store = storeFor(file);
    if (v.inKeyStore === true) {
      // Its credential in the store: none here where there is none (no app, or another device's file); not for readSure.
      if (!store) {
        if (sure) throw new Error(`${keyStoreName(file)} is in the system's key store, which this host is not given`);
        return null;
      }
      const credential = await store.get(keyStoreName(file)).catch((e: Error) => {
        logFor(file)(`the key store did not give ${keyStoreName(file)}: ${e.message}`);
        throw e;
      });
      if (credential === null) return null;
      const { inKeyStore: _, ...rest } = v;
      const out = { ...rest, credential } as unknown as T;
      return this.valid(out) ? out : null;
    }
    if (typeof v.credential !== 'string' || !this.valid(v)) return null;
    // Kept in its file before the store was there: moved over.
    if (store) await this.write(id, v).catch((e: Error) => logFor(file)(`${keyStoreName(file)} stays in its file: ${e.message}`));
    return v;
  }

  /** Written: the credential in the key store where there is one and it takes it, the rest (or all) in the file. */
  private async write(id: string, value: T): Promise<void> {
    const file = this.file(id);
    await mkdir(this.dir, { recursive: true });
    const store = storeFor(file);
    if (store) {
      const stored = await store.set(keyStoreName(file), value.credential).then(() => true, (e: Error) => (logFor(file)(`the key store did not take ${keyStoreName(file)}, kept in its file: ${e.message}`), false));
      if (stored) {
        const { credential: _, ...rest } = value;
        await writePrivate(file, JSON.stringify({ ...rest, inKeyStore: true }));
        return;
      }
    }
    await writePrivate(file, JSON.stringify(value));
  }

  /** The ids something is kept for here. */
  async ids(): Promise<string[]> {
    // eslint-disable-next-line kuraa/read-not-absent -- a site not listed, its credential kept
    const names = await readdir(this.dir).catch(() => [] as string[]);
    return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -'.json'.length));
  }

  /** Keep it: in the key store where there is one, else readable only by this computer's owner. */
  async keep(id: string, value: T): Promise<void> {
    await this.write(id, value);
    this.kept.set(id, Promise.resolve(value));
  }

  /** Removed from this computer, with the component's folder (and from the key store). */
  async remove(id: string): Promise<void> {
    await rm(this.file(id), { force: true });
    await storeFor(this.file(id))?.remove(keyStoreName(this.file(id))).catch((e: Error) => logFor(this.file(id))(`the key store did not let go of ${keyStoreName(this.file(id))}: ${e.message}`));
    await rm(join(this.dir, 'cache', id), { recursive: true, force: true });
    this.kept.set(id, Promise.resolve(null));
  }
}

/** A keeper that keeps nothing beside the credential (a voice's key, a site's token) but whose account it is, and what it says of it (`limits`). */
export function plainKeeper(dir: string): CredentialKeeper {
  const store = new PersonCredentials<KeptCredential>(dir, (v) => !!v.account && typeof v.account.name === 'string');
  return {
    read: (id) => store.read(id),
    readSure: (id) => store.readSure(id),
    keep: (id, c, o) => store.keep(id, {
      credential: c.credential,
      account: { name: c.account.name, ...(typeof c.account.limits === 'string' ? { limits: c.account.limits } : {}), ...(typeof c.account.address === 'string' ? { address: c.account.address } : {}) },
      ...(o?.fromStore ? { fromStore: true } : {}),
    }),
    remove: (id) => store.remove(id),
    ids: () => store.ids(),
    cacheDir: (id) => store.cacheDir(id),
  };
}

/** A credential kept in a person's folder, found by its file (0402: listed and forgotten as their keys are deleted). */
export interface CredentialHere {
  /** Its folder and id (`features.device-remarkable/pairing`, `features.references-zotero/key`, `<sync>/<site>`). */
  name: string;
  /** Whose account it reaches, where it says. */
  account: string | null;
  /** Taken from the person's settings' store (0206): it comes back from their other devices as they sign in again. */
  fromStore: boolean;
  file: string;
  inKeyStore: boolean;
}

/** Folders beside a person's keys that keep no credentials: their settings' store, others' folders, what is cached. */
const NOT_CREDENTIALS = new Set(['you', 'people', 'cache']);

/** Every credential kept in a person's folder (`<folder>/<id>.json`, whichever component keeps it), by its file. */
export async function credentialsIn(dir: string): Promise<CredentialHere[]> {
  const out: CredentialHere[] = [];
  // eslint-disable-next-line kuraa/read-not-absent -- not listed, so not removed
  const folders = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const f of folders) {
    if (!f.isDirectory() || NOT_CREDENTIALS.has(f.name) || f.name.startsWith('.')) continue;
    // eslint-disable-next-line kuraa/read-not-absent -- not listed, so not removed
    for (const n of (await readdir(join(dir, f.name)).catch(() => [] as string[])).filter((x) => x.endsWith('.json')).sort()) {
      const file = join(dir, f.name, n);
      // eslint-disable-next-line kuraa/read-not-absent -- an unreadable credential is skipped, never deleted
      const v = (await readFile(file, 'utf8').then((t) => JSON.parse(t) as unknown, () => null)) as { credential?: unknown; inKeyStore?: unknown; account?: { name?: unknown }; fromStore?: unknown } | null;
      if (!v || typeof v !== 'object' || !v.account || typeof v.account !== 'object') continue;
      const inKeyStore = v.inKeyStore === true;
      if (!inKeyStore && typeof v.credential !== 'string') continue;
      out.push({ name: `${f.name}/${n.slice(0, -'.json'.length)}`, account: typeof v.account.name === 'string' && v.account.name ? v.account.name : null, fromStore: v.fromStore === true, file, inKeyStore });
    }
  }
  return out;
}

/**
 * Forget credentials found by credentialsIn: each taken out of the system's key store (by the name of the person
 * signed in, so before they leave), its file and the component's folder beside it deleted.
 */
export async function forgetCredentials(list: CredentialHere[]): Promise<void> {
  for (const c of list) {
    if (c.inKeyStore) await storeFor(c.file)?.remove(keyStoreName(c.file)).catch((e: Error) => logFor(c.file)(`the key store did not let go of ${keyStoreName(c.file)}: ${e.message}`));
    await rm(c.file, { force: true });
    await rm(join(dirname(c.file), 'cache', c.name.slice(c.name.indexOf('/') + 1)), { recursive: true, force: true });
  }
}

/**
 * Each credential kept whole in its file under `dir` (`<folder>/<id>.json`, at any depth but caches) moved to the store
 * its folder is given (0709: a server device's, as its person's passkeys first seal it), as reading it would move it.
 */
export async function moveCredentialsToStore(dir: string): Promise<void> {
  if (!storeFor(join(dir, 'x'))) return;
  // eslint-disable-next-line kuraa/read-not-absent -- stays in its file
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const at = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'cache' && !e.name.startsWith('.')) await moveCredentialsToStore(at);
      continue;
    }
    if (!e.name.endsWith('.json')) continue;
    // eslint-disable-next-line kuraa/read-not-absent -- it stays in its file
    const v = (await readFile(at, 'utf8').then((t) => JSON.parse(t) as unknown, () => null)) as { credential?: unknown; inKeyStore?: unknown } | null;
    if (!v || typeof v !== 'object' || v.inKeyStore === true || typeof v.credential !== 'string') continue;
    await new PersonCredentials(dir, () => true).read(e.name.slice(0, -'.json'.length));
  }
}
