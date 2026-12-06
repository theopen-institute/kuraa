// What the core kept for devices before 0427 §4 made them Devices' and its providers', moved once to where the features
// keep it now, as the person's parts start (person-parts.ts), before any starts; on a computer of theirs, beside their
// key, and in a seat (0385), in its own folder:
//
// - a tablet's pairing (`devices/remarkable`, in its file or the system's key store) becomes device-remarkable's own
//   credential, `features.device-remarkable/pairing`; where the person's other computers had it (sealed in their
//   settings' store, 0206), it is sealed again under its new name and the old one taken out, so that no computer forgets
//   it on the way;
// - whether it may be changed from Kuraa (0252: `writes`, kept with the pairing) is Devices' (`features/devices/writes.json`,
//   its person part's `kept('writes')`);
// - the notebooks linked (`devices/links/`, by workspace) and the PDF links (`devices/pdf-links.json`, and before 0298
//   `pdf-links.json`) are Devices' own files (`features/devices/`), by the same names;
// - what the tablet kept on this computer (`devices/cache/remarkable/`: its pause, its copy of the library's list, where
//   what was sent came from) is device-remarkable's cache (its part's `cacheDir`).
//
// Nothing is moved over what is already there; what could not be moved is said in the log and left where it was.
import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Host } from './host.js';
import { PersonCredentials, type KeptCredential } from './credentials.js';
import { featureFolder, plainAt, seatKeeper } from './credentialed.js';
import { featureCacheDir } from './computer-cache.js';
import { writePrivate } from './keys.js';
import { readSealKey, seal } from './sealing.js';

/** The provider each device the core kept is now, and the name of its credential there. */
const PROVIDERS: { [device: string]: { feature: string; credential: string } } = { remarkable: { feature: 'device-remarkable', credential: 'pairing' } };

/** As the core kept a pairing: with whether the device may be changed from Kuraa. */
type KeptPairing = KeptCredential & { writes?: boolean };

/** A credential under its new name in the person's settings' store, where it was shared under its old one. */
async function sealAgain(host: Host, from: string, to: string, k: KeptCredential): Promise<void> {
  const store = host.options.youCredentials?.() ?? null;
  const now = await store?.sealed().catch(() => null);
  if (!store || !now || !(from in now.sealed)) return;
  const key = await readSealKey();
  if (!key) return host.log(`your pairing ${from} is shared under its old name, and this computer has no key to share it under its new one: share it again in Settings`);
  await store.changeSealed({
    sealed: { [from]: null, [to]: seal(key, { credential: k.credential, account: { ...k.account } }, to) },
    ...(from in now.travel ? { travel: { [to]: now.travel[from]! } } : {}),
  });
}

/** A file or folder moved where nothing is yet; false where it was not (nothing there, or something there already). */
async function moveTo(from: string, to: string): Promise<boolean> {
  if (!existsSync(from) || existsSync(to)) return false;
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to);
  return true;
}

/**
 * Moved once, for the person whose things are kept in `folder` (personFolderOf: beside their key, or a seat's own).
 * Each step on its own: one that fails is said, and the rest go on.
 */
export async function moveDevicesOnce(host: Host, folder: string): Promise<void> {
  const old = join(folder, 'devices');
  const devicesKept = join(folder, 'features', 'devices');
  const log = (m: string) => host.log(m);
  const step = async (what: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      log(`could not move ${what} to Devices (0427): ${(e as Error).message}`);
    }
  };
  // The PDF links, kept at the top before 0298 moved them beside the pairings.
  await step('your PDF links', async () => {
    const to = join(devicesKept, 'pdf-links.json');
    if (!(await moveTo(join(old, 'pdf-links.json'), to))) await moveTo(join(folder, 'pdf-links.json'), to);
  });
  if (!existsSync(old)) return;
  const seat = !host.options.managePerson;
  await step('the notebooks you linked', () => moveTo(join(old, 'links'), join(devicesKept, 'links')));
  const moved: string[] = [];
  await step('your devices’ pairings', async () => {
    const creds = new PersonCredentials<KeptPairing>(old, (v) => !!v.account && typeof v.account.name === 'string');
    const writes: { [device: string]: boolean } = {};
    for (const id of await creds.ids()) {
      const to = PROVIDERS[id];
      if (!to) continue;
      // One that could not be read now (a phone's store, locked until it is first unlocked) is tried again as the host
      // next starts: its old file stays until then.
      const k = await creds.read(id);
      if (!k) continue;
      const folderOf = featureFolder(to.feature);
      const keeper = seat ? seatKeeper(join(folder, folderOf)) : plainAt(folderOf);
      if (!(await keeper.read(to.credential))) {
        if (!seat) await sealAgain(host, `devices/${id}`, `${folderOf}/${to.credential}`, k).catch((e: Error) => log(`could not share your ${id} pairing under its new name: ${e.message}`));
        await keeper.keep(to.credential, { credential: k.credential, account: { ...k.account } }, k.fromStore ? { fromStore: true } : {});
      }
      if (k.writes) writes[id] = true;
      // What the tablet kept on this computer, its provider's now; a copy, so dropped where it cannot be moved.
      const cache = seat ? join(folder, 'cache', 'features', to.feature) : featureCacheDir(to.feature);
      await moveTo(join(old, 'cache', id), cache).catch(() => false);
      await creds.remove(id);
      moved.push(id);
    }
    const writesFile = join(devicesKept, 'writes.json');
    if (Object.keys(writes).length && !existsSync(writesFile)) {
      await mkdir(devicesKept, { recursive: true });
      await writePrivate(writesFile, JSON.stringify({ devices: writes }));
    }
  });
  await step('what was kept for your devices', async () => {
    await rm(join(old, 'cache'), { recursive: true, force: true });
    if (!(await readdir(old)).length) await rmdir(old);
  });
  if (moved.length) log(`moved your pairings (${moved.join(', ')}) to their features, and what was kept with them to Devices (0427)`);
}
