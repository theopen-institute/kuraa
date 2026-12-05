// The people on a device (docs/decisions/0402-signing-out-of-a-device.md): a computer or a phone that several people
// use, one of them signed in at a time, each with a folder of their own for their identity, its keys, their settings'
// store and their credentials (everything kept beside `personFile()`).
//
//   <root>/people.json          the people kept here, and who is signed in; none yet: the first person alone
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
import { randomBytes } from './crypto.js';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writeAtomic } from './files.js';
import { readPerson } from './peers/person.js';

/** The first person's folder: where the one person of a device always was. */
export const FIRST = '';

const FOLDER = /^[0-9a-f]{16}$/;
/** Whether this names a person's folder on a device: the first person's, or one added since. */
export const isPersonFolder = (folder: unknown): folder is string => folder === FIRST || (typeof folder === 'string' && FOLDER.test(folder));

/** What `people.json` keeps. */
interface PeopleRecord {
  v: 1;
  /** The folder of whoever is signed in. */
  signedIn: string;
  /** Each person kept here, by their folder, in the order they were added. */
  people: { folder: string; added: number }[];
}

/** Someone kept on the device, as the hub lists them. */
export interface PersonHere {
  folder: string;
  /** Their name and identity's id; null while their folder has no identity (signed out, the welcome not yet done). */
  name: string | null;
  id: string | null;
  signedIn: boolean;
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
    if (!p || !isPersonFolder(p.folder) || p.folder === FIRST || out.people.some((q) => q.folder === p.folder)) continue;
    out.people.push({ folder: p.folder, added: typeof p.added === 'number' ? p.added : 0 });
  }
  if (isPersonFolder(r.signedIn) && out.people.some((p) => p.folder === r.signedIn)) out.signedIn = r.signedIn;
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

  /** Their identity's file (what `KURAA_PERSON` names while they are signed in). */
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

  /** The folder of whoever is signed in. */
  signedIn(): string {
    return this.read().signedIn;
  }

  /** Everyone kept here, with their names where their folder has an identity. */
  async list(): Promise<PersonHere[]> {
    const r = this.read();
    return Promise.all(
      r.people.map(async ({ folder }) => {
        const p = await readPerson(this.personFileOf(folder)).catch(() => null);
        return { folder, name: p?.name ?? null, id: p?.id ?? null, signedIn: folder === r.signedIn };
      }),
    );
  }

  /** Whether a person's folder has an identity in it. */
  private holds(folder: string): boolean {
    return existsSync(this.personFileOf(folder));
  }

  /** Sign in as someone kept here. The folder left, if it has no identity in it (signed out), is let go of. */
  async signIn(folder: string): Promise<void> {
    const r = this.read();
    if (!r.people.some((p) => p.folder === folder)) throw new Error('No one by that folder is kept on this device');
    const left = r.signedIn;
    r.signedIn = folder;
    if (left !== folder && left !== FIRST && !this.holds(left)) r.people = r.people.filter((p) => p.folder !== left);
    await this.write(r);
    if (left !== folder && !r.people.some((p) => p.folder === left)) await this.letGo(left);
  }

  /**
   * Sign out: signed in as a folder with no identity in it (one kept here empty, else a new one), as on the device's
   * first run. Returns that folder. Nothing of whoever signed out is touched.
   */
  async signOut(): Promise<string> {
    const r = this.read();
    if (!this.holds(r.signedIn)) return r.signedIn;
    let folder = r.people.find((p) => !this.holds(p.folder))?.folder;
    if (folder === undefined) {
      folder = randomBytes(8).toString('hex');
      r.people.push({ folder, added: Date.now() });
    }
    await mkdir(this.folderOf(folder), { recursive: true, mode: 0o700 });
    r.signedIn = folder;
    await this.write(r);
    return folder;
  }

  private async write(r: PeopleRecord): Promise<void> {
    await mkdir(this.root, { recursive: true });
    await writeAtomic(this.file, `${JSON.stringify(r, null, 2)}\n`);
  }

  /** A folder no one is in, let go of: its own, and the app's for it. */
  private async letGo(folder: string): Promise<void> {
    if (folder === FIRST) return;
    for (const dir of [this.folderOf(folder), ...this.data.map((d) => DevicePeople.dataOf(d, folder))]) {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
