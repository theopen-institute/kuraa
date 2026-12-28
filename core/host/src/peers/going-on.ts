// A copy going on in a claim of ownership (0753) is let in by it first, beside what it is in now, and only then lets go
// of that (1065). Joined where it stood, it had left the workspace before it knew whether anyone would let it in: no
// one there, it was in neither, under an ID made anew. What it is let in with (the claim's records, its genesis and
// secret) is taken into an empty repository in the copy's own state, `device/going-on/`, as this same device; `let-in` in it
// says it is whole. From then on the copy goes on, however often it is stopped: finishGoingOn, as syncing starts.
// A fork made here is begun the same way (1069): beside the copy, and then gone on in.
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from '../base/crypto.js';
import { isThereFollowing, readIfThere, writeAtomic } from '../base/files.js';
import { inState, makeStateFolders, stateDirIn } from '../base/stateFolder.js';
import type { SigningKey } from '../signer.js';
import type { Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { deviceKeyFile } from '../storedKeys.js';
import type { Founding } from './founding.js';
import type { ForkKnown } from './forksKnown.js';
import { Identity } from './identity.js';
import { joinWorkspace, type JoinOptions } from './join.js';
import { originHere } from './origin.js';
import { tipsApart } from './tips.js';

/** The copy that goes on: its repository and its state there, and whose device it is. */
export interface GoingOnAt {
  git: Repository;
  stateDir: string;
  personFile: string;
}

const asideDir = (stateDir: string): string => inState(stateDir, 'going-on');
const letInMark = (stateDir: string): string => join(asideDir(stateDir), 'let-in');

const asideIdentity = (at: GoingOnAt): Identity => {
  const dir = asideDir(at.stateDir);
  return new Identity(repositoryAt(dir), stateDirIn(join(dir, '.git')), at.personFile);
};

/** What the copy was let in with: the workspace as the claim has it. */
async function letInWith(at: GoingOnAt) {
  const id = asideIdentity(at);
  const [ws, genesis, records] = [await id.workspace(), await id.pin(), await id.records()];
  if (!ws || !genesis || !(await id.policy()).founded) throw new Error('Could not join. What let this copy in was not whole. Try the link again.');
  return { id, ws, genesis, records };
}

/** An empty repository beside the copy, as this same device, called what it is. */
async function begunAside(at: GoingOnAt): Promise<{ dir: string; mine: Identity }> {
  const dir = asideDir(at.stateDir);
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  const state = stateDirIn(join(dir, '.git'));
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await repositoryAt(dir).init();
  await makeStateFolders(state);
  const mine = new Identity(at.git, at.stateDir, at.personFile);
  await mine.deviceKey();
  await copyFile(deviceKeyFile(at.stateDir), deviceKeyFile(state));
  return { dir, mine };
}

/** Something begun beside the copy, whole or not at all: marked so once it is. */
async function aside(at: GoingOnAt, begin: (dir: string, mine: Identity) => Promise<void>): Promise<void> {
  try {
    const { dir, mine } = await begunAside(at);
    await begin(dir, mine);
    await letInWith(at);
    await writeAtomic(letInMark(at.stateDir), '');
  } catch (e) {
    await letGoOfAside(at);
    throw e;
  }
}

/** What was begun beside the copy let go of: it stays where it is. */
export async function letGoOfAside(at: GoingOnAt): Promise<void> {
  await rm(asideDir(at.stateDir), { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
}

/** Let in by a link beside the copy, which is as it was, whatever comes of it. */
export async function letInAside(at: GoingOnAt, o: Omit<JoinOptions, 'dir' | 'inPlace' | 'keep' | 'deviceKey' | 'deviceKeyFrom'>): Promise<void> {
  await aside(at, async (dir, mine) => void (await joinWorkspace({ ...o, name: await mine.deviceName(), dir, inPlace: true })));
}

/**
 * The fork `f` of the copy's workspace begun beside it (0753, 1069): a workspace of its own, `by.person` its owner,
 * its secret new. Who people are is said again in it, as the copy's workspace has it (each record names its workspace,
 * and is passed on in no other): this person first, whose word its genesis is; then the others, by name to whoever
 * joins, with each key of theirs revoked, revoked there too.
 */
export async function beginForkAside(at: GoingOnAt, f: Founding, by: { person: string; key: SigningKey; oneKey: boolean }): Promise<void> {
  await aside(at, (_, mine) => beginForkIn(asideIdentity(at), mine, at.git, f, by));
}

/** The fork `f` of the workspace `mine` is of begun in `id`, which is in none yet: a repository beside the copy, or another copy of it (HubFolders.fork). */
export async function beginForkIn(id: Identity, mine: Identity, git: Repository, f: Founding, by: { person: string; key: SigningKey; oneKey: boolean }): Promise<void> {
  const from = await mine.workspace();
  if (!from) throw new Error('This repository is not a workspace shared between devices');
  id.oneKey = by.oneKey;
  await id.setDeviceName(await mine.deviceName());
  await id.adopt({ id: f.workspace, secret: randomBytes(32).toString('hex'), forkedFrom: originHere(from) });
  await id.signsWith(by.key);
  const others = (await mine.people()).map((p) => p.key).filter((p) => p !== by.person);
  for (const person of [by.person, ...others]) await id.carry(person, await mine.saidOf(person), () => tipsApart(git));
  await id.beginFork(by.person, by.key, f);
}

/** The forks what let the copy in knows of (forksKnown.ts): what the workspace it leaves may not have heard of. */
export async function forksOfAside(at: GoingOnAt): Promise<ForkKnown[]> {
  return asideIdentity(at).forksKnown();
}

/** Whether what let the copy in is a claim: another workspace, a fork (1069), not the one it is in, its record begun again since (1020). */
export async function asideIsClaim(at: GoingOnAt): Promise<boolean> {
  const { ws, genesis, records } = await letInWith(at);
  const mine = new Identity(at.git, at.stateDir, at.personFile);
  // TRANSITION(1069, until 0.41): a claim made before forks had an ID of their own is told by the geneses held here and there.
  return (await mine.workspace())?.id !== ws.id || !(await mine.sameLog({ genesis, records }));
}

/**
 * The copy gone on in what it was let in by, or began (1069), beside it, if it was: a fork, a workspace of its own,
 * moved to whole (Identity.moveTo). Of the same workspace (asideIsClaim), its new beginning followed as any device
 * follows one, so that changes made here are made again (1059); left behind by it only where it cannot follow. Each
 * step may run twice; what was begun beside goes last. One not whole (stopped while it began) is let go of. `moved`:
 * told as the copy is in another workspace, by the IDs of the two and this device's key, before that.
 */
export async function finishGoingOn(at: GoingOnAt, log: (m: string) => void, moved?: (from: string, to: string, device: string) => Promise<void>): Promise<void> {
  const dir = asideDir(at.stateDir);
  if (!isThereFollowing(dir)) return;
  if (isThereFollowing(letInMark(at.stateDir))) {
    const { id: aside, ws, genesis, records } = await letInWith(at);
    const id = new Identity(at.git, at.stateDir, at.personFile);
    // Which workspace it leaves, kept until it is done: once moved, its settings no longer say.
    const left = join(dir, 'left');
    const here = (await readIfThere(left)) ?? (await id.workspace())?.id;
    if (here && here !== ws.id) {
      await writeAtomic(left, here);
      await id.moveTo(ws, genesis, records);
    } else {
      const was = await id.pin();
      if (was && was !== genesis && (await id.workspace()) && (await id.sameLog({ genesis, records }))) await id.takeRecords(records);
      if ((await id.pin()) !== genesis) await id.leaveFor(genesis);
      await id.adopt(ws);
      await id.takeRecords(records);
    }
    if (!(await id.policy()).founded) throw new Error('This copy could not take what it was let in with. It is kept, and tried again as syncing starts.');
    for (const r of await aside.remotes()) await id.addRemote(r.key, r.name);
    await id.setJoinWaiting(await aside.joinWaiting());
    const link = await aside.joinedLink();
    if (link || (here && here !== ws.id)) await id.setJoinedLink(link ?? '');
    if (here && here !== ws.id) await moved?.(here, ws.id, (await id.deviceKey()).publicKey.toString('hex'));
    log(`gone on in ${here && here !== ws.id ? `the fork ${ws.id.slice(0, 8)}… of ${here.slice(0, 8)}…` : 'what let this copy in'}, under ${genesis.slice(0, 8)}`);
  }
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
}
