// A repository's objects read on from where the last reading stopped, each checked against its id (1081): a step of the
// pass through everything a device keeps (history-walk.ts), its own history and the sealed copies (sealedRefs.ts) alike.
import { hashing } from '../base/crypto.js';
import type { Repository } from '../repository.js';

/** An object's id, as git names it: by its bytes, in the hash its length says. */
const objectId = (type: string, data: Buffer, length: number) => hashing(length === 64 ? 'sha256' : 'sha1').update(`${type} ${data.length}\0`).update(data).digest('hex');

/** How many objects are read at once: a sealed part is 8 MiB, so no more than 32 MiB is held, on a phone too. */
const READ_AT_ONCE = 4;

/** A step's reading: the last id read, whether the repository's end was reached, and those that could not be read. */
export interface ReadOn {
  after: string;
  done: boolean;
  objects: number;
  bytes: number;
  unsound: string[];
}

/**
 * The repository's objects after `after`, in the order of their ids, each read and checked against its id, until
 * `maxBytes` are read or `stopped`. One read alone where a few together cannot be, so that a damaged one is told from
 * its neighbours.
 */
export async function readOn(repo: Pick<Repository, 'objectIds' | 'readMany'>, after: string, maxBytes: number, stopped: () => boolean = () => false): Promise<ReadOn> {
  const ids = [...new Set(await repo.objectIds())].filter((id) => id > after).sort();
  const out: ReadOn = { after, done: false, objects: 0, bytes: 0, unsound: [] };
  const read = async (batch: string[]): Promise<boolean> => {
    let got;
    try {
      got = await repo.readMany(batch);
    } catch {
      return false;
    }
    for (const id of batch) {
      const o = got.get(id);
      if (!o || objectId(o.type, o.data, id.length) !== id) out.unsound.push(id);
      else out.bytes += o.data.length;
    }
    return true;
  };
  let i = 0;
  for (; i < ids.length && out.bytes < maxBytes && !stopped(); i += READ_AT_ONCE) {
    const batch = ids.slice(i, i + READ_AT_ONCE);
    if (!(await read(batch))) for (const id of batch) if (!(await read([id]))) out.unsound.push(id);
    out.objects += batch.length;
    out.after = batch[batch.length - 1]!;
  }
  out.done = i >= ids.length;
  return out;
}
