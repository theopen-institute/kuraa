// The people on a device (docs/decisions/0402-signing-out-of-a-device.md): a computer or a phone that several people
// use, one of them signed in at a time, each with a folder of their own for their identity, its keys, their settings'
// store and their credentials (everything kept beside their identity's file, their hub's personFile: 0479).
//
//   <root>/people.json          the people kept here, who is signed in in the window, and who beside them (0479);
//                               none yet: the first person alone
//   <root>/person.json, …       the first person's, where one person always was (~/.kuraa on a computer, the app's own
//                               folder on a phone), so that the command line and `pnpm dev` find them as before
//   <root>/people/<folder>/     each person added since, by a folder name of its own (16 hex digits), never their
//                               identity's id, which signing in from another device replaces (0386)
//
// An app keeps each person's own data in its data folder the same way (`dataOf`): the first person's where it always
// was, each other's in `people/<folder>/` there.
//
// Signed out, the device is as on its first run: signed in as a folder with no identity in it, which the welcome
// fills (a new person, or one signed in from another device). Choosing someone kept here leaves that empty folder,
// which is let go of.
//
// A folder with no one in it is never kept for another (0637): signing out and Someone new each take a new one, and
// one no one is signed in to any more is let go of, with the app's for it. What a page kept in its browser for a
// folder's person (their name among it) is kept by the folder (0402), and a folder given to someone else would give
// it to them: a window that took someone new's left-over name for theirs made them an identity by it, unasked.
//
// Someone who deleted their keys as they signed out (step 3) stays listed by name (`away`), their folder kept for them
// with their settings' store and workspaces: signing in again from another device or with their recovery key uses them
// again. The revocation of the signing key this device had for them is kept with their name, and said in each workspace
// once they are back (their identity's word, kept in their `revoked.json`). Forgetting them lets their folder go.
import { randomBytes } from './crypto.js';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writeAtomic } from './files.js';
import { readPerson } from './peers/person.js';
import { keepRevoked, revokedFile, type Revoked } from './peers/revoked.js';

/** The first person's folder: where the one person of a device always was. */
export const FIRST = '';

const FOLDER = /^[0-9a-f]{16}$/;
/** Whether this names a person's folder on a device: the first person's, or one added since. */
export const isPersonFolder = (folder: unknown): folder is string => folder === FIRST || (typeof folder === 'string' && FOLDER.test(folder));

/** Someone whose keys were deleted from the device as they signed out: who they were, and what is said once they are back. */
export interface Away {
  name: string;
  /** Their identity's id: only it signs in to their folder again. */
  id: string;
  /** The signing key this device had for them, revoked by their identity as they left. */
  revoked: Revoked[];
}

/** What `people.json` keeps. */
interface PeopleRecord {
  v: 1;
  /** The folder of whoever is signed in in the app's window (0402): signed out, a folder of no one's, as on a first run. */
  signedIn: string;
  /**
   * Others signed in beside them, each with a hub of their own (0479), in the order they signed in: their keys here,
   * never the window's person nor someone away. None on a device written before.
   */
  also?: string[];
  /** Each person kept here, by their folder, in the order they were added; `away` where their keys were deleted. */
  people: { folder: string; added: number; away?: Away }[];
}

const isHex = (v: unknown, n: number): v is string => typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v);
/** What is kept of someone away, where it is sound. */
function awayOf(v: unknown): Away | undefined {
  const a = v as Partial<Away> | null;
  if (!a || typeof a !== 'object' || typeof a.name !== 'string' || !a.name.trim() || typeof a.id !== 'string' || !a.id) return undefined;
  const revoked = (Array.isArray(a.revoked) ? a.revoked : []).filter((r): r is Revoked => !!r && isHex(r.key, 64) && isHex(r.proof, 128) && (r.by === undefined || isHex(r.by, 64)));
  return { name: a.name, id: a.id, revoked };
}

/** Someone kept on the device, as the hub lists them. */
export interface PersonHere {
  folder: string;
  /**
   * Their name and identity's id; null while their folder has no identity (signed out, the welcome not yet done).
   * Kept for someone whose keys were deleted (`keys` false).
   */
  name: string | null;
  id: string | null;
  signedIn: boolean;
  /** Whether their keys are on the device: choosing them signs them in at once. False: they sign in again (0386). */
  keys: boolean;
}

const alone = (): PeopleRecord => ({ v: 1, signedIn: FIRST, people: [{ folder: FIRST, added: 0 }] });

/** A record read: what it keeps that is sound, the first person always among them, whoever is signed in too. */
function recordOf(text: string | null): PeopleRecord {
  let r: Partial<PeopleRecord> | null = null;
  try {
    r = text ? (JSON.parse(text) as Partial<PeopleRecord>) : null;
  } catch {
    r = null;
  }
  const out = alone();
  if (!r || !Array.isArray(r.people)) return out;
  for (const p of r.people) {
    if (!p || !isPersonFolder(p.folder)) continue;
    const away = awayOf(p.away);
    if (p.folder === FIRST) {
      if (away) out.people[0]!.away = away;
      continue;
    }
    if (out.people.some((q) => q.folder === p.folder)) continue;
    out.people.push({ folder: p.folder, added: typeof p.added === 'number' ? p.added : 0, ...(away ? { away } : {}) });
  }
  if (isPersonFolder(r.signedIn) && out.people.some((p) => p.folder === r.signedIn)) out.signedIn = r.signedIn;
  const also = (Array.isArray(r.also) ? r.also : []).filter((f, i, all): f is string => isPersonFolder(f) && f !== out.signedIn && all.indexOf(f) === i && out.people.some((p) => p.folder === f && !p.away));
  if (also.length) out.also = also;
  return out;
}

export class DevicePeople {
  /** The folder `people.json` is in: the first person's. */
  readonly root: string;

  /**
   * @param file `people.json`, in the first person's folder.
   * @param data The app's data folders that keep a folder of each person's (`dataOf`), let go of with theirs.
   */
  constructor(
    readonly file: string,
    private readonly data: string[] = [],
  ) {
    this.root = dirname(file);
  }

  /** A person's own data in an app's data folder: the first person's where it always was, others' in `people/<folder>/`. */
  static dataOf(base: string, folder: string): string {
    return folder === FIRST ? base : join(base, 'people', folder);
  }

  /** The folder of a person's identity, keys, settings' store and credentials. */
  folderOf(folder: string): string {
    return DevicePeople.dataOf(this.root, folder);
  }

  /** Their identity's file (their hub's personFile, 0479). */
  personFileOf(folder: string): string {
    return join(this.folderOf(folder), 'person.json');
  }

  /** What is kept, read now: one process keeps it (the app's host), and reads it as it changes it. */
  read(): PeopleRecord {
    let text: string | null = null;
    try {
      text = readFileSync(this.file, 'utf8');
    } catch {
      // None yet: the first person alone, as every device was before 0402.
    }
    return recordOf(text);
  }

  /** The folder of whoever is signed in in the app's window. */
  signedIn(): string {
    return this.read().signedIn;
  }

  /** Those signed in beside the window's person (0479), each with a hub of their own. */
  alsoSignedIn(): string[] {
    return this.read().also ?? [];
  }

  /**
   * Sign someone kept here in beside whoever is in the window (0479): only someone whose keys are here, and not signed
   * in already. Their hub is the app's to start.
   */
  async signInAlso(folder: string): Promise<void> {
    const r = this.read();
    const p = r.people.find((x) => x.folder === folder);
    if (!p) throw new Error('No one by that folder is kept on this device');
    if (folder === r.signedIn || r.also?.includes(folder)) throw new Error('They are signed in already');
    if (p.away || !existsSync(this.personFileOf(folder))) throw new Error('Only someone whose keys are on this device signs in beside others: they sign in again first');
    r.also = [...(r.also ?? []), folder];
    await this.write(r);
  }

  /**
   * Someone new signed in beside whoever is in the window (0479, step 5): a new folder, never one someone was in before
   * (0637), for their hub's welcome to make them in. Its folder.
   */
  async signInNew(): Promise<string> {
    const r = this.read();
    const dropped = this.dropEmpty(r);
    const folder = this.added(r);
    await mkdir(this.folderOf(folder), { recursive: true, mode: 0o700 });
    r.also = [...(r.also ?? []), folder];
    await this.write(r);
    for (const f of dropped) await this.letGo(f);
    return folder;
  }

  /**
   * Folders with no one in them that no one is signed in to (0637), let go of: someone new who left before saying who
   * they are, or a device's left from before 0637 kept them for the next. As the app starts. Those let go of.
   */
  async tidy(): Promise<string[]> {
    const r = this.read();
    const dropped = this.dropEmpty(r);
    if (!dropped.length) return [];
    await this.write(r);
    for (const f of dropped) await this.letGo(f);
    return dropped;
  }

  /** Whether someone is in a folder: an identity there, or kept for someone away. False for someone new, not yet made. */
  isSomeone(folder: string): boolean {
    return this.holds(folder);
  }

  /**
   * Sign out someone signed in beside the window's person (0479); nothing of theirs is touched. Someone new who had not
   * said who they are has no one's folder: it is let go of (0637). Whether they were signed in.
   */
  async signOutAlso(folder: string): Promise<boolean> {
    const r = this.read();
    if (!r.also?.includes(folder)) return false;
    r.also = r.also.filter((f) => f !== folder);
    if (!r.also.length) delete r.also;
    const dropped = this.dropEmpty(r);
    await this.write(r);
    for (const f of dropped) await this.letGo(f);
    return true;
  }

  /** Everyone kept here, with their names where their folder has an identity. */
  async list(): Promise<PersonHere[]> {
    const r = this.read();
    return Promise.all(
      r.people.map(async ({ folder, away }) => {
        const p = await readPerson(this.personFileOf(folder)).catch(() => null);
        return { folder, name: p?.name ?? away?.name ?? null, id: p?.id ?? away?.id ?? null, signedIn: folder === r.signedIn || !!r.also?.includes(folder), keys: !!p };
      }),
    );
  }

  /** Whether a person's folder is someone's: an identity in it, or kept for someone whose keys were deleted. */
  private holds(folder: string, r = this.read()): boolean {
    return existsSync(this.personFileOf(folder)) || !!r.people.find((p) => p.folder === folder)?.away;
  }

  /** Someone whose keys were deleted, as kept for them; none where their keys are here (or they are not kept). */
  awayOf(folder: string): Away | null {
    return this.read().people.find((p) => p.folder === folder)?.away ?? null;
  }

  /** Their keys deleted as they sign out: their name kept, with the revocation of this device's key, for their return. */
  async keysDeleted(folder: string, away: Away): Promise<void> {
    const r = this.read();
    const p = r.people.find((x) => x.folder === folder);
    if (!p) throw new Error('No one by that folder is kept on this device');
    p.away = away;
    await this.write(r);
  }

  /**
   * Back: where the identity now in a folder kept for someone away is theirs, the revocation they left is kept with
   * it (each workspace says it as it next syncs) and they are no longer away. Whether they were.
   */
  async arrived(folder: string): Promise<boolean> {
    const r = this.read();
    const p = r.people.find((x) => x.folder === folder);
    if (!p?.away) return false;
    const file = this.personFileOf(folder);
    const now = await readPerson(file).catch(() => null);
    if (!now || now.id !== p.away.id) return false;
    for (const x of p.away.revoked) await keepRevoked(x, revokedFile(file));
    delete p.away;
    await this.write(r);
    return true;
  }

  /**
   * Forget someone whose keys were deleted: off the list, their folder and their own data let go of (their workspaces
   * are the app's to remove first). The first person's folder is the device's too: what is theirs in it goes (their
   * settings' store); it stays listed, empty, but is not given to anyone else (0637: their page's storage is kept by
   * it, scope '', and never set apart).
   */
  async forget(folder: string): Promise<void> {
    const r = this.read();
    const p = r.people.find((x) => x.folder === folder);
    if (!p?.away) throw new Error('Only someone whose keys were deleted from this device is forgotten');
    if (r.signedIn === folder || r.also?.includes(folder)) throw new Error('Someone signed in is not forgotten');
    if (folder === FIRST) {
      delete p.away;
      await this.write(r);
      for (const n of ['you', 'you.lock']) await rm(join(this.root, n), { recursive: true, force: true }).catch(() => undefined);
      return;
    }
    r.people = r.people.filter((x) => x.folder !== folder);
    await this.write(r);
    await this.letGo(folder);
  }

  /** Sign in as someone kept here. The folder left, if it has no identity in it (signed out), is let go of. */
  async signIn(folder: string): Promise<void> {
    const r = this.read();
    if (!r.people.some((p) => p.folder === folder)) throw new Error('No one by that folder is kept on this device');
    const left = r.signedIn;
    r.signedIn = folder;
    // Signed in beside before: in the window now, their hub there the only one of theirs (DeviceHub stops the other first).
    if (r.also?.includes(folder)) {
      r.also = r.also.filter((f) => f !== folder);
      if (!r.also.length) delete r.also;
    }
    if (left !== folder && left !== FIRST && !this.holds(left, r)) r.people = r.people.filter((p) => p.folder !== left);
    await this.write(r);
    if (left !== folder && !r.people.some((p) => p.folder === left)) await this.letGo(left);
  }

  /**
   * Sign out: signed in as a new folder, with no identity in it, as on the device's first run (never one someone was in
   * before, 0637). Returns that folder; the window's own, where no one was in it. Nothing of whoever signed out is touched.
   */
  async signOut(): Promise<string> {
    const r = this.read();
    if (!this.holds(r.signedIn, r)) return r.signedIn;
    const dropped = this.dropEmpty(r);
    const folder = this.added(r);
    await mkdir(this.folderOf(folder), { recursive: true, mode: 0o700 });
    r.signedIn = folder;
    await this.write(r);
    for (const f of dropped) await this.letGo(f);
    return folder;
  }

  private async write(r: PeopleRecord): Promise<void> {
    await mkdir(this.root, { recursive: true });
    await writeAtomic(this.file, `${JSON.stringify(r, null, 2)}\n`);
  }

  /** A folder added to the record: its name new, never one listed (0637). */
  private added(r: PeopleRecord): string {
    let folder: string;
    do folder = randomBytes(8).toString('hex');
    while (r.people.some((p) => p.folder === folder));
    r.people.push({ folder, added: Date.now() });
    return folder;
  }

  /**
   * Folders with no one in them and no one signed in to them, off the record (0637); the first person's stays, as the
   * record always has it. Those dropped, for `letGo` once the record is written.
   */
  private dropEmpty(r: PeopleRecord): string[] {
    const empty = r.people.filter((p) => p.folder !== FIRST && p.folder !== r.signedIn && !r.also?.includes(p.folder) && !this.holds(p.folder, r)).map((p) => p.folder);
    if (empty.length) r.people = r.people.filter((p) => !empty.includes(p.folder));
    return empty;
  }

  /** A folder no one is in, let go of: its own, and the app's for it. */
  private async letGo(folder: string): Promise<void> {
    if (folder === FIRST) return;
    for (const dir of [this.folderOf(folder), ...this.data.map((d) => DevicePeople.dataOf(d, folder))]) {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
