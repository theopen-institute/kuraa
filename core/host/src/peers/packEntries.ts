// Where a pack holds each large file whole (0756, step 8): a sealed snapshot says so in its envelope, so that a device
// that let go of one version fetches the few blocks that hold it, not the whole snapshot. A pack is git's (version 2):
// a header, then each object as a header of its kind and size (for a change of another, the base it names) and its
// bytes deflated. Where each starts, and which object it is, is its index's (as libgit2's indexer writes it, on every
// device alike): each entry ends where the next begins. Only a file stored whole is listed: one stored as a change of
// another needs that other to be read.
import { inflateSync } from 'node:zlib';
import { hashing } from '../base/crypto.js';
import { packIndexOffsets } from '../pack-index.js';

const BLOB = 3;
/** A base's id in a SHA-1 repository, the only kind libgit2 here opens. */
const ID_BYTES = 20;

/** An entry's kind and size, and where its deflated bytes start (after its base, for a change). */
function header(pack: Buffer, at: number): { type: number; size: number; data: number } {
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
  } else if (type === 7) p += ID_BYTES;
  if (p > pack.length) throw new Error('a pack entry cut short');
  return { type, size, data: p };
}

/**
 * Each file of `min` bytes or more the pack holds whole, by id: its entry's offset in the pack and length (header and
 * deflated bytes), its index `idx` saying where each entry is.
 */
export function largeEntries(pack: Buffer, idx: Buffer, min: number): Record<string, [number, number]> {
  if (pack.length < 12 || pack.toString('latin1', 0, 4) !== 'PACK' || pack.readUInt32BE(4) !== 2) throw new Error('not a pack of version 2');
  const all = packIndexOffsets(idx).sort((a, b) => a.offset - b.offset);
  const end = pack.length - ID_BYTES;
  // A thin pack taken in has the objects it changed appended (its index lists them past its end): not its own.
  const entries = all.filter((e) => e.offset < end);
  const out: Record<string, [number, number]> = {};
  entries.forEach((e, i) => {
    const next = Math.min(entries[i + 1]?.offset ?? end, end);
    if (e.offset < 12 || next <= e.offset) throw new Error('a pack index that is not its pack’s');
    const h = header(pack, e.offset);
    if (h.type === BLOB && h.size >= min) out[e.id] = [e.offset, next - e.offset];
  });
  return out;
}

/** The file an entry holds whole (`entry`: its bytes, header first), checked against `oid`; null where it is not that. */
export function fileFromEntry(entry: Buffer, oid: string): Buffer | null {
  const h = header(entry, 0);
  if (h.type !== BLOB) return null;
  let bytes: Buffer;
  try {
    bytes = inflateSync(entry.subarray(h.data));
  } catch {
    return null;
  }
  const id = hashing('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  return bytes.length === h.size && id === oid ? bytes : null;
}

/**
 * A pack without the objects `leave` (0868, item 6: binary files sealed one by one), its index `idx` saying where each
 * entry is and which object it is: the others' entries as they were, counted again, the pack's hash made again; and
 * which of `leave` it held. An entry kept that is a change of one left out names it by its id (libgit2 writes no change
 * by offset), so it is read once that one is here: those left out that a kept entry is a change of are `bases`, which
 * a check of the pack by itself must have beside it (a version of a picture under the size, stored as a change of one
 * over it). A pack with a change by offset is refused where any is left out, as its offsets would no longer hold.
 */
export function packLeaving(pack: Buffer, idx: Buffer, leave: Set<string>): { pack: Buffer; left: string[]; bases: string[] } {
  if (pack.length < 12 || pack.toString('latin1', 0, 4) !== 'PACK' || pack.readUInt32BE(4) !== 2) throw new Error('not a pack of version 2');
  const end = pack.length - ID_BYTES;
  const entries = packIndexOffsets(idx).filter((e) => e.offset < end).sort((a, b) => a.offset - b.offset);
  if (entries.length !== pack.readUInt32BE(8)) throw new Error('a pack index that is not its pack’s');
  const left = entries.filter((e) => leave.has(e.id)).map((e) => e.id);
  if (!left.length) return { pack, left, bases: [] };
  const kept: Buffer[] = [];
  const bases = new Set<string>();
  entries.forEach((e, i) => {
    const next = entries[i + 1]?.offset ?? end;
    if (e.offset < 12 || next <= e.offset) throw new Error('a pack index that is not its pack’s');
    const h = header(pack, e.offset);
    if (h.type === 6) throw new Error('a pack with a change by offset');
    if (leave.has(e.id)) return;
    kept.push(pack.subarray(e.offset, next));
    if (h.type === 7) {
      const base = pack.toString('hex', h.data - ID_BYTES, h.data);
      if (leave.has(base)) bases.add(base);
    }
  });
  const head = Buffer.alloc(12);
  pack.copy(head, 0, 0, 8);
  head.writeUInt32BE(kept.length, 8);
  const body = Buffer.concat([head, ...kept]);
  return { pack: Buffer.concat([body, hashing('sha1').update(body).digest()]), left, bases: [...bases] };
}
