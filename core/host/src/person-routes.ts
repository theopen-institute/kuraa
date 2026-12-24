// Your identity's routes on this device (0035, 0454, 0702; 0792 R4: out of http.ts; served from their definitions,
// core-routes' PERSON: 0831 R10e): who you are here, your keys and
// devices, signing in, moving and recovering your identity, and the server devices you make. Served by a workspace's
// host (http.ts's table) and, with your account's and pairing's, by the hub with no workspace open (personRequest).
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import { z } from 'zod';
import { accountRoutes } from './account-routes.js';
import { HttpError } from './base/errors.js';
import { dispatch, SENT, servedBy, withStatus, type CoreAnswer, type Route, type Served } from './http-core.js';
import { PERSON, type CoreRoute } from '@kuraa-writer/core-routes';
import { body, given, passOver } from './input.js';
import { oneLine } from './messages.js';
import { askByWords, bootstrapOf, pairingRoutes, WORDS_SHOWN_HERE, wrongPlace } from './pairing-routes.js';
import { hostPerson, keysDo, personGate, type PersonGate, keysKept, keysSeen, personChanged, personKeys, recoveringHere, settingsKeyAnew, youSource } from './person-acts.js';
import type { PersonHere } from './person-scope.js';
import { isPairCode, readSuccessorLine } from './peers/index.js';
import { recoverIdentity } from './recovery.js';
import { recoveryChoice } from './recoveryChoice.js';
import { boxKeys } from './sealing.js';
import { accountAct, handYouAgain, readAccount, tellDeviceGone } from './serverAccount.js';
import { signer } from './signer.js';
import { forServerDevice } from './you-source.js';

/** A core route served from its definition (0831 R10e), answering through your identity's part of the host. */
const served = servedBy<PersonHere, PersonGate>();

/**
 * Whether retiring an identity is offered (1010): not in 0.37, where the page hides its button and the host refuses
 * to begin one (the owner, 24 December: built and untried; offered or deleted at 0.38). One begun already goes on
 * and can be stopped. A test of it sets this.
 */
export const RETIRING = { offered: false };

/** Your identity's retirement here (1010): the hub's, never a host's on its own. `begins`: what is asked begins one. */
function retiringOr404(host: PersonHere, begins = true) {
  if (begins && !RETIRING.offered) throw new HttpError(404, 'Retiring an identity is not offered in this version of Kuraa');
  const r = host.person.retiring?.();
  if (!r) throw new HttpError(404, 'An identity is retired from the app, where all its workspaces are');
  return r;
}

/** One of your identity's routes, served from its definition, behind its gate (`person`: personGate), checked before it runs. */
const gated = <D extends CoreRoute>(def: D, handle: (c: Served<PersonHere, D>) => Promise<CoreAnswer<D>>): Route<PersonHere, PersonGate> => served(def, { gate: 'person' }, handle);

/** A server's address as the system's dialog says it (0578): its host name. */
const serverName = (address: string): string => {
  try {
    return new URL(/^[a-z]+:\/\//i.test(address.trim()) ? address.trim() : `https://${address.trim()}`).hostname || address.trim();
  } catch {
    return address.trim();
  }
};

/** A body with a line of keys (an identity's, or its recovery key). */
const LineIn = body({ line: given('line') });

export const personRoutes: Route<PersonHere, PersonGate>[] = [
  // Asked by every page as it opens: where the identity is not this host's to manage, none (null), not a refusal (an
  // error in the page's console each time); what is done to it is refused there as before.
  served(PERSON.info, async ({ host }) => ({ person: host.options.managePerson ? await hostPerson(host) : null })),
  // What this device signed (0743, step 5): the signer's log, of this device's signing key and your identity's alone
  // (another person's on the same device is theirs to see); null where its signer keeps none (an app from before).
  gated(PERSON.signed, async ({ host }) => {
    const info = await hostPerson(host);
    const yours = new Set([info.signing, ...(info.identity ? [info.identity.key] : [])]);
    const log = signer().signed();
    return { signed: log && { since: log.since, counts: log.counts.filter((c) => yours.has(c.key)), recent: log.recent.filter((e) => yours.has(e.key)) } };
  }),
  gated(PERSON.create, async ({ host, body: read }) => {
    const { name } = await read(body({ name: given('name') }));
    await keysDo(async () => (await personKeys(host)).createPerson(name));
    await personChanged(host);
    return withStatus(201, { person: await hostPerson(host) });
  }),
  gated(PERSON.addDevice, async ({ host, res, body: read }) => {
    const { line: typed } = await read(LineIn);
    if (!isPairCode(typed)) throw new HttpError(400, 'The words your new device shows');
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    // Where a server keeps your identity (0702): the new device signs in with your passkey there, and is vouched for.
    if (!keys.holdsIdentity(p) && (await readAccount(host.keys.file))) throw new HttpError(409, 'Your identity key is on your server. Sign in on the new device with your account there.');
    // Asked for (pasted, 428) before the words are spent, where this device has not its key.
    if (!keys.holdsIdentity(p)) throw new keys.IdentityKeyNeeded();
    await askByWords(host, res, typed, 'device', {
      read: (line) => keys.readDeviceRequest(line),
      // Once its person says it is theirs: the identity's key read for this, asking for their presence (0578).
      reply: (r) => keys.identityAct(`add ${r.name} to your devices`, async () => {
        const you = await youSource(host);
        const held = await keys.unlocked(p);
        // Its X-Wing key named with it (0755), where it asked with one and its word.
        const xwing = r.xwing ? keys.nameXwing(held, r.signing, r.xwing.xwing, r.xwing.proof) : undefined;
        return JSON.stringify({ vouched: keys.vouchFor(held, r.signing, p.name, { box: r.box }), ...(xwing ? { xwing } : {}), ...(you ? { you } : {}) });
      }, { t: 'add', name: r.name, key: r.signing }),
      finish: async (r) => {
        await personChanged(host);
        return { key: r.signing, name: r.name };
      },
    });
    return SENT;
  }),
  // Moving your identity to another device of yours (0454: Move…): the words it shows, typed here, on the device
  // keeping it. What asks comes back first, as for Add a device… (0473 W4); once its person says it is theirs, the move
  // to the key it made, signed here; signed there too, it comes back, and this device lets the key go, going on as a
  // device vouched for. Which device keeps it now comes back.
  gated(PERSON.move, async ({ host, res, body: read }) => {
    const { line: typed } = await read(LineIn);
    if (!isPairCode(typed)) throw new HttpError(400, 'The words the device to keep your identity shows');
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this device');
    if (!keys.holdsIdentity(p)) throw new keys.IdentityKeyNeeded();
    await askByWords(host, res, typed, 'move', {
      read: (line) => keys.readMoveRequest(line),
      reply: (r) => keys.identityAct(`move your identity to ${r.name}`, async () => JSON.stringify(await keys.moveOffer(await keys.unlocked(p), r.key, await keysKept(host, p.id, [r.signing]))), { t: 'move', name: r.name, key: r.key }),
      finish: async (to, last) => {
        if (last === undefined) throw new HttpError(400, wrongPlace('device', 'move'));
        await keysDo(async () => void (await keys.movedAway((JSON.parse(last) as { event?: unknown }).event, to.key)));
        await personChanged(host);
        host.log(`your identity was moved to ${to.name} (0454)`);
        return { key: to.signing, name: to.name, person: await hostPerson(host) };
      },
    });
    return SENT;
  }),
  // Your identity retired into another of yours (1010: hub-retire.ts): how it stands; the words another device shows,
  // answered as a new device's are (below); what it would do, said first; and the act, into someone signed in here.
  gated(PERSON.retiring, async ({ host }) => {
    const r = host.person.retiring?.();
    return { retiring: (await r?.retire.shown()) ?? null, taken: (await r?.takenOver.shown()) ?? [] };
  }),
  gated(PERSON.retireWords, async ({ host, res, body: read }) => {
    const { line: typed } = await read(LineIn);
    if (!isPairCode(typed)) throw new HttpError(400, 'The words the other device shows');
    const { retire } = retiringOr404(host);
    await askByWords(host, res, typed, 'succeed', {
      read: (line) => {
        const s = readSuccessorLine(line);
        retire.meet(s);
        return { signing: s.key, name: s.vouched.name, s };
      },
      reply: async (r, leave) => (await retire.retire({ key: r.signing }, leave)).answer!,
      finish: async (r) => {
        await retire.start();
        return { key: r.signing, name: r.name };
      },
    });
    return SENT;
  }),
  gated(PERSON.retirePlan, async ({ host, body: read }) => {
    const into = await read(body({ folder: z.string().optional(), key: z.string().optional() }));
    return { plan: await retiringOr404(host).retire.plan({ ...(into.folder !== undefined ? { folder: into.folder } : {}), ...(into.key !== undefined ? { key: into.key } : {}) }) };
  }),
  gated(PERSON.retire, async ({ host, res, body: read }) => {
    const { folder, leave } = await read(body({ folder: z.string({ error: 'Who takes over (folder)' }), leave: z.array(z.string()) }));
    const { retire } = retiringOr404(host);
    await retire.retire({ folder }, leave);
    // Answered first: what follows may close this hub, and the page waits for the next.
    res.once('finish', () => void retire.start());
    return { retiring: await retire.shown() };
  }),
  gated(PERSON.retireStop, async ({ host }) => {
    await retiringOr404(host, false).retire.stop();
    return { retiring: null };
  }),
  // A device's request answered by its person (0473 W4): yes, and it is vouched for (or the identity moved to it), and
  // what Add a device… or Move… gives comes back; no, and nothing is signed for it (`declined`).
  gated(PERSON.answer, async ({ host, body: read }) => {
    const { asking, yes, leave } = await read(body({ asking: given('asking'), yes: z.boolean({ error: 'Yes or no' }), leave: z.array(z.string()).optional() }));
    const a = host.person.pairings.askings.get(asking);
    if (!a) throw new HttpError(404, 'Nothing is asking now. Type the words again.');
    host.person.pairings.askings.delete(asking);
    a.answer(yes, leave);
    if (!yes) {
      await a.result.catch(() => undefined);
      return { declined: true as const };
    }
    // What Add a device… or Move… gave once its person said yes (askByWords' finish).
    return (await a.result) as { key: string; name: string };
  }),
  // The credentials kept here (0454: a recovery's list to end with): each travels to your devices (0440), so a device
  // lost had them too. By the component that keeps each (its name for people, and what it says to do where the
  // credential was made: its declaration's `revoke`, 0474), and its account; never the credential itself.
  gated(PERSON.credentials, async ({ host }) => {
    const { credentialsIn } = await import('./credentials.js');
    const { askers } = await import('./credentialed.js');
    const list = await credentialsIn(dirname((await personKeys(host)).personFile()));
    const by = askers(host);
    const askerOf = (name: string) => {
      const [folder = '', id = ''] = name.split('/');
      return by.find((a) => a.folder === folder && (a.declared.perSite || a.id === id));
    };
    return {
      credentials: list.map((c) => {
        const a = askerOf(c.name);
        const site = a?.declared.perSite ? c.name.slice(a.folder.length + 1) : undefined;
        return { name: c.name, account: c.account, ...(a ? { label: a.label } : {}), ...(site ? { site } : {}), ...(a?.declared.revoke ? { revoke: a.declared.revoke } : {}) };
      }),
    };
  }),
  // A move of your identity this device never made, from the key it holds (0702, M6): stopped by a move of its own at
  // the same place, a dispute, so the one who took the key acts as no one until you recover it with your recovery key.
  gated(PERSON.stopMove, async ({ host }) => {
    const before = await hostPerson(host);
    if (!before.identity?.movedWithout) throw new HttpError(404, 'No move of your identity was made without this device');
    const keys = await personKeys(host);
    const keep = await keysKept(host, before.identity.id);
    await keys.identityAct('stop a move of your identity this device never made', () => keysDo(async () => void (await keys.stopMove(keep))));
    await personChanged(host);
    host.log('a move of your identity this device never made, stopped by one of its own: in dispute until it is recovered (0702)');
    return { person: await hostPerson(host) };
  }),
  gated(PERSON.revoke, async ({ host, req, body: read }) => {
    const { key, elsewhere } = await read(body({ key: given('key'), elsewhere: z.boolean().optional() }));
    const keys = await personKeys(host);
    const held = await keys.readPerson();
    // Where a server keeps your identity (0702: the server as holder, wholly): the removal signed there, after your
    // passkey on its page, which names the device; its key never lent.
    if (held && !keys.holdsIdentity(held) && (await readAccount(host.keys.file))) {
      const name = (await keysSeen(host, held.id)).keys.find((k) => k.key === key)?.names[0] ?? null;
      const r = await accountAct(req.headers, host.keys.file, { kind: 'revoke', key, name, lost: elsewhere === true });
      if (!r?.revoked || r.revoked.key !== key) throw new HttpError(502, 'Your server did not sign the removal');
      await keysDo(async () => keys.keepRevoked(r.revoked!));
    } else {
      // The device as your workspaces name it, for the dialog (0743, step 5), its key with it.
      const name = (held && (await keysSeen(host, held.id)).keys.find((k) => k.key === key)?.names[0]) || 'a device of yours';
      await keys.identityAct('remove a device from yours', () => keysDo(async () => {
        await keys.revokeKey(key, { lost: elsewhere === true });
        // The server keeping your identity told too (0611), by the key in hand for this act.
        const p = await keys.readPerson();
        if (p) await tellDeviceGone(host.keys.file, p.id, key, await keys.identityKey(p), (m) => host.log(m));
      }), { t: 'remove', name, key });
    }
    // Said in each workspace it is in, the revocation carrying the workspace's secret anew (0916), so it can no longer
    // find the others; then, if it may be in someone else's hands (0433):
    await personChanged(host);
    if (elsewhere) {
      // What your other devices share, sealed with a key it does not have (0454; 0453, M2).
      await settingsKeyAnew(host, [key]);
      // And the server keeping your identity given the new secret, for the devices that sign in after (0702, M11).
      await handYouAgain({ personFile: host.keys.file, source: () => youSource(host).then((y) => y ?? null), signing: () => keys.signingKey(), log: (m) => host.log(m) });
    }
    return { person: await hostPerson(host) };
  }),
  // What one of your keys is among your devices (0550): a browser approved before its name was signed with its vouch,
  // named now by your identity here, in each workspace with that vouch, for every device of yours to read.
  gated(PERSON.nameKey, async ({ host, body: read }) => {
    const { key, name, server } = await read(body({ key: given('key'), name: given('name').transform(oneLine), server: z.string().nullable().optional() }));
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    // Asked as Settings › You opens, not by the person: only where the key is in hand, never read from the key store (0578).
    const inHand = p && keys.identityInHand(p);
    if (!p || !inHand) throw new HttpError(409, p?.inStore ? 'Your identity’s key is read only for something you do yourself' : 'Your identity is not kept on this device');
    const unlocked = p;
    let proof: string;
    try {
      proof = keys.keyNameFor(unlocked, key, name.trim(), server ?? null);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    const pk = p.publicKey.toString('hex');
    // Named in a statement anew where the key's names its box key (0713), signed here; else by the key name's own proof.
    const said = await host.person.nameKey(p.id, pk, key, name.trim(), server ?? null, {
      statement: (named, box, after) => {
        const v = keys.vouchFor(unlocked, key, named, { box, keyName: name.trim(), ...(server ? { server } : {}), after });
        return { proof: v.proof, n: v.n! };
      },
      keyNameProof: () => proof,
    });
    return { said };
  }),
  // The recovery key (0066): shown until the person says it is saved elsewhere, then removed from this computer.
  gated(PERSON.recovery, async ({ host }) => {
    const line = await (await personKeys(host)).recoveryLine();
    if (!line) throw new HttpError(404, 'Your recovery key is not on this computer');
    return { line };
  }),
  // The lost identity this one took the place of on this device (0752): what was carried over, and its workspaces.
  gated(PERSON.succeeds, async ({ host }) => {
    return { succeeds: (await host.person.succeeds?.()) ?? null };
  }),
  // Your backup key's X-Wing half named once (0806, step 4), for an identity made before it was: with the recovery key
  // pasted (`line`), or, none given, the one still on this computer. Said in your workspaces as they sync.
  gated(PERSON.backupXwing, async ({ host, body: read }) => {
    const { line } = await read(body({ line: z.string().trim().min(1).optional() }));
    const keys = await personKeys(host);
    await keysDo(async () => {
      const given = line ?? (await keys.recoveryLine());
      if (!given) throw new HttpError(400, 'Your recovery key is not on this computer: paste it');
      await keys.nameBackupXwingWith(given).catch((e: Error) => {
        throw new HttpError(400, e.message, e);
      });
    });
    await personChanged(host);
    return { person: await hostPerson(host) };
  }),
  gated(PERSON.recoverySaved, async ({ host }) => {
    await keysDo(async () => (await personKeys(host)).recoverySaved());
    return { person: await hostPerson(host) };
  }),
  // Whose a recovery key is, and the keys to choose from to stay theirs (0702, H3; 0708: recoveryChoice.ts): every key
  // the identity's keys vouched for along its log, as the workspaces have it, each with the key that vouched and when;
  // suggested only those that count now and were vouched for by a key known to be the identity's (as this device
  // followed it, or as the recovery key's own log has it), as whoever had the key may have vouched for their own.
  // Refused first where the log gathered shows the recovery key used (H2).
  gated(PERSON.recoverPreview, async ({ host, body: read }) => {
    const { line } = await read(LineIn);
    const keys = await personKeys(host);
    let choice: Awaited<ReturnType<typeof recoveryChoice>> | undefined;
    await keysDo(async () => { choice = await recoveryChoice({ scope: host.person, ...keys }, line); });
    const { heard: _heard, ...shown } = choice!;
    return shown;
  }),
  // Recovering your identity with its recovery key (0753: recovery.ts, the same at every door). `keep`: the keys to keep
  // as yours, among those offered (preview); none given, those suggested (0708: never every key offered, which may hold
  // whoever had the identity's key's own). `undo`: keys the identity's replaced key revoked, kept as yours again (0454).
  // On a device removed from your workspaces (0433), it is how this one signs in again with the recovery key.
  gated(PERSON.recover, async ({ host, body: read }) => {
    const before = await hostPerson(host);
    const { line, keep, undo } = await read(body({ line: given('line'), keep: z.array(z.string().regex(/^[0-9a-f]{64}$/)).optional(), undo: passOver(z.string().regex(/^[0-9a-f]{64}$/)) }));
    // Words are shown here (0454): the device holding your identity types them.
    if (isPairCode(line)) throw new HttpError(400, WORDS_SHOWN_HERE);
    const as = before.identity ? { id: before.identity.id, name: before.identity.name } : null;
    await keysDo(async () => recoverIdentity(await recoveringHere(host), { line, ...(keep ? { keep } : {}), undo, as }));
    host.log('your identity recovered with its recovery key (0753)');
    return { person: await hostPerson(host) };
  }),
  // A server made one of your devices by its address (0702, serverDevice.ts): for one you have no role on, so no
  // pairing (Your servers makes it one for its owner and admins). Its key vouched for as a device of yours, by your
  // identity on this device alone, after confirm it is you (0578); a one-time link for a passkey there, for a browser.
  gated(PERSON.serverDevice, async ({ host, body: read }) => {
    const { address } = await read(body({ address: given('address') }));
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(409, 'Your identity key is not on this computer. Make it here first, or sign in from another device.');
    if (!keys.holdsIdentity(p)) throw new HttpError(409, 'Your identity key is on another device of yours. Add the server there.');
    const { serverAt, makeServerDevice } = await import('./serverDevice.js');
    const line = await serverAt(address);
    // Your settings' store (0384), for the server to take from this computer: never what is sealed.
    const you = forServerDevice(await youSource(host));
    const made = await keys.identityAct(`make ${line.name} (${serverName(address)}) one of your devices`, async () => makeServerDevice(line, await keys.unlocked(p), you, bootstrapOf(host)), { t: 'server-device', server: `${line.name} (${serverName(address)})` });
    host.log(`${line.name} made one of your devices (0702)`);
    // Kept among your servers, for each computer of yours to ask it to open while you are away (0073, step 4b).
    await host.person.keepServerDevice?.(line).catch((e: Error) => host.log(`${line.name} not kept among your servers: ${e.message}`));
    return withStatus(201, { ...made, name: line.name });
  }),
  // Your new name said by your identity (0578: renamed while its key is in the key store, 0292): asked for your presence.
  gated(PERSON.sayName, async ({ host, req }) => {
    const keys = await personKeys(host);
    const p = await keys.readPerson();
    if (!p) throw new HttpError(404, 'Your identity is not on this computer');
    // Where a server keeps your identity (0702): your name kept there, and this device's vouch signed anew under it.
    if (!keys.holdsIdentity(p) && (await readAccount(host.keys.file))) {
      const signing = await keys.signingKey();
      const box = (await boxKeys(host.keys.file)).publicKey.toString('hex');
      const r = await accountAct(req.headers, host.keys.file, { kind: 'name', name: p.name, key: signing.publicKey.toString('hex'), box });
      if (!r?.vouched) throw new HttpError(502, 'Your server did not sign your name');
      await keysDo(async () => void (await keys.keepVouched(r.vouched, { key: signing, pending: false, box })));
      await personChanged(host);
      return { person: await hostPerson(host) };
    }
    await keys.identityAct(`say your name, ${p.name}, in your workspaces`, async () => {
      await keysDo(() => keys.sayName());
      await personChanged(host);
    });
    return { person: await hostPerson(host) };
  }),
];

// Personal backups (0422; the online copy before it, 0059, 0115): the person's copies of this workspace, kept in their
// settings and copied to by the core. Everyone sees how they stand (Sync syncs with them); adding and removing them is
// for the host's own person (manageOnline): the one running it, with their git sign-in, or a server device's person, with tokens
// they give it (0382). The kinds offered are those the features on for them describe (`kuraa.git-sites`).
/** Your identity's routes and pairing's: what a hub serves itself, with no workspace open (personRequest). */
const PERSON_ROUTES: Route<PersonHere, PersonGate>[] = [...personRoutes, ...accountRoutes, ...pairingRoutes];

/**
 * Your identity, on a hub with no workspace open (0386, 0402): its routes (`/api/person…`, `/api/pair…`) answered by
 * the hub, through `host`, which is no workspace's: whose identity it is, the hub's PersonScope, and its log. The access
 * code is the caller's to have checked. Whether it was one of them.
 */
export async function personRequest(host: PersonHere, req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  return dispatch(PERSON_ROUTES, { host, req, res, url, q: url.searchParams }, { log: (m) => host.log(m), check: personGate });
}
