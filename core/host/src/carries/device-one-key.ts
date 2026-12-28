// The folders of before brought under the device's one key
// (docs/decisions/1040-joining-leaving-and-coming-back-on-one-set-of-rules.md, step 3b).
//
// Before 1040 each workspace's folder made a device key of its own, so two devices had a connection for each workspace
// they shared, and a device was as many devices as it had workspaces. Since, a workspace new here takes the device's one
// key (storedKeys.ts, takeDeviceKey), and a folder that had a key kept it. This carries those: the folder's key is set
// aside (`device-before.json`, beside where it was, its secret left where it is kept), and the folder takes the
// device's one key, as a folder with none does. The workspace then meets a device anew of the same person: its node
// says which key it signs with under the new key as it starts, the same as before, so every device lets it in as the
// member it was (who is in a workspace is told by the key a device signs with, never by its device key), and lists the
// two as one device (peers/deviceCopies.ts); here the key of before is left out of the list (peers.ts).
//
// The invite links this device made stay good: they are signed by the key of before, a device in the workspace still,
// and whoever joins by one is let in by any device there that knows the link, this one among them. What it costs: what
// the device kept of its own on its components' shelves stays under the key of before, as another device's.
//
// Not carried: a workspace the device's one key was removed from (noted by the hub: it is there under a key of the
// workspace's own, 0730); one this device is out of; a folder whose key's secret is not on this computer (a copy of
// another computer's: copiedFolder.ts); a folder not yet a workspace; and a server's, which keeps a key for each.
import { copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Identity } from '../peers/index.js';
import { repositoryAt } from '../repositoryAt.js';
import { stateDirOf } from '../stateDir.js';
import { deviceKeyBeforeFile, deviceKeyFile, keptDeviceKey, publicKeyAt, takeDeviceKey } from '../storedKeys.js';
import { carry, type DeviceContext } from './carry.js';

const fileOf = (ctx: DeviceContext) => ctx.personFile ?? join(ctx.person, 'person.json');

/** The folders to carry, each with its repository's state. */
async function toCarry(ctx: DeviceContext): Promise<{ dir: string; stateDir: string }[]> {
  const one = ctx.oneKey;
  if (ctx.server || !one) return [];
  // The device's one key, if it has one yet: none, and every folder with a key is to carry (the first makes it).
  const mine = await publicKeyAt(one.file);
  const found: { dir: string; stateDir: string }[] = [];
  // One folder for a workspace takes the key: a second folder of the same workspace here stays a device of its own.
  const taken = new Set<string>();
  for (const dir of one.folders) {
    try {
      const git = repositoryAt(dir);
      const stateDir = await stateDirOf(git, ctx.log);
      const kept = await keptDeviceKey(stateDir);
      if (!kept) continue;
      const id = new Identity(git, stateDir);
      const ws = await id.workspace();
      if (!ws || taken.has(ws.id)) continue;
      taken.add(ws.id);
      if (!kept.here || kept.publicKey === mine) continue;
      if (one.out.includes(ws.id) || (await id.removed()).includes(kept.publicKey)) continue;
      found.push({ dir, stateDir });
    } catch {
      // A folder that is gone, or no repository, or whose key store does not answer now: not this carry's to say; left.
    }
  }
  return found;
}

export default carry({
  id: 'device-one-key',
  record: '1040',
  version: '0.38.0',
  scope: 'device',
  what: 'bringing your workspaces on this device under the device’s one key, so two devices have one connection for all they share',
  needed: async (ctx) => (await toCarry(ctx)).length > 0,
  carry: async (ctx) => {
    for (const { dir, stateDir } of await toCarry(ctx)) {
      const file = deviceKeyFile(stateDir);
      // The key of before set aside first, whole: stopped after this, the folder still opens under it and is carried
      // the next time; stopped after the next step, it has no key and takes the device's as it opens (node.ts).
      await copyFile(file, deviceKeyBeforeFile(stateDir));
      await rm(file);
      await takeDeviceKey(stateDir, ctx.oneKey!.file, fileOf(ctx));
      ctx.log(`${dir}: under this device’s one key now`);
    }
  },
});
