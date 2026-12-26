// An identity in a server's control (docs/decisions/0611-server-held-identities.md), as a device of its person's knows
// it: which server keeps it, by which address (`account.json` beside the person's file), and the server's account calls
// (`/auth/api/account/…`), asked over HTTPS (or of this computer, to try it out). What is done with what they answer is
// the routes' (http.ts), with the person's own key functions (peers/person.ts).
import { readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import type { AccountAct } from '@kuraa-writer/kernel/account';
import { openSealedTo, xwingKeys } from './boxKey.js';
import { HttpError } from './base/errors.js';
import { writePrivate } from './base/keys.js';
import { accountAskMessage, accountGivenMessage, accountGoneMessage, accountYouMessage, serverInfoMessage } from './peers/index.js';
import { setsOf, type SetForYou } from './serverSets.js';
import { signHex, type SigningKey } from './signer.js';

/** The server keeping this device's person's identity, and the address its account is by. */
export interface ServerAccount {
  server: string;
  email: string;
  /** The server's key, as it first proved it (0709): another said by its page later is refused. */
  key?: string;
}

/** Where a device keeps which server keeps its person's identity: beside the person's file. */
export const accountFile = (personFile: string) => join(dirname(personFile), 'account.json');

/** The server keeping this device's person's identity; null where it is in their own control (or not here). */
export async function readAccount(personFile: string): Promise<ServerAccount | null> {
  try {
    const v = JSON.parse(await readFile(accountFile(personFile), 'utf8')) as Partial<ServerAccount>;
    if (typeof v.server !== 'string' || typeof v.email !== 'string') return null;
    return { server: v.server, email: v.email, ...(typeof v.key === 'string' && /^[0-9a-f]{64}$/.test(v.key) ? { key: v.key } : {}) };
    // eslint-disable-next-line kuraa/read-not-absent -- acts fail closed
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

/**
 * A server's address as typed (its domain, or https://…), as the origin its page and account calls are at: https, or
 * http on this computer alone (to try it out); refused if it is not one. The one way an address is read (0713).
 */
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
export async function callAccount<T = Record<string, unknown>>(origin: string, call: string, body: unknown, ms = 30_000, stop?: AbortSignal): Promise<T> {
  let r: Response;
  const signal = stop ? AbortSignal.any([AbortSignal.timeout(ms), stop]) : AbortSignal.timeout(ms);
  try {
    r = await fetch(`${origin}/auth/api/account${call}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) {
    throw new HttpError(502, `${origin} did not answer: ${(e as Error).message}`);
  }
  const answer = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  // An answer held (0698) says a failure while held in its body, its status sent before.
  if (r.ok && typeof answer.error === 'string') throw new HttpError(502, answer.error);
  if (!r.ok) {
    const status = [400, 401, 403, 404, 409, 429].includes(r.status) ? r.status : 502;
    throw new HttpError(status, typeof answer.error === 'string' ? answer.error : `${origin} answered ${r.status}`);
  }
  return answer as T;
}

/**
 * The workspaces the server keeping your identity gives you (0698), as this device asks, signing with its key the server
 * vouched for: each a link bound to that key, or that you are in; with the answer's digest. Asked with `wait` and
 * `since` (the digest last had), the server holds its answer until there is something new, or the wait ends. Null from a
 * server that keeps no accounts.
 */
export async function givenFrom(
  origin: string, serverKey: string, email: string, signing: SigningKey,
  o: { wait?: number; since?: string; signal?: AbortSignal; failed?: string[] } = {},
): Promise<{ given: unknown[]; sets: SetForYou | null; digest: string } | null> {
  const at = Date.now();
  const sig = signHex('device', signing, accountGivenMessage(serverKey, email, at));
  try {
    const held = o.wait ? { wait: o.wait, ...(o.since ? { since: o.since } : {}) } : {};
    // The workspaces whose link the workspace refused (0702, low): the server drops each and hands another.
    const failed = o.failed?.length ? { failed: o.failed } : {};
    const r = await callAccount<{ given?: unknown; sets?: unknown; digest?: unknown }>(origin, '/given', { email, key: signing.publicKey.toString('hex'), at, sig, ...held, ...failed }, (o.wait ?? 0) + 30_000, o.signal);
    // With what it sets for you (0699).
    return Array.isArray(r.given) ? { given: r.given, sets: setsOf(r.sets), digest: typeof r.digest === 'string' ? r.digest : '' } : null;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
}

/**
 * What a server's sign-in page says of it (`/auth/api/info`), its key proven (0709) and, where one is known for it, that
 * one: its key, its name, whether it keeps accounts, and where it listens on the DHT (0702; null where it says none). The
 * one way it is asked (0713), for its accounts and to make it one of your devices (serverDevice.ts).
 */
export async function serverInfo(origin: string, known?: string): Promise<{ key: string; name: string; accounts: unknown; at: string | null }> {
  let r: Response;
  try {
    r = await fetch(`${origin}/auth/api/info`, { signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new HttpError(502, `${origin} did not answer: ${(e as Error).message}`);
  }
  const v = (await r.json().catch(() => null)) as { key?: unknown; name?: unknown; accounts?: unknown; at?: unknown; proof?: unknown } | null;
  if (!r.ok || !v || typeof v.key !== 'string') throw new HttpError(502, `${origin} is not a Kuraa server’s sign-in page`);
  const key = provenKey(origin, v, known);
  const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 200) : new URL(origin).hostname;
  return { key, name, accounts: v.accounts ?? null, at: typeof v.at === 'string' && /^[0-9a-f]{64}$/.test(v.at) ? v.at : null };
}

/**
 * The key a server's sign-in page names (`/auth/api/info`), where it proves it (0709: signed by it, with the page's origin
 * and where it listens) and is the one known for it, if one is. Refused otherwise: a page naming a key it does not hold,
 * or another than the server's it was first, may not be that server.
 */
export function provenKey(origin: string, v: { key?: unknown; at?: unknown; proof?: unknown }, known?: string): string {
  const key = typeof v.key === 'string' && /^[0-9a-f]{64}$/.test(v.key) ? v.key : null;
  const at = typeof v.at === 'string' ? v.at : '';
  if (!key) throw new HttpError(502, `${origin} is not a Kuraa server’s sign-in page`);
  if (typeof v.proof !== 'string' || !/^[0-9a-f]{128}$/.test(v.proof)) throw new HttpError(409, `${origin} could not prove its key. It is older than this app, or not a Kuraa server.`);
  if (!crypto.verify(serverInfoMessage(origin, key, at), Buffer.from(v.proof, 'hex'), Buffer.from(key, 'hex'))) throw new HttpError(502, `${origin} is not the server it says it is`);
  if (known && known !== key) throw new HttpError(409, `${origin} answers with a different key than before, so it may not be that server. If its owner replaced it, sign in to it again.`);
  return key;
}

/** What the server keeping your identity says of itself (`serverInfo`), its key pinned as it first proved it (0709). */
export async function accountServerInfo(personFile: string, account: ServerAccount): Promise<{ key: string; name: string; accounts: unknown }> {
  const info = await serverInfo(account.server, account.key);
  if (!account.key) await keepAccount(personFile, { ...account, key: info.key });
  return info;
}

/**
 * Your settings' workspace handed to the server keeping your identity (0611), signed with this device's key, which the
 * identity there vouched for: for your devices that sign in after this one, to take it from. Tried until the store is
 * open here (a first device founds it as its identity arrives), a few minutes at most; the server keeps the first.
 */
export function offerYou(o: { origin: string; email: string; source: () => Promise<unknown>; signing: () => Promise<SigningKey>; log: (m: string) => void; everyMs?: number; tries?: number }): Promise<boolean> {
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
          const at = Date.now();
          const sig = signHex('device', signing, accountYouMessage(server, o.email, JSON.stringify(you), at));
          const key = signing.publicKey.toString('hex');
          await callAccount(o.origin, '/you', { email: o.email, you, key, at, sig });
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

/**
 * Your settings' workspace handed again to the server keeping your identity, where one does, as its secret was made
 * anew (0702, M11: a device removed as lost), so the devices that sign in after find the others; in the background.
 */
export async function handYouAgain(o: { personFile: string; source: () => Promise<unknown>; signing: () => Promise<SigningKey>; log: (m: string) => void }): Promise<void> {
  const account = await readAccount(o.personFile).catch(() => null);
  if (account) void offerYou({ origin: account.server, email: account.email, source: o.source, signing: o.signing, log: o.log, tries: 12 });
}

/**
 * The header a request carries a grant in (0643), for an act needing your identity's key: the ask, the code the server's
 * page showed and the secret the app kept, joined by dots (each of letters, digits, `-` and `_`).
 */
export const ACCOUNT_GRANT_HEADER = 'x-kuraa-account-grant';

/** A grant as the header carries it; null where it is not one. Its code six digits (0694). */
export function grantOf(given: unknown): { ask: string; code: string; secret: string } | null {
  if (typeof given !== 'string' || given.length > 400) return null;
  const [ask, code, secret, ...more] = given.split('.');
  const part = /^[A-Za-z0-9_-]+$/;
  return !more.length && ask && code && secret && part.test(ask) && /^\d{6}$/.test(code) && part.test(secret) ? { ask, code, secret } : null;
}

/**
 * An act the server keeping your identity signs (0702), the server's and its page's own (kernel's account.ts): named as
 * the request is answered (AccountActNeeded) for the page to show as your passkey approves it, and named again with the
 * grant, which signs that act and no other.
 */
export type { AccountAct };

/** Your account's passkeys, as the server keeping your identity lists them for a device of yours (0702). */
export interface AccountPasskeys {
  /** `waits`: one added by mail that opens nothing until then (0805). */
  passkeys: { id: string; label: string; created: number; lastUsed: number | null; byEmail: boolean; waits?: number }[];
  /** Whether a passcode mailed to your address adds a passkey: by your choice, or the server's admins' for everyone. */
  /** The account's vault key sealed to this device's box key (0709), for it to give with a link it asks for. */
  vault?: string;
}

/**
 * One thing of your account's asked of the server keeping your identity by this device (0702), signed with its key for
 * that alone: its passkeys listed, or a link to add one with (opened in your browser).
 */
async function askAccount<T>(personFile: string, signing: SigningKey, what: 'passkeys' | 'passkey-link', more: Record<string, unknown> = {}): Promise<T> {
  const account = await readAccount(personFile);
  if (!account) throw new HttpError(404, 'No server keeps your identity');
  const { key: server } = await accountServerInfo(personFile, account);
  const at = Date.now();
  const sig = signHex('device', signing, accountAskMessage(server, account.email, what, at));
  return callAccount<T>(account.server, what === 'passkeys' ? '/passkeys/list' : '/passkeys/link', { email: account.email, key: signing.publicKey.toString('hex'), at, sig, ...more });
}

export const accountPasskeys = (personFile: string, signing: SigningKey) => askAccount<AccountPasskeys>(personFile, signing, 'passkeys');
/**
 * A link to add a passkey to your account with, given the account's vault key as this device opens it (0709: sealed to
 * its box key), so that the passkey made by it unlocks your identity there too. Where it has none to give, the link
 * still adds one, which then signs in only (or opens by the server's copy, where it keeps one).
 */
export async function passkeyLink(personFile: string, signing: SigningKey): Promise<{ url: string; expires: number }> {
  const listed = await askAccount<AccountPasskeys>(personFile, signing, 'passkeys');
  // Sealed to this device's X-Wing key, named as it signed in (0870, 0871).
  const vault = listed.vault ? openSealedTo(await xwingKeys(personFile), listed.vault, 'kuraa-account-vault') : null;
  return askAccount<{ url: string; expires: number }>(personFile, signing, 'passkey-link', vault ? { vault: vault.toString('hex') } : {});
}

/** An act needing the server's signature, with no grant yet: 428, `needIdentity`, and the act for the page to show. */
export class AccountActNeeded extends HttpError {
  readonly needIdentity = true;
  constructor(readonly act: AccountAct, server: string) {
    super(428, `Your identity key is on ${server}. Approve this on its page.`);
  }
}

/**
 * The act signed by the server keeping your identity, where it does and this device does not hold it: by the grant the
 * request carries (ACCOUNT_GRANT_HEADER), or asked for (AccountActNeeded). Null where no server keeps it.
 */
export async function accountAct(headers: Record<string, string | string[] | undefined>, personFile: string, act: AccountAct, personKey?: () => Promise<unknown>): Promise<{ revoked?: { key: string; proof: string; by: string; lost?: true }; personKey?: unknown; vouched?: unknown; handed?: { personKey: string; given: string } } | null> {
  const account = await readAccount(personFile);
  if (!account) return null;
  const given = headers[ACCOUNT_GRANT_HEADER];
  if (typeof given !== 'string' || !given) throw new AccountActNeeded(act, new URL(account.server).hostname);
  const grant = grantOf(given);
  if (!grant) throw new HttpError(400, 'Not an approval from your server’s page');
  // `personKey`: what this device offers of its person's key with the act (1039), made only once the act is approved.
  return callAccount(account.server, '/act', { grant, act, ...(personKey ? { personKey: await personKey() } : {}) });
}

/**
 * A device removed (0433) told to the server keeping your identity (0611), signed by the identity's key in hand for the
 * removal: no longer among the devices it vouched for. Where no server keeps it, nothing; where the server cannot be
 * told, said in the log (the revocation stands all the same, and Move… back keeps no device removed).
 */
export async function tellDeviceGone(personFile: string, person: string, key: string, identity: SigningKey, log: (m: string) => void): Promise<void> {
  const account = await readAccount(personFile);
  if (!account) return;
  try {
    const { key: server } = await accountServerInfo(personFile, account);
    const sig = signHex('identity', identity, accountGoneMessage(server, person, key));
    await callAccount(account.server, '/devices/forget', { email: account.email, person, key, sig });
  } catch (e) {
    log(`your account: ${account.server} was not told of a device removed: ${(e as Error).message}`);
  }
}
