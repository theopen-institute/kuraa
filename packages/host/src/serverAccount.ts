// An identity in a server's control (docs/decisions/0611-server-held-identities.md), as a device of its person's knows
// it: which server keeps it, by which address (`account.json` beside the person's file), and the server's account calls
// (`/auth/api/account/…`), asked over HTTPS (or of this computer, to try it out). What is done with what they answer is
// the routes' (http.ts), with the person's own key functions (peers/person.ts).
import { readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import { HttpError } from './errors.js';
import { writePrivate } from './keys.js';
import { accountGoneMessage, accountYouMessage, vaultOpeningsMessage } from './peers/records.js';
import { readPerson, withIdentityKey } from './peers/person.js';
import type { OpaqueRunner } from './peers/opaque.js';

/**
 * The server keeping this device's person's identity, and the address its account is by. `vault`: in a vault it cannot
 * open (0620), not an account; `opaqueKey`, the server's OPAQUE key as this device first knew it, another refused.
 */
export interface ServerAccount {
  server: string;
  email: string;
  vault?: true;
  opaqueKey?: string;
}

/** Where a device keeps which server keeps its person's identity: beside the person's file. */
export const accountFile = (personFile: string) => join(dirname(personFile), 'account.json');

/** The server keeping this device's person's identity; null where it is in their own control (or not here). */
export async function readAccount(personFile: string): Promise<ServerAccount | null> {
  try {
    const v = JSON.parse(await readFile(accountFile(personFile), 'utf8')) as Partial<ServerAccount>;
    if (typeof v.server !== 'string' || typeof v.email !== 'string') return null;
    return { server: v.server, email: v.email, ...(v.vault === true ? { vault: true as const } : {}), ...(typeof v.opaqueKey === 'string' ? { opaqueKey: v.opaqueKey } : {}) };
  } catch {
    return null;
  }
}

export const keepAccount = (personFile: string, a: ServerAccount) => writePrivate(accountFile(personFile), JSON.stringify(a));

/** The account's address as the server says it now, kept where another device of the person's changed it (0611). */
export async function keptAddress(personFile: string, account: ServerAccount, said: unknown): Promise<void> {
  if (typeof said === 'string' && said && said !== account.email) await keepAccount(personFile, { ...account, email: said });
}
export const forgetAccount = (personFile: string) => rm(accountFile(personFile), { force: true });

/** A server's address as typed (its domain, or https://…), as the origin its account calls are at; refused if it is not one. */
export function serverOrigin(address: unknown): string {
  try {
    if (typeof address !== 'string' || !address.trim()) throw new Error();
    const a = address.trim();
    const u = new URL(/^[a-z]+:\/\//i.test(a) ? a : `https://${a}`);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) throw new Error();
    return u.origin;
  } catch {
    throw new HttpError(400, 'The server’s address (kuraa.example.org, or https://…)');
  }
}

/** One of the server's account calls: its answer, or why not in its words (a status the page can say). */
export async function callAccount<T = Record<string, unknown>>(origin: string, call: string, body: unknown, ms = 30_000): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${origin}/auth/api/account${call}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  } catch (e) {
    throw new HttpError(502, `${origin} did not answer: ${(e as Error).message}`);
  }
  const answer = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    const status = [400, 401, 403, 404, 409, 429].includes(r.status) ? r.status : 502;
    throw new HttpError(status, typeof answer.error === 'string' ? answer.error : `${origin} answered ${r.status}`);
  }
  return answer as T;
}

/** What a server says of itself (`/auth/api/info`): its key, and whether it keeps accounts. */
export async function serverInfo(origin: string): Promise<{ key: string; name: string; accounts: unknown }> {
  let r: Response;
  try {
    r = await fetch(`${origin}/auth/api/info`, { signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new HttpError(502, `${origin} did not answer: ${(e as Error).message}`);
  }
  const v = (await r.json().catch(() => null)) as { key?: unknown; name?: unknown; accounts?: unknown } | null;
  if (!r.ok || !v || typeof v.key !== 'string') throw new HttpError(502, `${origin} is not a Kuraa server with a web side`);
  return { key: v.key, name: typeof v.name === 'string' ? v.name : origin, accounts: v.accounts ?? null };
}

/**
 * Your settings' workspace handed to the server keeping your identity (0611), signed with this device's key, which the
 * identity there vouched for: for your devices that sign in after this one, to take it from. Tried until the store is
 * open here (a first device founds it as its identity arrives), a few minutes at most; the server keeps the first.
 */
export function offerYou(o: { origin: string; email: string; source: () => Promise<unknown>; signing: () => Promise<{ publicKey: Buffer; secretKey: Buffer }>; log: (m: string) => void; everyMs?: number; tries?: number; vault?: { person: string; vouched: () => Promise<{ name: string; proof: string } | null> } }): Promise<boolean> {
  const every = o.everyMs ?? 5000;
  let left = o.tries ?? 36;
  return (async () => {
    while (left-- > 0) {
      const source = await o.source().catch(() => null);
      if (source && typeof source === 'object') {
        // Never the key what you share among your computers is sealed with (0206): that stays on them.
        const { seal: _seal, ...you } = source as Record<string, unknown>;
        void _seal;
        try {
          const { key: server } = await serverInfo(o.origin);
          const signing = await o.signing();
          const sig = crypto.sign(accountYouMessage(server, o.email, JSON.stringify(you)), signing.secretKey).toString('hex');
          const key = signing.publicKey.toString('hex');
          // To a vault (0620): with this device's vouch by the key in it, as the server keeps no list of devices.
          const v = o.vault && (await o.vault.vouched());
          if (o.vault && !v) throw new Error('this device has no vouch from your identity’s key now');
          if (o.vault && v) await callAccount(o.origin, '/vault/you', { email: o.email, person: o.vault.person, you, key, sig, vouch: v.proof, name: v.name });
          else await callAccount(o.origin, '/you', { email: o.email, you, key, sig });
          return true;
        } catch (e) {
          o.log(`your account: your settings' workspace was not handed to ${o.origin}: ${(e as Error).message}`);
          return false;
        }
      }
      await new Promise((done) => setTimeout(done, every).unref?.());
    }
    return false;
  })();
}

/** The header a request carries your account's password in (base64url of its UTF-8), for an act needing your identity's key. */
export const ACCOUNT_PASSWORD_HEADER = 'x-kuraa-account-password';

/**
 * Answer a request with your identity's key lent by the server keeping it (0611), where the request carries your
 * account's password (ACCOUNT_PASSWORD_HEADER): asked of the server, held for this request alone, never written, as a
 * line pasted is (withIdentityLine). Without the header, as it is.
 */
export async function accountLentFor<T>(headers: Record<string, string | string[] | undefined>, personFile: string, act: () => Promise<T>, opaque?: OpaqueRunner): Promise<T> {
  const given = headers[ACCOUNT_PASSWORD_HEADER];
  if (typeof given !== 'string' || !given) return act();
  const account = await readAccount(personFile);
  if (!account) throw new HttpError(400, 'No server keeps your identity: there is no account password to give');
  const password = Buffer.from(given, 'base64url').toString('utf8');
  const p = await readPerson(personFile);
  const person = p?.id;
  // In a vault (0620): opened here with the password, the key in it checked to be the identity's now, and held as a
  // key lent is.
  if (account.vault) {
    const { openVault } = await import('./vault.js');
    const opened = await openVault({ origin: account.server, email: account.email, password, for: 'act', ...(person ? { person } : {}), ...(p ? { current: p.publicKey.toString('hex') } : {}), ...(account.opaqueKey ? { pinned: account.opaqueKey } : {}), ...(opaque ? { opaque } : {}) });
    await keptAddress(personFile, account, opened.email);
    return withIdentityKey(opened.key.secretKey.toString('hex'), act);
  }
  const lent = await callAccount<{ key: string; email?: string }>(account.server, '/key', { email: account.email, password, ...(person ? { person } : {}) });
  if (typeof lent.key !== 'string') throw new HttpError(502, `${account.server} did not give your identity’s key`);
  await keptAddress(personFile, account, lent.email);
  return withIdentityKey(lent.key, act);
}

/**
 * A device removed (0433) told to the server keeping your identity (0611), signed by the identity's key in hand for the
 * removal: no longer among the devices it vouched for. Where no server keeps it, nothing; where the server cannot be
 * told, said in the log (the revocation stands all the same, and Move… back keeps no device removed).
 */
export async function tellDeviceGone(personFile: string, person: string, key: string, identity: { secretKey: Buffer }, log: (m: string) => void): Promise<void> {
  const account = await readAccount(personFile);
  // A vault keeps no list of devices (0620): nothing to tell.
  if (!account || account.vault) return;
  try {
    const { key: server } = await serverInfo(account.server);
    const sig = crypto.sign(accountGoneMessage(server, person, key), identity.secretKey).toString('hex');
    await callAccount(account.server, '/devices/forget', { email: account.email, person, key, sig });
  } catch (e) {
    log(`your account: ${account.server} was not told of a device removed: ${(e as Error).message}`);
  }
}

/** When a vault was opened, and for what (0620): the device's word, and its name where it gave one. */
export interface VaultOpening {
  at: number;
  for: string;
  device?: string;
}

/**
 * When your vault was opened, as the server keeping it says (0620), asked by this device: signed with its key, vouched
 * for by the key in the vault. Null where it cannot say just now (offline, or this device has no vouch from that key);
 * a few seconds at most, as Settings › You waits on it.
 */
export async function vaultOpenings(personFile: string, account: ServerAccount, o: { person: string; signing: { publicKey: Buffer; secretKey: Buffer }; vouched: { name: string; proof: string } | null }): Promise<VaultOpening[] | null> {
  if (!account.vault || !o.vouched) return null;
  try {
    const { key: server } = await serverInfo(account.server);
    const key = o.signing.publicKey.toString('hex');
    const at = Date.now();
    const sig = crypto.sign(vaultOpeningsMessage(server, o.person, key, at), o.signing.secretKey).toString('hex');
    const r = await callAccount<{ email?: unknown; openings?: unknown }>(account.server, '/vault/openings', { email: account.email, person: o.person, key, vouch: o.vouched.proof, name: o.vouched.name, at, sig }, 5000);
    await keptAddress(personFile, account, r.email);
    if (!Array.isArray(r.openings)) return null;
    return r.openings
      .filter((x): x is VaultOpening => !!x && typeof (x as VaultOpening).at === 'number' && typeof (x as VaultOpening).for === 'string')
      .map((x) => ({ at: x.at, for: x.for, ...(typeof x.device === 'string' ? { device: x.device } : {}) }));
  } catch {
    return null;
  }
}
