// What the core kept for reference libraries before 0427 made them a feature's, moved once to where the features keep
// it now, as a host that manages its person starts their parts (person-parts.ts), before any starts:
//
// - the Zotero key (`references/zotero`, in its file or the system's key store) becomes Zotero's own credential,
//   `features.references-zotero/key`; where your other computers had it (sealed in your settings' store, 0206), it is
//   sealed again under its new name and the old one taken out, so that no computer forgets it on the way;
// - whose account it reached (its libraries) is kept by Zotero (`features/references-zotero/account.json`), so that its
//   libraries are known before Zotero is reached again (offline, say);
// - which libraries were switched off, and which may be written to, become References' choices
//   (`features/references/choices.json`, its `kept('choices')`; its panel puts them in your settings as they change);
// - the Library's links to notes and its drafts (`references/links/`, `references/drafts/`) are the Library's own
//   (`features/library/`);
// - the copies of the libraries (`references/cache/zotero/`) go to Zotero's cache folder.
//
// Nothing is moved over what is already there; what could not be moved is said in the log and left where it was.
import { hashing } from './crypto.js';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Host } from './host.js';
import { PersonCredentials } from './credentials.js';
import { featureFolder, plainAt } from './credentialed.js';
import { featureCacheDir } from './computer-cache.js';
import { writePrivate } from './keys.js';
import { readSealKey, seal } from './sealing.js';

/** What the core kept with the Zotero key. */
interface Kept {
  credential: string;
  account: { name: string; libraries?: { id: string }[] };
  off?: string[];
  edits?: string[];
  marks?: string[];
  fromStore?: boolean;
}

const OLD_NAME = 'references/zotero';
const ZOTERO = 'references-zotero';
const NEW_NAME = `${featureFolder(ZOTERO)}/key`;

/** The key's mark, as Zotero keeps its account by it (never the key). */
export const keyMark = (secret: string): string => hashing('sha256').update(secret.trim()).digest('hex').slice(0, 24);

/** A folder or file moved where nothing is yet; said in the log where it could not be. */
async function moveTo(from: string, to: string, what: string, log: (m: string) => void): Promise<void> {
  if (!existsSync(from) || existsSync(to)) return;
  try {
    await mkdir(dirname(to), { recursive: true });
    await rename(from, to);
  } catch (e) {
    log(`could not move ${what}: ${(e as Error).message}`);
  }
}

/** A JSON file written where none is yet, readable by this computer's person alone. */
async function writeNew(file: string, value: unknown): Promise<void> {
  if (existsSync(file)) return;
  await mkdir(dirname(file), { recursive: true });
  await writePrivate(file, `${JSON.stringify(value)}\n`);
}

/** The libraries' choices as References keeps them: each library differing from where it starts. */
function choicesOf(k: Kept): { [library: string]: { on?: boolean; edits?: boolean; marks?: boolean } } {
  const out: { [library: string]: { on?: boolean; edits?: boolean; marks?: boolean } } = {};
  const set = (ids: string[] | undefined, change: { on?: boolean; edits?: boolean; marks?: boolean }) => {
    for (const id of ids ?? []) out[id] = { ...out[id], ...change };
  };
  set(k.off, { on: false });
  set(k.edits, { edits: true });
  set(k.marks, { marks: true });
  return out;
}

/** The key, under its new name in your settings' store, where it was shared under its old one. */
async function sealAgain(host: Host, k: Kept, log: (m: string) => void): Promise<void> {
  const store = host.options.youCredentials?.() ?? null;
  const now = await store?.sealed().catch(() => null);
  if (!store || !now || !(OLD_NAME in now.sealed)) return;
  const key = await readSealKey();
  if (!key) return log('your Zotero key is shared under its old name, and this computer has no key to share it under its new one: share it again in Settings');
  await store.changeSealed({ sealed: { [OLD_NAME]: null, [NEW_NAME]: seal(key, { credential: k.credential, account: { name: k.account.name } }, NEW_NAME) } });
}

/** Moved once, for a host that manages its person (`folder`: beside their key). */
export async function moveReferencesOnce(host: Host, folder: string): Promise<void> {
  const old = join(folder, 'references');
  if (!existsSync(old)) return;
  const log = (m: string) => host.log(m);
  const features = join(folder, 'features');
  try {
    const creds = new PersonCredentials<Kept>(old, (v) => !!v.account && typeof v.account.name === 'string');
    const k = existsSync(join(old, 'zotero.json')) ? await creds.read('zotero') : null;
    if (k) {
      const keeper = plainAt(featureFolder(ZOTERO));
      if (!(await keeper.read('key'))) {
        await sealAgain(host, k, log).catch((e: Error) => log(`could not share your Zotero key under its new name: ${e.message}`));
        await keeper.keep('key', { credential: k.credential, account: { name: k.account.name } }, k.fromStore ? { fromStore: true } : {});
      }
      if (Array.isArray(k.account.libraries)) await writeNew(join(features, ZOTERO, 'account.json'), { key: keyMark(k.credential), account: k.account });
      const choices = choicesOf(k);
      if (Object.keys(choices).length) await writeNew(join(features, 'references', 'choices.json'), { libraries: { zotero: choices } });
    }
    await moveTo(join(old, 'links'), join(features, 'library', 'links'), 'the Library’s links to notes', log);
    await moveTo(join(old, 'drafts'), join(features, 'library', 'drafts'), 'the Library’s drafts of notes', log);
    await moveTo(join(old, 'cache', 'zotero'), featureCacheDir(ZOTERO), 'the copies of your Zotero libraries', log);
    // The key's old file (and its entry in the key store), only once it is kept under its new name: one that could not
    // be read now (a phone's store, locked until it is first unlocked) is tried again as the host next starts.
    if (k) await creds.remove('zotero');
    await rm(join(old, 'cache'), { recursive: true, force: true });
    await rmdir(old).catch(() => undefined);
    if (k) log('moved your Zotero key, and what was kept with it, to the References, Zotero and Library features (0427)');
  } catch (e) {
    log(`could not move what was kept for your reference libraries (0427): ${(e as Error).message}`);
  }
}
