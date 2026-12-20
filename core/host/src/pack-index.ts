// A pack's index, read (version 2: what git and libgit2 write, and the only one Kuraa's packs and libgit2's indexer
// make): each object's id, in order, and where it starts in its pack. One reading for housekeeping (housekeeping.ts),
// a quarantine's keeping (quarantine.ts) and the entries of a sealed snapshot (peers/packEntries.ts).

/** Object ids in a SHA-1 repository, the only kind libgit2 here opens (repositoryLibgit.ts, objectFormat). */
const ID_BYTES = 20;

/** The index's object count, where it is an index of version 2; `what` names it in the error otherwise. */
function countOf(idx: Buffer, what: string): number {
  if (idx.length < 8 + 256 * 4 || idx.readUInt32BE(0) !== 0xff744f63) throw new Error(`${what}: not a pack index of version 2`);
  if (idx.readUInt32BE(4) !== 2) throw new Error(`${what}: a pack index of version ${idx.readUInt32BE(4)}`);
  const count = idx.readUInt32BE(8 + 255 * 4);
  if (idx.length < 8 + 256 * 4 + count * (ID_BYTES + 8)) throw new Error(`${what}: a pack index cut short`);
  return count;
}

/** A pack index's object ids, in its order. */
export function packIndexIds(idx: Buffer, what = 'a pack'): string[] {
  const count = countOf(idx, what);
  const start = 8 + 256 * 4;
  const ids: string[] = [];
  for (let i = 0; i < count; i++) ids.push(idx.toString('hex', start + i * ID_BYTES, start + (i + 1) * ID_BYTES));
  return ids;
}

/** Each object's id and offset in its pack, from the pack's index. */
export function packIndexOffsets(idx: Buffer, what = 'a pack'): { id: string; offset: number }[] {
  const count = countOf(idx, what);
  const ids = 8 + 256 * 4;
  const small = ids + count * ID_BYTES + count * 4;
  const large = small + count * 4;
  const out: { id: string; offset: number }[] = [];
  for (let i = 0; i < count; i++) {
    const o = idx.readUInt32BE(small + i * 4);
    const offset = o & 0x80000000 ? Number(idx.readBigUInt64BE(large + (o & 0x7fffffff) * 8)) : o;
    out.push({ id: idx.toString('hex', ids + i * ID_BYTES, ids + (i + 1) * ID_BYTES), offset });
  }
  return out;
}

/**
 * Those of `ids` a pack's index lists, each looked up by its first byte's range and a binary search (0954): never the
 * whole list made, so a pack of a million objects is asked about a few loose ones without holding its ids.
 */
export function packIndexHas(idx: Buffer, ids: Iterable<string>, what = 'a pack'): Set<string> {
  countOf(idx, what);
  const start = 8 + 256 * 4;
  const out = new Set<string>();
  for (const id of ids) {
    const want = Buffer.from(id, 'hex');
    if (want.length !== ID_BYTES) continue;
    let lo = want[0] ? idx.readUInt32BE(8 + (want[0] - 1) * 4) : 0;
    let hi = idx.readUInt32BE(8 + want[0]! * 4);
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const c = Buffer.compare(idx.subarray(start + mid * ID_BYTES, start + (mid + 1) * ID_BYTES), want);
      if (c === 0) {
        out.add(id);
        break;
      }
      if (c < 0) lo = mid + 1;
      else hi = mid;
    }
  }
  return out;
}
