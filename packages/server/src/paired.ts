// Your servers, a server's side (decision 0442): the people paired with it, each able to hand it an invite link for a
// server from any computer of theirs, with nothing typed here.
//
// - `kuraa-host server pair` offers a line by pairing words (0171): this server's name and key, where it listens for
//   links, and a new pairing (an id and a secret). Taken, the pairing is kept here (paired.json: the secret's hash only).
// - It listens on the DHT under a key pair made from its signing key (serverAdd.ts). A request with a pairing kept here
//   and its secret: `add` joins by the link, as `server join` would (only a link for a server, the workspace's owner's,
//   lets it in); `unpair` ends the pairing.
// - `server paired` lists the pairings, `server unpair <id>` ends one.
// - Its owner and admins (0451, people.ts): identities that hand it workspaces as a pairing does, the owner saying who
//   the admins are, from the app. Made by words with a claim (`server pair --owner|--admin`, or the owner's
//   `admin-words`), taken in the app as `server pair`'s are.
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pairingWords, sameSecret, serverAdds, writePrivate, type AddAnswer, type AddRequest, type CheckedIdentity, type KeyPair, type OfferEnd, type PairOffer, type ServerPeopleRole } from '@kuraa-writer/host';
import { CLAIM_MS, ServerPeople, type PeopleShown } from './people.js';

/** A pairing as kept: its id, its secret's hash, when it was made, and when last used and by which computer. */
export interface Pairing {
  id: string;
  hash: string;
  at: number;
  used?: number;
  by?: string;
}

/** A pairing as listed (never its hash). */
export type PairingShown = Omit<Pairing, 'hash'>;

export interface PairedOptions {
  /** The server's folder: paired.json kept there. */
  data: string;
  /** Its signing key: its key said in the line, and the key pair it listens on made from it. */
  signing: KeyPair;
  /** What it is called to people. */
  name: string;
  /** DHT bootstrap servers, as its devices use (none: the public network). */
  bootstrap?: unknown[];
  /** Joins a workspace by an invite link for a server, as `server join` does. */
  join: (link: string) => Promise<unknown>;
  log?: (m: string) => void;
}

/** How long a join is waited for before answering `joining`: what fails at once (a link not for a server) is said. */
const QUICK_MS = 4_000;
/** Offers ended, kept a while for `server pair` to hear how. */
const OFFER_KEPT_MS = 15 * 60_000;
const ID = /^[A-Za-z0-9_-]{8,64}$/;

const hashOf = (secret: string) => createHash('sha256').update('kuraa-server-pairing\0').update(secret).digest('hex');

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
  private readonly file: string;
  private pairings: Pairing[] = [];
  private listener: { close(): Promise<void> } | null = null;
  private listening: Promise<void> | null = null;
  private readonly offers = new Map<string, { offer: PairOffer; state: 'waiting' | OfferEnd; at: number }>();
  private writing: Promise<void> = Promise.resolve();
  /** Its owner and admins (0451). */
  readonly people: ServerPeople;

  constructor(private readonly o: PairedOptions) {
    this.file = join(o.data, 'paired.json');
    this.people = new ServerPeople({ data: o.data, ...(o.log ? { log: o.log } : {}) });
  }

  /** Its pairings and people read, and listening for requests. */
  async start(): Promise<void> {
    this.pairings = await readFile(this.file, 'utf8').then((t) => {
      const v = JSON.parse(t) as { pairings?: unknown };
      return Array.isArray(v.pairings) ? v.pairings.filter((p): p is Pairing => !!p && typeof p.id === 'string' && ID.test(p.id) && typeof p.hash === 'string' && typeof p.at === 'number') : [];
    }, () => []);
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
    await this.writing;
    await this.people.close();
  }

  private save(): Promise<void> {
    const text = `${JSON.stringify({ pairings: this.pairings }, null, 1)}\n`;
    this.writing = this.writing.then(() => writePrivate(this.file, text)).catch((e: Error) => this.o.log?.(`pairings: could not write ${this.file}: ${e.message}`));
    return this.writing;
  }

  /** The pairings, as listed. */
  list(): PairingShown[] {
    return this.pairings.map(({ hash, ...rest }) => (void hash, rest));
  }

  /** A pairing ended; false where there was none by that id. */
  async unpair(id: string): Promise<boolean> {
    const before = this.pairings.length;
    this.pairings = this.pairings.filter((p) => p.id !== id);
    if (this.pairings.length === before) return false;
    await this.save();
    return true;
  }

  /**
   * A new pairing offered by words, for ten minutes: kept here once its line is taken. With a role (0451), a claim to
   * it instead: whoever takes the words, and asks as their identity, has it. None where it is not listening for what
   * is handed to it (no DHT when it started, and still none): paired, every hand-off would be "not reached".
   */
  async offer(role?: ServerPeopleRole): Promise<{ id: string; code: string; expires: number }> {
    await this.listen().catch((e: Error) => {
      throw new NotListening(`This server is not listening for workspaces handed to it (${e.message}), so it pairs with no one: start it again where it reaches the network (server join still works)`);
    });
    const { newClaim, newPairing, serverLine, addKeyPair } = await serverAdds();
    const { OFFER_MS, offerPairing } = await pairingWords();
    const now = Date.now();
    for (const [id, o] of this.offers) if (o.state !== 'waiting' && now - o.at > OFFER_KEPT_MS) this.offers.delete(id);
    const { pair, secret } = newPairing();
    const claim = role ? newClaim() : null;
    const at = addKeyPair(this.o.signing.secretKey).publicKey.toString('hex');
    const line = serverLine({ name: this.o.name, key: this.o.signing.publicKey.toString('hex'), at, ...(claim ? { claim } : { pair, secret }) });
    if (claim) await this.people.offerClaim(claim, role!, now + CLAIM_MS);
    const offer = offerPairing('server', line, { bootstrap: this.o.bootstrap });
    const entry = { offer, state: 'waiting' as 'waiting' | OfferEnd, at: now };
    // Listed by the pairing's id either way: `server pair` asks how its offer ended by it.
    this.offers.set(pair, entry);
    void offer.done.then(async (end) => {
      if (end === 'paired' && !claim) {
        this.pairings.push({ id: pair, hash: hashOf(secret), at: Date.now() });
        await this.save();
        this.o.log?.(`pairings: paired (${pair})`);
      }
      if (end === 'paired' && claim) this.o.log?.(`people: words for ${role === 'owner' ? 'the owner' : 'an admin'} taken`);
      if (end !== 'paired' && claim) await this.people.dropClaim(claim);
      Object.assign(entry, { state: end, at: Date.now() });
    });
    await offer.ready;
    return { id: pair, code: offer.code, expires: now + OFFER_MS };
  }

  /** The pairing a request names, where its secret is right. */
  private pairing(pair: string | undefined, secret: string | undefined): Pairing | null {
    const p = pair ? this.pairings.find((x) => x.id === pair) : undefined;
    const want = p ? Buffer.from(p.hash, 'hex') : Buffer.alloc(32);
    const got = Buffer.from(hashOf(secret ?? ''), 'hex');
    return p && sameSecret(want, got) ? p : null;
  }

  /**
   * What to answer a request from a computer: with a pairing kept here and its secret (0442), or as an identity with a
   * role here (0451; `who`, checked over the connection by serverAdd.ts).
   */
  async answer(r: AddRequest, who: CheckedIdentity | null = null): Promise<AddAnswer> {
    const notPaired: AddAnswer = { t: 'refused', message: 'this server is not paired with you (or no longer): pair it again (kuraa-host server pair, there)' };
    if (r.t === 'unpair') {
      const p = this.pairing(r.pair, r.secret);
      if (!p) return notPaired;
      await this.unpair(p.id);
      this.o.log?.(`pairings: ended from a computer of its person (${p.id})`);
      return { t: 'unpaired' };
    }
    // An identity: with its log as kept here too, so a key a recovery replaced is refused.
    const me = who ? await this.people.seen(who, (await serverAdds()).withKnownLog) : null;
    const role = me ? this.people.roleOf(me.id) : null;
    if (r.t !== 'add') return this.answerAs(r, me, role);
    const p = this.pairing(r.pair, r.secret);
    if (!p && !role) return r.pair || !me ? notPaired : { t: 'refused', message: 'you are not this server’s owner or one of its admins (or no longer)' };
    if (!r.link.trim().startsWith('kuraa-invite:')) return { t: 'refused', message: 'that is not an invite link' };
    if (p) {
      Object.assign(p, { used: Date.now(), ...(r.by ? { by: r.by } : {}) });
      void this.save();
      this.o.log?.(`pairings: a workspace handed over by ${r.by || 'a computer'} (${p.id})`);
    } else this.o.log?.(`people: a workspace handed over by ${me!.name}, its ${role}${r.by ? `, from ${r.by}` : ''}`);
    const joining = this.o.join(r.link.trim());
    const quick = await Promise.race([
      joining.then(() => null, (e: Error) => e),
      new Promise<'slow'>((resolve) => setTimeout(() => resolve('slow'), QUICK_MS).unref?.()),
    ]);
    if (quick instanceof Error) return { t: 'refused', message: quick.message };
    if (quick === 'slow') joining.catch((e: Error) => this.o.log?.(`pairings: a workspace handed over did not join: ${e.message}`));
    return { t: 'joining' };
  }

  /** 0451's requests, each as an identity: a claim honoured; the people listed; the owner's acts; an admin leaving. */
  private async answerAs(r: Exclude<AddRequest, { t: 'add' | 'unpair' }>, me: CheckedIdentity | null, role: ServerPeopleRole | null): Promise<AddAnswer> {
    if (!me) return { t: 'refused', message: 'this asks who you are: update the app' };
    if (r.t === 'claim') return { t: 'claimed', role: await this.people.claim(r.claim, me) };
    if (!role) return { t: 'refused', message: 'you are not this server’s owner or one of its admins (or no longer)' };
    if (r.t === 'people') return { t: 'people', ...this.people.list(), you: role };
    // An admin may leave; the rest is the owner's.
    if (r.t === 'remove-admin' && r.id === me.id && role === 'admin') {
      await this.people.remove(me.id);
      return { t: 'done' };
    }
    if (role !== 'owner') return { t: 'refused', message: 'only the server’s owner may do that' };
    if (r.t === 'admin-words') {
      const { code, expires } = await this.offer('admin');
      return { t: 'words', code, expires };
    }
    if (r.t === 'remove-admin') {
      if (r.id === me.id) return { t: 'refused', message: 'the owner stays: make someone else the owner first' };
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
      // With a role (0451): words making whoever takes them its owner or an admin.
      const { role } = await readSmallJson(req).catch(() => ({}) as Record<string, unknown>);
      if (role !== undefined && role !== 'owner' && role !== 'admin') {
        send(res, 400, { error: 'A role is owner or admin' });
        return true;
      }
      try {
        send(res, 201, await this.offer(role as ServerPeopleRole | undefined));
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
    if (route === 'GET /hub/api/server/paired') {
      send(res, 200, { pairings: this.list() });
      return true;
    }
    const one = /^\/hub\/api\/server\/paired\/([A-Za-z0-9_-]{8,64})$/.exec(url.pathname);
    if (one && req.method === 'DELETE') {
      if (await this.unpair(one[1]!)) send(res, 200, { ok: true });
      else send(res, 404, { error: 'No pairing by that id' });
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
