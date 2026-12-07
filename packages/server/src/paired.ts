// Your servers, a server's side (decision 0442): the people paired with it, each able to hand it an invite link for a
// server from any computer of theirs, with nothing typed here.
//
// - `kuraa-host server pair` offers a line by pairing words (0171): this server's name and key, where it listens for
//   links, and a new pairing (an id and a secret). Kept here before the words are shown (paired.json: the secret's hash
//   only), so a pairing that could not be written is never said to be made; listed once the line is taken (0453, L5).
// - It listens on the DHT under a key pair made from its signing key (serverAdd.ts). A request with a pairing kept here
//   and its secret: `add` joins by the link, as `server join` would (only a link for a server, the workspace's owner's,
//   lets it in); `unpair` ends the pairing.
// - `server paired` lists the pairings, `server unpair <id>` ends one.
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pairingWords, sameSecret, serverAdds, writePrivate, type AddAnswer, type AddRequest, type KeyPair, type OfferEnd, type PairOffer } from '@kuraa-writer/host';

/** A pairing as kept: its id, its secret's hash, when it was made, and when last used and by which computer. */
export interface Pairing {
  id: string;
  hash: string;
  at: number;
  used?: number;
  by?: string;
  /** Kept while its words are offered, before they are taken (0453, L5): not listed, and let go at the next start. */
  offered?: true;
}

/** A pairing as listed (never its hash). */
export type PairingShown = Omit<Pairing, 'hash' | 'offered'>;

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

  constructor(private readonly o: PairedOptions) {
    this.file = join(o.data, 'paired.json');
  }

  /** Its pairings read, and listening for requests. */
  async start(): Promise<void> {
    this.pairings = await readFile(this.file, 'utf8').then((t) => {
      const v = JSON.parse(t) as { pairings?: unknown };
      return Array.isArray(v.pairings) ? v.pairings.filter((p): p is Pairing => !!p && typeof p.id === 'string' && ID.test(p.id) && typeof p.hash === 'string' && typeof p.at === 'number' && !p.offered) : [];
    }, () => []);
    await this.listen();
  }

  /** Listening for requests, if it is not yet: one try at a time. */
  private listen(): Promise<void> {
    if (this.listener) return Promise.resolve();
    this.listening ??= (async () => {
      try {
        const { addKeyPair, listenForAdds } = await serverAdds();
        this.listener = await listenForAdds({ bootstrap: this.o.bootstrap, keyPair: addKeyPair(this.o.signing.secretKey), answer: (r) => this.answer(r), log: this.o.log });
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
  }

  /** The pairings written, in turn; refused where they could not be (said in the log too), for whoever awaits it. */
  private save(): Promise<void> {
    const text = `${JSON.stringify({ pairings: this.pairings }, null, 1)}\n`;
    const written = this.writing.then(() => writePrivate(this.file, text));
    this.writing = written.catch((e: Error) => this.o.log?.(`pairings: could not write ${this.file}: ${e.message}`));
    return written;
  }

  /** The pairings, as listed. */
  list(): PairingShown[] {
    return this.pairings.filter((p) => !p.offered).map(({ hash, offered, ...rest }) => (void hash, void offered, rest));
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
   * A new pairing offered by words, for ten minutes: kept here once its line is taken. None where it is not listening
   * for what is handed to it (no DHT when it started, and still none): paired, every hand-off would be "not reached".
   */
  async offer(): Promise<{ id: string; code: string; expires: number }> {
    await this.listen().catch((e: Error) => {
      throw new NotListening(`This server is not listening for workspaces handed to it (${e.message}), so it pairs with no one: start it again where it reaches the network (server join still works)`);
    });
    const { newPairing, serverLine, addKeyPair } = await serverAdds();
    const { OFFER_MS, offerPairing } = await pairingWords();
    const now = Date.now();
    for (const [id, o] of this.offers) if (o.state !== 'waiting' && now - o.at > OFFER_KEPT_MS) this.offers.delete(id);
    const { pair, secret } = newPairing();
    // Kept before its words are shown (0453, L5): a pairing that could not be written is refused now, not lost after
    // the computer was told it was paired. Its secret goes only to whoever has the words, so kept early it lets in no one.
    this.pairings.push({ id: pair, hash: hashOf(secret), at: now, offered: true });
    try {
      await this.save();
    } catch (e) {
      this.pairings = this.pairings.filter((p) => p.id !== pair);
      throw new Error(`This server could not keep the pairing (${(e as Error).message}), so it offers none`, { cause: e });
    }
    const line = serverLine({ name: this.o.name, key: this.o.signing.publicKey.toString('hex'), at: addKeyPair(this.o.signing.secretKey).publicKey.toString('hex'), pair, secret });
    const offer = offerPairing('server', line, { bootstrap: this.o.bootstrap });
    const entry = { offer, state: 'waiting' as 'waiting' | OfferEnd, at: now };
    this.offers.set(pair, entry);
    void offer.done.then(async (end) => {
      if (end === 'paired') {
        const p = this.pairings.find((x) => x.id === pair);
        if (p) {
          p.at = Date.now();
          delete p.offered;
        }
        await this.save().catch(() => undefined);
        this.o.log?.(`pairings: paired (${pair})`);
      } else if (this.pairings.some((x) => x.id === pair)) {
        // Not taken (expired, refused, cancelled): its secret was never given, and is let go.
        this.pairings = this.pairings.filter((x) => x.id !== pair);
        await this.save().catch(() => undefined);
      }
      Object.assign(entry, { state: end, at: Date.now() });
    });
    await offer.ready;
    return { id: pair, code: offer.code, expires: now + OFFER_MS };
  }

  /** What to answer a request from a computer: only with a pairing kept here and its secret. */
  async answer(r: AddRequest): Promise<AddAnswer> {
    const p = this.pairings.find((x) => x.id === r.pair);
    const want = p ? Buffer.from(p.hash, 'hex') : Buffer.alloc(32);
    const got = Buffer.from(hashOf(r.secret), 'hex');
    if (!p || !sameSecret(want, got)) return { t: 'refused', message: 'this server is not paired with you (or no longer): pair it again (kuraa-host server pair, there)' };
    if (r.t === 'unpair') {
      await this.unpair(p.id).catch(() => undefined);
      this.o.log?.(`pairings: ended from a computer of its person (${p.id})`);
      return { t: 'unpaired' };
    }
    if (!r.link.trim().startsWith('kuraa-invite:')) return { t: 'refused', message: 'that is not an invite link' };
    Object.assign(p, { used: Date.now(), ...(r.by ? { by: r.by } : {}) });
    void this.save().catch(() => undefined);
    this.o.log?.(`pairings: a workspace handed over by ${r.by || 'a computer'} (${p.id})`);
    const joining = this.o.join(r.link.trim());
    const quick = await Promise.race([
      joining.then(() => null, (e: Error) => e),
      new Promise<'slow'>((resolve) => setTimeout(() => resolve('slow'), QUICK_MS).unref?.()),
    ]);
    if (quick instanceof Error) return { t: 'refused', message: quick.message };
    if (quick === 'slow') joining.catch((e: Error) => this.o.log?.(`pairings: a workspace handed over did not join: ${e.message}`));
    return { t: 'joining' };
  }

  /** Its routes, under the server's API (the access code checked): true where it answered. */
  async api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    const route = `${req.method} ${url.pathname}`;
    if (route === 'POST /hub/api/server/pair') {
      try {
        send(res, 201, await this.offer());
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
    return false;
  }
}
