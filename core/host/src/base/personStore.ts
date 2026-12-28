// This device's people and where their keys are kept (0402, 0454, 0479, 0576, 0709), as one object (0792 R3): whether the
// process keeps several people, each person's folder and the prefix of their names in the key store, whether it runs
// under a device's app, the system's key store the app offers, the folders given a key store of their own (a server
// device's), and the secret halves held in memory where there is nowhere to keep them. Its state is the device's, not a
// hub's: one key store, and a credential's place found among all of the device's people by its path. So one per process
// (a server device is a process of its own, 0795), made with it and reached by `personStore()`; person.ts, credentials.ts,
// storedKeys.ts and folderStores.ts read it, each hub sets it as it starts. In the sync core's leaf (src/base), so that
// the identity's module and the key stores' take it without taking each other.
import { readIfThereSync, isThereFollowing } from './files.js';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { KeyStoreService } from '@kuraa-writer/platform-kit';

/**
 * This device's own Kuraa folder (`~/.kuraa`; in a phone's app, the app's own, KURAA_APP_DIR; KURAA_PERSON's folder in
 * development and the tests): its list of people and each one's folder (0402, 0705), what the DHT and relays keep, the
 * format of what is in it (0644).
 */
export function kuraaHome(): string {
  if (process.env.KURAA_PERSON) return dirname(process.env.KURAA_PERSON);
  return process.env.KURAA_APP_DIR || join(homedir(), '.kuraa');
}

const PERSON_FOLDER = /^[0-9a-f]{16}$/;

/**
 * Where this computer keeps its person's key (KURAA_PERSON, else in ~/.kuraa): on a device several people use, whoever
 * is signed in in the app's window, each in a folder of their own (0705: `people/<folder>/person.json`); on one whose
 * first person was not yet moved into one, or with no list, `~/.kuraa/person.json`, where one person always was.
 */
export function homePersonFile(): string {
  if (process.env.KURAA_PERSON) return process.env.KURAA_PERSON;
  const home = kuraaHome();
  const before = join(home, 'person.json');
  // ~/.kuraa's own only where there is no list: one that cannot be read is thrown (0832), never taken for none, where an
  // identity would be made anew beside theirs, moved into their folder.
  const list = join(home, 'people.json');
  const text = readIfThereSync(list);
  if (text === null) return before;
  let signedIn: unknown;
  try {
    signedIn = (JSON.parse(text) as { signedIn?: unknown } | null)?.signedIn;
  } catch (e) {
    throw new Error(`The people on this device (${list}) could not be read (${(e as Error).message}): nothing was changed`, { cause: e });
  }
  if (typeof signedIn !== 'string' || !PERSON_FOLDER.test(signedIn)) return before;
  const theirs = join(home, 'people', signedIn, 'person.json');
  // Their move cut short (0705, DevicePeople.settle), their identity's file not moved yet: where it still is.
  return !isThereFollowing(theirs) && isThereFollowing(before) ? before : theirs;
}

/** What names in the key store begin with for what is kept in `dir`: `people/<folder>/` for a person's folder in ~/.kuraa (0705), else nothing. */
function prefixOfDir(dir: string): string {
  const rel = relative(join(kuraaHome(), 'people'), dir);
  return PERSON_FOLDER.test(rel) ? `people/${rel}/` : '';
}

/** Where the identity's secret half is kept: the system's key store, its file, or memory alone. */
export type IdentityHome = 'store' | 'file' | 'memory';

/** A folder's own key store: the folder, the store, and what its names begin with. */
export interface FolderStore {
  dir: string;
  store: KeyStoreService;
  /** What the names of its secrets begin with (`server device/<id>/`), so that no folder's is another's. */
  prefix: string;
  log: (m: string) => void;
}

/** Where something is kept, as the key store names it: its person's (or folder's) prefix, its path from their folder, and whose log. */
export interface KeyStorePlace {
  prefix: string;
  rel: string;
  log?: (m: string) => void;
}

export class PersonStore {
  /** Whether this process keeps several people, each hub given whose it is (0479): then no one is "the" person. */
  private several = false;
  /**
   * This device's own people (0402, 0479), by their folder: what their names in the key store begin with, and where what
   * the store does with theirs is said (their hub's log).
   */
  private readonly people = new Map<string, { prefix: string; log?: (m: string) => void }>();
  /** Whether this host runs under a device's app (0454), and whether it is development all the same (KURAA_PERSON). */
  private underApp = false;
  private development = false;
  /** The system's key store, where this device's app offers it (0391): set once by the hub that keeps the person. */
  private keyStore: KeyStoreService | null = null;
  /** Whether the store holds X-Wing keys in the app's signer (platform.keyStore 1.3, 0755); else they are kept as before 0743. */
  private holdsXwing = false;
  /** Said where the store fails: the hub's log; a person's own hub's for theirs (keyStorePlace, 0479). */
  private storeLog: (m: string) => void = () => undefined;
  /** Folders given a key store of their own (0709: a server device's), by their path. */
  private readonly folders = new Map<string, FolderStore>();
  /** Secret halves made or brought here with nowhere to keep them, by public key: until the host stops (0454). */
  readonly held = new Map<string, Buffer>();

  /**
   * Where this computer keeps its person's key (homePersonFile). Refused in a process that keeps several people (0479,
   * `severalPeople`), where each hub is given its person's file: a default would be the first person's, and so act as
   * them for someone else.
   */
  personFile(): string {
    if (this.several) throw new Error('This device keeps several people: whose keys are these? Each hub is given its person’s file (0479)');
    return homePersonFile();
  }

  /** From now on this process keeps several people (0479): personFile() is refused, each hub given its own. `false`: tests, after. */
  severalPeople(on = true): void {
    this.several = on;
  }

  /**
   * The person kept at `file` is one of this device's own (DeviceHub), whose names in the key store begin with `prefix`
   * (`people/<folder>/`, nothing for the first person): their identity's key goes in the store, not a server device's file.
   */
  personHere(file: string, prefix: string, log?: (m: string) => void): void {
    this.people.set(dirname(file), { prefix, ...(log ? { log } : {}) });
  }

  /**
   * What a name in the key store begins with for something kept at `path` (a person's file, a credential beside it): its
   * person's prefix, and its path from their folder; null where it is no person's of this device's (a server device's, a file
   * elsewhere).
   */
  keyStorePlace(path: string): KeyStorePlace | null {
    // A folder given a store of its own (0709: a server device): named after it.
    const folder = this.folderStoreOf(path);
    if (folder) return { prefix: folder.prefix, rel: folder.rel, log: folder.log };
    // The nearest person's folder: the first person's holds everyone else's (`people/<folder>/` beside their keys).
    let found: KeyStorePlace | null = null;
    for (const [dir, { prefix, log }] of this.people) {
      const rel = relative(dir, path);
      if (rel && !rel.startsWith('..') && !isAbsolute(rel) && (!found || rel.length < found.rel.length)) found = { prefix, rel, ...(log ? { log } : {}) };
    }
    if (found) return found;
    if (this.several) return null;
    const dir = dirname(homePersonFile());
    const rel = relative(dir, path);
    return rel && !rel.startsWith('..') && !isAbsolute(rel) ? { prefix: prefixOfDir(dir), rel } : null;
  }

  /**
   * Whether this host runs under a device's app (set by the hub, 0454), where the identity's key is never written to a
   * file; `dev`, that it is development all the same (`KURAA_PERSON`, the tests'), which keeps it in its file.
   */
  identityUnderApp(app: boolean, dev = !!process.env.KURAA_PERSON): void {
    this.underApp = app;
    this.development = dev;
  }

  /** Where the identity kept at `file` keeps its secret half. Another file than this computer's (a server device's) keeps it there. */
  identityHome(file: string): IdentityHome {
    const ours = this.people.has(dirname(file)) || (!this.several && file === homePersonFile());
    if (!this.underApp || this.development || !ours) return 'file';
    return this.systemKeyStore() ? 'store' : 'memory';
  }

  /**
   * Whether this device's own keys kept in `dir` (a person's folder: its signing key, box key and settings keys, 0576)
   * keep their secret halves in the key store: where the identity's would (identityHome), never in memory alone.
   */
  deviceKeysInStore(dir: string): boolean {
    // A folder given a store of its own (0709): its keys go in it, wherever it is.
    if (this.folderStoreOf(dir)) return true;
    const ours = this.people.has(dir) || (!this.several && dir === dirname(homePersonFile()));
    return this.underApp && !this.development && ours && !!this.systemKeyStore();
  }

  /**
   * Keep credentials in the system's key store from now on (null: in files): the device's, for everyone on it. Whose a
   * name is, is said by where the credential is kept (personHere: each person's folder and prefix, 0479).
   */
  useKeyStore(store: KeyStoreService | null, log?: (m: string) => void, xwing = false): void {
    this.keyStore = store;
    this.holdsXwing = !!store && xwing;
    if (log) this.storeLog = log;
  }

  /** Whether the system's key store holds X-Wing keys in the app's signer (0755: platform.keyStore 1.3). */
  keyStoreHoldsXwing(): boolean {
    return this.holdsXwing;
  }

  /** Where what the key store does with something kept at `path` is said: its person's hub's log, else the device's. */
  logFor(path: string): (m: string) => void {
    return this.keyStorePlace(path)?.log ?? this.storeLog;
  }

  /**
   * The system's key store as useKeyStore was given it, and where it fails, said (for something kept at `path`: its
   * person's hub's log); null where there is none.
   */
  systemKeyStore(path?: string): { store: KeyStoreService; log: (m: string) => void } | null {
    // A folder given a store of its own (0709: a server device, its keys sealed by its person's passkeys): that one.
    const folder = path ? this.folderStoreOf(path) : null;
    if (folder) return { store: folder.store, log: folder.log };
    return this.keyStore ? { store: this.keyStore, log: path ? this.logFor(path) : this.storeLog } : null;
  }

  /** The store a credential kept at `file` goes in: its folder's own (0709), else the device's. */
  storeFor(file: string): KeyStoreService | null {
    return this.folderStoreOf(file)?.store ?? this.keyStore;
  }

  /** `dir`'s keys kept in `store` from now on; null: given back (the server device stopped), its keys read from it no more. */
  useFolderKeyStore(dir: string, store: KeyStoreService | null, o: { prefix: string; log?: (m: string) => void } = { prefix: '' }): void {
    const at = resolve(dir);
    if (!store) this.folders.delete(at);
    else this.folders.set(at, { dir: at, store, prefix: o.prefix, log: o.log ?? (() => undefined) });
  }

  /** The folder store `path` is kept under (the nearest folder given one), with its path from that folder; null where none. */
  folderStoreOf(path: string): (FolderStore & { rel: string }) | null {
    if (!this.folders.size) return null;
    const at = resolve(path);
    let found: (FolderStore & { rel: string }) | null = null;
    for (const f of this.folders.values()) {
      const rel = relative(f.dir, at);
      if (rel.startsWith('..') || isAbsolute(rel)) continue;
      if (!found || f.dir.length > found.dir.length) found = { ...f, rel };
    }
    return found;
  }
}

const here = new PersonStore();

/** This process's people and key stores (PersonStore): the device's, one per process. */
export const personStore = (): PersonStore => here;
