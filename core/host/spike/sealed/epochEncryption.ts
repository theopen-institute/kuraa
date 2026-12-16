// 0073's spike: a pack log's blocks sealed by the space's key for their epoch, as a Hypercore encryption provider
// (hypercore 11's `encryption` option: padding, encrypt, decrypt). Each block carries, in the padding Hypercore leaves
// before it, its epoch (4 bytes), a random nonce (24) and XChaCha20-Poly1305's tag (16): 44 bytes a block. The core's
// key and the block's index are its associated data, so a block cannot be moved to another place or log. A carrier
// opens the core without a provider and keeps the blocks as they are, padding and all.
import { sodium } from './natives.js';

const EPOCH = 4;
const NONCE = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES; // 24
const TAG = sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES; // 16
export const PADDING = EPOCH + NONCE + TAG;

interface CoreLike {
  key: Buffer | null;
}

/** The associated data of a block: its log's key and its index, so it opens only where it was written. */
function placeOf(core: CoreLike, index: number): Buffer {
  const at = Buffer.alloc(8);
  at.writeBigUInt64BE(BigInt(index));
  return Buffer.concat([Buffer.from('kuraa-pack-block\0'), core.key ?? Buffer.alloc(32), at]);
}

/** Space keys by epoch, the current one sealing what is appended; those before only open. */
export class EpochEncryption {
  constructor(private readonly keys: Map<number, Buffer>, private current: number | null) {}

  /** A key had (an epoch's, as its lockbox gave it), and whether it seals from now on. */
  add(epoch: number, key: Buffer, current = false): void {
    this.keys.set(epoch, key);
    if (current) this.current = epoch;
  }

  padding(): number {
    return PADDING;
  }

  encrypt(index: number, block: Buffer, _fork: number, core: CoreLike): void {
    if (this.current === null) throw new Error('no epoch to seal under');
    const key = this.keys.get(this.current)!;
    const head = block.subarray(0, PADDING);
    const body = block.subarray(PADDING);
    head.writeUInt32BE(this.current, 0);
    const nonce = head.subarray(EPOCH, EPOCH + NONCE);
    sodium.randombytes_buf(nonce);
    const tag = head.subarray(EPOCH + NONCE);
    sodium.crypto_aead_xchacha20poly1305_ietf_encrypt_detached(body, tag, body, placeOf(core, index), null, nonce, key);
  }

  decrypt(index: number, block: Buffer, core: CoreLike): void {
    const head = block.subarray(0, PADDING);
    const body = block.subarray(PADDING);
    const epoch = head.readUInt32BE(0);
    const key = this.keys.get(epoch);
    if (!key) throw new Error(`no key for epoch ${epoch}`);
    const ok = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt_detached(body, null, body, head.subarray(EPOCH + NONCE), placeOf(core, index), head.subarray(EPOCH, EPOCH + NONCE), key);
    if (ok === false) throw new Error(`block ${index} does not open under epoch ${epoch}`);
  }
}

/** An epoch's key sealed by the next one's: whoever holds the current key opens those before it (0073, *Keys*). */
export function chain(next: Buffer, before: Buffer): Buffer {
  const nonce = Buffer.alloc(NONCE);
  sodium.randombytes_buf(nonce);
  const out = Buffer.alloc(before.length + TAG);
  sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(out, before, Buffer.from('kuraa-epoch-chain'), null, nonce, next);
  return Buffer.concat([nonce, out]);
}

export function unchain(next: Buffer, sealed: Buffer): Buffer {
  const out = Buffer.alloc(sealed.length - NONCE - TAG);
  sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(out, null, sealed.subarray(NONCE), Buffer.from('kuraa-epoch-chain'), sealed.subarray(0, NONCE), next);
  return out;
}

export function newKey(): Buffer {
  const k = Buffer.alloc(32);
  sodium.randombytes_buf(k);
  return k;
}
