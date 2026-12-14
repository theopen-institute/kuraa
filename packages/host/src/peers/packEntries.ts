// Where a pack holds each large file whole (0756, step 8): a sealed snapshot says so in its envelope, so that a device
// that let go of one version fetches the few blocks that hold it, not the whole snapshot. A pack is git's (version 2):
// a header, then each object as a header of its kind and size (for a change of another, the base it names) and its
// bytes deflated. Where each starts, and which object it is, is its index's (as libgit2's indexer writes it, on every
// device alike): each entry ends where the next begins. Only a file stored whole is listed: one stored as a change of
// another needs that other to be read.
import { inflateSync } from 'node:zlib';
import { hashing } from '../crypto.js';

const BLOB = 3;

/** An entry's kind and size, and where its deflated bytes start (after its base, for a change). */
function header(pack: Buffer, at: number, idBytes: number): { type: number; size: number; data: number } {
  let p = at;
  let c = pack[p++]!;
  const type = (c >> 4) & 7;
  let size = c & 15;
  let shift = 4;
  while (c & 0x80) {
    c = pack[p++]!;
    size += (c & 0x7f) * 2 ** shift;
    shift += 7;
  }
  if (type === 6) {
    do c = pack[p++]!;
    while (c & 0x80);
  } else if (type === 7) p += idBytes;
  if (p > pack.length) throw new Error('a pack entry cut short');
  return { type, size, data: p };
}

/** Each object's id and offset in its pack, from the pack's index (version 2). */
export function indexOffsets(idx: Buffer, idBytes = 20): { id: string; offset: number }[] {
  if (idx.length < 8 || idx.readUInt32BE(0) !== 0xff744f63 || idx.readUInt32BE(4) !== 2) throw new Error('not a pack index of version 2');
  const count = idx.readUInt32BE(8 + 255 * 4);
  const ids = 8 + 256 * 4;
  const small = ids + count * idBytes + count * 4;
  const large = small + count * 4;
  const out: { id: string; offset: number }[] = [];
  for (let i = 0; i < count; i++) {
    const o = idx.readUInt32BE(small + i * 4);
    const offset = o & 0x80000000 ? Number(idx.readBigUInt64BE(large + (o & 0x7fffffff) * 8)) : o;
    out.push({ id: idx.toString('hex', ids + i * idBytes, ids + (i + 1) * idBytes), offset });
  }
  return out;
}

/**
 * Each file of `min` bytes or more the pack holds whole, by id: its entry's offset in the pack and length (header and
 * deflated bytes), its index `idx` saying where each entry is.
 */
export function largeEntries(pack: Buffer, idx: Buffer, min: number): Record<string, [number, number]> {
  if (pack.length < 12 || pack.toString('latin1', 0, 4) !== 'PACK' || pack.readUInt32BE(4) !== 2) throw new Error('not a pack of version 2');
  const all = indexOffsets(idx).sort((a, b) => a.offset - b.offset);
  const idBytes = all[0] ? all[0].id.length / 2 : 20;
  const end = pack.length - idBytes;
  // A thin pack taken in has the objects it changed appended (its index lists them past its end): not its own.
  const entries = all.filter((e) => e.offset < end);
  const out: Record<string, [number, number]> = {};
  entries.forEach((e, i) => {
    const next = Math.min(entries[i + 1]?.offset ?? end, end);
    if (e.offset < 12 || next <= e.offset) throw new Error('a pack index that is not its pack’s');
    const h = header(pack, e.offset, idBytes);
    if (h.type === BLOB && h.size >= min) out[e.id] = [e.offset, next - e.offset];
  });
  return out;
}

/** The file an entry holds whole (`entry`: its bytes, header first), checked against `oid`; null where it is not that. */
export function fileFromEntry(entry: Buffer, oid: string): Buffer | null {
  const idBytes = oid.length / 2;
  const h = header(entry, 0, idBytes);
  if (h.type !== BLOB) return null;
  let bytes: Buffer;
  try {
    bytes = inflateSync(entry.subarray(h.data));
  } catch {
    return null;
  }
  const id = hashing(idBytes === 32 ? 'sha256' : 'sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  return bytes.length === h.size && id === oid ? bytes : null;
}
