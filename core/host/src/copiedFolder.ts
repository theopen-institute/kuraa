// A folder that is a copy of another device's workspace (docs/decisions/0696-a-copied-folder-is-not-that-device.md):
// its repository holds that device's key (`.git/kuraa/device.json`) and the workspace's id and secret, so opened as it
// is, this computer would sync as that device. Told apart as Open a folder… adds it (hub.ts, openFolder), and made
// this computer's own before its host starts: a device of this person's anew where they are in the workspace, else a
// workspace of their own that syncs with no one.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { keptDeviceKey } from './storedKeys.js';
import { Identity } from './peers/index.js';
import { repositoryAt } from './repositoryAt.js';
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
  const stateDir = join(await git.gitDir(), 'kuraa');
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
 * What only the device whose copy this was keeps, in its repository's state: its key; its own log in the policy's base
 * (0504: a writer named by that key's `signs`, which two copies writing to would fork); the invite links it made and
 * answers for; the link it joined by, and a join of its own not made yet; what it is to make again, or was let in with; the
 * devices an older version held back (held-back.json, read no longer); and the runs it waits on. Taken away, the next host
 * here makes its own, as a copy from a backup does (0445).
 */
const DEVICE_FILES = ['device.json', 'links.json', 'joined-link', 'held-back.json', 'waiting-runs.json', 'join-waiting.json', 'made-again.json', 'going-on'];

/**
 * The workspace's own, besides, which a workspace of one's own lets go of: its records of who is in it, their order,
 * and what was heard of its devices. The allowed signers stay, so the history's signatures still read as whose they were.
 */
const WORKSPACE_FILES = ['records.json', 'hints.json', 'names-seen.json'];

/** The settings (`kuraa.*`) only the device whose copy this was had: what it is called. */
const DEVICE_SETTINGS = ['kuraa.devicename'];

/** Those of the workspace it synced as: its id, secret, where it came from, and who is out of it. */
const WORKSPACE_SETTINGS = ['kuraa.workspace', 'kuraa.secret', 'kuraa.forkedfrom', 'kuraa.originsecret', 'kuraa.genesis', 'kuraa.handover', 'kuraa.removed', 'kuraa.revokedlinks'];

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
  const stateDir = join(await git.gitDir(), 'kuraa');
  const files = as === 'own' ? [...DEVICE_FILES, ...WORKSPACE_FILES] : DEVICE_FILES;
  for (const f of files) await rm(join(stateDir, f), { recursive: true, force: true });
  const settings = as === 'own' ? [...DEVICE_SETTINGS, ...WORKSPACE_SETTINGS] : DEVICE_SETTINGS;
  for (const s of settings) await git.unsetSetting(s, { all: true }).catch(() => undefined);
  if (as === 'own') {
    // The other devices, as remotes (`kuraa://<device key>`): none of them this workspace's now.
    for (const r of await git.remotes()) {
      if ((await git.setting(`remote.${r}.url`))?.startsWith('kuraa://')) await git.removeRemote(r).catch(() => undefined);
    }
  }
}
