// Pairing words' routes (0171, 0454, 0473 W4), and what your identity's routes share of them (0792 R4: out of
// http.ts): offers made and watched here, words typed and redeemed, and a device's request waiting for its person.
import type { ServerResponse } from 'node:http';
import { z } from 'zod';
import { randomBytes } from './base/crypto.js';
import { HttpError } from './base/errors.js';
import { readChecked, send, type Route } from './http-core.js';
import { body } from './input.js';
import { hostPerson, keysDo, personChanged, personKeys } from './person-acts.js';
import type { PersonHere } from './person-scope.js';
import { keepSealKey } from './sealing.js';
import type { Offered } from './pairings.js';

const route = (method: Route['method'], path: Route['path'], handle: Route<PersonHere>['handle']): Route<PersonHere> => ({ method, path, handle });

// Pairing words (0171): a line shown as a code of four words for another computer to type, while both are online,
// instead of copied. Offered here (an invite link made here, or this computer's identity) and watched by the app until
// taken; typed where the line would be pasted (Add workspace, the hub's join; Sign in here, on the identity's holder).
const pairing = () => import('./peers/pairing.js');
/** The DHT bootstrap servers this host's devices use (none: the public network), for the process's one DHT node. */
export const bootstrapOf = (host: Pick<PersonHere, 'options'>) => (typeof host.options.peers === 'object' ? host.options.peers.bootstrap : undefined) ?? host.options.invites?.peers?.bootstrap;

/**
 * Redeem `typed`, a request of `kind`, as far as its person's answer (0473 W4): what asks is sent now (202: `asking`,
 * its `name` and signing `key`), and once /api/person/asking says yes, `reply` answers it and `finish` gives what
 * comes back there. Refused (400, 404) where the words are wrong, of another kind, or no one shows them.
 */
export async function askByWords<R extends { signing: string; name: string }>(host: PersonHere, res: ServerResponse, typed: string, kind: 'device' | 'move', o: {
  read: (line: string) => R;
  reply: (r: R) => Promise<string>;
  finish: (r: R, last: string | undefined) => Promise<Record<string, unknown>>;
}): Promise<void> {
  const { ASK_MS, PairError, redeemPairing } = await pairing();
  const said = (e: unknown) => e instanceof HttpError ? e : e instanceof PairError ? new HttpError(e.reason === 'nobody' ? 404 : 400, e.message) : new HttpError(400, (e as Error).message);
  const id = randomBytes(12).toString('base64url');
  let shown!: (r: R) => void;
  const asked = new Promise<R>((resolve) => (shown = resolve));
  let answer!: (how: 'yes' | 'no' | 'late') => void;
  const answered = new Promise<'yes' | 'no' | 'late'>((resolve) => (answer = resolve));
  // Set as the request is read: a box, as a closure's assignment is not followed by the checker.
  const request: { r: R | null } = { r: null };
  const result = redeemPairing(typed, {
    bootstrap: bootstrapOf(host),
    opaque: host.options.opaque,
    respond: async (got, line) => {
      if (got !== kind) throw new HttpError(400, wrongPlace(got, kind));
      const r = o.read(line);
      request.r = r;
      shown(r);
      const late = setTimeout(() => answer('late'), ASK_MS);
      late.unref?.();
      const how = await answered;
      clearTimeout(late);
      host.person.pairings.askings.delete(id);
      if (how === 'late') throw new HttpError(408, 'Not answered in time: show the words again on the other device, and type them here');
      if (how === 'no') throw new HttpError(409, 'Not added: nothing was signed for it');
      return o.reply(r);
    },
  }).then(async (got) => {
    if (got.kind !== kind || !request.r) throw new HttpError(400, wrongPlace(got.kind, kind));
    return o.finish(request.r, got.last);
  }).catch((e: unknown) => {
    throw said(e);
  });
  // Answered or not, never left unheard.
  result.catch(() => undefined);
  const r = await Promise.race([asked, result.then(() => null)]);
  if (!r) throw new HttpError(400, wrongPlace(kind === 'device' ? 'move' : 'device', kind));
  host.person.pairings.askings.set(id, { answer: (yes) => answer(yes ? 'yes' : 'no'), result });
  // Kept no longer than the other device waits for it.
  setTimeout(() => host.person.pairings.askings.delete(id), ASK_MS + 10_000).unref?.();
  send(res, 202, { asking: id, name: r.name, key: r.signing });
}

/** How long an offer that ended is kept for the app to hear how (Pairings.offers). */
const OFFER_KEPT_MS = 15 * 60_000;
/** How long making an offer may take before it is given up (0748): announced on the network, from scratch on a computer new to it. */
const OFFER_READY_MS = 60_000;

/** The line a pairing code carries, fetched: refused if it is not of the kind wanted (the code is spent then). */
export async function redeemed(host: Pick<PersonHere, 'options'> | import('./peers/pairing.js').PairOptions, typed: string, kind: import('./peers/pairing.js').PairKind): Promise<string> {
  const { PairError, redeemPairing } = await pairing();
  let got;
  try {
    got = await redeemPairing(typed, 'options' in host ? { bootstrap: bootstrapOf(host), opaque: host.options.opaque } : host);
  } catch (e) {
    throw e instanceof PairError ? new HttpError(e.reason === 'nobody' ? 404 : 400, e.message) : e;
  }
  if (got.kind !== kind) throw new HttpError(400, wrongPlace(got.kind, kind));
  return got.line;
}

/** Words typed where a device's own are shown now (0454): where they go instead. */
export const WORDS_SHOWN_HERE = 'Words are shown here now: on the device holding your identity, type them under Settings › You › Add a device…';

/** Words typed where another kind of code was wanted (the code is spent then): where to type them instead. */
export function wrongPlace(got: import('./peers/pairing.js').PairKind, wanted: import('./peers/pairing.js').PairKind): string {
  if (got === 'server') return 'Those words carried a server, to pair with you: type them under Settings › You › Your servers › Pair a server…';
  if (wanted === 'server') return 'Those words did not come from a server: on the server, run kuraa server pair, and type the words it shows';
  if (got === 'device') return 'Those words come from a device asking to be yours: type them under Settings › You › Add a device…, on the device that holds your identity';
  if (got === 'move') return 'Those words come from a device asking to hold your identity: type them under Settings › You › Move…, on the device that holds it now';
  return 'Those words carried an invite link: type a code for a link in Add workspace › Join';
}

export const pairingRoutes: Route<PersonHere>[] = [
  route('POST', '/api/pair', async ({ host, req, res }) => {
    const { kind, line } = await readChecked(req, body({ kind: z.enum(['invite', 'device', 'move'], { error: 'An invite link, this device asking to be yours, or asking to keep your identity' }), line: z.string().optional() }));
    let shown: string;
    let answer: ((reply: string) => Promise<string>) | undefined;
    if (kind === 'device') {
      // This device asking your identity's holder to vouch for its key (0454): it shows the words, the holder types them.
      await hostPerson(host);
      const keys = await personKeys(host);
      const asked = await keys.requestKey();
      shown = keys.deviceRequest(asked.key.publicKey.toString('hex'), await host.person.deviceName(), asked.box, asked.xwing);
      answer = async (reply) => {
        const r = JSON.parse(reply) as { vouched?: unknown; xwing?: unknown; you?: unknown };
        await keysDo(async () => void (await keys.keepVouched(r.vouched, asked)));
        // TRANSITION(0755, until 0.32): a holder from before 0755 answers no X-Wing statement
        // Its X-Wing key as your identity named it in the same act (0755); none from a holder from before.
        await keys.keepXwingAnswered(r.xwing, asked).catch((e: Error) => host.log(`this device’s X-Wing key: ${e.message}`));
        // A new signing key (another identity's was here): each copy starts again with it, as signing in again does.
        if (asked.pending) {
          await host.person.comeBack();
        }
        // Your settings' workspace, and the key they are sealed with, as the holder has them (0205, 0454).
        const you = keys.youOf(r.you);
        if (you?.seal) await keepSealKey(you.seal, host.keys.file);
        if (you) void host.person.youJoin(you).catch((e: Error) => host.log(`your settings: ${e.message}`));
        await personChanged(host);
        host.log('this device was vouched for by your identity’s holder (0454)');
        return JSON.stringify({ ok: true });
      };
    } else if (kind === 'move') {
      // This device asking to keep your identity (0454: Move…): a key made for it, which the holder moves it to.
      await hostPerson(host);
      const keys = await personKeys(host);
      let here: Awaited<ReturnType<typeof keys.moveHere>> | undefined;
      await keysDo(async () => void (here = await keys.moveHere()));
      // Its file pinned (as requestKey's): the answer comes later, to this person's keys (0479).
      const { key, file } = here!;
      const signing = (await keys.signingKey()).publicKey.toString('hex');
      shown = keys.moveRequest({ key: key.publicKey.toString('hex'), signing, name: await host.person.deviceName() });
      answer = async (reply) => {
        let event: unknown;
        await keysDo(async () => void (event = await keys.takeMove(JSON.parse(reply), key, file)));
        await personChanged(host);
        host.log('your identity is kept on this device now, moved here by the device that had it (0454)');
        return JSON.stringify({ event });
      };
    } else {
      // A link made here, by whoever may make them.
      if (!host.options.invites) throw new HttpError(403, 'Making invitations from the app is turned off on this host');
      if (!line?.startsWith('kuraa-invite:')) throw new HttpError(400, 'The invite link to show as a code (kuraa-invite:…)');
      shown = line;
    }
    const offers = host.person.pairings.offers;
    const now = Date.now();
    for (const [id, o] of offers) if (o.state !== 'waiting' && now - o.at > OFFER_KEPT_MS) offers.delete(id);
    const { OFFER_MS, offerAhead, offerPairing } = await pairing();
    const bootstrap = bootstrapOf(host);
    const offer = offerPairing(kind, shown, { bootstrap, opaque: host.options.opaque, ...(answer ? { answer } : {}) });
    // Shown only once it can be found by them (0748): words typed before the offer was announced found no one. Until
    // then the page says it is making a code.
    let late: NodeJS.Timeout | undefined;
    const standing = await Promise.race([
      offer.ready.then(() => 'ready' as const, (e: Error) => e),
      offer.done.then(() => new Error('The code was called off')),
      new Promise<Error>((resolve) => (late = setTimeout(() => resolve(new Error('This computer could not reach the network in time to offer a code: check that it is online, and try again')), OFFER_READY_MS))),
    ]);
    clearTimeout(late);
    if (standing !== 'ready') {
      await offer.cancel();
      throw new HttpError(503, standing.message);
    }
    // The next code's swarm made now (0836), for words asked again: Make another, or Stop and Show the words.
    host.person.pairings.ahead = true;
    offerAhead({ bootstrap });
    const id = randomBytes(16).toString('base64url');
    const entry: Offered = { offer, state: 'waiting', at: now };
    offers.set(id, entry);
    void offer.done.then((end) => Object.assign(entry, { state: end, at: Date.now() }));
    send(res, 201, { id, code: offer.code, expires: now + OFFER_MS });
  }),
  // A code about to be asked for (0836: a dialog opened that shows one): its swarm made ahead, its own key announced.
  route('POST', '/api/pair/ahead', async ({ host, res }) => {
    host.person.pairings.ahead = true;
    (await pairing()).offerAhead({ bootstrap: bootstrapOf(host) });
    send(res, 200, { ok: true });
  }),
  route('GET', /^\/api\/pair\/([A-Za-z0-9_-]{22})$/, async ({ host, res, params }) => {
    const o = host.person.pairings.offers.get(params[0]!);
    if (!o) throw new HttpError(404, 'No such code here');
    send(res, 200, { state: o.state });
  }),
  route('DELETE', /^\/api\/pair\/([A-Za-z0-9_-]{22})$/, async ({ host, res, params }) => {
    await host.person.pairings.offers.get(params[0]!)?.offer.cancel();
    send(res, 200, { ok: true });
  }),
];
