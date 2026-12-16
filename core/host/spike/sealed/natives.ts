// The parts of sodium and Corestore the spike uses, typed here: the shared typings (src/peers/vendor.d.ts) declare only
// boxes and signing, and widening them is step 2's (0073).
import sodiumUniversal from 'sodium-universal';
import CorestoreModule from 'corestore';

type B = Buffer;

export interface Sodium {
  crypto_aead_xchacha20poly1305_ietf_NPUBBYTES: number;
  crypto_aead_xchacha20poly1305_ietf_ABYTES: number;
  crypto_box_SEALBYTES: number;
  randombytes_buf(out: B): void;
  crypto_box_keypair(pk: B, sk: B): void;
  crypto_box_seal(out: B, message: B, pk: B): void;
  crypto_box_seal_open(out: B, sealed: B, pk: B, sk: B): boolean;
  crypto_aead_xchacha20poly1305_ietf_encrypt(out: B, message: B, ad: B | null, nsec: null, nonce: B, key: B): number;
  crypto_aead_xchacha20poly1305_ietf_decrypt(out: B, nsec: null, sealed: B, ad: B | null, nonce: B, key: B): number;
  crypto_aead_xchacha20poly1305_ietf_encrypt_detached(out: B, tag: B, message: B, ad: B | null, nsec: null, nonce: B, key: B): number;
  crypto_aead_xchacha20poly1305_ietf_decrypt_detached(out: B, nsec: null, sealed: B, tag: B, ad: B | null, nonce: B, key: B): boolean | undefined;
}

export const sodium = sodiumUniversal as unknown as Sodium;

/** A Hypercore, as the spike uses one. */
export interface Core {
  key: B | null;
  length: number;
  ready(): Promise<void>;
  append(block: B): Promise<unknown>;
  get(index: number): Promise<B | null>;
  has(index: number): Promise<boolean>;
  update(o?: { wait?: boolean }): Promise<boolean>;
  download(range: { start: number; end: number }): { done(): Promise<void> };
}

export interface Store {
  get(o: { name?: string; key?: B; encryption?: unknown }): Core;
  replicate(initiator: boolean): NodeJS.ReadWriteStream & { destroy(): void };
  close(): Promise<void>;
}

export const Corestore = CorestoreModule as unknown as new (dir: string) => Store;
