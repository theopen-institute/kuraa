// A server device's copy of its person's work, sealed while they are away (decision 0073, step 4b; its Decided, 10). A
// server that is someone's device keeps in plain, on its disk, all it holds of theirs: their workspaces with their
// history, their settings, their credentials. Its keys are sealed by their passkeys (0709), but its copy was not, so
// whoever has its disk read it. Now, as the device stops (its person gone, their work done: serverDevices.ts), what it
// keeps of theirs is packed (tar), sealed by a key from its vault key in a stream of parts (libsodium's secretstream,
// none dropped, reordered or cut off unseen), and its plain copy deleted. As they come back and their passkey or session
// opens the vault key, the copy is opened before its hub starts, and it takes in what came meanwhile as any device does.
//
//   server-devices/<id>/copy.sealed   its copy, sealed: `kuraa-sealed-copy-1\n`, the stream's header, then each part as
//                                     its length (4 bytes) and the part
//   server-devices/<id>/plain.json    there while its copy is plain: an open device's, or one a crash stopped
//
// A copy a crash left plain (`plain.json` still there) is the newest the device has: kept, and used as its person comes
// back, and sealed as it next stops. Between the crash and then, it is plain on the disk.
import { hkdfSync } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Transform, type TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import sodium from 'sodium-universal';
import tar from 'tar-fs';
import { syncTree, writeAtomic, isThereFollowing } from '@kuraa-writer/host';

/** What of a server device's folder is its person's work, sealed as they leave; the rest (its keys' public halves, its vouch, its sessions) is read before its vault is open. */
export const SEALED_NAMES = ['workspaces', 'you', 'credentials', 'yours-listed.json'] as const;
/** A Corestore's device file, bound to its inode: left out of a copy, and made again as the store opens. */
const DEVICE_FILE = 'CORESTORE';

export const SEALED_COPY = 'copy.sealed';
const PLAIN = 'plain.json';
const OPENING = '.opening';
const MAGIC = Buffer.from('kuraa-sealed-copy-1\n');
/** Each part's plain length, at most. */
const PART = 64 * 1024;
const S = {
  state: sodium.crypto_secretstream_xchacha20poly1305_STATEBYTES,
  header: sodium.crypto_secretstream_xchacha20poly1305_HEADERBYTES,
  abytes: sodium.crypto_secretstream_xchacha20poly1305_ABYTES,
  message: sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE,
  final: sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL,
};

/** The key a server device's copy is sealed with: from its vault key, for this alone. */
const copyKey = (vault: Buffer, id: string): Buffer => Buffer.from(hkdfSync('sha256', vault, Buffer.from('kuraa-sealed-copy'), Buffer.from(`server-device\0${id}`), 32));

/** Said where a sealed copy does not open: another's, damaged, or cut off. */
export class SealedCopyDamaged extends Error {}

/** A stream sealed in parts. */
function sealing(key: Buffer): Transform {
  const state = Buffer.alloc(S.state);
  const header = Buffer.alloc(S.header);
  sodium.crypto_secretstream_xchacha20poly1305_init_push(state, header, key);
  let held: Buffer[] = [];
  let size = 0;
  let started = false;
  const part = (t: Transform, plain: Buffer, tag: number): void => {
    const sealed = Buffer.alloc(plain.length + S.abytes);
    sodium.crypto_secretstream_xchacha20poly1305_push(state, sealed, plain, null, tag);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(sealed.length);
    if (!started) {
      t.push(Buffer.concat([MAGIC, header]));
      started = true;
    }
    t.push(len);
    t.push(sealed);
  };
  return new Transform({
    transform(chunk: Buffer, _enc, done: TransformCallback) {
      held.push(chunk);
      size += chunk.length;
      if (size >= PART) {
        let all = Buffer.concat(held);
        while (all.length >= PART) {
          part(this, all.subarray(0, PART), S.message);
          all = all.subarray(PART);
        }
        held = all.length ? [all] : [];
        size = all.length;
      }
      done();
    },
    flush(done: TransformCallback) {
      part(this, Buffer.concat(held), S.final);
      done();
    },
  });
}

/** A sealed stream opened, part by part: refused where a part does not open, or it ends before its last. */
function opening(key: Buffer): Transform {
  const state = Buffer.alloc(S.state);
  const tag = Buffer.alloc(1);
  let buf: Buffer = Buffer.alloc(0);
  let started = false;
  let ended = false;
  return new Transform({
    transform(chunk: Buffer, _enc, done: TransformCallback) {
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
      try {
        if (!started) {
          if (buf.length < MAGIC.length + S.header) return done();
          if (!buf.subarray(0, MAGIC.length).equals(MAGIC)) throw new SealedCopyDamaged('Not a sealed copy');
          sodium.crypto_secretstream_xchacha20poly1305_init_pull(state, buf.subarray(MAGIC.length, MAGIC.length + S.header), key);
          buf = buf.subarray(MAGIC.length + S.header);
          started = true;
        }
        while (buf.length >= 4) {
          const len = buf.readUInt32BE(0);
          if (len < S.abytes || len > PART + S.abytes) throw new SealedCopyDamaged('A part of the sealed copy is not the size of one');
          if (buf.length < 4 + len) break;
          if (ended) throw new SealedCopyDamaged('The sealed copy goes on after its last part');
          const plain = Buffer.alloc(len - S.abytes);
          try {
            sodium.crypto_secretstream_xchacha20poly1305_pull(state, plain, tag, buf.subarray(4, 4 + len), null);
          } catch {
            throw new SealedCopyDamaged('The sealed copy does not open with this key, or is damaged');
          }
          if (tag[0] === S.final) ended = true;
          if (plain.length) this.push(plain);
          buf = buf.subarray(4 + len);
        }
        done();
      } catch (e) {
        done(e as Error);
      }
    },
    flush(done: TransformCallback) {
      done(ended && !buf.length ? null : new SealedCopyDamaged('The sealed copy is cut off'));
    },
  });
}

/** `path` deleted, and again while writes begun before keep making it, for at most two seconds. */
async function settledAway(path: string): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await rm(path, { recursive: true, force: true });
    await new Promise((r) => setTimeout(r, 100));
    // eslint-disable-next-line kuraa/read-not-absent -- what is left is taken away again before the next opening
    if (!existsSync(path)) return;
  }
}

/** Whether a server device's copy is plain now (open, or left so by a crash). */
export const isPlain = (dir: string): boolean => isThereFollowing(join(dir, PLAIN));

/**
 * A server device's copy sealed, as it stops: packed, sealed by `vault` and written whole beside its folders, then its plain
 * folders deleted. Nothing deleted where sealing fails (thrown): the copy stays plain, and is sealed as it next stops.
 * Returns the sealed copy's size, or null where there was nothing of its person's to seal.
 */
export async function sealCopy(dir: string, id: string, vault: Buffer): Promise<number | null> {
  const present = SEALED_NAMES.filter((n) => isThereFollowing(join(dir, n)));
  if (!present.length) {
    await rm(join(dir, PLAIN), { force: true });
    return null;
  }
  const to = join(dir, SEALED_COPY);
  const writing = `${to}.new`;
  // Without the Corestores' device files (`CORESTORE`: the file's inode and a mark on it, which no copy keeps): a store
  // opened from a copy would be refused as moved unsafely, its pack logs and policy then never written again. This is a
  // move, the plain store deleted once sealed, so each is made afresh as it opens.
  await pipeline(tar.pack(dir, { entries: [...present], ignore: (name) => basename(name) === DEVICE_FILE }), sealing(copyKey(vault, id)), createWriteStream(writing, { mode: 0o600 }));
  const f = await open(writing, 'r');
  let size: number;
  try {
    await f.sync();
    size = (await f.stat()).size;
  } finally {
    await f.close();
  }
  await rename(writing, to);
  // Its name on the disk itself before what it was made from goes (1089).
  await syncTree(dir, { within: false });
  // Sealed: from here, the sealed copy is the newest, and what is left plain only waits to be deleted.
  await rm(join(dir, PLAIN), { force: true });
  for (const n of present) await rm(join(dir, n), { recursive: true, force: true });
  return size;
}

/**
 * A server device's copy opened as its person comes back, before its hub starts: its sealed copy unpacked in place, then
 * deleted (`opened`). One left plain by a crash is the newest: kept as it is (`plain`). One with neither (made before
 * 0073's step 4b, or new) is plain from now (`none`). Thrown (SealedCopyDamaged) where the sealed copy does not open:
 * nothing of it is deleted, and nothing plain made.
 */
export async function openCopy(dir: string, id: string, vault: Buffer): Promise<'opened' | 'plain' | 'none'> {
  const sealed = join(dir, SEALED_COPY);
  if (isPlain(dir)) {
    await rm(sealed, { force: true });
    return 'plain';
  }
  if (!isThereFollowing(sealed)) {
    await writeAtomic(join(dir, PLAIN), JSON.stringify({ since: Date.now() }), { mode: 0o600 });
    return 'none';
  }
  // What a sealing cut short left plain is older than the sealed copy: deleted. As is an opening cut short.
  for (const n of SEALED_NAMES) await rm(join(dir, n), { recursive: true, force: true });
  const into = join(dir, OPENING);
  await rm(into, { recursive: true, force: true });
  try {
    await pipeline(createReadStream(sealed), opening(copyKey(vault, id)), tar.extract(into));
  } catch (e) {
    // What was unpacked before it failed deleted, once what tar-fs was still writing has settled: until it stays gone.
    await settledAway(into);
    throw e;
  }
  // What was unpacked put on the disk itself before the sealed copy goes (0818): a stop after, and a disk that wrote late
  // would otherwise come back with its files empty, and nothing sealed left to open again.
  await syncTree(into);
  for (const n of SEALED_NAMES) if (isThereFollowing(join(into, n))) await rename(join(into, n), join(dir, n));
  await syncTree(dir, { within: false });
  await writeAtomic(join(dir, PLAIN), JSON.stringify({ since: Date.now() }), { mode: 0o600 });
  await rm(into, { recursive: true, force: true });
  await rm(sealed, { force: true });
  return 'opened';
}
