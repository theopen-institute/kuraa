// Your identity in a server's control (docs/decisions/0611-server-held-identities.md): the app's half. An account made
// on a server, by an email address and a password, makes your identity there, and the server vouches for each device of
// yours that signs in (0454: it is the identity's holder); a password forgotten is chosen anew by a passcode mailed. And
// the bridge between the two ways of keeping an identity, both ways, as 0454's Move… is between two devices: your
// identity moved from the device keeping it to an account on a server (move-in), and taken back from the server to
// this device (move-out), leaving nothing the server kept able to act as you.
import { z } from 'zod';
import type { Context, Route } from './http.js';
import { hostPerson, keysDo, keysKept, personChanged, personKeys, readChecked, send, youSource } from './http.js';
import { body, given } from './input.js';
import { HttpError } from './errors.js';
import { personFileOf, type Host } from './host.js';
import { callAccount, forgetAccount, keepAccount, keptAddress, offerYou, readAccount, serverInfo, serverOrigin } from './serverAccount.js';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

const deviceName = async (host: Host) => (host.options.deviceName ? await host.options.deviceName() : 'A device');

/** Each copy started again with this device's new signing key (another identity's was here), as signing in again does. */
async function comeBack(host: Host) {
  if (host.options.comeBack) await host.options.comeBack();
  else await host.comeBack();
}

/** Your settings' workspace handed to the server keeping your identity, in the background (serverAccount.offerYou). */
async function handYou(host: Host, origin: string, email: string) {
  const keys = await personKeys(host);
  void offerYou({ origin, email, source: () => youSource(host).then((y) => y ?? null), signing: () => keys.signingKey(), log: (m) => host.log(m) });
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
async function notHeldHere(host: Host) {
  const keys = await personKeys(host);
  const p = await keys.readPerson();
  if (p && keys.holdsIdentity(p)) throw new HttpError(409, 'Your identity is kept on this device: move it to the server instead (Move to a server account…)');
  return keys;
}

export const accountRoutes: Route[] = [
  // Which server keeps your identity, and by which address; none where it is in your own control.
  route('GET', '/api/person/account', async ({ host, res }) => {
    await hostPerson(host);
    send(res, 200, { account: await readAccount(personFileOf(host)) });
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
  route('POST', '/api/person/account/confirm', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, id, code } = await readChecked(req, body({ server: given('server'), id: given('id'), code: given('code') }));
    send(res, 200, await callAccount(serverOrigin(server), '/confirm', { id, code }));
  }),
  // An account made, and your identity with it, kept by the server; this device the first of yours.
  route('POST', '/api/person/account/create', async ({ host, req, res }) => {
    await hostPerson(host);
    const { server, email, proof, password, name } = await readChecked(req, body({ server: given('server'), email: given('email'), proof: given('proof'), password: given('password'), name: given('name') }));
    const origin = serverOrigin(server);
    const keys = await notHeldHere(host);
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
    const r = await callAccount<{ vouched: unknown; you?: unknown }>(origin, '/signin', { email, password, device: { signing: asked.key.publicKey.toString('hex'), name: await deviceName(host) } });
    await keysDo(async () => void (await keys.keepVouched(r.vouched, asked)));
    await keepAccount(personFileOf(host), { server: origin, email: email.trim().toLowerCase() });
    if (asked.pending) await comeBack(host);
    const you = keys.youOf(r.you);
    if (you && host.options.youJoin) void host.options.youJoin(you).catch((e: Error) => host.log(`your settings: ${e.message}`));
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
    const { server, email, proof, password } = await readChecked(req, body({ server: given('server'), email: given('email'), proof: given('proof'), password: given('password') }));
    const origin = serverOrigin(server);
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    if (!keys.holdsIdentity(p)) throw new keys.IdentityKeyNeeded();
    const start = await callAccount<{ id: string; key: string }>(origin, '/move-in/start', { proof, password });
    if (typeof start.id !== 'string' || typeof start.key !== 'string' || !/^[0-9a-f]{64}$/.test(start.key)) throw new HttpError(502, `${origin} did not make a key to move your identity to`);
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
];
