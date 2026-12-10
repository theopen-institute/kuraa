// Your identity in a vault a server keeps and cannot open (docs/decisions/0620-a-vault-the-server-cannot-open.md):
// the device's half. OPAQUE's client steps run here (or in the render page, where the host has no WebAssembly), so the
// password never leaves the device; the identity's key is sealed here, with a key from OPAQUE's export key, which the
// server never has. What is done with a key opened is the routes' (account-routes.ts), with the person's own functions.
import crypto from 'hypercore-crypto';
import { hkdf, openWith, randomBytes, sealWith } from './crypto.js';
import { HttpError } from './errors.js';
import { moveText, readEvent, resolve, type KeyEvent, type UnsignedMove } from './peers/kel.js';
import { opaqueSteps, type OpaqueRunner } from './peers/opaque.js';
import type { KeyPair } from './keys.js';
import { callAccount } from './serverAccount.js';

/** OPAQUE's key stretching for vaults, as the server says it (vaults.ts: VAULT_STRETCH). */
const STRETCH = 'memory-constrained' as const;
const SEALING = 'aes-256-gcm' as const;

/** What a vault opened gives: the identity's key, and what the server keeps with it. */
export interface VaultOpened {
  key: KeyPair;
  email: string;
  person: string;
  name: string;
  events: KeyEvent[];
  version: number;
  /** For a password or an address changed, a few minutes. */
  opened: string;
  openings: { at: number; for: string; device?: string }[];
  you?: unknown;
  /** The server's OPAQUE key, to know it again (`opaqueKey` kept with the account). */
  serverKey: string;
}

/** The key the identity's key is sealed with: from OPAQUE's export key, bound to the identity and the sealing's version. */
function sealingKey(exportKey: string, person: string, version: number): { key: Buffer; aad: Buffer } {
  const bound = `kuraa-vault/1\0${person}\0${version}`;
  return { key: hkdf('sha256', Buffer.from(exportKey, 'base64url'), '', bound, 32), aad: Buffer.from(bound, 'utf8') };
}

/** The identity's key (its secret half) sealed for a vault (base64url of nonce and sealed bytes). */
export function sealIdentity(exportKey: string, person: string, version: number, secretKey: Buffer): string {
  const { key, aad } = sealingKey(exportKey, person, version);
  const nonce = randomBytes(12);
  return Buffer.concat([nonce, sealWith(SEALING, key, nonce, secretKey, aad)]).toString('base64url');
}

/** A vault's key opened: its secret half, or null where it does not open with this export key. */
export function openIdentity(exportKey: string, person: string, version: number, sealed: string): Buffer | null {
  const { key, aad } = sealingKey(exportKey, person, version);
  const bytes = Buffer.from(sealed, 'base64url');
  if (bytes.length < 12 + 16) return null;
  return openWith(SEALING, key, bytes.subarray(0, 12), bytes.subarray(12), aad);
}

const wrong = () => new HttpError(400, 'That address and password do not match');

/**
 * A vault opened with its password: OPAQUE's login, then the key sealed in it opened here and checked to be the one the
 * server says (and, where `current` is given, the identity's key now as this device knows it: an older vault refused).
 * `pinned`: the server's OPAQUE key as this device first knew it; another refused. Refused alike for a wrong password
 * and an address without a vault.
 */
export async function openVault(o: { origin: string; email: string; person?: string; password: string; for: 'sign-in' | 'act' | 'move' | 'password' | 'check'; device?: string; current?: string; pinned?: string; opaque?: OpaqueRunner; begun?: (login: string) => void }): Promise<VaultOpened> {
  const steps = opaqueSteps(o.opaque);
  const { clientLoginState, startLoginRequest } = await steps.clientStartLogin({ password: o.password });
  const start = await callAccount<{ id: string; response: string }>(o.origin, '/vault/open/start', { email: o.email, ...(o.person ? { person: o.person } : {}), request: startLoginRequest, for: o.for, ...(o.device ? { device: o.device } : {}) });
  o.begun?.(start.id);
  const done = await steps.clientFinishLogin({ clientLoginState, loginResponse: start.response, password: o.password, keyStretching: STRETCH });
  if (!done) throw wrong();
  if (o.pinned && done.serverStaticPublicKey !== o.pinned) throw new HttpError(502, `${o.origin} is not the server your vault was made on`);
  const v = await callAccount<Omit<VaultOpened, 'key' | 'serverKey'> & { key: string; sealed: string }>(o.origin, '/vault/open/finish', { id: start.id, request: done.finishLoginRequest });
  const secret = typeof v.sealed === 'string' && typeof v.person === 'string' ? openIdentity(done.exportKey, v.person, v.version, v.sealed) : null;
  if (!secret || secret.length !== 64) throw new HttpError(502, `Your vault on ${o.origin} did not open: it is not sealed with this password`);
  const key = { publicKey: Buffer.from(secret.subarray(32)), secretKey: secret };
  const pub = key.publicKey.toString('hex');
  const events = Array.isArray(v.events) ? v.events.map(readEvent) : [];
  const state = events.length && !events.some((e) => !e) ? resolve(events as KeyEvent[], v.person) : null;
  if (pub !== v.key || !state || state.disputed || (state.current !== pub && !((v as { pending?: boolean }).pending && o.for === 'check'))) {
    throw new HttpError(502, `Your vault on ${o.origin} does not hold your identity’s key now`);
  }
  if (o.current && o.current !== pub) throw new HttpError(409, `Your vault on ${o.origin} holds a key your identity has moved from: it is out of date`);
  return { key, email: v.email, person: v.person, name: v.name, events: state.events, version: v.version, opened: v.opened, openings: Array.isArray(v.openings) ? v.openings : [], ...(v.you ? { you: v.you } : {}), serverKey: done.serverStaticPublicKey };
}

/**
 * A vault registered for a key (`key`, made for it): OPAQUE's registration, its key sealed, kept by the server until
 * the identity is moved to it (keepVault). The server's OPAQUE key, to know it again.
 */
async function register(o: { origin: string; password: string; person: string; version: number; secretKey: Buffer; start: Record<string, unknown>; finish: Record<string, unknown>; opaque?: OpaqueRunner }): Promise<string> {
  const steps = opaqueSteps(o.opaque);
  const { clientRegistrationState, registrationRequest } = await steps.startRegistration({ password: o.password });
  const start = await callAccount<{ id: string; response: string }>(o.origin, '/vault/register/start', { ...o.start, request: registrationRequest });
  const { registrationRecord, exportKey, serverStaticPublicKey } = await steps.finishRegistration({ clientRegistrationState, registrationResponse: start.response, password: o.password, keyStretching: STRETCH });
  const sealed = sealIdentity(exportKey, o.person, o.version, o.secretKey);
  await callAccount(o.origin, '/vault/register/finish', { ...o.finish, id: start.id, record: registrationRecord, sealed });
  return serverStaticPublicKey;
}

/**
 * Your identity moved into a vault (0454's Move…, the vault the new holder), from the device holding it: a key made for
 * the vault and sealed in it; the vault opened once, to show it opens; the move to its key made, signed by the identity's
 * key now (`offer`, moveOffer) and by the vault's; the server told, which keeps the vault for good. The move, for the
 * device to let its key go (movedAway), and what the vault gave when opened.
 */
export async function moveIntoVault(o: {
  origin: string;
  email: string;
  proof: string;
  password: string;
  person: { id: string; name: string; events: KeyEvent[] };
  offer: (to: string) => { move: UnsignedMove & { sig: string }; events: KeyEvent[] };
  you?: unknown;
  device?: string;
  opaque?: OpaqueRunner;
}): Promise<{ event: KeyEvent; opened: VaultOpened }> {
  const made = crypto.keyPair();
  const to = made.publicKey.toString('hex');
  const serverKey = await register({ origin: o.origin, password: o.password, person: o.person.id, ...(o.opaque ? { opaque: o.opaque } : {}), version: 1, secretKey: made.secretKey, start: { proof: o.proof }, finish: { key: to, events: o.person.events, name: o.person.name } });
  // Opened once, before anything moves: a vault that does not open with this password would lose the identity.
  const opened = await openVault({ origin: o.origin, email: o.email, password: o.password, for: 'check', pinned: serverKey, ...(o.device ? { device: o.device } : {}), ...(o.opaque ? { opaque: o.opaque } : {}) });
  if (!opened.key.secretKey.equals(made.secretKey)) throw new HttpError(502, `Your vault on ${o.origin} did not give back the key sealed in it`);
  const offer = o.offer(to);
  const { sig, ...unsigned } = offer.move;
  void sig;
  const event = readEvent({ ...offer.move, keySig: crypto.sign(moveText(unsigned as UnsignedMove), made.secretKey).toString('hex') });
  const after = event && resolve([...offer.events, event], o.person.id);
  if (!event || !after || after.disputed || after.current !== to) throw new HttpError(500, 'The move to your vault’s key does not follow your identity’s log');
  await callAccount(o.origin, '/vault/keep', { opened: opened.opened, events: after.events, ...(o.you ? { you: o.you } : {}) });
  return { event, opened: { ...opened, events: after.events, serverKey } };
}

/** A vault's password changed: opened with the old one a moment ago (`opened`), registered and sealed anew with the new. */
export async function changeVaultPassword(o: { origin: string; opened: VaultOpened; password: string; opaque?: OpaqueRunner }): Promise<string> {
  return register({ origin: o.origin, password: o.password, person: o.opened.person, version: o.opened.version + 1, secretKey: o.opened.key.secretKey, start: { opened: o.opened.opened }, finish: {}, ...(o.opaque ? { opaque: o.opaque } : {}) });
}
