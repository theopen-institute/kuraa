// Your identity in a server's control (docs/decisions/0611-server-held-identities.md): the app's half. An account made
// on a server, by an email address and a password, makes your identity there, and the server vouches for each device of
// yours that signs in (0454: it is the identity's holder); a password forgotten is chosen anew by a passcode mailed. And
// the bridge between the two ways of keeping an identity, both ways, as 0454's Move… is between two devices: your
// identity moved from the device keeping it to an account on a server (move-in), and taken back from the server to
// this device (move-out), leaving nothing the server kept able to act as you.
//
// And a third way (docs/decisions/0620-a-vault-the-server-cannot-open.md): your identity in a vault on the server that
// it cannot open, sealed here with your password by OPAQUE (vault.ts). Made, moved into, signed in with and taken back
// from by the same routes, with `vault: true` where it is chosen; signing in finds which it is (a vault first, then an
// account), so a person need not remember.
import { z } from 'zod';
import type { Context, Route } from './http.js';
import { hostPerson, keysDo, keysKept, personChanged, personKeys, readChecked, send, youSource } from './http.js';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import { personFileOf } from './host.js';
import type { PersonHere } from './person-scope.js';
import { callAccount, forgetAccount, keepAccount, keptAddress, offerYou, readAccount, serverInfo, serverOrigin, vaultOpenings, type ServerAccount } from './serverAccount.js';
import type { Person } from './peers/person.js';
import { isHexKey } from './peers/shapes.js';
import type { VaultOpened } from './vault.js';

const route = (method: Route['method'], path: string, handle: (c: Context<PersonHere>) => Promise<void>): Route<PersonHere> => ({ method, path, handle });

const deviceName = (host: PersonHere) => host.person.deviceName();

/** Each copy started again with this device's new signing key (another identity's was here), as signing in again does. */
const comeBack = (host: PersonHere) => host.person.comeBack();

/** Your settings' workspace handed to the server keeping your identity, in the background (serverAccount.offerYou). */
async function handYou(host: PersonHere, origin: string, email: string, vaultOf?: string) {
  const keys = await personKeys(host);
  const vault = vaultOf ? { person: vaultOf, vouched: () => keys.vouchedHere() } : undefined;
  void offerYou({ origin, email, source: () => youSource(host).then((y) => y ?? null), signing: () => keys.signingKey(), log: (m) => host.log(m), ...(vault ? { vault } : {}) });
}

const vaultCalls = () => import('./vault.js');

/**
 * Your identity moved from this device, which holds it, into a vault on the server (0620): a key made for the vault and
 * sealed there, the vault opened once to show it opens, the move to its key signed by both and kept by the server, and
 * this device's key let go of; vouched for by the vault's key from then on.
 */
async function intoVault(host: PersonHere, origin: string, email: string, proof: string, password: string, p: Person) {
  const keys = await personKeys(host);
  const keep = await keysKept(host, p.id);
  const you = withoutSeal(await youSource(host));
  const device = await deviceName(host);
  const { moveIntoVault } = await vaultCalls();
  const { event, opened } = await keys.identityAct(`move your identity to a vault on ${new URL(origin).hostname}`, async () => {
    const u = await keys.unlocked(p);
    return moveIntoVault({ origin, email, proof, password, person: p, offer: (to) => keys.moveOffer(u, to, keep), device, ...(you ? { you } : {}), ...(host.options.opaque ? { opaque: host.options.opaque } : {}) });
  });
  await keysDo(async () => void (await keys.movedAway(event, opened.key.publicKey.toString('hex'))));
  await keysDo(async () => void (await keys.keepVouchBy(opened.key)));
  await keepAccount(personFileOf(host), { server: origin, email: opened.email, vault: true, opaqueKey: opened.serverKey });
  if (!you) await handYou(host, origin, opened.email, p.id);
}

/** Your vault opened with its password, for `why` (0620): its key checked to be your identity's now, as this device knows it. */
async function openYours(host: PersonHere, account: ServerAccount, password: string, why: 'act' | 'move' | 'password'): Promise<VaultOpened> {
  const p = await (await personKeys(host)).readPerson();
  const { openVault } = await vaultCalls();
  const opened = await openVault({ origin: account.server, email: account.email, password, for: why, device: await deviceName(host), ...(p ? { person: p.id, current: p.publicKey.toString('hex') } : {}), ...(account.opaqueKey ? { pinned: account.opaqueKey } : {}), ...(host.options.opaque ? { opaque: host.options.opaque } : {}) });
  await keptAddress(personFileOf(host), account, opened.email);
  return opened;
}

/**
 * Signing in with a vault (0620), where the address has one: opened, and this device's key vouched for by the key in
 * it, as the holder vouches (0454). Where the address and password open none, the login begun, for an account to be tried.
 */
async function signInByVault(host: PersonHere, origin: string, email: string, password: string, asked: { key: { publicKey: Buffer; secretKey: Buffer }; pending: boolean; file: string }): Promise<VaultOpened | { login?: string }> {
  const keys = await personKeys(host);
  const { openVault } = await vaultCalls();
  let opened: VaultOpened;
  let login: string | undefined;
  try {
    opened = await openVault({ origin, email, password, for: 'sign-in', device: await deviceName(host), begun: (id) => (login = id), ...(host.options.opaque ? { opaque: host.options.opaque } : {}) });
  } catch (e) {
    // A wrong password, no vault at the address, or a server without vaults: an account is tried, the login begun
    // named so the server counts a wrong password once.
    if (e instanceof HttpError && (e.status === 400 || e.status === 404)) return login ? { login } : {};
    throw e;
  }
  const holder: Person = { name: opened.name, id: opened.person, events: opened.events, publicKey: opened.key.publicKey, secretKey: opened.key.secretKey };
  await keysDo(async () => void (await keys.keepVouched(keys.vouchFor(holder, asked.key.publicKey.toString('hex')), asked)));
  await keepAccount(personFileOf(host), { server: origin, email: opened.email, vault: true, opaqueKey: opened.serverKey });
  return opened;
}

/** Your settings' workspace as handed on to the server: without the key your computers seal with (0206), which stays theirs. */
function withoutSeal(you: unknown): Record<string, unknown> | undefined {
  if (!you || typeof you !== 'object') return undefined;
  const { seal: _seal, ...rest } = you as Record<string, unknown>;
  void _seal;
  return rest;
}

const Server = body({ server: given('server') });
const ProofAndPassword = body({ server: given('server'), proof: given('proof'), password: given('password') });

/** Where this device keeps an identity of its own: an account would set it aside, so it is moved instead. */
async function notHeldHere(host: PersonHere) {
  const keys = await personKeys(host);
  const p = await keys.readPerson();
  if (p && keys.holdsIdentity(p)) throw new HttpError(409, 'Your identity is kept on this device: move it to the server instead (Move to a server account…)');
  return keys;
}

export const accountRoutes: Route<PersonHere>[] = [
  // Which server keeps your identity, and by which address; none where it is in your own control.
  route('GET', '/api/person/account', async ({ host, res }) => {
    await hostPerson(host);
    const file = personFileOf(host);
    const account = await readAccount(file);
    // A vault's openings (0620), as its server says them now: so one you did not make is seen.
    if (account?.vault) {
      const keys = await personKeys(host);
      const p = await keys.readPerson();
      const openings = p ? await vaultOpenings(file, account, { person: p.id, signing: await keys.signingKey(), vouched: await keys.vouchedHere() }) : null;
      return send(res, 200, { account: { ...((await readAccount(file)) ?? account), ...(openings ? { openings } : {}) } });
    }
    send(res, 200, { account });
  }),
  // What a server says of its accounts: whether it keeps them, for which addresses, the least a password may be.
  route('POST', '/api/person/account/server', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server } = await readChecked(req, Server);
    const origin = serverOrigin(server);
    const info = await serverInfo(origin);
    if (!info.accounts) throw new HttpError(404, `${info.name} keeps no accounts`);
    send(res, 200, { server: origin, name: info.name, accounts: info.accounts });
  }),
  // A passcode mailed to an address, to make an account or choose a password anew; the same answer either way.
  route('POST', '/api/person/account/passcode', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, email, reset } = await readChecked(req, body({ server: given('server'), email: given('email'), reset: z.boolean().optional() }));
    send(res, 202, await callAccount(serverOrigin(server), '/passcode', { email, reset: reset === true }));
  }),
  // An invitation's link opened here (0639): a proof of the address, as a passcode gives, and the name invited by.
  route('POST', '/api/person/account/invitation', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, email, invite } = await readChecked(req, body({ server: given('server'), email: given('email'), invite: given('invite') }));
    send(res, 200, await callAccount(serverOrigin(server), '/invitation', { email, invite }));
  }),
  route('POST', '/api/person/account/confirm', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, id, code } = await readChecked(req, body({ server: given('server'), id: given('id'), code: given('code') }));
    send(res, 200, await callAccount(serverOrigin(server), '/confirm', { id, code }));
  }),
  // An account made, and your identity with it, kept by the server; this device the first of yours.
  route('POST', '/api/person/account/create', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, email, proof, password, name, vault } = await readChecked(req, body({ server: given('server'), email: given('email'), proof: given('proof'), password: given('password'), name: given('name'), vault: z.boolean().optional() }));
    const origin = serverOrigin(server);
    const keys = await notHeldHere(host);
    // In a vault (0620): your identity made here, with its recovery key (yours to save), then moved into the vault.
    if (vault === true) {
      if (await keys.readPerson()) throw new HttpError(409, 'You are signed in on this device already');
      let p: Person | null = null;
      await keysDo(async () => void (p = await keys.createPerson(name.trim().slice(0, 200))));
      if (!p) throw new HttpError(500, 'Your identity was not made');
      await intoVault(host, origin, email.trim().toLowerCase(), proof, password, p);
      await personChanged(host);
      host.log(`your identity was made, in a vault on ${origin} (0620)`);
      return send(res, 201, { person: await hostPerson(host) });
    }
    const asked = await keys.requestKey();
    const r = await callAccount<{ vouched: unknown }>(origin, '/create', { proof, password, name, device: { signing: asked.key.publicKey.toString('hex'), name: await deviceName(host) } });
    await keysDo(async () => void (await keys.keepVouched(r.vouched, asked)));
    await keepAccount(personFileOf(host), { server: origin, email: email.trim().toLowerCase() });
    if (asked.pending) await comeBack(host);
    await personChanged(host);
    // Your settings' workspace, once this device has founded it: for your devices that sign in after.
    await handYou(host, origin, email.trim().toLowerCase());
    host.log(`an account was made on ${origin}, which keeps your identity (0611)`);
    send(res, 201, { person: await hostPerson(host) });
  }),
  // Signed in: this device vouched for by your identity on the server, and your settings' workspace taken from it.
  route('POST', '/api/person/account/sign-in', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, email, password } = await readChecked(req, body({ server: given('server'), email: given('email'), password: given('password') }));
    const origin = serverOrigin(server);
    const keys = await notHeldHere(host);
    const asked = await keys.requestKey();
    // A vault at the address first (0620), opened here; else an account.
    const tried = await signInByVault(host, origin, email, password, asked);
    if ('key' in tried) {
      const opened = tried;
      if (asked.pending) await comeBack(host);
      const you = keys.youOf(opened.you);
      if (you) void host.person.youJoin(you).catch((e: Error) => host.log(`your settings: ${e.message}`));
      else if (!you) await handYou(host, origin, opened.email, opened.person);
      await personChanged(host);
      host.log(`signed in with your vault on ${origin} (0620)`);
      return send(res, 200, { person: await hostPerson(host) });
    }
    const r = await callAccount<{ vouched: unknown; you?: unknown }>(origin, '/signin', { ...tried, email, password, device: { signing: asked.key.publicKey.toString('hex'), name: await deviceName(host) } });
    await keysDo(async () => void (await keys.keepVouched(r.vouched, asked)));
    await keepAccount(personFileOf(host), { server: origin, email: email.trim().toLowerCase() });
    if (asked.pending) await comeBack(host);
    const you = keys.youOf(r.you);
    if (you) void host.person.youJoin(you).catch((e: Error) => host.log(`your settings: ${e.message}`));
    else if (!you) await handYou(host, origin, email.trim().toLowerCase());
    await personChanged(host);
    host.log(`signed in with your account on ${origin} (0611)`);
    send(res, 200, { person: await hostPerson(host) });
  }),
  // A password chosen anew, by a passcode mailed: at once.
  route('POST', '/api/person/account/reset', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, proof, password } = await readChecked(req, ProofAndPassword);
    await callAccount(serverOrigin(server), '/reset', { proof, password });
    send(res, 200, { ok: true });
  }),
  // The account's address changed (0611): the new one proved by a passcode (as to make an account), with the password.
  // Your other devices find the account by your identity's id until they learn the new address from the server.
  route('POST', '/api/person/account/email', async ({ host, req, res }) => {
    await hostPerson(host);
    const { proof, password } = await readChecked(req, body({ proof: given('proof'), password: given('password') }));
    const file = personFileOf(host);
    const account = await readAccount(file);
    if (!account) throw new HttpError(404, 'No server keeps your identity');
    if (account.vault) {
      const opened = await openYours(host, account, password, 'act');
      const r = await callAccount<{ email: string }>(account.server, '/vault/email', { opened: opened.opened, proof });
      await keptAddress(file, { ...account, email: opened.email }, r.email);
      host.log(`your vault's address on ${account.server} was changed (0620)`);
      return send(res, 200, { account: await readAccount(file) });
    }
    const p = await (await personKeys(host)).readPerson();
    const r = await callAccount<{ email: string }>(account.server, '/email', { email: account.email, password, proof, ...(p ? { person: p.id } : {}) });
    await keptAddress(file, account, r.email);
    host.log(`your account's address on ${account.server} was changed (0611)`);
    send(res, 200, { account: await readAccount(file) });
  }),
  // The bridge from your control to the server's: your identity moved from this device (which keeps it) to a key the
  // server made, as 0454's Move… to another device; this device goes on as one vouched for. Your recovery key stays yours.
  route('POST', '/api/person/account/move-in', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, email, proof, password, vault } = await readChecked(req, body({ server: given('server'), email: given('email'), proof: given('proof'), password: given('password'), vault: z.boolean().optional() }));
    const origin = serverOrigin(server);
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    if (!keys.holdsIdentity(p)) throw new keys.IdentityKeyNeeded();
    if (vault === true) {
      await intoVault(host, origin, email.trim().toLowerCase(), proof, password, p);
      await personChanged(host);
      host.log(`your identity was moved to a vault on ${origin} (0620)`);
      return send(res, 200, { person: await hostPerson(host) });
    }
    const start = await callAccount<{ id: string; key: string }>(origin, '/move-in/start', { proof, password });
    if (typeof start.id !== 'string' || !isHexKey(start.key)) throw new HttpError(502, `${origin} did not make a key to move your identity to`);
    const offer = await keys.identityAct(`move your identity to ${new URL(origin).hostname}`, async () => keys.moveOffer(await keys.unlocked(p), start.key, await keysKept(host, p.id)));
    const signing = (await keys.signingKey()).publicKey.toString('hex');
    const you = withoutSeal(await youSource(host));
    const done = await callAccount<{ event: unknown }>(origin, '/move-in/finish', { id: start.id, offer, name: p.name, device: { signing, name: await deviceName(host) }, ...(you ? { you } : {}) });
    await keysDo(async () => void (await keys.movedAway(done.event, start.key)));
    await keepAccount(personFileOf(host), { server: origin, email: email.trim().toLowerCase() });
    await personChanged(host);
    host.log(`your identity was moved to an account on ${origin} (0611)`);
    send(res, 200, { person: await hostPerson(host) });
  }),
  // The bridge back, from the server's control to yours: the server gives this device the keys it kept, and this device
  // moves your identity from them to a key of its own (by your recovery key first, where the server kept that too, which
  // makes you a new one to save). The server deletes your account after. Where that last step fails, nothing the server
  // kept can act as you any longer all the same: said (`leftOnServer`), for you to ask whoever runs it to delete it.
  route('POST', '/api/person/account/move-out', async ({ host, req, res }) => {
    await hostPerson(host);
    const { password } = await readChecked(req, body({ password: given('password') }));
    const file = personFileOf(host);
    const account = await readAccount(file);
    if (!account) throw new HttpError(404, 'No server keeps your identity: it is in your own control already');
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'You are not signed in on this device');
    if (keys.holdsIdentity(p)) throw new HttpError(409, 'Your identity is kept on this device already');
    if (account.vault) return void send(res, 200, await outOfVault(host, account, password, p));
    const r = await callAccount<{ id: string; events: unknown; key: string; recovery: string | null; keep: string[] }>(account.server, '/move-out/start', { email: account.email, password, person: p.id });
    // The devices the server vouched for, and those your workspaces know, but none removed since.
    const gone = new Set((await keys.revokedKeys()).map((x) => x.key));
    const vouched = Array.isArray(r.keep) ? r.keep.filter((k): k is string => typeof k === 'string' && !gone.has(k)) : [];
    const keep = [...new Set([...vouched, ...(await keysKept(host, p.id))])];
    let events: unknown[] = [];
    await keys.identityAct('keep your identity on this device', () => keysDo(async () => void ({ events } = await keys.takeFromServer({ events: r.events, key: r.key, recovery: r.recovery ?? null }, keep))));
    let leftOnServer: string | undefined;
    try {
      await callAccount(account.server, '/move-out/finish', { id: r.id, events });
    } catch (e) {
      leftOnServer = (e as Error).message;
      host.log(`your account on ${account.server} was not deleted: ${leftOnServer}`);
    }
    await forgetAccount(file);
    await personChanged(host);
    host.log(`your identity was taken back from ${account.server}, kept on this device now (0611)`);
    send(res, 200, { person: await hostPerson(host), recoveryMade: r.recovery !== null, ...(leftOnServer ? { leftOnServer } : {}) });
  }),
  // A vault's password changed (0620): opened with the one it has, then registered and sealed anew with the new one.
  // An account's is chosen anew by a passcode mailed (reset).
  route('POST', '/api/person/account/password', async ({ host, req, res }) => {
    await hostPerson(host);
    const { password, next } = await readChecked(req, body({ password: given('password'), next: given('next') }));
    const file = personFileOf(host);
    const account = await readAccount(file);
    if (!account?.vault) throw new HttpError(404, 'No vault keeps your identity');
    if ([...next].length < 10) throw new HttpError(400, 'A password of at least 10 characters: a few words is easiest');
    const opened = await openYours(host, account, password, 'password');
    const { changeVaultPassword } = await vaultCalls();
    await changeVaultPassword({ origin: account.server, opened, password: next, ...(host.options.opaque ? { opaque: host.options.opaque } : {}) });
    host.log(`your vault's password on ${account.server} was changed (0620)`);
    send(res, 200, { ok: true });
  }),
];

/**
 * Your identity taken back from your vault (0620) to this device: opened, then moved to a key made here (takeFromServer:
 * no recovery key to rotate from, as the vault never had it), and the vault deleted on the log that shows it worthless.
 */
async function outOfVault(host: PersonHere, account: ServerAccount, password: string, p: Person) {
  const keys = await personKeys(host);
  const opened = await openYours(host, account, password, 'move');
  const gone = new Set((await keys.revokedKeys()).map((x) => x.key));
  const keep = (await keysKept(host, p.id)).filter((k) => !gone.has(k));
  let events: unknown[] = [];
  await keys.identityAct('keep your identity on this device', () => keysDo(async () => void ({ events } = await keys.takeFromServer({ events: opened.events, key: opened.key.secretKey.toString('hex'), recovery: null }, keep))));
  let leftOnServer: string | undefined;
  try {
    await callAccount(account.server, '/vault/remove', { email: opened.email, person: opened.person, events: [...opened.events, ...events] });
  } catch (e) {
    leftOnServer = (e as Error).message;
    host.log(`your vault on ${account.server} was not deleted: ${leftOnServer}`);
  }
  await forgetAccount(personFileOf(host));
  await personChanged(host);
  host.log(`your identity was taken back from your vault on ${account.server}, kept on this device now (0620)`);
  return { person: await hostPerson(host), recoveryMade: false, ...(leftOnServer ? { leftOnServer } : {}) };
}
