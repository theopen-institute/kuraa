// A folder that is a copy of another device's workspace (docs/decisions/0696-a-copied-folder-is-not-that-device.md):
// its repository holds that device's key (`.git/kuraa/device/device.json`) and the workspace's id and secret, so opened as it
// is, this computer would sync as that device. Told apart as Open a folder… adds it (hub.ts, openFolder), and made
// this computer's own before its host starts: a device of this person's anew where they are in the workspace, else a
// workspace of their own that syncs with no one.
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { keptDeviceKey } from './storedKeys.js';
import { Identity } from './peers/index.js';
import { absent } from './base/files.js';
import type { StateFolder, StateName } from './base/stateFolder.js';
import { repositoryAt } from './repositoryAt.js';
import { stateDirOf } from './stateDir.js';
import { changeWorkspaceFile } from './base/workspaceFile.js';
import { readWorkspaceName } from './workspace.js';

/** What a copied folder is, and so what opening it as this computer's would do. */
export type CopiedFolder =
  /** A workspace this hub already holds in another folder: the copy would be the same workspace twice here. */
  | { kind: 'listed'; name: string; listedAs: string; listedId: string }
  /** Another computer's copy of a workspace this person is in: opened as a device of theirs anew. */
  | { kind: 'yours'; name: string; device: string | null }
  /** A copy of a workspace this person is not in (someone else's): opened as a workspace of their own. */
  | { kind: 'theirs'; name: string; whose: string | null };

/**
 * How a copied folder is opened: as a device of this person's anew, as a workspace of their own, or (0738: someone else's,
 * the owner's who lost their identity) as this device's copy of it, founded again at once with this person its owner.
 */
export type CopiedAs = 'device' | 'own' | 'claim';

/** Who this computer is: its person's identity ID (null where it has none), and the key it signs with. */
export interface ThisComputer {
  person: string | null;
  signing: string;
}

/**
 * Whether the repository at `dir` is a copy of another device's workspace, and which kind: null where it is not one
 * (it syncs with no one, its device has said nothing yet, or what it says it signs with is this computer's key). A
 * device key whose secret half is in a key store this computer's has not (0696 step 2) is another computer's, whatever
 * it has said: a copy. Thrown (KeyStoreUnavailable) where the store fails to answer now: asked again, never guessed.
 * `listed`: the entry on this hub's list holding the same workspace, by its id, in another folder; null where none.
 */
export async function copiedFolder(dir: string, me: ThisComputer, listed: (workspace: string) => Promise<{ id: string; name: string } | null>): Promise<CopiedFolder | null> {
  const git = repositoryAt(dir);
  const stateDir = await stateDirOf(git);
  const id = new Identity(git, stateDir);
  const ws = await id.workspace();
  if (!ws) return null;
  const name = (await readWorkspaceName(dir)) ?? (dir.split(/[\\/]/).pop() || dir);
  const held = await listed(ws.id);
  if (held) return { kind: 'listed', name, listedAs: held.name, listedId: held.id };
  const kept = await keptDeviceKey(stateDir);
  if (!kept) return null;
  const device = kept.publicKey;
  const records = await id.records();
  const signs = await id.signingKeyOf(device);
  // Never said which key it signs with: no other device knows it as anyone's, so nothing is taken over. Unless its key
  // is in another computer's store: then it cannot be opened as that device here at all.
  if (kept.here && (!signs || signs === me.signing)) return null;
  const policy = await id.policy(records);
  const mine = !!me.person && policy.role(me.person) !== null;
  if (mine) return { kind: 'yours', name, device: await id.deviceName().catch(() => null) };
  return { kind: 'theirs', name, whose: (await id.personOf(device))?.name ?? null };
}

/**
 * How a history whose folder was gone opens again here (1068), its folder laid out: null, as it is; `device`, a device of
 * yours anew, its key another computer's; `own`, a workspace of your own that syncs with no one, where it is on the list
 * already in another folder, or where you, or this device, are in it no longer. One this device's own person revoked the
 * key of alone comes back by itself (0433), so opens as it is. Not asked about, as Open a folder… asks (copiedFolder): the
 * history is this computer's own.
 */
export async function putBackAs(dir: string, me: ThisComputer, listed: (workspace: string) => Promise<{ id: string; name: string } | null>): Promise<'device' | 'own' | null> {
  const copied = await copiedFolder(dir, me, listed);
  if (copied) return copied.kind === 'yours' ? 'device' : 'own';
  const git = repositoryAt(dir);
  const stateDir = await stateDirOf(git);
  const id = new Identity(git, stateDir);
  if (!(await id.workspace())) return null;
  const policy = await id.policy();
  if (!policy.founded) return null;
  if (!me.person || policy.role(me.person) === null) return 'own';
  const key = (await keptDeviceKey(stateDir))?.publicKey;
  return key && (await id.removed()).includes(key) && !(await id.mayComeBackHere(me.person)) ? 'own' : null;
}

/**
 * What a copy keeps of the folder `device` (1066: base/stateFolder.ts), whose rest is only the device's whose copy this
 * was: its key, its name, the links it made and answers for, the link it joined by, a join of its own not made
 * yet, what it is to make again or was let in with, the runs it waits on. Taken away, the next host here makes its own,
 * as a copy from a backup does (0445). Kept: the keys its sealed history opens with, which may be nowhere else. So a
 * file added there is let go of unless it is named here.
 */
const KEPT_OF_DEVICE: readonly StateName[] = ['space-keys.json'];

/**
 * Make a copied folder this computer's, before a host opens it. `device`: a device of this person's anew in the same
 * workspace (the copy's key and what was only that device's let go of; its workspace, records and history kept, as a
 * copy from a backup is made, 0445). `own`: a workspace of their own that syncs with no one (its workspace's id,
 * secret, records and devices let go of too); its files and history stay.
 */
export async function makeCopyOurs(dir: string, as: Exclude<CopiedAs, 'claim'>): Promise<void> {
  // The device key's file only, never an item it names in this computer's key store (0696 step 2): that is the folder's
  // it was copied from, where this is a duplicate made here.
  const git = repositoryAt(dir);
  const stateDir = await stateDirOf(git);
  const device = join(stateDir, 'device' satisfies StateFolder);
  // What workspace it is stays where it is a device anew in it, never away for a moment: stopped then, it would be none.
  const kept: readonly string[] = as === 'device' ? [...KEPT_OF_DEVICE, 'workspace.json' satisfies StateName] : KEPT_OF_DEVICE;
  for (const f of await readdir(device).catch((e) => absent(e, [] as string[]))) if (!kept.includes(f)) await rm(join(device, f), { recursive: true, force: true });
  if (as === 'device') await changeWorkspaceFile(stateDir, (v) => (v.deviceName = undefined));
  if (as === 'own') {
    // Its records of who is in it, and all this device read from them. (What says whose the history's signatures are is
    // with the history, so they still read as whose they were.)
    await rm(join(stateDir, 'shared' satisfies StateFolder), { recursive: true, force: true });
    // The other devices, as remotes (`kuraa://<device key>`): none of them this workspace's now.
    for (const r of await git.remotes()) {
      if ((await git.setting(`remote.${r}.url`))?.startsWith('kuraa://')) await git.removeRemote(r).catch(() => undefined);
    }
  }
}
