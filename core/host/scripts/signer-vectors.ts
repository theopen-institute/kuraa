// The signers' shared test vectors (0743, step 2): asks and their answers as libsodium makes them, which the signer inside
// the host (core/host/test/signerVectors.test.ts) and the app's (core/signer/tests/vectors.rs) are each checked
// against. Made again only where an ask is added: `pnpm exec tsx core/host/scripts/signer-vectors.ts` writes
// dev/tests/fixtures/signer/vectors.json. What is random in it (a sealed box's own key, a nonce) is made once and kept.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import sodium from 'sodium-universal';
import { actPermits, actWords, type ActSaid } from '../src/signerActs.js';
import { ml_kem768_x25519 as xwing } from '@noble/post-quantum/hybrid.js';
import { lockboxPurpose, xwingPublicOf, xwingSeal } from '../src/signerCore.js';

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
// Another device of Ada's, whose word names its X-Wing key (0755).
const phone = signingKey('phone');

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
  { role: 'device', key: 'device', message: nul('kuraa-xwing-key', devicePub, 'x'), ok: true },
  { role: 'device', key: 'device', message: nul('kuraa-xwing-key', hex(ada.publicKey), 'x'), ok: false },
  { role: 'identity', key: 'ada', message: nul('kuraa-xwing', devicePub, 'id', 'x', '1', 'p'), ok: true },
  { role: 'identity', key: 'ada', message: nul('kuraa-xwing-key', devicePub, 'x'), ok: false },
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

// An X-Wing key (0755), and what was sealed to it `xwing-2` for a purpose (0802), its randomness drawn once and kept.
const xwingSecret = seeded('xwing');
const xwingPublic = xwingPublicOf(xwingSecret);
const drawnFor = (label: string) => ({ kem: Buffer.concat([seeded(`${label} kem`), seeded(`${label} kem 2`)]), nonce: seeded(`${label} nonce`, 24) });
const xwingSealed = (publicKey: Buffer, plain: Buffer, label: string, purpose: string): Buffer => xwingSeal(publicKey, plain, purpose, drawnFor(label));
// What was sealed `xwing-1` before 0802 (bound to the constant `kuraa-xwing-1` alone), made here, as nothing in the host
// seals so now: both signers open it as a lockbox, and only so (0971), for good (0754).
function xwingSealedBefore(publicKey: Buffer, plain: Buffer, label: string): Buffer {
  const { kem, nonce } = drawnFor(label);
  const { cipherText, sharedSecret } = xwing.encapsulate(publicKey, kem);
  const sealed = Buffer.alloc(plain.length + sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES);
  sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(sealed, plain, Buffer.from('kuraa-xwing-1'), null, nonce, Buffer.from(sharedSecret));
  return Buffer.concat([Buffer.from(cipherText), nonce, sealed]);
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

// The identity's acts (step 5): what each says in its dialog, and whether its key signs a message for it, `own` the
// device's own signing keys (the signer's: those it holds that no act holds).
const other = hex(seeded('another device'));
const newKey = hex(seeded('a new key'));
const acts: { act: ActSaid; words?: string; checks: { message: string; permits: boolean }[] }[] = [
  { act: { t: 'own', what: 'say your name, Ada, in your workspaces' }, checks: [] },
  { act: { t: 'add', name: 'Ada’s\u0007 iPhone', key: other }, checks: [] },
  { act: { t: 'move', name: 'kuraa.example', key: newKey }, checks: [] },
  { act: { t: 'remove', name: 'old laptop', key: other }, checks: [] },
  { act: { t: 'owner', name: 'Bo', to: other }, checks: [] },
  { act: { t: 'owner', name: 'Ada', to: 'l:0123456789abcdef' }, checks: [] },
  { act: { t: 'server', server: 'kuraa.example', what: 'invite cy@example.org' }, checks: [] },
  { act: { t: 'server-device', server: 'kuraa.example' }, checks: [] },
];
const messages = {
  ownStatement: nul('kuraa-device-2', devicePub, 'id', 'Ada', 'box', '', '', '1'),
  otherStatement: nul('kuraa-device-2', other, 'id', 'Ada', 'box', '', '', '1'),
  otherVouch: nul('kuraa-vouch', other, 'id', 'Ada'),
  otherName: nul('kuraa-key-name', other, 'id', 'Ada’s iPhone', ''),
  revokeOther: nul('kuraa-revoke-key', other),
  revokeOwn: nul('kuraa-revoke-key', devicePub),
  goneOther: nul('kuraa-account-gone', 'server', 'id', other),
  // A workspace handed on (0979): to an identity, or by a link for one person.
  handOther: nul('kuraa-handover', 'ws', 'genesis', other, '1', devicePub),
  handNew: nul('kuraa-handover', 'ws', 'genesis', newKey, '1', devicePub),
  handLink: nul('kuraa-handover', 'ws', 'genesis', 'l:0123456789abcdef', '2', devicePub),
  moveToNew: nul('kuraa-identity', '1', 'mov', 'id', '2', 'prior', hex(ada.publicKey), newKey, 'next', '', '0'),
  moveElsewhere: nul('kuraa-identity', '1', 'mov', 'id', '2', 'prior', hex(ada.publicKey), other, 'next', '', '0'),
  rotation: nul('kuraa-identity', '1', 'rot', 'id', '2', 'prior', newKey, 'next', '', '0'),
  serverAs: Buffer.concat([Buffer.from('kuraa-server-add/1\0as\0'), seeded('handshake'), Buffer.from('Ada')]),
  policy: nul('kuraa-policy', 'x'),
  // An X-Wing key named (0755): with the device's own word for it, in any act; with another key's word, in none.
  xwingSaid: nul('kuraa-xwing', hex(phone.publicKey), 'id', hex(xwingPublic), '1', signed(phone, nul('kuraa-xwing-key', hex(phone.publicKey), hex(xwingPublic)))),
  // The person's own sealing key named (1041): in any act; not with a number that is none, or a key that is none.
  personKey: nul('kuraa-person-key', 'a'.repeat(64), hex(xwingPublic), '1766700000000'),
  personKeyNoNumber: nul('kuraa-person-key', 'a'.repeat(64), hex(xwingPublic), '0'),
  personKeyNoKey: nul('kuraa-person-key', 'a'.repeat(64), 'b'.repeat(64), '1'),
  personKeyWithout: nul('kuraa-person-key', 'a'.repeat(64), hex(xwingPublic), '2', `${'c'.repeat(64)},${'d'.repeat(64)}`),
  personKeyWithoutNoKey: nul('kuraa-person-key', 'a'.repeat(64), hex(xwingPublic), '2', `${'c'.repeat(64)},x`),
  xwingNotSaid: nul('kuraa-xwing', hex(phone.publicKey), 'id', hex(xwingPublic), '1', signed(device, nul('kuraa-xwing-key', hex(phone.publicKey), hex(xwingPublic)))),
};
const own = (k: string) => k === devicePub;
for (const a of acts) {
  a.words = actWords(a.act);
  a.checks = Object.values(messages).map((m) => ({ message: hex(m), permits: actPermits(a.act, m, own) }));
}

const vectors = {
  $comment: 'Made by core/host/scripts/signer-vectors.ts (0743): the asks each signer answers as libsodium does. Not to be edited by hand.',
  keys: {
    ada: { secretKey: hex(ada.secretKey), publicKey: hex(ada.publicKey) },
    device: { secretKey: hex(device.secretKey), publicKey: devicePub },
    box: { secretKey: hex(boxSecret), publicKey: hex(boxPublic) },
    xwing: { secretKey: hex(xwingSecret), publicKey: hex(xwingPublic) },
  },
  signs,
  acts,
  opens: [
    { sealed: hex(sealedTo(boxPublic, Buffer.from('a secret, sealed to the box key'))), plain: hex(Buffer.from('a secret, sealed to the box key')) },
    { sealed: hex(sealedTo(seeded('another box'), Buffer.from('sealed to another'))), plain: null },
  ],
  // Each opened for `purpose` (0802): what was sealed for it, to this key, alone; `xwing-1` from before, for none (0971:
  // only a lockbox, whose key stays in the signer).
  xwingOpens: [
    { purpose: 'kuraa-settings-key', sealed: hex(xwingSealed(xwingPublic, Buffer.from('a secret, sealed to the X-Wing key'), 'open', 'kuraa-settings-key')), plain: hex(Buffer.from('a secret, sealed to the X-Wing key')) },
    { purpose: 'kuraa-server-device-vault', sealed: hex(xwingSealed(xwingPublic, Buffer.from('sealed for a settings key'), 'purpose', 'kuraa-settings-key')), plain: null },
    { purpose: 'kuraa-settings-key', sealed: hex(xwingSealed(xwingPublicOf(seeded('another xwing')), Buffer.from('sealed to another'), 'other', 'kuraa-settings-key')), plain: null },
    { purpose: 'kuraa-server-device-vault', sealed: hex(xwingSealedBefore(xwingPublic, Buffer.from('sealed xwing-1, before'), 'before')), plain: null },
  ],
  space: {
    workspace,
    space,
    later: {
      key: hex(later), id: epochId(later), lockbox: hex(sealedTo(boxPublic, later)),
      xwingLockbox: hex(xwingSealed(xwingPublic, later, 'lockbox', lockboxPurpose(epochId(later)))),
      // Sealed for another epoch's lockbox: opens as this one's for neither signer (0802).
      xwingLockboxElsewhere: hex(xwingSealed(xwingPublic, later, 'elsewhere', lockboxPurpose(epochId(earlier)))),
      xwingLockboxBefore: hex(xwingSealedBefore(xwingPublic, later, 'lockbox before')),
    },
    earlier: { key: hex(earlier), id: epochId(earlier), ad: hex(backAd), sealedBack: hex(Buffer.concat([backNonce, aead(later, backNonce, earlier, backAd)])) },
    block: { place: hex(place), body: hex(body), nonce: hex(blockNonce), tag: hex(tag), plain: hex(plainBody) },
  },
};

const folder = fileURLToPath(new URL('../../../dev/tests/fixtures/signer/', import.meta.url));
mkdirSync(folder, { recursive: true });
writeFileSync(`${folder}vectors.json`, `${JSON.stringify(vectors, null, 2)}\n`);
console.log('dev/tests/fixtures/signer/vectors.json written');
