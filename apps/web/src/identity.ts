// A person's identity made and kept in the browser (docs/decisions/0174-keys-a-server-holds-change-no-one.md,
// step 2), for someone who only uses one: its log's events made here exactly as the host makes them
// (packages/host/src/peers/kel.ts), vouches signed here as the host signs them (records.ts), and the keys
// sealed by the passkey (WebAuthn's PRF extension) so the server keeps them only as it cannot read them.
//
// No framework, no Node: noble's Ed25519 and the browser's own WebCrypto.
import { getPublicKeyAsync, keygenAsync, signAsync } from '@noble/ed25519';
import { eventBody, eventHashText, identityIdText, nextDigestText, vouchText, type Inception, type KeyEvent, type Rotation, type UnsignedEvent } from '@kuraa-writer/kernel';
import { revokeKeyText as revokeKeyTextOf } from '@kuraa-writer/kernel/signed';
import { base64url, fromBase64url, hex, unhex } from './bytes.js';

/** A key pair as the host keeps keys (libsodium's layout): the secret half is the seed then the public half, hex. */
export interface KeyHex {
  publicKey: string;
  secretKey: string;
}

// The events, and the texts they sign and are hashed by: the kernel's, as the host's (0339).
export type { Inception, KeyEvent, Rotation };

const utf8 = (s: string) => new TextEncoder().encode(s);

/** A new key pair, from the browser's own random numbers. */
export async function newKey(): Promise<KeyHex> {
  const { secretKey, publicKey } = await keygenAsync();
  return { publicKey: hex(publicKey), secretKey: hex(secretKey) + hex(publicKey) };
}

/** A key pair from its secret half (the seed, or the seed and the public half), checked. */
export async function keyFromSecret(secret: string): Promise<KeyHex> {
  if (!/^[0-9a-f]{64}([0-9a-f]{64})?$/.test(secret)) throw new Error('Not a key');
  const seed = secret.slice(0, 64);
  const publicKey = hex(await getPublicKeyAsync(unhex(seed)));
  if (secret.length === 128 && secret.slice(64) !== publicKey) throw new Error('Not a key');
  return { publicKey, secretKey: seed + publicKey };
}

/** An Ed25519 signature over bytes, hex, as hypercore-crypto's `sign` makes it. */
export async function sign(message: Uint8Array, key: KeyHex): Promise<string> {
  return hex(await signAsync(message, unhex(key.secretKey.slice(0, 64))));
}

/** What revoking a key signs (records.ts, revokeKeyMessage): here, by the key itself, as its browser signs out (0454). */
export const revokeKeyText = (key: string): Uint8Array => new TextEncoder().encode(revokeKeyTextOf(key));

async function sha256(s: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(s))));
}

// The identity's log, as kel.ts makes it: the same texts (the kernel's), hashed and signed here ------------

type Unsigned = UnsignedEvent;
const body = eventBody;

export const nextDigest = (key: string) => sha256(nextDigestText(key));
export const eventHash = (e: KeyEvent) => sha256(eventHashText(e));
export const identityId = (icp: Inception) => sha256(identityIdText(icp));

async function signed<T extends KeyEvent>(e: Omit<T, 'sig'>, key: KeyHex): Promise<T> {
  return { ...e, sig: await sign(utf8(body(e as Unsigned)), key) } as T;
}

/** A new identity's first event: `key` its key, committed to `recovery` (kept apart: the recovery key). */
export async function incept(key: KeyHex, recoveryPublic: string, at = Date.now()): Promise<Inception> {
  return signed<Inception>({ v: 1, t: 'icp', key: key.publicKey, next: await nextDigest(recoveryPublic), at }, key);
}

/**
 * Replace an identity's key with its recovery key (which becomes its key), committed to the next recovery key,
 * keeping `keep` as the person's signing keys. Refused if `recovery` is not the key the log's last event
 * committed to. The host checks the whole log again (kel.ts resolve).
 */
export async function rotate(log: KeyEvent[], recovery: KeyHex, nextRecoveryPublic: string, keep: string[], at = Date.now()): Promise<Rotation> {
  const first = log[0];
  const last = log[log.length - 1];
  if (!first || first.t !== 'icp' || !last) throw new Error('Not an identity');
  if ((await nextDigest(recovery.publicKey)) !== last.next) throw new Error('This recovery key is not the one this identity is waiting for (another identity’s, or one used already)');
  const clean = [...new Set(keep)].filter((k) => /^[0-9a-f]{64}$/.test(k)).sort();
  return signed<Rotation>({ v: 1, t: 'rot', id: await identityId(first), seq: last.t === 'icp' ? 1 : last.seq + 1, prior: await eventHash(last), key: recovery.publicKey, next: await nextDigest(nextRecoveryPublic), keep: clean, at }, recovery);
}

// Vouching, as records.ts and person.ts sign it ----------------------------------

/** What an identity signs (and the key itself) to say a signing key is theirs; `held`: by a server (0174). */
export const vouchMessage = (key: string, person: string, name: string, held = false) => utf8(vouchText(key, person, name, held));

/** An identity's word that a key is theirs, as person.ts's Vouched: what a seat keeps, and says in each workspace. */
export interface Vouched {
  id: string;
  name: string;
  personKey: string;
  events: KeyEvent[];
  proof: string;
  held?: true;
}

/** Vouch, as this identity (its key now, `identity`), for a key held elsewhere. */
export async function vouchFor(identity: KeyHex, id: string, events: KeyEvent[], name: string, key: string, held = false): Promise<Vouched> {
  return { id, name, personKey: identity.publicKey, events, proof: await sign(vouchMessage(key, id, name, held), identity), ...(held ? { held: true as const } : {}) };
}

/** A present key's vouch, signed by the identity and by the key itself: a vouch record's `proof` and `keyProof`. */
export async function vouchPresent(identity: KeyHex, id: string, events: KeyEvent[], name: string, present: KeyHex): Promise<Vouched & { key: string; keyProof: string }> {
  const m = vouchMessage(present.publicKey, id, name);
  return { ...(await vouchFor(identity, id, events, name, present.publicKey)), key: present.publicKey, keyProof: await sign(m, present) };
}

// Sealed by the passkey ------------------------------------------------------------

/**
 * What a browser keeps sealed on the server: its present key, whose it is, and the identity's key where the identity
 * is in the browser (someone who only uses one); not, where it is on their computer (the Kuraa app).
 */
export interface Unsealed {
  v: 1;
  id: string;
  identity?: string;
  present: string;
}

/** A sealing, as the server keeps it: for one passkey (its credential's ID), base64url. */
export interface Sealed {
  v: 1;
  iv: string;
  ct: string;
}


/** The PRF input every passkey is asked with: the same for all, as the secret is the authenticator's. */
export const PRF_SALT = utf8('kuraa-vault/1\0'.padEnd(32, '\0'));

/** The key a passkey's PRF output seals with: HKDF-SHA-256 to AES-GCM. */
export async function sealingKey(prf: ArrayBuffer | Uint8Array): Promise<CryptoKey> {
  const raw = await crypto.subtle.importKey('raw', new Uint8Array(prf).slice(), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: utf8('kuraa-vault'), info: utf8('kuraa-vault/1') }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(key: CryptoKey, what: Unsealed): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8(JSON.stringify(what))));
  return { v: 1, iv: base64url(iv), ct: base64url(ct) };
}

export async function unseal(key: CryptoKey, sealed: Sealed): Promise<Unsealed> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64url(sealed.iv) }, key, fromBase64url(sealed.ct)).catch(() => {
    throw new Error('This passkey does not open your keys here');
  });
  const v = JSON.parse(new TextDecoder().decode(pt)) as Unsealed;
  if (!isUnsealed(v)) throw new Error('Your keys here are damaged');
  return v;
}

export const isUnsealed = (v: unknown): v is Unsealed => {
  const x = v as Partial<Unsealed> | null;
  return !!x && x.v === 1 && typeof x.id === 'string' && typeof x.present === 'string' && (x.identity === undefined || typeof x.identity === 'string');
};

// Sealed for another browser (0174, step 3) ----------------------------------------
//
// Approving a browser from one signed in, the keys go to it sealed for a one-time key it made (ECDH P-256, then
// HKDF-SHA-256 to AES-GCM), the server passing them on unread. Since 0473 (M6) the identity alone, where the approving
// browser holds it: the browser approved has a present key of its own, which the identity vouches for, so signing one
// out revokes nothing of the other's. (A page from before sealed its own present key too: still taken.)

/** Keys sealed for another browser: whose, and the identity's key; a present key only from a page from before 0473. */
export interface GivenKeys {
  v: 1;
  id: string;
  identity?: string;
  present?: string;
}

/** A one-time key pair for keys to be sealed for: its public half to give (raw, base64url). */
export async function newBox(): Promise<{ publicKey: string; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey', 'deriveBits']);
  return { publicKey: base64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), privateKey: pair.privateKey };
}

/** Keys sealed for another browser's one-time key, and the public half of this side's. */
export interface Boxed {
  v: 1;
  from: string;
  iv: string;
  ct: string;
}

async function boxKey(mine: CryptoKey, theirs: string): Promise<CryptoKey> {
  const pub = await crypto.subtle.importKey('raw', fromBase64url(theirs), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = await crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, mine, { name: 'HKDF' }, false, ['deriveKey']).catch(async () => {
    // Some engines derive bits, not an HKDF key, from ECDH: the same secret either way.
    const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, mine, 256);
    return crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  });
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: utf8('kuraa-box'), info: utf8('kuraa-box/1') }, shared, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Seal keys for a browser's one-time key (`to`, as it gave it). */
export async function sealFor(to: string, what: GivenKeys): Promise<Boxed> {
  const mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey', 'deriveBits']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await boxKey(mine.privateKey, to), utf8(JSON.stringify(what))));
  return { v: 1, from: base64url(new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey))), iv: base64url(iv), ct: base64url(ct) };
}

/** Open keys sealed for this browser's one-time key. */
export async function openBox(privateKey: CryptoKey, boxed: Boxed): Promise<GivenKeys> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64url(boxed.iv) }, await boxKey(privateKey, boxed.from), fromBase64url(boxed.ct)).catch(() => {
    throw new Error('The keys sent to this browser could not be opened: approve it again');
  });
  const v = JSON.parse(new TextDecoder().decode(pt)) as unknown;
  const x = v as Partial<GivenKeys> | null;
  if (!x || x.v !== 1 || typeof x.id !== 'string' || (x.identity !== undefined && typeof x.identity !== 'string') || (x.present !== undefined && typeof x.present !== 'string')) {
    throw new Error('The keys sent to this browser are damaged');
  }
  return { v: 1, id: x.id, ...(x.identity ? { identity: x.identity } : {}), ...(x.present ? { present: x.present } : {}) };
}

/** The passkey asked for its PRF secret (it signs nothing here: the secret is all that is wanted). */
export async function prfOf(credential: PublicKeyCredential): Promise<ArrayBuffer | null> {
  const ext = credential.getClientExtensionResults() as { prf?: { results?: { first?: ArrayBuffer } } };
  return ext.prf?.results?.first ?? null;
}

/**
 * Ask a passkey for this site for its PRF secret: the person's touch, fingerprint or screen lock. `allow`: the
 * credentials that may answer (those with keys sealed here); null where the passkey has no PRF.
 */
export async function unlock(allow: string[]): Promise<{ credential: string; prf: ArrayBuffer } | null> {
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      userVerification: 'required',
      allowCredentials: allow.map((id) => ({ type: 'public-key' as const, id: fromBase64url(id) })),
      extensions: { prf: { eval: { first: PRF_SALT } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!cred) return null;
  const prf = await prfOf(cred);
  return prf ? { credential: cred.id, prf } : null;
}
