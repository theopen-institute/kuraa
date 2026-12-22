// TRANSITION(0903, until 0.36): the policy's order carried from the workspace's base into its first checkpoint, and the base taken away.
//
// The policy's order was settled in an Autobase (0504) until 0903 settled it by checkpoints in the records. What the
// base had settled stays settled: on the owner's device, where the base's order written down here (`base-order.json`)
// names a settled prefix and no checkpoint is on record yet, the first checkpoint places that prefix's records in the
// base's order (checkpointing.ts, fromBase). Then every device drops the base's store (`kuraa/base/`) and the order
// file; nothing writes a checkpoint while the file is there. Needed where either is; carried once. A device that is
// not the owner's drops them at once: it writes no checkpoint, and reads the owner's as it comes.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isThere, readIfThere } from '../base/files.js';
import { readRecord, type MemberRecord } from '../peers/records.js';
import { carry, type WorkspaceContext } from './carry.js';

const left = async (git: { gitDir(): Promise<string> }) => {
  const state = join(await git.gitDir(), 'kuraa');
  return { store: join(state, 'base'), order: join(state, 'base-order.json') };
};

/** The base's order as it was written down (recordStore.ts, before 0903): how many settled, and its records. */
async function readOrder(file: string): Promise<{ settled: number; records: MemberRecord[] } | null> {
  const text = await readIfThere(file);
  if (text === null) return null;
  try {
    const raw = JSON.parse(text) as { settled?: unknown; records?: unknown };
    if (typeof raw.settled !== 'number' || !Array.isArray(raw.records)) return null;
    return { settled: raw.settled, records: raw.records.map(readRecord).filter((r): r is MemberRecord => !!r) };
  } catch {
    return null;
  }
}

/**
 * The base's order carried into the first checkpoint and the base taken away, in a workspace or in your settings' store
 * (settings-checkpoint-from-base.ts): what both carries do.
 */
export const baseToCheckpoint = {
  needed: async ({ host }: Pick<WorkspaceContext, 'host'>) => {
    const { store, order } = await left(host.git);
    return isThere(store) || isThere(order);
  },
  carry: async ({ host, log }: Pick<WorkspaceContext, 'host' | 'log'>) => {
    const { store, order } = await left(host.git);
    const read = await readOrder(order);
    // On the owner's device: what the base settled, placed as it was. Elsewhere, or where the base settled nothing, nothing to carry.
    if (read) {
      // Not syncing now, closed meanwhile, or no owner named yet: whether it is the owner's device, to write the checkpoint, cannot be told
      // now. The base and its order kept, so the carry is still needed, and carries the next time (1000 A2).
      const came = host.peers ? await host.peers.node.checkpointing.fromBase(read) : 'not now';
      if (came === 'not now') return;
      if (came === 'written') log(`the base's order carried into the first checkpoint: ${read.settled} settled as it was`);
    }
    await rm(store, { recursive: true, force: true });
    await rm(order, { force: true });
  },
};

export default carry({
  id: 'checkpoint-from-base',
  record: '0903',
  version: '0.34.0',
  until: '0.36',
  scope: 'workspace',
  after: ['genesis-from-start'],
  what: 'the order of changes to who is in it carried from its base into the first checkpoint, and the base taken away',
  ...baseToCheckpoint,
});
