// A person's identity made and kept in the browser (docs/decisions/0174-keys-a-server-holds-change-no-one.md,
// step 2), for someone who only uses one: its log's events made here exactly as the host makes them
// (packages/host/src/peers/kel.ts), vouches signed here as the host signs them (records.ts), and the keys
// sealed by the passkey (WebAuthn's PRF extension) so the server keeps them only as it cannot read them.
//
// No framework, no Node: noble's Ed25519 and the browser's own WebCrypto.
import { getPublicKeyAsync, keygenAsync, signAsync } from '@noble/ed25519';

/** A key pair as the host keeps keys (libsodium's layout): the secret half is the seed then the public half, hex. */
export interface KeyHex {
  publicKey: string;
  secretKey: string;
}

export interface Inception { v: 1; t: 'icp'; key: string; next: string; at: number; sig: string }
export interface Rotation { v: 1; t: 'rot'; id: string; seq: number; prior: string; key: string; next: string; keep: string[]; at: number; sig: string }
export type KeyEvent = Inception | Rotation;

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));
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

async function sha256(s: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(s))));
}

// The identity's log, as kel.ts makes it ---------------------------------------

type Unsigned = Omit<Inception, 'sig'> | Omit<Rotation, 'sig'>;

function body(e: Unsigned): string {
  if (e.t === 'icp') return ['kuraa-identity', e.v, e.t, e.key, e.next, e.at].join('\0');
  return ['kuraa-identity', e.v, e.t, e.id, e.seq, e.prior, e.key, e.next, e.keep.join(','), e.at].join('\0');
}

export const nextDigest = (key: string) => sha256(`kuraa-next\0${key}`);
export const eventHash = (e: KeyEvent) => sha256(`${body(e)}\0${e.sig}`);
export const identityId = (icp: Inception) => sha256(`kuraa-identity-id\0${body(icp)}`);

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
export const vouchMessage = (key: string, person: string, name: string, held = false) => utf8(`${held ? 'kuraa-vouch-held' : 'kuraa-vouch'}\0${key}\0${person}\0${name}`);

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

const b64 = (b: Uint8Array) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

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
  return { v: 1, iv: b64(iv), ct: b64(ct) };
}

export async function unseal(key: CryptoKey, sealed: Sealed): Promise<Unsealed> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, key, unb64(sealed.ct)).catch(() => {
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
// HKDF-SHA-256 to AES-GCM), the server passing them on unread.

/** A one-time key pair for keys to be sealed for: its public half to give (raw, base64url). */
export async function newBox(): Promise<{ publicKey: string; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey', 'deriveBits']);
  return { publicKey: b64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), privateKey: pair.privateKey };
}

/** Keys sealed for another browser's one-time key, and the public half of this side's. */
export interface Boxed {
  v: 1;
  from: string;
  iv: string;
  ct: string;
}

async function boxKey(mine: CryptoKey, theirs: string): Promise<CryptoKey> {
  const pub = await crypto.subtle.importKey('raw', unb64(theirs), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = await crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, mine, { name: 'HKDF' }, false, ['deriveKey']).catch(async () => {
    // Some engines derive bits, not an HKDF key, from ECDH: the same secret either way.
    const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, mine, 256);
    return crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  });
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: utf8('kuraa-box'), info: utf8('kuraa-box/1') }, shared, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Seal keys for a browser's one-time key (`to`, as it gave it). */
export async function sealFor(to: string, what: Unsealed): Promise<Boxed> {
  const mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey', 'deriveBits']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await boxKey(mine.privateKey, to), utf8(JSON.stringify(what))));
  return { v: 1, from: b64(new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey))), iv: b64(iv), ct: b64(ct) };
}

/** Open keys sealed for this browser's one-time key. */
export async function openBox(privateKey: CryptoKey, boxed: Boxed): Promise<Unsealed> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(boxed.iv) }, await boxKey(privateKey, boxed.from), unb64(boxed.ct)).catch(() => {
    throw new Error('The keys sent to this browser could not be opened: approve it again');
  });
  const v = JSON.parse(new TextDecoder().decode(pt)) as unknown;
  if (!isUnsealed(v)) throw new Error('The keys sent to this browser are damaged');
  return v;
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
      allowCredentials: allow.map((id) => ({ type: 'public-key' as const, id: unb64(id) })),
      extensions: { prf: { eval: { first: PRF_SALT } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!cred) return null;
  const prf = await prfOf(cred);
  return prf ? { credential: cred.id, prf } : null;
}
