// Pairing words' routes (0171, 0454, 0473 W4; served from their definitions, core-routes' PAIRING: 0831 R10e), and what your identity's routes share of them (0792 R4: out of
// http.ts): offers made and watched here, words typed and redeemed, and a device's request waiting for its person.
import type { ServerResponse } from 'node:http';
import { z } from 'zod';
import { randomBytes } from './base/crypto.js';
import { HttpError } from './base/errors.js';
import { send, servedBy, withStatus, type Route } from './http-core.js';
import { PAIRING } from '@kuraa-writer/core-routes';
import { body } from './input.js';
import { RETIRING, hostPerson, keysDo, personChanged, personKeys } from './person-acts.js';
import type { PersonHere } from './person-scope.js';
import { keepSealKey } from './sealing.js';
import type { Offered } from './pairings.js';
import { loadInvite, loadPairing, successorLine, type PairKind, type PairOptions } from './peers/index.js';

/** A core route served from its definition (0831 R10e), answering through your identity's part of the host. */
const served = servedBy<PersonHere>();

// Pairing words (0171): a line shown as a code of four words for another computer to type, while both are online,
// instead of copied. Offered here (an invite link made here, or this computer's identity) and watched by the app until
// taken; typed where the line would be pasted (Add workspace, the hub's join; Sign in here, on the identity's holder).
const pairing = () => loadPairing();
/** The DHT bootstrap servers this host's devices use (none: the public network), for the process's one DHT node. */
export const bootstrapOf = (host: Pick<PersonHere, 'options'>) => (typeof host.options.peers === 'object' ? host.options.peers.bootstrap : undefined) ?? host.options.invites?.peers?.bootstrap;

/**
 * Redeem `typed`, a request of `kind`, as far as its person's answer (0473 W4): what asks is sent now (202: `asking`,
 * its `name` and signing `key`), and once /api/person/asking says yes, `reply` answers it and `finish` gives what
 * comes back there. Refused (400, 404) where the words are wrong, of another kind, or no one shows them.
 */
export async function askByWords<R extends { signing: string; name: string }>(host: PersonHere, res: ServerResponse, typed: string, kind: 'device' | 'move' | 'succeed', o: {
  read: (line: string) => R;
  /** `leave`: what its person said stays behind, where the answer retires an identity (1010). */
  reply: (r: R, leave: readonly string[]) => Promise<string>;
  finish: (r: R, last: string | undefined) => Promise<Record<string, unknown>>;
}): Promise<void> {
  const { ASK_MS, PairError, redeemPairing } = await pairing();
  const said = (e: unknown) => e instanceof HttpError ? e : e instanceof PairError ? new HttpError(e.reason === 'nobody' ? 404 : 400, e.message, e) : new HttpError(400, (e as Error).message, e);
  const id = randomBytes(12).toString('base64url');
  let shown!: (r: R) => void;
  const asked = new Promise<R>((resolve) => (shown = resolve));
  let answer!: (how: 'yes' | 'no' | 'late') => void;
  const answered = new Promise<'yes' | 'no' | 'late'>((resolve) => (answer = resolve));
  let left: readonly string[] = [];
  // Set as the request is read: a box, as a closure's assignment is not followed by the checker.
  const request: { r: R | null } = { r: null };
  const result = redeemPairing(typed, {
    bootstrap: bootstrapOf(host),
    opaque: host.options.opaque,
    // Your workspaces' servers' relays (0867): a device of yours on mobile data reached through one.
    relays: await ownRelays(host),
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
      if (how === 'late') throw new HttpError(408, 'No answer in time. Show the words again on the other device, and type them here.');
      if (how === 'no') throw new HttpError(409, 'Not added: nothing was signed for it');
      return o.reply(r, left);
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
  host.person.pairings.askings.set(id, { answer: (yes, leave = []) => { left = leave; answer(yes ? 'yes' : 'no'); }, result });
  // Kept no longer than the other device waits for it.
  setTimeout(() => host.person.pairings.askings.delete(id), ASK_MS + 10_000).unref?.();
  send(res, 202, { asking: id, name: r.name, key: r.signing });
}

/** How long an offer that ended is kept for the app to hear how (Pairings.offers). */
const OFFER_KEPT_MS = 15 * 60_000;
/** How long making an offer may take before it is given up (0748): announced on the network, from scratch on a computer new to it. */
const OFFER_READY_MS = 60_000;

/** The line a pairing code carries, fetched: refused if it is not of the kind wanted (the code is spent then). */
export async function redeemed(host: Pick<PersonHere, 'options'> | PairOptions, typed: string, kind: PairKind): Promise<string> {
  const { PairError, redeemPairing } = await pairing();
  let got;
  try {
    got = await redeemPairing(typed, 'options' in host ? { bootstrap: bootstrapOf(host), opaque: host.options.opaque } : host);
  } catch (e) {
    throw e instanceof PairError ? new HttpError(e.reason === 'nobody' ? 404 : 400, e.message, e) : e;
  }
  if (got.kind !== kind) throw new HttpError(400, wrongPlace(got.kind, kind));
  return got.line;
}

/** The relays an invite link names (0053, 0850), none where it cannot be read. */
async function linkRelays(link: string): Promise<string[]> {
  try {
    return (await loadInvite()).decodeLink(link).hints?.relays ?? [];
  } catch {
    return [];
  }
}

/** Relays that keep their key, as this person's workspaces here know them (0867): none where it cannot be told. */
export async function ownRelays(host: Pick<PersonHere, 'person'>): Promise<string[]> {
  return (await host.person.keptRelays?.().catch(() => [])) ?? [];
}

/** Words typed where a device's own are shown now (0454): where they go instead. */
export const WORDS_SHOWN_HERE = 'Words are shown here now. Type them on the device with your identity key, under Add a device…';

/** Words typed where another kind of code was wanted (the code is spent then): where to type them instead. */
export function wrongPlace(got: PairKind, wanted: PairKind): string {
  if (got === 'server') return 'Those words are a server’s. Type them under Settings › You › Your servers › Pair a server…';
  if (wanted === 'server') return 'Those words are not a server’s. On the server, run kuraa server pair, and type its words.';
  if (got === 'device') return 'Those words are from a device asking to be yours. Type them under Add a device…, on the device with your identity key.';
  if (got === 'succeed') return 'Those words are from an identity ready to take another’s place. Type them under Retire this identity…, signed in as the one to retire.';
  if (got === 'move') return 'Those words are from a device asking for your identity key. Type them under Move your identity key…, on the device that has it.';
  return 'Those words are an invite link’s. Type them in Add workspace › Join.';
}

export const pairingRoutes: Route<PersonHere>[] = [
  served(PAIRING.offer, async ({ host, body: read }) => {
    const { kind, line } = await read(body({ kind: z.enum(['invite', 'device', 'move', 'succeed'], { error: 'An invite link, this device asking to be yours, asking to keep your identity, or ready to have another retired into it' }), line: z.string().optional() }));
    if (kind === 'succeed' && !RETIRING.offered) throw new HttpError(404, 'Retiring an identity is not offered in this version of Kuraa');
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
        // Its X-Wing key as your identity named it in the same act (0755); none where it asked with none (named later).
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
    } else if (kind === 'succeed') {
      // This identity ready to have another retired into it (1010): the retiring one's device types the words, and
      // answers with what passes on.
      await hostPerson(host);
      const into = host.person.retiring?.().takenOver;
      if (!into) throw new HttpError(404, 'Another identity is retired into yours from the app');
      shown = successorLine(await into.said());
      answer = async (reply) => {
        const { name } = await into.answered(reply);
        host.log(`${name} retired into this identity (1010)`);
        return JSON.stringify({ ok: true });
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
    // An invite link's relays (0850: its workspace's server's), named in the offer's answer, so that the computer
    // typing the words gets through one where the two cannot connect directly; and those your workspaces here know
    // (0867), which a device asking to be yours has none of yet: the device typing the words names its own then.
    const relays = [...new Set([...(kind === 'invite' ? await linkRelays(shown) : []), ...(await ownRelays(host))])];
    const offer = offerPairing(kind, shown, { bootstrap, opaque: host.options.opaque, relays, ...(answer ? { answer } : {}) });
    // Shown only once it can be found by them (0748): words typed before the offer was announced found no one. Until
    // then the page says it is making a code.
    let late: NodeJS.Timeout | undefined;
    const standing = await Promise.race([
      offer.ready.then(() => 'ready' as const, (e: Error) => e),
      offer.done.then(() => new Error('The code was called off')),
      new Promise<Error>((resolve) => (late = setTimeout(() => resolve(new Error('This computer could not reach the network. Check that it is online, and try again.')), OFFER_READY_MS))),
    ]);
    clearTimeout(late);
    if (standing !== 'ready') {
      await offer.cancel();
      throw new HttpError(503, standing.message);
    }
    // The next code's swarm made now (0837), for words asked again: Make another, or Stop and Show the words.
    host.person.pairings.ahead = true;
    offerAhead({ bootstrap });
    const id = randomBytes(16).toString('base64url');
    const entry: Offered = { offer, state: 'waiting', at: now };
    offers.set(id, entry);
    void offer.done.then((end) => {
      Object.assign(entry, { state: end, at: Date.now() });
      // How it ended, and whether any computer reached it (0836): a code typed elsewhere that reached nothing here says
      // so on this side too, with how this computer stood on the network.
      const { reached, here } = offer.seen();
      if (end !== 'paired') host.log(`a pairing code (${kind}) ${end}: ${reached === 0 ? 'no computer reached it' : reached === 1 ? 'one computer reached it' : `${reached} computers reached it`}${here.length ? `. ${here.join('. ')}` : ''}`);
    });
    return withStatus(201, { id, code: offer.code, expires: now + OFFER_MS });
  }),
  // A code about to be asked for (0837: a dialog opened that shows one): its swarm made ahead, its own key announced.
  served(PAIRING.ahead, async ({ host }) => {
    host.person.pairings.ahead = true;
    (await pairing()).offerAhead({ bootstrap: bootstrapOf(host) });
    return { ok: true as const };
  }),
  served(PAIRING.state, async ({ host, params }) => {
    const o = host.person.pairings.offers.get(params.id);
    if (!o) throw new HttpError(404, 'No such code here');
    return { state: o.state };
  }),
  served(PAIRING.cancel, async ({ host, params }) => {
    await host.person.pairings.offers.get(params.id)?.offer.cancel();
    return { ok: true as const };
  }),
];
