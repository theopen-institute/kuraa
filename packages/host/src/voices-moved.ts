// What the core kept for voices before 0427 made them read aloud's and its providers', moved once to where the features
// keep it now, as a host that manages its person starts their parts (person-parts.ts), before any starts:
//
// - each cloud voice's key (`voices/<service>`, in its file or the system's key store) becomes Cloud voices' own
//   credential, `features.voice-cloud/<service>`; where your other computers had it (sealed in your settings' store,
//   0206), it is sealed again under its new name and the old one taken out, so that no computer forgets it on the way;
// - what you said yes to, for each workspace, of the voices that send its text away (`voices/consent/`, by the
//   workspace's first commit) is read aloud's (`features/read-aloud/consent/`, its person part's `kept`), by the same
//   names.
//
// Nothing is moved over what is already there; what could not be moved is said in the log and left where it was.
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Host } from './host.js';
import { PersonCredentials, type KeptCredential } from './credentials.js';
import { featureFolder, plainAt } from './credentialed.js';
import { readSealKey, seal } from './sealing.js';

const CLOUD = 'voice-cloud';

/** A credential under its new name in your settings' store, where it was shared under its old one. */
async function sealAgain(host: Host, from: string, to: string, k: KeptCredential): Promise<void> {
  const store = host.options.youCredentials?.() ?? null;
  const now = await store?.sealed().catch(() => null);
  if (!store || !now || !(from in now.sealed)) return;
  const key = await readSealKey();
  if (!key) return host.log(`your key ${from} is shared under its old name, and this computer has no key to share it under its new one: share it again in Settings`);
  await store.changeSealed({
    sealed: { [from]: null, [to]: seal(key, { credential: k.credential, account: { name: k.account.name } }, to) },
    ...(from in now.travel ? { travel: { [to]: now.travel[from]! } } : {}),
  });
}

/** Moved once, for a host that manages its person (`folder`: beside their key). */
export async function moveVoicesOnce(host: Host, folder: string): Promise<void> {
  const old = join(folder, 'voices');
  if (!existsSync(old)) return;
  const log = (m: string) => host.log(m);
  try {
    const creds = new PersonCredentials<KeptCredential>(old, (v) => !!v.account && typeof v.account.name === 'string');
    const keeper = plainAt(featureFolder(CLOUD));
    const moved: string[] = [];
    for (const id of await creds.ids()) {
      // One that could not be read now (a phone's store, locked until it is first unlocked) is tried again as the host
      // next starts: its old file stays until then.
      const k = await creds.read(id);
      if (!k) continue;
      if (!(await keeper.read(id))) {
        const to = `${featureFolder(CLOUD)}/${id}`;
        await sealAgain(host, `voices/${id}`, to, k).catch((e: Error) => log(`could not share your ${id} key under its new name: ${e.message}`));
        await keeper.keep(id, { credential: k.credential, account: { name: k.account.name } }, k.fromStore ? { fromStore: true } : {});
      }
      await creds.remove(id);
      moved.push(id);
    }
    const [from, to] = [join(old, 'consent'), join(folder, 'features', 'read-aloud', 'consent')];
    if (existsSync(from) && !existsSync(to)) {
      try {
        await mkdir(dirname(to), { recursive: true });
        await rename(from, to);
      } catch (e) {
        log(`could not move what you said yes to for reading aloud: ${(e as Error).message}`);
      }
    }
    await rm(join(old, 'cache'), { recursive: true, force: true });
    await rmdir(old).catch(() => undefined);
    if (moved.length) log(`moved your keys to cloud voices (${moved.join(', ')}) to the Cloud voices feature, and what you said yes to for reading aloud to read aloud's (0427)`);
  } catch (e) {
    log(`could not move what was kept for your voices (0427): ${(e as Error).message}`);
  }
}
