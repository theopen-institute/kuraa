// The sealed copies this device keeps, looked over for damage (0868, *Damage looked for, and mended*): a disk's fault, a
// file cut short, a pack another program broke. Nothing else would find it: devices compare their chains by the last
// commit's id, which says nothing of whether the bytes under it can still be read, so a damaged chain took nothing again,
// and a new device could not have the whole from it. As the history people read is checked (history-check.ts, 0826):
// lightly each day, every object a chain needs looked for; every object read, too, a little at a time and going on
// from where it stopped (1079: history-walk.ts), and all at once where something could not be read.
//
// A damaged object is taken out, so that it is one not here: libgit2 writes no object it takes itself to have, and
// everything else (what is served, fetched and taken) already knows what to do about one not here. Which chains then lack
// some is kept in a file (sealed-damaged.json), as nothing on the ref says so. What is done about them is SealedRefs'.
import { hashing } from '../base/crypto.js';
import { readIfThere } from '../base/files.js';
import { writePrivate } from '../base/keys.js';
import { inState } from '../base/stateFolder.js';
import type { Repository } from '../repository.js';

/** Where the chains are in the sealed repository: `refs/sealed/<space>/<device>` (sealedRefs.ts). Here, as the host asks it as it starts, without what the chains load. */
export const SEALED_REFS = 'refs/sealed/';

/** How many objects are read at once: a part is 8 MiB, so no more than 32 MiB is held, on a phone too. */
const READ_AT_ONCE = 4;

/** The chains here that lack some of what they need, by `<space>/<device>`: since when, and the objects not here. */
export type Damaged = Record<string, { at: number; lacks: string[] }>;

/** An object's id, as git names it: by its bytes. */
const idOf = (type: string, data: Buffer) => hashing('sha1').update(`${type} ${data.length}\0`).update(data).digest('hex');

/** Those of these objects that cannot be read, or read as other bytes than their ids say. */
async function unsound(repo: Repository, ids: string[], stopped: () => boolean): Promise<string[]> {
  const out: string[] = [];
  const read = async (batch: string[]): Promise<string[] | null> => {
    try {
      const got = await repo.readMany(batch);
      return batch.filter((id) => {
        const o = got.get(id);
        return !o || idOf(o.type, o.data) !== id;
      });
    } catch {
      return null;
    }
  };
  for (let i = 0; i < ids.length && !stopped(); i += READ_AT_ONCE) {
    const batch = ids.slice(i, i + READ_AT_ONCE);
    const bad = await read(batch);
    if (bad) out.push(...bad);
    else for (const id of batch) out.push(...((await read([id])) ?? [id]));
  }
  return out;
}

/** The objects of the sealed repository that are damaged, each read: outside its turn, as reading them all takes a while. */
export async function damagedIn(repo: Repository, stopped: () => boolean): Promise<string[]> {
  return unsound(repo, await repo.objectIds(), stopped);
}

/** These taken out of the repository, in its turn, where they are damaged still; everything else in it kept. How many. */
export async function takeOut(repo: Repository, found: string[]): Promise<number> {
  const here = await repo.objectIds();
  const held = new Set(here);
  const bad = new Set(await unsound(repo, found.filter((id) => held.has(id)), () => false));
  if (!bad.size) return 0;
  // The packs holding one written again without it, then those that lay loose.
  await repo.keepOnly(here.filter((id) => !bad.has(id)));
  await repo.dropVersions([...bad]);
  return bad.size;
}

/**
 * What a chain needs that is not here: of each commit on its line, from its tip by first parents to its whole pack, the
 * commit, its trees and their blobs. What a commit not here leads to is not known, so not said.
 */
export async function lacksOf(repo: Repository, tip: string): Promise<string[]> {
  const out = new Set<string>();
  for (let at: string | undefined = tip; at; ) {
    const c = await repo.commit(at);
    if (!c) {
      out.add(at);
      break;
    }
    const blobs: string[] = [];
    for (const stack = [c.tree]; stack.length; ) {
      const tree = stack.pop()!;
      if (!(await repo.has(tree))) {
        out.add(tree);
        continue;
      }
      for (const e of await repo.list(tree)) (e.type === 'tree' ? stack : blobs).push(e.oid);
    }
    for (const id of await repo.missing(blobs)) out.add(id);
    at = c.parents[0];
  }
  return [...out];
}

/** The damaged chains as kept (Damaged); none where the file is not there, or not to be read: found again at the next check. */
export async function readDamaged(stateDir: string): Promise<Damaged> {
  const text = await readIfThere(inState(stateDir, 'sealed-damaged.json'));
  try {
    return text ? (JSON.parse(text) as Damaged) : {};
  } catch {
    return {};
  }
}

export async function writeDamaged(stateDir: string, damaged: Damaged): Promise<void> {
  await writePrivate(inState(stateDir, 'sealed-damaged.json'), JSON.stringify(damaged));
}
