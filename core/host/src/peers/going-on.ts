// A copy going on in a claim of ownership (0753) is let in by it first, beside what it is in now, and only then lets go
// of that (1065). Joined where it stood, it had left the workspace before it knew whether anyone would let it in: no
// one there, it was in neither, under an ID made anew. What it is let in with (the claim's records, its genesis and
// secret) is taken into an empty repository in the copy's own state, `device/going-on/`, as this same device; `let-in` in it
// says it is whole. From then on the copy goes on, however often it is stopped: finishGoingOn, as syncing starts.
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isThereFollowing, writeAtomic } from '../base/files.js';
import { inState, makeStateFolders, stateDirIn } from '../base/stateFolder.js';
import type { Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { deviceKeyFile } from '../storedKeys.js';
import { Identity } from './identity.js';
import { joinWorkspace, type JoinOptions } from './join.js';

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

/** Let in by a link beside the copy, which is as it was, whatever comes of it. */
export async function letInAside(at: GoingOnAt, o: Omit<JoinOptions, 'dir' | 'inPlace' | 'keep' | 'deviceKey' | 'deviceKeyFrom'>): Promise<void> {
  const dir = asideDir(at.stateDir);
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  try {
    const state = stateDirIn(join(dir, '.git'));
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await repositoryAt(dir).init();
    await makeStateFolders(state);
    // As this same device, called what it is.
    const mine = new Identity(at.git, at.stateDir, at.personFile);
    await mine.deviceKey();
    await copyFile(deviceKeyFile(at.stateDir), deviceKeyFile(state));
    await joinWorkspace({ ...o, name: await mine.deviceName(), dir, inPlace: true });
    await letInWith(at);
    await writeAtomic(letInMark(at.stateDir), '');
  } catch (e) {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
    throw e;
  }
}

/** Whether what let the copy in is a claim: not the workspace it is in, its record begun again since (1020), as the geneses held here and there tell. */
export async function asideIsClaim(at: GoingOnAt): Promise<boolean> {
  const { genesis, records } = await letInWith(at);
  return !(await new Identity(at.git, at.stateDir, at.personFile).sameLog({ genesis, records }));
}

/**
 * The copy gone on in what let it in, if it was: its policy, links and secret let go of (Identity.leaveFor), and what it
 * was let in with taken. Each step may run twice; what it was let in with goes last. Of the same workspace (asideIsClaim),
 * its new beginning followed as any device follows one, so that changes made here are made again (1059); left behind by
 * it only where it cannot follow. One not let in whole (stopped while it joined) is let go of.
 */
export async function finishGoingOn(at: GoingOnAt, log: (m: string) => void): Promise<void> {
  const dir = asideDir(at.stateDir);
  if (!isThereFollowing(dir)) return;
  if (isThereFollowing(letInMark(at.stateDir))) {
    const { id: aside, ws, genesis, records } = await letInWith(at);
    const id = new Identity(at.git, at.stateDir, at.personFile);
    const was = await id.pin();
    if (was && was !== genesis && (await id.workspace()) && (await id.sameLog({ genesis, records }))) await id.takeRecords(records);
    if ((await id.pin()) !== genesis) await id.leaveFor(genesis);
    await id.adopt(ws);
    await id.takeRecords(records);
    if (!(await id.policy()).founded) throw new Error('This copy could not take what it was let in with. It is kept, and tried again as syncing starts.');
    for (const r of await aside.remotes()) await id.addRemote(r.key, r.name);
    await id.setJoinWaiting(await aside.joinWaiting());
    const link = await aside.joinedLink();
    if (link) await id.setJoinedLink(link);
    log(`gone on in what let this copy in, under ${genesis.slice(0, 8)}`);
  }
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
}
