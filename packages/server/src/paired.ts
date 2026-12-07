// Your servers, a server's side (decisions 0442, 0451, 0456): the people paired with it, its owner and admins, each
// able to hand it an invite link for a server from any computer of theirs, with nothing typed here.
//
// - `kuraa-host server pair` offers a line by pairing words (0171): this server's name and key, where it listens for
//   links, and a claim (people.ts). Whoever takes the words, and asks as their identity, becomes its owner where it has
//   none, else an admin (0456); with `--owner`, the owner. The owner's `admin-words` make an admin.
// - It listens on the DHT under a key pair made from its signing key (serverAdd.ts). Each request says whose it is (an
//   identity, signed over its connection): `add` joins by the link, as `server join` would, for the owner or an admin
//   (only a link for a server, the workspace's owner's, lets it in); the rest are the roles' own.
// - No one paired: it takes workspaces by `server join` alone, run from its shell, as it always did.
import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { pairingWords, serverAdds, type AddAnswer, type AddRequest, type CheckedIdentity, type KeyPair, type OfferEnd, type PairOffer, type ServerPeopleRole } from '@kuraa-writer/host';
import { CLAIM_MS, ServerPeople, type ClaimRole, type PeopleShown } from './people.js';

export interface PairedOptions {
  /** The server's folder: people.json kept there. */
  data: string;
  /** Its signing key: its key said in the line, and the key pair it listens on made from it. */
  signing: KeyPair;
  /** What it is called to people. */
  name: string;
  /** DHT bootstrap servers, as its devices use (none: the public network). */
  bootstrap?: unknown[];
  /** Joins a workspace by an invite link for a server, as `server join` does. */
  join: (link: string) => Promise<unknown>;
  /**
   * Whether a signing key was removed from its person's devices in a workspace this server holds (0473 W1): a device
   * so removed asks nothing more as its person.
   */
  keyRevoked?: (key: string) => Promise<boolean>;
  log?: (m: string) => void;
}

/** How long a join is waited for before answering `joining`: what fails at once (a link not for a server) is said. */
const QUICK_MS = 4_000;
/** Offers ended, kept a while for `server pair` to hear how. */
const OFFER_KEPT_MS = 15 * 60_000;

const IDENTITY_ONLY = 'changing this server’s owner or admins needs your identity: do it on the device keeping it';
const NO_ROLE = 'you are not this server’s owner or one of its admins (or no longer): pair it again (kuraa-host server pair, there)';

/** A small JSON body (at most 4 KB), or {} where there is none. */
async function readSmallJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of req) {
    text += String(chunk);
    if (text.length > 4096) throw new Error('Too large a request');
  }
  if (!text.trim()) return {};
  const v = JSON.parse(text) as unknown;
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

/** Not listening for what is handed to it (Paired.offer). */
class NotListening extends Error {}

export class Paired {
  private listener: { close(): Promise<void> } | null = null;
  private listening: Promise<void> | null = null;
  private readonly offers = new Map<string, { offer: PairOffer; state: 'waiting' | OfferEnd; at: number }>();
  /** Its owner and admins (0451). */
  readonly people: ServerPeople;

  constructor(private readonly o: PairedOptions) {
    this.people = new ServerPeople({ data: o.data, ...(o.log ? { log: o.log } : {}) });
  }

  /** Its people read, and listening for requests. */
  async start(): Promise<void> {
    // 0442's anonymous pairings, ended by 0456: their file gone.
    await rm(join(this.o.data, 'paired.json'), { force: true }).catch(() => undefined);
    await this.people.start();
    await this.listen();
  }

  /** Listening for requests, if it is not yet: one try at a time. */
  private listen(): Promise<void> {
    if (this.listener) return Promise.resolve();
    this.listening ??= (async () => {
      try {
        const { addKeyPair, listenForAdds } = await serverAdds();
        this.listener = await listenForAdds({ bootstrap: this.o.bootstrap, keyPair: addKeyPair(this.o.signing.secretKey), answer: (r, who) => this.answer(r, who), log: this.o.log });
      } finally {
        this.listening = null;
      }
    })();
    return this.listening;
  }

  async close(): Promise<void> {
    for (const o of this.offers.values()) await o.offer.cancel().catch(() => undefined);
    await this.listener?.close();
    this.listener = null;
    await this.people.close();
  }

  /**
   * Pairing words offered, for ten minutes, carrying a claim: whoever takes them, and asks as their identity, has its
   * role (0456: `person`, the owner where there is none, else an admin). None where it is not listening for what is
   * handed to it (no DHT when it started, and still none): paired, every hand-off would be "not reached".
   */
  async offer(role: ClaimRole = 'person'): Promise<{ id: string; code: string; expires: number }> {
    await this.listen().catch((e: Error) => {
      throw new NotListening(`This server is not listening for workspaces handed to it (${e.message}), so it pairs with no one: start it again where it reaches the network (server join still works)`);
    });
    const { newClaim, serverLine, addKeyPair } = await serverAdds();
    const { OFFER_MS, offerPairing } = await pairingWords();
    const now = Date.now();
    for (const [id, o] of this.offers) if (o.state !== 'waiting' && now - o.at > OFFER_KEPT_MS) this.offers.delete(id);
    const claim = newClaim();
    const at = addKeyPair(this.o.signing.secretKey).publicKey.toString('hex');
    const line = serverLine({ name: this.o.name, key: this.o.signing.publicKey.toString('hex'), at, claim });
    await this.people.offerClaim(claim, role, now + CLAIM_MS);
    const offer = offerPairing('server', line, { bootstrap: this.o.bootstrap });
    const entry = { offer, state: 'waiting' as 'waiting' | OfferEnd, at: now };
    // Listed by an id of its own: `server pair` asks how its offer ended by it.
    const id = randomBytes(12).toString('base64url');
    this.offers.set(id, entry);
    void offer.done.then(async (end) => {
      if (end === 'paired') this.o.log?.(`people: pairing words taken (${role === 'owner' ? 'for the owner' : role === 'admin' ? 'for an admin' : 'the owner where there is none, else an admin'})`);
      else await this.people.dropClaim(claim).catch(() => undefined);
      Object.assign(entry, { state: end, at: Date.now() });
    });
    await offer.ready;
    return { id, code: offer.code, expires: now + OFFER_MS };
  }

  /** What to answer a request from a computer, as the identity it is from (`who`, checked over the connection by serverAdd.ts). */
  async answer(r: AddRequest, who: CheckedIdentity): Promise<AddAnswer> {
    // Its log as kept here too, so a key a recovery replaced is refused.
    const me = await this.people.seen(who, (await serverAdds()).withKnownLog);
    // A device of the person's (0473 W1): not one they removed, and for routine requests alone.
    if (me.device) {
      if (await this.o.keyRevoked?.(me.key).catch(() => false)) return { t: 'refused', message: 'this device was removed from your devices: ask from one still yours' };
      if (r.t === 'admin-words' || r.t === 'owner' || (r.t === 'remove-admin' && r.id !== me.id)) return { t: 'refused', message: IDENTITY_ONLY };
    }
    const role = this.people.roleOf(me.id);
    if (r.t !== 'add') return this.answerAs(r, me, role);
    if (!role) return { t: 'refused', message: NO_ROLE };
    if (!r.link.trim().startsWith('kuraa-invite:')) return { t: 'refused', message: 'that is not an invite link' };
    this.o.log?.(`people: a workspace handed over by ${me.name}, its ${role}${r.by ? `, from ${r.by}` : ''}`);
    const joining = this.o.join(r.link.trim());
    const quick = await Promise.race([
      joining.then(() => null, (e: Error) => e),
      new Promise<'slow'>((resolve) => setTimeout(() => resolve('slow'), QUICK_MS).unref?.()),
    ]);
    if (quick instanceof Error) return { t: 'refused', message: quick.message };
    if (quick === 'slow') joining.catch((e: Error) => this.o.log?.(`people: a workspace handed over did not join: ${e.message}`));
    return { t: 'joining' };
  }

  /** The rest, each as an identity: a claim honoured; the people listed; anyone leaving; the owner's acts. */
  private async answerAs(r: Exclude<AddRequest, { t: 'add' }>, me: CheckedIdentity, role: ServerPeopleRole | null): Promise<AddAnswer> {
    if (r.t === 'claim') return { t: 'claimed', role: await this.people.claim(r.claim, me) };
    if (!role) return { t: 'refused', message: NO_ROLE };
    if (r.t === 'people') return { t: 'people', ...this.people.list(), you: role };
    // Anyone may leave (0456: the owner too, leaving the server with none); the rest is the owner's.
    if (r.t === 'remove-admin' && r.id === me.id) {
      await this.people.remove(me.id);
      return { t: 'done' };
    }
    if (role !== 'owner') return { t: 'refused', message: 'only the server’s owner may do that' };
    if (r.t === 'admin-words') {
      const { code, expires } = await this.offer('admin');
      return { t: 'words', code, expires };
    }
    if (r.t === 'remove-admin') {
      if (this.people.roleOf(r.id) !== 'admin') return { t: 'refused', message: 'they are not an admin here' };
      await this.people.remove(r.id);
      return { t: 'done' };
    }
    await this.people.makeOwner(r.id);
    return { t: 'done' };
  }

  /** Its routes, under the server's API (the access code checked): true where it answered. */
  async api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    const route = `${req.method} ${url.pathname}`;
    if (route === 'POST /hub/api/server/pair') {
      // Words making whoever takes them the owner where there is none, else an admin (0456); with role owner, the owner.
      const { role } = await readSmallJson(req).catch(() => ({}) as Record<string, unknown>);
      if (role !== undefined && role !== 'owner') {
        send(res, 400, { error: 'The one role pairing words may name is owner' });
        return true;
      }
      try {
        send(res, 201, await this.offer(role === 'owner' ? 'owner' : 'person'));
      } catch (e) {
        if (!(e instanceof NotListening)) throw e;
        send(res, 503, { error: e.message });
      }
      return true;
    }
    const offered = /^\/hub\/api\/server\/pair\/([A-Za-z0-9_-]{8,64})$/.exec(url.pathname);
    if (offered) {
      const o = this.offers.get(offered[1]!);
      if (!o) send(res, 404, { error: 'No such pairing offered here' });
      else if (req.method === 'DELETE') {
        await o.offer.cancel();
        send(res, 200, { ok: true });
      } else send(res, 200, { state: o.state });
      return true;
    }
    // Its owner and admins (0451), from its shell: listed, an admin made the owner, anyone taken off.
    if (route === 'GET /hub/api/server/people') {
      send(res, 200, this.people.list() satisfies PeopleShown);
      return true;
    }
    const person = /^\/hub\/api\/server\/people\/([0-9a-fA-F]{8,64})(\/owner)?$/.exec(url.pathname);
    if (person && (req.method === 'DELETE' || (req.method === 'POST' && person[2]))) {
      const id = this.people.idOf(person[1]!);
      if (!id) send(res, 404, { error: 'No one with a role here by that id (or a part of it naming two: give more of it)' });
      else if (req.method === 'POST') {
        try {
          await this.people.makeOwner(id);
          send(res, 200, { ok: true, id });
        } catch (e) {
          send(res, 400, { error: (e as Error).message });
        }
      } else send(res, 200, { ok: await this.people.remove(id), id });
      return true;
    }
    return false;
  }
}
