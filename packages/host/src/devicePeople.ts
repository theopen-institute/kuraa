// The people on a device (docs/decisions/0402-signing-out-of-a-device.md): a computer or a phone that several people
// use, one of them signed in at a time, each with a folder of their own for their identity, its keys, their settings'
// store, their credentials and their workspaces' histories (everything kept beside their identity's file, their hub's
// personFile: 0479, 0705).
//
//   <root>/people.json          the people kept here, who is signed in in the window, and who beside them (0479)
//   <root>/people/<folder>/     each person, by a folder name of its own (16 hex digits), never their identity's id,
//                               which signing in from another device replaces (0386); the first one's too (0705)
//   <root>/…                    the device's own (~/.kuraa on a computer, the app's own folder on a phone): what the
//                               DHT and relays keep, the format of what is here (0644), a server's install
//
// Before 0705 the first person's files were the device's folder itself (`FIRST`, ''): `settle` moves them into a folder
// of their own as the app starts, once. An app keeps each person's own data in its data folder the same way (`dataOf`):
// `people/<folder>/` there.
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
import { randomBytes } from './base/crypto.js';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { readIfThereSync, writeAtomic, isThereFollowing } from './base/files.js';
import { readPerson } from './peers/person.js';
import { keepRevoked, revokedFile, type Revoked } from './peers/revoked.js';
import { readEvent, type KeyEvent } from './peers/kel.js';

/**
 * The first person's folder before 0705, where the one person of a device always was: the device's folder itself. Still
 * the folder of the one person of a process that keeps one alone (KURAA_PERSON: the tests, `pnpm try`), and what the
 * device's first person is known by where their folder's name is not (their page's storage, the system's search).
 */
export const FIRST = '';

/**
 * What in the device's folder is the device's own, never a person's (0705), each with what is written beside it on the
 * way (`name.…`, `.name.…`): the list of people and their folders, the format of what is here (0644), what the DHT and
 * relays keep, a server's install and its data, the histories everyone's workspaces kept before 0705 (moved into each
 * person's as each workspace opens).
 */
const DEVICE_OWN = ['people', 'format.json', 'dht-nodes.json', 'relay.json', 'server', 'server-data', 'repositories', '.DS_Store'];

/** What of a person's is in an app's data folder (0705): moved into theirs; and what is copied, the app's own too. */
const DATA_MOVED = ['workspaces.json', '.kuraa-system-search.json', 'Deleted workspaces'];
const DATA_COPIED = ['preferences.json'];

/** Whether `name`, in a folder, is `own`'s or written beside one of them on the way. */
const isOwn = (name: string, own: string[]) => own.some((k) => name === k || name.startsWith(`${k}.`) || name.startsWith(`.${k}.`));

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
  /**
   * Their identity's log as it was when they left (0761): what their recovery key is judged by as they sign in again,
   * as it carries no log, and their workspaces here are not open until they are back. None where kept before.
   */
  events: KeyEvent[];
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
  /**
   * Each person kept here, by their folder, in the order they were added; `away` where their keys were deleted. `first`:
   * the device's first person (0705), known as FIRST where their folder's name is not; `moving`, while their files are
   * being moved into it from where they were before 0705 (`settle`, gone on with at the next start where it was cut short).
   */
  people: { folder: string; added: number; away?: Away; first?: true; moving?: true }[];
}

const isHex = (v: unknown, n: number): v is string => typeof v === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(v);
/** What is kept of someone away, where it is sound. */
function awayOf(v: unknown): Away | undefined {
  const a = v as Partial<Away> | null;
  if (!a || typeof a !== 'object' || typeof a.name !== 'string' || !a.name.trim() || typeof a.id !== 'string' || !a.id) return undefined;
  const revoked = (Array.isArray(a.revoked) ? a.revoked : []).filter((r): r is Revoked => !!r && isHex(r.key, 64) && isHex(r.proof, 128) && (r.by === undefined || isHex(r.by, 64)));
  // Each event read as any is, checked as the log is judged (recoveryJudged): one out of shape is left out.
  const events = (Array.isArray(a.events) ? (a.events as unknown[]) : []).map(readEvent).filter((e): e is KeyEvent => !!e);
  return { name: a.name, id: a.id, revoked, events };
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

const alone = (): PeopleRecord => ({ v: 1, signedIn: FIRST, people: [{ folder: FIRST, added: 0, first: true }] });

/** The device's list of people there, and not to be read (0832): nothing is written over it, nor moved for it. */
export class PeopleUnreadable extends Error {
  constructor(readonly file: string, why: string) {
    super(`The list of the people on this device (${file}) could not be read (${why}). It is left as it is: nothing was changed.`);
  }
}

/**
 * A record read: what it keeps that is sound, whoever is signed in among them. None, or none sound: the first person
 * alone, in the device's folder, as every device was before 0402 (until `settle` gives them a folder of their own).
 */
function recordOf(text: string | null, file: string): PeopleRecord {
  if (text === null) return alone();
  let r: Partial<PeopleRecord> | null = null;
  try {
    r = JSON.parse(text) as Partial<PeopleRecord>;
  } catch {
    r = null;
  }
  // A list there that is not one is never taken for none (0832): read as the first person alone, `settle` would move
  // the device's folder into a new person's and write a list of them alone over it, everyone else and every sign-out
  // (`away`) left out. Refused, and left as it is, for someone to put right.
  if (!r || typeof r !== 'object' || !Array.isArray(r.people)) throw new PeopleUnreadable(file, 'it is not a list of people');
  const out: PeopleRecord = { v: 1, signedIn: FIRST, people: [] };
  for (const p of r.people) {
    if (!p || !isPersonFolder(p.folder) || out.people.some((q) => q.folder === p.folder)) continue;
    const away = awayOf(p.away);
    // A record written before 0705 names the first person FIRST: the first person all the same.
    const first = p.folder === FIRST || p.first === true;
    out.people.push({ folder: p.folder, added: typeof p.added === 'number' ? p.added : 0, ...(away ? { away } : {}), ...(first ? { first: true as const } : {}), ...(p.moving === true ? { moving: true as const } : {}) });
  }
  if (!out.people.length) return alone();
  out.signedIn = isPersonFolder(r.signedIn) && out.people.some((p) => p.folder === r.signedIn) ? r.signedIn : out.people[0]!.folder;
  const also = (Array.isArray(r.also) ? r.also : []).filter((f, i, all): f is string => isPersonFolder(f) && f !== out.signedIn && all.indexOf(f) === i && out.people.some((p) => p.folder === f && !p.away));
  if (also.length) out.also = also;
  return out;
}

export class DevicePeople {
  /** The folder `people.json` is in: the device's own (`~/.kuraa`, a phone app's folder). */
  readonly root: string;

  /**
   * @param file `people.json`, in the device's folder.
   * @param data The app's data folders that keep a folder of each person's (`dataOf`), let go of with theirs.
   * @param deviceOwn What else in the device's folder is the app's own, never a person's (a phone's: its log, the
   *   workspaces of those signed out), left where it is as the first person's files are moved (`settle`).
   */
  constructor(
    readonly file: string,
    private readonly data: string[] = [],
    private readonly deviceOwn: string[] = [],
  ) {
    this.root = dirname(file);
  }

  /** A person's own data in an app's data folder, `people/<folder>/` there; FIRST's, the app's data folder itself (one person alone, or before 0705). */
  static dataOf(base: string, folder: string): string {
    return folder === FIRST ? base : join(base, 'people', folder);
  }

  // TRANSITION(0705, until 0.31): the first person's files moved into people/<f>/; making the first person's folder on a new device stays
  /**
   * The device's first person given a folder of their own (0705), as the app starts, before any hub: where they are still
   * in the device's folder (FIRST), everything of theirs moved into it (all but the device's own, DEVICE_OWN), and their
   * data in each of the app's data folders (their list of workspaces and what was put away moved, their preferences
   * copied: the app's stay its own). A device with no one yet has its first person's folder made, as anyone's. The list
   * says it first, so a move cut short (the app stopped halfway) goes on at the next start; one that fails is undone,
   * the first person left where they were, and the error thrown. Their folder, where one was made or moved into.
   */
  async settle(): Promise<string | null> {
    const was = this.read();
    const r = this.read();
    let p = r.people.find((x) => x.moving);
    const before = r.people.find((x) => x.folder === FIRST);
    const begun = !p && !!before;
    if (!p && before) {
      const folder = this.newFolder(r);
      await mkdir(this.folderOf(folder), { recursive: true, mode: 0o700 });
      before.folder = folder;
      before.first = true;
      before.moving = true;
      if (r.signedIn === FIRST) r.signedIn = folder;
      if (r.also) r.also = r.also.map((f) => (f === FIRST ? folder : f));
      await this.write(r);
      p = before;
    }
    if (!p) return null;
    const moved: [string, string][] = [];
    try {
      const into = this.folderOf(p.folder);
      await mkdir(into, { recursive: true, mode: 0o700 });
      const own = [...DEVICE_OWN, ...this.deviceOwn];
      for (const name of await readdir(this.root)) {
        if (isOwn(name, own) || name.includes('.kuraa-tmp-')) continue;
        if (await moveIn(join(this.root, name), join(into, name))) moved.push([join(this.root, name), join(into, name)]);
      }
      for (const base of this.data) {
        const theirs = DevicePeople.dataOf(base, p.folder);
        await mkdir(theirs, { recursive: true });
        for (const name of DATA_MOVED) if (await moveIn(join(base, name), join(theirs, name))) moved.push([join(base, name), join(theirs, name)]);
        for (const name of DATA_COPIED) if (isThereFollowing(join(base, name)) && !isThereFollowing(join(theirs, name))) await copyFile(join(base, name), join(theirs, name));
      }
    } catch (e) {
      // Begun now: undone, the list as it was. Gone on with from a start before: left as it is, to go on at the next.
      if (begun) {
        let back = true;
        for (const [from, to] of moved.reverse()) await rename(to, from).catch(() => (back = false));
        // Something not moved back: the move left to go on with at the next start, nothing of theirs let go of.
        if (back) {
          await this.write(was);
          await rm(this.folderOf(p.folder), { recursive: true, force: true }).catch(() => undefined);
          for (const base of this.data) await rm(DevicePeople.dataOf(base, p.folder), { recursive: true, force: true }).catch(() => undefined);
        }
      }
      throw e;
    }
    delete p.moving;
    await this.write(r);
    return p.folder;
  }

  /** Whether a person is the device's first (0705), known as FIRST where their folder's name is not. */
  isFirst(folder: string): boolean {
    return folder === FIRST || !!this.read().people.find((p) => p.folder === folder)?.first;
  }

  /** The folder of a person's identity, keys, settings' store and credentials. */
  folderOf(folder: string): string {
    return DevicePeople.dataOf(this.root, folder);
  }

  /** Their identity's file (their hub's personFile, 0479). */
  personFileOf(folder: string): string {
    return join(this.folderOf(folder), 'person.json');
  }

  /**
   * What is kept, read now: one process keeps it (the app's host), and reads it as it changes it. None yet: the first
   * person alone, as every device was before 0402. One that cannot be read (a disk's error) or is not a list is thrown
   * (PeopleUnreadable), never taken for none (0832).
   */
  read(): PeopleRecord {
    let text: string | null;
    try {
      text = readIfThereSync(this.file);
    } catch (e) {
      throw new PeopleUnreadable(this.file, (e as Error).message);
    }
    return recordOf(text, this.file);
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
    // eslint-disable-next-line kuraa/read-not-absent -- refused: nothing changed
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
    return isThereFollowing(this.personFileOf(folder)) || !!r.people.find((p) => p.folder === folder)?.away;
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
   * Forget someone whose keys were deleted: off the list, their folder (their settings' store, their histories) and their
   * own data let go of (their workspaces are the app's to remove first). The first person's too (0705): their folder is
   * theirs alone now, and FIRST, what their page's storage is known by, is never given to anyone else (0637).
   */
  async forget(folder: string): Promise<void> {
    const r = this.read();
    const p = r.people.find((x) => x.folder === folder);
    if (!p?.away) throw new Error('Only someone whose keys were deleted from this device is forgotten');
    if (r.signedIn === folder || r.also?.includes(folder)) throw new Error('Someone signed in is not forgotten');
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
    if (left !== folder && !this.holds(left, r)) r.people = r.people.filter((p) => p.folder !== left);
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

  /** A folder's name, new: never one listed (0637). */
  private newFolder(r: PeopleRecord): string {
    let folder: string;
    do folder = randomBytes(8).toString('hex');
    while (r.people.some((p) => p.folder === folder));
    return folder;
  }

  /** A folder added to the record: its name new, never one listed (0637). */
  private added(r: PeopleRecord): string {
    const folder = this.newFolder(r);
    r.people.push({ folder, added: Date.now() });
    return folder;
  }

  /**
   * Folders with no one in them and no one signed in to them, off the record (0637); never the device's folder itself
   * (FIRST, before `settle`). Those dropped, for `letGo` once the record is written.
   */
  private dropEmpty(r: PeopleRecord): string[] {
    const empty = r.people.filter((p) => p.folder !== FIRST && !p.moving && p.folder !== r.signedIn && !r.also?.includes(p.folder) && !this.holds(p.folder, r)).map((p) => p.folder);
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

/** `from` moved to `to` (the same disk: renamed), where it is and nothing is there yet; else left. Whether it was. */
async function moveIn(from: string, to: string): Promise<boolean> {
  if (!isThereFollowing(from) || isThereFollowing(to)) return false;
  await rename(from, to);
  return true;
}
