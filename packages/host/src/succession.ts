// A new identity made in the place of a lost one (docs/decisions/0752-a-new-identity-made-in-place-of-a-lost-one.md), on a
// computer that still has the lost one's folder (signing out keeps it, 0402): a device of theirs that held their
// settings key, their credentials and their workspaces, but not their identity's key, nor its recovery key.
//
// - As they choose *Make a new identity in its place…*, the device signs out of the lost one, keeping its folder, and
//   leaves a note in the new folder (`succeeds.json`): whose place it takes, by their folder, ID and name, and the
//   workspaces that identity had on this computer, each where it is.
// - Once the new identity is made and its settings' store opens, what is the person's own and no identity's is carried
//   over from the lost one's folder, once: their settings where the new one has none yet, their themes, and their
//   credentials (a library's key, a voice's, a backup's token: kept here as the lost one kept them, and shared from
//   here with the new identity's other computers as any credential is, sealed with its settings key).
// - Not carried: what only the lost identity could use. Its workspaces are let in by their admins, or founded again
//   (0738): the note lists them, each with the lost identity's place in it, for Settings › You to say which. Its servers
//   know it by its key: paired again. Its devices: added again.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { credentialsIn, keyStorePrefix, PersonCredentials, type KeptCredential } from './credentials.js';
import { writeAtomic } from './base/files.js';
import { Identity } from './peers/identity.js';
import { personHere } from './peers/person.js';
import { repositoryAt } from './repositoryAt.js';
import { readThemeFont, readThemes, saveTheme } from './your-themes.js';
import type { HostPorts } from './host-ports.js';

/** Where themes are kept (0792 R1: its port). */
type CarriedHost = Pick<HostPorts, 'dir' | 'replaceFolder'>;

/** The note in a new identity's folder naming the lost one whose place it takes. */
export const SUCCEEDS_FILE = 'succeeds.json';

/** A workspace the lost identity had on this computer, where its folder is. */
export interface EarlierWorkspace {
  id: string;
  name: string;
  dir: string;
}

/** Whose place a new identity takes (succeeds.json), and what was carried over from them, once it was. */
export interface Succeeds {
  /** The lost identity's folder on this device, its ID and name. */
  folder: string;
  person: string;
  name: string;
  workspaces: EarlierWorkspace[];
  carried?: Carried;
}

/** What was carried over: how many settings, themes and credentials, and when. */
export interface Carried {
  at: number;
  settings: number;
  themes: number;
  credentials: number;
}

/** The note in this folder, or null where there is none (or it is not one). */
export async function readSucceeds(personDir: string): Promise<Succeeds | null> {
  // eslint-disable-next-line kuraa/read-not-absent -- carried over later
  const v = await readFile(join(personDir, SUCCEEDS_FILE), 'utf8').then((t) => JSON.parse(t) as unknown, () => null);
  if (!v || typeof v !== 'object') return null;
  const s = v as Partial<Succeeds>;
  if (typeof s.folder !== 'string' || typeof s.person !== 'string' || typeof s.name !== 'string' || !Array.isArray(s.workspaces)) return null;
  const workspaces = s.workspaces.filter((w): w is EarlierWorkspace => !!w && typeof w.id === 'string' && typeof w.name === 'string' && typeof w.dir === 'string');
  return { folder: s.folder, person: s.person, name: s.name, workspaces, ...(s.carried ? { carried: s.carried } : {}) };
}

export async function writeSucceeds(personDir: string, s: Succeeds): Promise<void> {
  await writeAtomic(join(personDir, SUCCEEDS_FILE), `${JSON.stringify(s, null, 2)}\n`);
}

/**
 * Where the lost identity was in one of its workspaces, as the copy here says: its owner, in it otherwise, or out; or
 * the new identity is in it now (`yours`: founded again by it, or let back in).
 */
export type EarlierPlace = 'owner' | 'in' | 'out' | 'yours';

/**
 * A workspace of the lost identity's, with its place there; `place` null where the folder is gone or says nothing.
 * `admins`, in it otherwise (0753): who to ask to invite you back in your place, by name.
 */
export interface EarlierWorkspacePlace extends EarlierWorkspace {
  place: EarlierPlace | null;
  admins?: string[];
}

/** The lost identity's place in each of its workspaces, as each copy here says (Settings › You lists them, 0752); `me` the new one. */
export async function earlierPlaces(s: Succeeds, me: string | null): Promise<EarlierWorkspacePlace[]> {
  const out: EarlierWorkspacePlace[] = [];
  for (const w of s.workspaces) {
    let place: EarlierPlace | null = null;
    let admins: string[] | undefined;
    try {
      const git = repositoryAt(w.dir);
      const id = new Identity(git, join(await git.gitDir(), 'kuraa'));
      const policy = (await id.workspace()) ? await id.policy() : null;
      if (policy?.founded) place = me && policy.role(me) ? 'yours' : policy.isOwner(s.person) ? 'owner' : policy.role(s.person) ? 'in' : 'out';
      if (policy && place === 'in') {
        const names = new Map((await id.people()).map((p) => [p.key, p.name]));
        admins = policy.people().filter((p) => p.id !== s.person && policy.isAdmin(p.id)).map((p) => names.get(p.id) || `${p.id.slice(0, 8)}…`);
      }
    } catch {
      place = null;
    }
    out.push({ ...w, place, ...(admins?.length ? { admins } : {}) });
  }
  return out;
}

/** What Settings › You is told of the lost identity this one succeeds (0752). */
export interface SucceedsInfo {
  name: string;
  carried: Carried | null;
  workspaces: EarlierWorkspacePlace[];
}

/** What carrying over needs of the new identity's hub: its settings' store, to fill and to keep themes in. */
export interface CarryInto {
  /** The new identity's folder, beside its identity's file: its credentials go there. */
  dir: string;
  /** Its settings filled from the lost one's where it has none yet; how many were. */
  fill(from: string): Promise<number>;
  /** Its settings' store's host, where themes are kept; null where it is not open here. */
  host: CarriedHost | null;
  log(m: string): void;
}

/**
 * What is the person's own carried over from the lost identity's folder (`from`, beside its identity's file) into the
 * new one's, once: their settings, themes and credentials. What was, by count; the note says so after.
 */
export async function carryOver(from: string, folder: string, into: CarryInto, name: string): Promise<Carried> {
  const youFrom = join(from, 'you');
  // Its credentials named in the key store by its folder (0402), as its own hub named them.
  personHere(join(from, 'person.json'), keyStorePrefix(folder));
  const settings = await into.fill(youFrom).catch((e: Error) => (into.log(`your settings from ${name}: ${e.message}`), 0));
  let themes = 0;
  if (into.host) {
    const have = new Set((await readThemes(into.host.dir)).map((t) => t.id));
    for (const t of await readThemes(youFrom)) {
      if (have.has(t.id)) continue;
      try {
        const fonts: Uint8Array[] = [];
        for (const f of t.theme.fontFiles ?? []) {
          const bytes = await readThemeFont(youFrom, t.id, f.file);
          if (!bytes) throw new Error(`its font ${f.file} is not there`);
          fonts.push(bytes);
        }
        await saveTheme(into.host, t.id, t.theme, fonts, `Your theme ${t.id}, from ${name}`, t.draft ?? null, t.base ?? null);
        themes++;
      } catch (e) {
        into.log(`your theme ${t.id} from ${name}: ${(e as Error).message}`);
      }
    }
  }
  let credentials = 0;
  for (const c of await credentialsIn(from)) {
    const slash = c.name.indexOf('/');
    const kind = c.name.slice(0, slash);
    const id = c.name.slice(slash + 1);
    try {
      const was = await new PersonCredentials<KeptCredential>(join(from, kind), () => true).readSure(id);
      if (!was) continue;
      const here = new PersonCredentials<KeptCredential>(join(into.dir, kind), () => true);
      if (await here.read(id)) continue;
      // Given here, as by its person: shared with their other computers from here (0206), not one taken from them.
      const { fromStore: _, ...given } = was;
      await here.keep(id, given);
      credentials++;
    } catch (e) {
      into.log(`a credential from ${name} (${c.name}): ${(e as Error).message}`);
    }
  }
  return { at: Date.now(), settings, themes, credentials };
}
