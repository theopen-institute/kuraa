// The signers' shared test vectors (0743, step 2): asks and their answers as libsodium makes them, which the signer inside
// the host (packages/host/test/signerVectors.test.ts) and the app's (apps/signer/tests/vectors.rs) are each checked
// against. Made again only where an ask is added: `pnpm exec tsx packages/host/scripts/signer-vectors.ts` writes
// fixtures/signer/vectors.json. What is random in it (a sealed box's own key, a nonce) is made once and kept.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import sodium from 'sodium-universal';

const hex = (b: Uint8Array): string => Buffer.from(b).toString('hex');
const seeded = (label: string, n = 32): Buffer => createHash('sha256').update(`kuraa-signer-vectors\0${label}`).digest().subarray(0, n);

// Two signing keys, made from seeds (libsodium's 64-byte secret: the seed, then the public half).
function signingKey(label: string): { publicKey: Buffer; secretKey: Buffer } {
  const publicKey = Buffer.alloc(32);
  const secretKey = Buffer.alloc(64);
  sodium.crypto_sign_seed_keypair(publicKey, secretKey, seeded(label));
  return { publicKey, secretKey };
}
const ada = signingKey('ada');
const device = signingKey('device');

function signed(key: { secretKey: Buffer }, message: Buffer): string {
  const sig = Buffer.alloc(64);
  sodium.crypto_sign_detached(sig, message, key.secretKey);
  return hex(sig);
}

const nul = (...parts: string[]): Buffer => Buffer.from(parts.join('\0'));
const devicePub = hex(device.publicKey);
// Each ask to sign: who, in what role, what; signed (its signature), or refused (that it is: the reason is the signer's).
const signs = [
  { role: 'identity', key: 'ada', message: nul('kuraa-identity', 'icp', '0'), ok: true },
  { role: 'identity', key: 'ada', message: nul('kuraa-vouch', devicePub, 'id', 'Ada'), ok: true },
  { role: 'identity', key: 'ada', message: nul('kuraa-server-add/1', 'as', 'x'), ok: true },
  { role: 'identity', key: 'ada', message: nul('kuraa-server-add/1', 'device', 'x'), ok: false },
  { role: 'identity', key: 'ada', message: nul('kuraa-policy', 'x'), ok: false },
  { role: 'device', key: 'device', message: nul('kuraa-policy', '{"t":"x"}'), ok: true },
  { role: 'device', key: 'device', message: nul('kuraa-vouch', devicePub, 'id', 'Ada'), ok: true },
  { role: 'device', key: 'device', message: nul('kuraa-vouch', hex(ada.publicKey), 'id', 'Ada'), ok: false },
  { role: 'device', key: 'device', message: nul('kuraa-server-add/1', 'device', 'x'), ok: true },
  { role: 'device', key: 'device', message: Buffer.concat([Buffer.from('SSHSIG'), Buffer.from([0, 0, 0, 3]), Buffer.from('git')]), ok: true },
  { role: 'device', key: 'device', message: nul('kuraa-identity', 'icp'), ok: false },
  { role: 'device', key: 'device', message: Buffer.alloc(0), ok: false },
  { role: 'device', key: 'device', message: Buffer.from([0xff, 0xfe, 0, 1]), ok: false },
].map((s) => ({ ...s, message: hex(s.message), signature: s.ok ? signed(s.key === 'ada' ? ada : device, s.message) : null }));

// A box key (libsodium's crypto_box: X25519), and what was sealed to it.
const boxPublic = Buffer.alloc(32);
const boxSecret = Buffer.alloc(32);
sodium.crypto_box_seed_keypair(boxPublic, boxSecret, seeded('box'));
function sealedTo(publicKey: Buffer, plain: Buffer): Buffer {
  const out = Buffer.alloc(plain.length + sodium.crypto_box_SEALBYTES);
  sodium.crypto_box_seal(out, plain, publicKey);
  return out;
}

// Two epochs of a space: the later's key sealed for the box key (a lockbox); the earlier's sealed back by the later's.
const workspace = 'w'.repeat(64);
const space = 'drafts';
const later = seeded('later');
const earlier = seeded('earlier');
const epochId = (key: Buffer): string => createHash('sha256').update(`kuraa-space-epoch-id\0${workspace}\0${space}\0`).update(key).digest('hex');
function aead(key: Buffer, nonce: Buffer, plain: Buffer, ad: Buffer): Buffer {
  const out = Buffer.alloc(plain.length + sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES);
  sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(out, plain, ad, null, nonce, key);
  return out;
}
const backAd = nul('kuraa-space-back', space, '2');
const backNonce = seeded('back nonce', 24);
// A block sealed in place by the earlier epoch's key, bound to its place.
const place = nul('kuraa-pack-block', 'log', '7');
const plainBody = Buffer.from('a pack block, its body sealed in place');
const blockNonce = seeded('block nonce', 24);
const body = Buffer.from(plainBody);
const tag = Buffer.alloc(sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES);
sodium.crypto_aead_xchacha20poly1305_ietf_encrypt_detached(body, tag, plainBody, place, null, blockNonce, earlier);

const vectors = {
  $comment: 'Made by packages/host/scripts/signer-vectors.ts (0743): the asks each signer answers as libsodium does. Not to be edited by hand.',
  keys: {
    ada: { secretKey: hex(ada.secretKey), publicKey: hex(ada.publicKey) },
    device: { secretKey: hex(device.secretKey), publicKey: devicePub },
    box: { secretKey: hex(boxSecret), publicKey: hex(boxPublic) },
  },
  signs,
  opens: [
    { sealed: hex(sealedTo(boxPublic, Buffer.from('a secret, sealed to the box key'))), plain: hex(Buffer.from('a secret, sealed to the box key')) },
    { sealed: hex(sealedTo(seeded('another box'), Buffer.from('sealed to another'))), plain: null },
  ],
  space: {
    workspace,
    space,
    later: { key: hex(later), id: epochId(later), lockbox: hex(sealedTo(boxPublic, later)) },
    earlier: { key: hex(earlier), id: epochId(earlier), ad: hex(backAd), sealedBack: hex(Buffer.concat([backNonce, aead(later, backNonce, earlier, backAd)])) },
    block: { place: hex(place), body: hex(body), nonce: hex(blockNonce), tag: hex(tag), plain: hex(plainBody) },
  },
};

const folder = fileURLToPath(new URL('../../../fixtures/signer/', import.meta.url));
mkdirSync(folder, { recursive: true });
writeFileSync(`${folder}vectors.json`, `${JSON.stringify(vectors, null, 2)}\n`);
console.log('fixtures/signer/vectors.json written');
