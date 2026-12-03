// Reference libraries (decision 0177): what a person cites from (Zotero), reached
// with their own credential, and what citing from one puts in the workspace.
//
// - The credential is the person's, kept on this computer beside their key
//   (`references/<source>.json`, readable only by its owner), never in a
//   workspace, a commit, a log or a page: the page is told only whose it is and
//   what it reaches. The copies of libraries are kept beside it
//   (`references/cache/<source>/`), and go with it when it is removed.
// - What a person cites from is theirs too: every library their key reaches,
//   less those they switch off (kept with the key, so a group joined later is
//   on). Nothing of it is in a workspace: a library is a convenience for whoever
//   types @, each with their own key; what a document needs is what citing
//   copies into its bibliography.
// - Kuraa changes what is in a library from its own views (a note edited in
//   place) only where the person has said it may, library by library (0191:
//   `edits`, kept with the key, off to begin with). A document linked to a note
//   is its own choice, and is kept in step either way.
// - Citing puts the entry in the workspace's own bibliography (CSL JSON,
//   .kuraa/references.json: 0195), written sorted by key, with only what citing
//   needs, so a document renders anywhere with Pandoc alone (given that file
//   with --bibliography, as Kuraa gives it), and anyone in the workspace reads
//   only what is cited. No header names it: headers are for files people keep.
import { dirname, join } from 'node:path';
import { isFormerLibraryChoice, WORKSPACE_BIBLIOGRAPHY } from '@kuraa/kernel';
import type { CslItem, ReferenceAccount, ReferenceLibrary, ReferenceLibraryInfo, ReferenceSource } from '@kuraa/run-kit';
import { PersonCredentials } from './credentials.js';
import { personFile } from './peers/person.js';

/** The bibliography entries cited from a library go into (0195: the workspace's own, read with every document). */
export const DEFAULT_BIBLIOGRAPHY = WORKSPACE_BIBLIOGRAPHY;
/** Where it was kept before 0195, at the workspace's top and named in headers: moved into .kuraa where found (bibliography.ts). */
export const TOP_BIBLIOGRAPHY = 'references.json';

// ---------------------------------------------------------------------------
// The person's credentials and copies, one for every workspace this process serves

interface Kept {
  credential: string;
  account: ReferenceAccount;
  /** The libraries switched off: not searched, and not brought up to date. */
  off?: string[];
  /** The libraries whose notes may be edited in place from Kuraa (0191): none until the person says. */
  edits?: string[];
  /** The libraries a device's marks may be written to, as annotations on their PDFs (0251): none until the person says. */
  marks?: string[];
  /** Taken from your settings' store (0206): forgotten here when it is taken out there. */
  fromStore?: boolean;
}

/** How long a copy is used before it is brought up to date again, on its own, when searched. */
const STALE_MS = 5 * 60_000;

export class PersonReferences {
  private readonly open = new Map<string, ReferenceLibrary>();
  private readonly failed = new Map<string, string>();
  /** The credentials, kept with the person's settings on this computer (credentials.ts). */
  private readonly store: PersonCredentials<Kept>;

  constructor(dir: string, private readonly log: (m: string) => void = () => undefined) {
    this.store = new PersonCredentials<Kept>(dir, (v) => !!v.account && Array.isArray(v.account.libraries));
  }

  /** The source's credential and account, as kept here; null if none is. */
  credential(source: string): Promise<Kept | null> {
    return this.store.read(source);
  }

  /** Check a credential with its source and keep it: who it is and what it reaches. */
  async connect(source: ReferenceSource, credential: string): Promise<ReferenceAccount> {
    const account = await source.connect(credential.trim(), { cacheDir: await this.store.cacheDir(source.id), log: this.log });
    // A key replaced keeps what was switched off, of the libraries it still reaches.
    const was = await this.credential(source.id);
    const off = (was?.off ?? []).filter((id) => account.libraries.some((l) => l.id === id));
    const edits = (was?.edits ?? []).filter((id) => account.libraries.some((l) => l.id === id));
    const marks = (was?.marks ?? []).filter((id) => account.libraries.some((l) => l.id === id));
    await this.forget(source.id);
    await this.keep(source.id, { credential: credential.trim(), account, ...(off.length ? { off } : {}), ...(edits.length ? { edits } : {}), ...(marks.length ? { marks } : {}) });
    return account;
  }

  private keep(source: string, k: Kept): Promise<void> {
    return this.store.keep(source, k);
  }

  /** The libraries the credential reaches that are searched: those it may read, less those switched off. */
  async onLibraries(source: string): Promise<ReferenceLibraryInfo[]> {
    const k = await this.credential(source);
    return k ? k.account.libraries.filter((l) => l.read && !k.off?.includes(l.id)) : [];
  }

  /** A library switched on or off (off: no longer searched, nor brought up to date; its copy stays for when it is on again). */
  async setOn(source: string, library: string, on: boolean): Promise<void> {
    const k = await this.credential(source);
    if (!k || !k.account.libraries.some((l) => l.id === library)) throw new Error('Your key does not reach that library.');
    const off = new Set(k.off ?? []);
    if (on) off.delete(library);
    else off.add(library);
    await this.keep(source, { credential: k.credential, account: k.account, ...(k.fromStore ? { fromStore: true } : {}), ...(off.size ? { off: [...off] } : {}), ...(k.edits?.length ? { edits: k.edits } : {}), ...(k.marks?.length ? { marks: k.marks } : {}) });
    if (!on) {
      this.open.get(`${source}:${library}`)?.close();
      this.open.delete(`${source}:${library}`);
      this.failed.delete(`${source}:${library}`);
    }
  }

  /** Whether notes in a library may be edited in place from Kuraa (0191): only where the person said so. */
  async editsOn(source: string, library: string): Promise<boolean> {
    return !!(await this.credential(source))?.edits?.includes(library);
  }

  /** Editing a library's notes in place from Kuraa allowed, or not (0191). */
  async setEdits(source: string, library: string, on: boolean): Promise<void> {
    const k = await this.credential(source);
    if (!k || !k.account.libraries.some((l) => l.id === library)) throw new Error('Your key does not reach that library.');
    const edits = new Set(k.edits ?? []);
    if (on) edits.add(library);
    else edits.delete(library);
    await this.keep(source, { credential: k.credential, account: k.account, ...(k.fromStore ? { fromStore: true } : {}), ...(k.off?.length ? { off: k.off } : {}), ...(edits.size ? { edits: [...edits] } : {}), ...(k.marks?.length ? { marks: k.marks } : {}) });
  }

  /** Whether a device's marks may be written to a library, as annotations on its PDFs (0251): only where the person said so. */
  async marksOn(source: string, library: string): Promise<boolean> {
    return !!(await this.credential(source))?.marks?.includes(library);
  }

  /** Writing a device's marks to a library's PDFs allowed, or not (0251). */
  async setMarks(source: string, library: string, on: boolean): Promise<void> {
    const k = await this.credential(source);
    if (!k || !k.account.libraries.some((l) => l.id === library)) throw new Error('Your key does not reach that library.');
    const marks = new Set(k.marks ?? []);
    if (on) marks.add(library);
    else marks.delete(library);
    await this.keep(source, { credential: k.credential, account: k.account, ...(k.fromStore ? { fromStore: true } : {}), ...(k.off?.length ? { off: k.off } : {}), ...(k.edits?.length ? { edits: k.edits } : {}), ...(marks.size ? { marks: [...marks] } : {}) });
  }

  /**
   * A credential taken from your settings' store (0206), sealed there by another computer of yours: kept as if it had
   * been given here (which libraries are switched off and editable here staying as they were), marked as the store's,
   * so that it is forgotten here when it is taken out there. Nothing is asked of the source: the computer that sealed
   * it checked it.
   */
  async adopt(source: string, travelled: { credential: string; account: ReferenceAccount }): Promise<void> {
    const was = await this.credential(source);
    const off = (was?.off ?? []).filter((id) => travelled.account.libraries.some((l) => l.id === id));
    const edits = (was?.edits ?? []).filter((id) => travelled.account.libraries.some((l) => l.id === id));
    const marks = (was?.marks ?? []).filter((id) => travelled.account.libraries.some((l) => l.id === id));
    await this.forget(source);
    await this.keep(source, { credential: travelled.credential, account: travelled.account, fromStore: true, ...(off.length ? { off } : {}), ...(edits.length ? { edits } : {}), ...(marks.length ? { marks } : {}) });
  }

  /** The credential removed from this computer, with the copies kept with it. */
  async disconnect(source: string): Promise<void> {
    await this.forget(source);
    await this.store.remove(source);
  }

  private async forget(source: string): Promise<void> {
    for (const [id, lib] of this.open) {
      if (!id.startsWith(`${source}:`)) continue;
      lib.close();
      this.open.delete(id);
      this.failed.delete(id);
    }
  }

  /** A library the credential reaches, opened once; null if there is no credential, or it does not reach it. */
  async library(source: ReferenceSource, library: string): Promise<ReferenceLibrary | null> {
    const id = `${source.id}:${library}`;
    const have = this.open.get(id);
    if (have) return have;
    const k = await this.credential(source.id);
    if (!k || !k.account.libraries.some((l) => l.id === library && l.read)) return null;
    const cacheDir = await this.store.cacheDir(source.id);
    // Asked for twice at once: the one opened while this waited is the one, not a second connection beside it.
    const meanwhile = this.open.get(id);
    if (meanwhile) return meanwhile;
    const lib = source.open(k.credential, library, { cacheDir, log: this.log });
    this.open.set(id, lib);
    return lib;
  }

  /** Every library switched on of the sources given, opened, in the order the sources and their accounts list them. */
  async onOpened(sources: Iterable<ReferenceSource>): Promise<{ source: ReferenceSource; info: ReferenceLibraryInfo; lib: ReferenceLibrary }[]> {
    const out: { source: ReferenceSource; info: ReferenceLibraryInfo; lib: ReferenceLibrary }[] = [];
    for (const source of sources) {
      for (const info of await this.onLibraries(source.id)) {
        const lib = await this.library(source, info.id);
        if (lib) out.push({ source, info, lib });
      }
    }
    return out;
  }

  /**
   * Bring a library's copy up to date: awaited if it never was (or `now`), else in the background once it is stale;
   * with `background`, never awaited (a copy never made is begun, and shown as it comes).
   */
  async refresh(source: ReferenceSource, lib: ReferenceLibrary, library: string, o: { now?: boolean; background?: boolean } = {}): Promise<void> {
    const id = `${source.id}:${library}`;
    const updated = lib.updated();
    const run = () => lib.update().then(() => {
      this.failed.delete(id);
    }, (e: Error) => {
      this.failed.set(id, e.message);
      this.log(`${source.label}: could not bring ${library} up to date: ${e.message}`);
    });
    if (o.now) return run();
    if (!updated) return o.background ? void run() : run();
    if (Date.now() - Date.parse(updated) > STALE_MS) void run();
  }

  /** Why the last update of a library did not go through, if it did not. */
  problem(source: string, library: string): string | null {
    return this.failed.get(`${source}:${library}`) ?? null;
  }
}

const people = new Map<string, PersonReferences>();
/** This computer's person's reference libraries, shared by every workspace a process serves (beside their key). */
export function personReferences(log?: (m: string) => void): PersonReferences {
  const dir = join(dirname(personFile()), 'references');
  let p = people.get(dir);
  if (!p) people.set(dir, (p = new PersonReferences(dir, log)));
  return p;
}

// ---------------------------------------------------------------------------
// The workspace's bibliography, as the core reads and writes it (moving it into .kuraa: bibliography.ts). Citing into
// it is the Library's (0196, step 10: @kuraa/library's cite.ts).

/** The entries of a CSL JSON bibliography's text (none for no file); throws, in words, for one that is not. */
export function readEntries(text: string | null, file: string): CslItem[] {
  if (text === null || !text.trim()) return [];
  // What the workspace's bibliography's path held before it was one: none yet, replaced as it is written.
  if (file === WORKSPACE_BIBLIOGRAPHY && isFormerLibraryChoice(text)) return [];
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error(`${file} is not valid JSON, so nothing can be added to it.`);
  }
  if (!Array.isArray(v) || v.some((e) => !e || typeof e !== 'object' || Array.isArray(e))) throw new Error(`${file} is not a CSL JSON bibliography (a list of entries).`);
  return v as CslItem[];
}

/** Entries written sorted by key, one field to a line, so two people citing different works merge. */
export const entriesText = (entries: CslItem[]) => `${JSON.stringify([...entries].sort((a, b) => String(a.id).localeCompare(String(b.id))), null, 2)}\n`;
