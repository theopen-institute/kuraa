// Your identity in a server's control (docs/decisions/0611-server-held-identities.md, 0643): the app's half, its routes
// served from their definitions (core-routes' ACCOUNT: 0831 R10e). An account
// is made on the server's own page, with a passkey (0643: no passwords); each device of yours signs in by asking the
// server (an ask), its person approving on that page with their passkey, and giving back the code the page shows with
// the secret only the app asking holds (a grant): the server vouches for the device then (0454: it is the identity's
// holder). The same grant lends the identity's key for an act, changes the account's address, and bridges the two ways
// of keeping an identity, both ways, as 0454's Move… is between two devices: your identity moved from the device keeping
// it to an account on a server (move-in), and taken back from the server to this device (move-out), leaving nothing the
// server kept able to act as you.
import { z } from 'zod';
import { servedBy, withStatus, type CoreAnswer, type Route, type Served } from './http-core.js';
import { ACCOUNT, type AccountServer, type CoreRoute, type PersonInfo } from '@kuraa-writer/core-routes';
import { answerKept } from './pairing-routes.js';
import { takeAnswer } from './vouchAnswer.js';
import { hostPerson, keysDo, keysKept, keptToSay, personChanged, personKeys, youSource, type PersonGate } from './person-acts.js';
import { body, given } from './input.js';
import { HttpError } from './base/errors.js';
import type { PersonHere } from './person-scope.js';
import { backupOf, isHexKey, loadPersonKey, type MoveInPending } from './peers/index.js';
import { accountAct, accountPasskeys, callAccount, forgetAccount, keepAccount, keptAddress, offerYou, passkeyLink, readAccount, serverInfo, serverOrigin } from './serverAccount.js';
import { boxKeys } from './boxKey.js';

/** A core route served from its definition (0831 R10e), answering through your identity's part of the host. */
const served = servedBy<PersonHere, PersonGate>();

/** One of your account's routes, served from its definition, behind your identity's gate (`person`: personGate), checked before it runs. */
const gated = <D extends CoreRoute>(def: D, handle: (c: Served<PersonHere, D>) => Promise<CoreAnswer<D>>): Route<PersonHere, PersonGate> => served(def, { gate: 'person' }, handle);

const deviceName = (host: PersonHere) => host.person.deviceName();

/** Each copy started again with this device's new signing key (another identity's was here), as signing in again does. */
const comeBack = (host: PersonHere) => host.person.comeBack();

/** Your settings' workspace handed to the server keeping your identity, in the background (serverAccount.offerYou). */
async function handYou(host: PersonHere, origin: string, email: string) {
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

/** A grant as the app gives it (0643): its ask, the code the page showed, and the secret only the app has. */
const Grant = z.object({ ask: z.string().min(1).max(100), code: z.string().min(1).max(20), secret: z.string().min(16).max(200) });

/** Where this device keeps an identity of its own: an account would set it aside, so it is moved instead. */
async function notHeldHere(host: PersonHere) {
  const keys = await personKeys(host);
  const p = await keys.readPerson();
  if (p && keys.holdsIdentity(p)) throw new HttpError(409, 'Your identity key is on this device. Move it to the server instead.');
  return keys;
}

/** The server keeping your identity, as this device knows it; refused where none does. */
async function yourAccount(host: PersonHere) {
  const account = await readAccount(host.keys.file);
  if (!account) throw new HttpError(404, 'No server keeps your identity');
  return account;
}

export const accountRoutes: Route<PersonHere, PersonGate>[] = [
  // Which server keeps your identity, and by which address; none where it is in your own control.
  gated(ACCOUNT.info, async ({ host }) => {
    return { account: await readAccount(host.keys.file) };
  }),
  // What a server says of its accounts: whether it keeps them, and for which addresses.
  gated(ACCOUNT.server, async ({ body: read }) => {
    const { server } = await read(body({ server: given('server') }));
    const origin = serverOrigin(server);
    const info = await serverInfo(origin);
    if (!info.accounts) throw new HttpError(404, `${info.name} keeps no accounts`);
    // What the server says of its accounts, passed on as it said it.
    return { server: origin, name: info.name, accounts: info.accounts as AccountServer['accounts'] };
  }),
  // An ask (0643): for the server's page to approve, by its person's passkey. To sign in or move your identity in, at
  // the server given; else at the one keeping your identity, for it. The page's address to open, and the ask's id; the
  // secret's hash alone goes to the server, the secret staying with the app asking.
  gated(ACCOUNT.ask, async ({ host, body: read }) => {
    const { server, for: kind, hash, act } = await read(body({
      server: given('server').optional(),
      for: z.enum(['sign-in', 'act', 'move-in', 'move-out', 'email']),
      hash: z.string().regex(/^[0-9a-f]{64}$/),
      // The act the server is to sign (0702), as the host named it answering the request that needs it: checked there.
      act: z.record(z.string(), z.unknown()).optional(),
    }));
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    const forYou = kind === 'act' || kind === 'move-out' || kind === 'email';
    const origin = forYou ? (await yourAccount(host)).server : serverOrigin(server);
    if (forYou && !p) throw new HttpError(404, 'You are not signed in on this device');
    const asked = await callAccount<{ id: string; url: string; expires: number }>(origin, '/ask', { for: kind, device: await deviceName(host), hash, ...(forYou && p ? { person: p.id } : {}), ...(kind === 'act' && act ? { act } : {}) });
    return withStatus(201, { ...asked, server: origin });
  }),
  // Signed in, by a grant: this device vouched for by your identity on the server, and your settings' workspace taken from it.
  // `again`: signing in again on a device of yours removed (0433), where the server keeps
  // your identity: only as the identity kept here, which this device goes on as, with a new key stated by the server.
  gated(ACCOUNT.signIn, async ({ host, body: read }) => {
    const before = await hostPerson(host);
    const { server, grant, again } = await read(body({ server: given('server'), grant: Grant, again: z.boolean().optional() }));
    const origin = serverOrigin(server);
    const keys = await notHeldHere(host);
    // Or signed in before the server named its X-Wing key (0871), or your own key (1041): signing in again names it.
    if (again && (!before.identity || !(before.removed || before.xwingUnnamed || before.identity.keyToSignIn))) throw new HttpError(409, 'This device was not removed. There is nothing to sign in to again.');
    const offered = await keys.requestKey();
    // The key it has already, unless it was removed (keptToSay), as when it is let in by its words.
    const kept = await keptToSay(host, offered);
    // Its X-Wing key too, with its key's word for it, for the identity there to name as it vouches (0870).
    // And what it has of your own sealing key (1041): the statement kept, and a key for the identity there to name where it has none.
    const personKey = await (await loadPersonKey()).offerPersonKey(before.identity?.id ?? null, host.keys.file);
    const r = await callAccount<{ vouched: unknown; xwing?: unknown; personKey?: unknown; you?: unknown; email: string }>(origin, '/signin', { grant, device: { signing: offered.key.publicKey.toString('hex'), name: await deviceName(host), box: offered.box, ...(offered.xwing ? { xwing: offered.xwing } : {}), ...(kept ? { kept } : {}), personKey } });

    if (typeof r.email !== 'string') throw new HttpError(502, `${origin} did not say which account you signed in to`);
    // Another identity's account, approved by mistake: nothing kept, the identity here as it was.
    const whose = (r.vouched as { id?: unknown; name?: unknown } | null)?.id;
    if (again && whose !== before.identity!.id) throw new HttpError(409, `That account is not ${before.identity!.name}’s: sign in again with theirs`);
    // The answer saved, then kept from there (1040), as one to this device's words is: the vouch, for the key this
    // device had already where the identity there vouched for that one; its X-Wing key as named in the same act
    // (0870); where your settings are. Stopped among those writes, it keeps the rest as it starts.
    let taken: Awaited<ReturnType<typeof takeAnswer>> | undefined;
    await keysDo(async () => void (taken = await takeAnswer(r, offered, host.keys.file, answerKept(host))));
    const { asked, you } = taken!;
    await keepAccount(host.keys.file, { server: origin, email: r.email });
    if (asked.pending) await comeBack(host).catch((e: Error) => host.log(`this device’s syncing starting again: ${e.message}`));
    if (you) void host.person.youJoin(you).catch((e: Error) => host.log(`your settings: ${e.message}`));
    else await handYou(host, origin, r.email);
    await personChanged(host);
    host.person.accountServer?.();
    host.log(`signed in with your account on ${origin} (0611, 0643)`);
    return { person: await hostPerson(host) };
  }),
  // A passcode mailed to a new address for your account, and typed: the proof it gives.
  gated(ACCOUNT.passcode, async ({ host, body: read }) => {
    const { email } = await read(body({ email: given('email') }));
    return withStatus(202, await callAccount<{ id: string }>((await yourAccount(host)).server, '/passcode', { email, address: true }));
  }),
  gated(ACCOUNT.confirm, async ({ host, body: read }) => {
    const { id, code } = await read(body({ id: given('id'), code: given('code') }));
    return callAccount<{ proof: string }>((await yourAccount(host)).server, '/confirm', { id, code });
  }),
  // The account's address changed: the new one proved by a passcode, by a grant. Your other devices find the account by
  // your identity's id until they learn the new address from the server.
  gated(ACCOUNT.email, async ({ host, body: read }) => {
    const { proof, grant } = await read(body({ proof: given('proof'), grant: Grant }));
    const file = host.keys.file;
    const account = await yourAccount(host);
    const r = await callAccount<{ email: string }>(account.server, '/email', { grant, proof });
    await keptAddress(file, account, r.email);
    host.log(`your account's address on ${account.server} was changed (0611)`);
    return { account: await readAccount(file) };
  }),
  // The bridge from your control to the server's: your identity moved from this device (which keeps it) to a key the
  // server made, as 0454's Move… to another device, by a grant its new address and passkey were approved by on the
  // Your account's passkeys (0702): listed for this device, a link to add one (opened in your browser: a passkey added
  // only from a device of yours, or by mail where you chose it), one removed, and whether mail may add one: the last two
  // acts the server signs, approved by a passkey on its page, as every act for your identity there.
  // Behind your identity's gate, as the rest of your account (0831): where the host does not manage its person (a server,
  // a host open to the network) no one asks a link that adds a passkey to the account its keys sign for.
  gated(ACCOUNT.passkeys, async ({ host }) => {
    const keys = await personKeys(host);
    return accountPasskeys(host.keys.file, await keys.signingKey());
  }),
  gated(ACCOUNT.passkeyLink, async ({ host }) => {
    const keys = await personKeys(host);
    return passkeyLink(host.keys.file, await keys.signingKey());
  }),
  gated(ACCOUNT.removePasskey, async ({ host, req, body: read }) => {
    const { id, label } = await read(body({ id: z.string().regex(/^[A-Za-z0-9_-]{1,512}$/), label: z.string().max(200) }));
    await accountAct(req.headers, host.keys.file, { kind: 'passkey-remove', id, label });
    const keys = await personKeys(host);
    return accountPasskeys(host.keys.file, await keys.signingKey());
  }),
  // server's page; this device goes on as one vouched for. Your recovery key stays yours.
  gated(ACCOUNT.moveIn, async ({ host, body: read }) => {
    const { server, grant } = await read(body({ server: given('server'), grant: Grant }));
    const origin = serverOrigin(server);
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    if (!keys.holdsIdentity(p)) throw new keys.IdentityKeyNeeded();
    const signing = (await keys.signingKey()).publicKey.toString('hex');
    const finish = async (m: MoveInPending): Promise<{ person: PersonInfo }> => {
      const you = withoutSeal(await youSource(host));
      const done = await callAccount<{ event: unknown }>(m.server, '/move-in/finish', { id: m.id, offer: m.offer, name: p.name, device: { signing, name: await deviceName(host), box: (await boxKeys(host.keys.file)).publicKey.toString('hex') }, ...(you ? { you } : {}) });
      await keysDo(async () => void (await keys.movedAway(done.event, m.key)));
      await keys.keepMoveInPending(null);
      await keepAccount(host.keys.file, { server: m.server, email: m.email });
      await personChanged(host);
      host.person.accountServer?.();
      host.log(`your identity was moved to an account on ${m.server} (0611)`);
      return { person: await hostPerson(host) };
    };
    // A move begun before whose answer was lost (0702, M9): finished first, as the server may keep your identity already
    // (it answers the same move again), so that this device and the server never both hold it.
    const pending = await keys.moveInPending();
    if (pending) {
      try {
        return await finish(pending);
      } catch (e) {
        // Never finished there (too long ago, or refused): this device holds it still, and the move starts afresh.
        if (!(e instanceof HttpError) || e.status >= 500) throw e;
        await keys.keepMoveInPending(null);
      }
    }
    // The log gathered first (principle 4): a device behind its identity's log follows it before it moves it.
    if (keys.behindLog(p, await host.person.identityLog(p.id))) throw new HttpError(409, 'Your identity key changed on another device. Wait for this one to catch up, then try again.');
    const start = await callAccount<{ id: string; key: string; email: string }>(origin, '/move-in/start', { grant });
    if (typeof start.id !== 'string' || !isHexKey(start.key) || typeof start.email !== 'string') throw new HttpError(502, `${origin} did not make a key to move your identity to`);
    const offer = await keys.identityAct(`move your identity to ${new URL(origin).hostname}`, async () => keys.moveOffer(await keys.unlocked(p), start.key, await keysKept(host, p.id)), { t: 'move', name: new URL(origin).hostname, key: start.key });
    const m: MoveInPending = { server: origin, id: start.id, key: start.key, email: start.email, offer };
    // Kept before the server is asked, so that a lost answer is asked for again.
    await keys.keepMoveInPending(m);
    try {
      return await finish(m);
    } catch (e) {
      if (e instanceof HttpError && e.status < 500) {
        await keys.keepMoveInPending(null);
        throw e;
      }
      throw new HttpError(502, `${new URL(origin).hostname} did not answer. Try again to finish the move.`);
    }
  }),
  // The bridge back, from the server's control to yours, by a grant: the server gives this device the keys it kept, and
  // this device moves your identity from them to a key of its own (by your recovery key first, where the server kept that
  // too, which makes you a new one to save). The server deletes your account after. Where that last step fails, nothing
  // the server kept can act as you any longer all the same: said (`leftOnServer`), for you to ask whoever runs it to delete it.
  gated(ACCOUNT.moveOut, async ({ host, body: read }) => {
    const { grant } = await read(body({ grant: Grant }));
    const file = host.keys.file;
    const account = await readAccount(file);
    if (!account) throw new HttpError(404, 'No server has your identity key.');
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'You are not signed in on this device');
    if (keys.holdsIdentity(p)) throw new HttpError(409, 'Your identity is kept on this device already');
    // The keys to keep as yours: those your workspaces know to be yours and this device's, never a list the server gives
    // (0702, M8). The key to keep your identity, and the next recovery key, made here; the server never gives a key.
    const keep = await keysKept(host, p.id);
    const made = keys.keysToTakeBack();
    const r = await callAccount<{ id: string; events: unknown; move: unknown }>(account.server, '/move-out/start', { grant, to: made.to.publicKey.toString('hex'), next: made.next.publicKey.toString('hex'), backup: backupOf(made.next), keep });
    let events: unknown[] = [];
    let recoveryMade = false;
    await keys.identityAct('keep your identity on this device', () => keysDo(async () => void ({ events, recoveryMade } = await keys.takeFromServer({ events: r.events, move: r.move }, made))));
    let leftOnServer: string | undefined;
    try {
      await callAccount(account.server, '/move-out/finish', { id: r.id, events });
    } catch (e) {
      leftOnServer = (e as Error).message;
      host.log(`your account on ${account.server} was not deleted: ${leftOnServer}`);
    }
    await forgetAccount(file);
    await personChanged(host);
    host.person.accountServer?.();
    host.log(`your identity was taken back from ${account.server}, kept on this device now (0611)`);
    return { person: await hostPerson(host), recoveryMade, ...(leftOnServer ? { leftOnServer } : {}) };
  }),
];
