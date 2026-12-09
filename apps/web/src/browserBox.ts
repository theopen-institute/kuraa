// This browser's box key (decision 0583): where your computers seal your settings key to it, as each seals it to each
// other (0454). Made from this browser's present key (0174), so it is kept nowhere of its own: opened as that key is,
// by the person's passkey. Its public half is said in your settings' store, signed by the present key, as a computer
// says its own (`kuraa-box`); what is sealed to it is libsodium's sealed box, opened here as libsodium opens it
// (X25519, BLAKE2b's nonce, XSalsa20-Poly1305), so your computers seal to a browser as to any computer of yours.
import { xsalsa20poly1305, hsalsa } from '@noble/ciphers/salsa.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { blake2b } from '@noble/hashes/blake2.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { signedText } from '@kuraa-writer/kernel';
import { fromBase64url, hex, unhex } from './bytes.js';
import { sign, type KeyHex } from './identity.js';

const utf8 = (s: string) => new TextEncoder().encode(s);

/** A box key pair, its halves as bytes. */
export interface BrowserBox {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

/** The box key made from a present key: HKDF-SHA-256 of its secret half, as X25519's secret. */
export function boxOf(present: KeyHex): BrowserBox {
  const secretKey = hkdf(sha256, unhex(present.secretKey), utf8('kuraa-browser-box'), utf8('kuraa-browser-box/1'), 32);
  return { publicKey: x25519.getPublicKey(secretKey), secretKey };
}

/** The box key, and the present key's signature saying it is where to seal to it (as a computer's, settingsKeys.ts). */
export async function boxSaid(present: KeyHex): Promise<{ key: string; box: string; proof: string }> {
  const box = hex(boxOf(present).publicKey);
  return { key: present.publicKey, box, proof: await sign(utf8(signedText('kuraa-box', box)), present) };
}

/** The key crypto_box derives from a shared secret: HSalsa20 over it and sixteen zero bytes. */
function boxKey(shared: Uint8Array): Uint8Array {
  const words = (b: Uint8Array) => new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const out = new Uint32Array(8);
  hsalsa(words(utf8('expand 32-byte k')), words(shared), new Uint32Array(4), out);
  return new Uint8Array(out.buffer);
}

/** What was sealed to this box (libsodium's sealed box, base64url), or null where it does not open with it. */
export function openSealedTo(box: BrowserBox, text: string): Uint8Array | null {
  try {
    const sealed = fromBase64url(text);
    if (sealed.length < 48) return null;
    const ephemeral = sealed.subarray(0, 32);
    const nonce = blake2b(new Uint8Array([...ephemeral, ...box.publicKey]), { dkLen: 24 });
    return xsalsa20poly1305(boxKey(x25519.getSharedSecret(box.secretKey, ephemeral)), nonce).decrypt(sealed.subarray(32));
  } catch {
    return null;
  }
}
