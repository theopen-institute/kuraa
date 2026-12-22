// Your servers, a server's side (decisions 0442, 0451, 0456): the people paired with it, its owner and admins, each
// able to hand it an invite link for a server from any computer of theirs, with nothing typed here.
//
// - `kuraa server pair` offers a line by pairing words (0171): this server's name and key, where it listens for
//   links, and a claim (people.ts). Whoever takes the words, and asks as their identity, becomes its owner where it has
//   none, else an admin (0456); with `--owner`, the owner. The owner's `admin-words` make an admin.
// - It listens on the DHT under a key pair made from its signing key (serverAdd.ts). Each request says whose it is (an
//   identity, signed over its connection): `add` joins by the link, as `server join` would, for the owner or an admin
//   (only a link for a server, the workspace's owner's, lets it in); `keep-settings` joins their settings' store so, to
//   carry it sealed as theirs (0830); the rest are the roles' own.
// - Its settings and how it stands (0638, settings.ts): shown to its owner and admins; changed, a test mail sent,
//   restarted and a workspace let go of by its owner (changing them, and letting one go, as their identity).
// - Its name as it is now, beside each answer (0645): what its line would carry, a new name taking effect as it starts.
// - Its accounts (0642): listed to its owner and admins; someone invited by its owner, as their identity.
// - The workspaces of its accounts' people (0697), where it keeps them: each handed by its person, as an owner's or an
//   admin's is, by a link for a server that person granted (the workspace's owner's, which its devices check).
// - The workspaces it gives its accounts' people (0698, given.ts): listed, given, given more links and no longer given by
//   its owner and admins; an invitation may give its address some of them.
// - No one paired: it takes workspaces by `server join` alone, run from its shell, as it always did.
import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { HttpError, dispatch, pairingWords, readEvent, readInviteLink, resolveIdentity, serve, serverAdds, withStatus, type Asked, type RouteIn, type AddAnswer, type AddRequest, type CheckedIdentity, type OfferEnd, type SecretPair, type PairOffer, type ServerAbout, type ServerPeopleRole } from '@kuraa-writer/host';
import { checked } from '@kuraa-writer/feature-kit';
import type { ServerRequest } from '@kuraa-writer/host-kit';
import { SERVER_OWN } from '@kuraa-writer/core-routes';
import { z } from 'zod';
import { CLAIM_MS, ServerPeople, type ClaimRole } from './people.js';
import type { ServerSettingsFile } from './settings.js';
import type { Accounts } from './accounts.js';
import { GivenRefused, type GivenWorkspaces } from './given.js';
import { ForPeopleRefused, type ForPeople } from './forPeople.js';

/**
 * The server made one of its people's devices (0702): by their holder, as their identity, from Your servers. Its key
 * as theirs (their server device's, or one kept for them a while), then their identity's word for it taken, with a one-time
 * link to make a passkey here, so their browsers sign in to it.
 */
export interface ServerDeviceMaking {
  /**
   * Whether this person may make it their device (0950): as its owner lets them, by their role here (`role`), or being in
   * a workspace it holds.
   */
  may(person: string, role: ServerPeopleRole | null): Promise<boolean>;
  /** The key it would sign with as theirs, and its box key (0702: named in their statement for it as a device). */
  keyFor(person: string): Promise<{ key: string; box: string; xwing?: string; xwingProof?: string }>;
  /** Made, by their identity's word for its key; `xwing`, its X-Wing key as their identity named it in the same act (0779). */
  make(person: CheckedIdentity, vouched: unknown, you: unknown, xwing?: unknown): Promise<{ link: string; expires: number }>;
  /** Its key as sealed to a device of their person's, by its box key (0073, step 4b). */
  vaultFor(person: string, box: string): Promise<string | null>;
  /** Their server device opened for a while, by its key as a device of theirs opened it (0073, step 4b). */
  openFor(person: string, vault: Buffer): Promise<{ until: number }>;
}

export interface PairedOptions {
  /** The server's folder: people.json kept there. */
  data: string;
  /** Its signing key: its key said in the line, and the key pair it listens on made from it. */
  signing: SecretPair;
  /** What it is called to people. */
  name: string;
  /** DHT bootstrap servers, as its devices use (none: the public network). */
  bootstrap?: unknown[];
  /** The DHT node's port and serving, as its workspaces' (listenForAdds): whichever of them makes the node first. */
  dht?: { port?: number; ephemeral?: boolean };
  /** Joins a workspace by an invite link for a server, as `server join` does. */
  join: (link: string) => Promise<unknown>;
  /**
   * A person's settings' store, joined by a link for a server, carried from now on as theirs (0830: settingsKept.ts).
   * Not given: it carries no one's settings, and refuses them.
   */
  keepSettings?: (person: { id: string; name: string }, workspace: string) => Promise<void>;
  /**
   * Whether a signing key was removed from its person's devices in a workspace this server holds (0473 W1): a device
   * so removed asks nothing more as its person.
   */
  keyRevoked?: (key: string) => Promise<boolean>;
  /** The release it runs (none: from the repository), said with its people to its owner and admins (Settings › You). */
  release?: string | null;
  /** Its settings (0638): shown to its owner and admins, changed, tried and restarted by its owner. */
  settings?: ServerSettingsFile;
  /** Its releases (0951), where it runs one: a newer one said to its owner and admins, taken by its owner. */
  releases?: ServerReleases;
  /** How it stands (0638): its release, since when it runs, its disk, and each workspace it holds. */
  about?: () => Promise<ServerAbout>;
  /** A workspace's copy let go of (0638), as `server remove` does: the server is still in it until its owner takes it out. */
  leave?: (workspace: string) => Promise<void>;
  /** Its accounts (0611), where its web side keeps them as it runs: listed, and people invited (0642). */
  accounts?: () => Accounts | null;
  /** The workspaces it gives its accounts' people (0698), where it keeps accounts as it runs. */
  given?: () => GivenWorkspaces | null;
  /** Made one of its people's devices (0702), where its web side runs. */
  devices?: () => ServerDeviceMaking | null;
  /** What it sets for its accounts' people (0699), where it keeps accounts as it runs. */
  forPeople?: () => ForPeople | null;
  /** Where it takes reports (0936): its web side, while it does; else null. Said to its owner and admins with its people. */
  reportsAt?: () => Promise<string | null>;
  /** Of the workspaces named (their own ids), how many it holds and the room they take: for 0699's limits. */
  heldOf?: (workspaces: string[]) => Promise<{ count: number; bytes: number }>;
  /** Its own components' requests (1001 §3: `server.requests`), by feature and kind, while their parts run. */
  parts?: () => { request(feature: string, kind: string): ServerRequest | undefined } | null;
  log?: (m: string) => void;
}

/** A server's releases as the app sees them (0951): where it runs an installed release that knows where to look. */
export interface ServerReleases {
  /** The latest release, where newer than the one it runs and one it would take; null: none, or not looked yet. */
  newer(): string | null;
  /** A release put in place and not yet run: it runs once the server restarts. */
  placed(): string | null;
  /** Why it cannot be updated from the app (built without the release key); null: it can. */
  cannot(): string | null;
  /** The latest release put in place, for its next start: its version, or null where it runs the latest. */
  update(): Promise<string | null>;
}

/** How long a join is waited for before answering `joining`: what fails at once (a link not for a server) is said. */
const QUICK_MS = 4_000;
/** Offers ended, kept a while for `server pair` to hear how. */
const OFFER_KEPT_MS = 15 * 60_000;
/**
 * How long words are given to be announced, with the listener for what the app asks next: past it, none are shown, and
 * `server pair` says why rather than waiting with nothing said.
 */
const ANNOUNCE_MS = 60_000;
/**
 * Words taken, how long the app is given to ask for its role (its own limit, a minute, and some): past it, the pairing
 * ends unclaimed, its claim dropped.
 */
const CLAIM_WAIT_MS = 2 * 60_000;

const IDENTITY_ONLY = 'this needs your identity key: do it on the device that has it';
const NOT_HERE = 'this server does not do that yet: update it';
/** How soon a restart asked for begins: its answer given time to reach the app first. */
const RESTART_AFTER_MS = 1000;
/** You have no role here: said by its code too (1000 R5, `no-role`), which the app reads, these words being for people. */
const NO_ROLE = 'you are not this server’s owner or an admin: pair it again';
const NO_ONE = 'No one with a role here has that id';

/** Not listening for what is handed to it (Paired.offer). */
class NotListening extends Error {}

/**
 * How an offer stands, as `server pair` asks: waiting (`taken` once its words are, its claim still to come); `paired`
 * once its claim is honoured, not before; `unclaimed` where the words were taken and no claim came.
 */
type OfferState = 'waiting' | OfferEnd | 'unclaimed';

interface Offered {
  offer: PairOffer;
  /** Its claim's token, to know the offer by when it is honoured. */
  claim: string;
  state: OfferState;
  taken?: true;
  at: number;
}

export class Paired {
  private listener: { close(): Promise<void> } | null = null;
  private listening: Promise<void> | null = null;
  private renewing: Promise<void> | null = null;
  private closed = false;
  private readonly offers = new Map<string, Offered>();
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
        const listener = await listenForAdds({ bootstrap: this.o.bootstrap, ...(this.o.dht ? { dht: this.o.dht } : {}), keyPair: addKeyPair(this.o.signing.secretKey), answer: (r, who) => this.answer(r, who), log: this.o.log });
        if (this.closed) await listener.close().catch(() => undefined);
        else this.listener = listener;
      } finally {
        this.listening = null;
      }
    })();
    return this.listening;
  }

  /**
   * Listening anew, as each offer is made: its announcement on the DHT made afresh, and waited for, so whoever takes the
   * words reaches it. One listening since the server started was seen to go unreached while new words were found (the
   * app: "was not reached"), and a restart mended it; this is that restart, for the listener alone. A request from
   * someone else in the moment between is cut off, and they ask again.
   */
  private renew(): Promise<void> {
    this.renewing ??= (async () => {
      try {
        const old = this.listener;
        this.listener = null;
        await old?.close().catch(() => undefined);
        await this.listen();
      } finally {
        this.renewing = null;
      }
    })();
    return this.renewing;
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const o of this.offers.values()) await o.offer.cancel().catch(() => undefined);
    await this.listener?.close();
    this.listener = null;
    await this.people.close();
  }

  /**
   * Pairing words offered, for ten minutes, carrying a claim: whoever takes them, and asks as their identity, has its
   * role (0456: `person`, the owner where there is none, else an admin). None where it is not listening for what is
   * handed to it (no DHT when it started, and still none): paired, every hand-off would be "not reached". The
   * listener is renewed with them (`renew`: asked from the shell), and both are given a minute to be announced
   * (ANNOUNCE_MS): past it, none. Asked over the listener itself (the owner's Add an admin…), it was just reached, and
   * is kept: renewed, it would cut off the very request asking.
   */
  async offer(role: ClaimRole = 'person', o: { renew?: boolean } = {}): Promise<{ id: string; code: string; expires: number }> {
    const renewed = (o.renew ? this.renew() : this.listen()).catch((e: Error) => {
      throw new NotListening(`This server is not listening for workspaces handed to it (${e.message}), so it pairs with no one: start it again where it reaches the network (server join still works)`);
    });
    renewed.catch(() => undefined);
    const { newClaim, serverLine, addKeyPair } = await serverAdds();
    const { OFFER_MS, offerPairing } = await pairingWords();
    const now = Date.now();
    for (const [id, o] of this.offers) if (o.state !== 'waiting' && now - o.at > OFFER_KEPT_MS) this.offers.delete(id);
    const claim = newClaim();
    const at = addKeyPair(this.o.signing.secretKey).publicKey.toString('hex');
    const line = serverLine({ name: this.o.name, key: this.o.signing.publicKey.toString('hex'), at, claim });
    await this.people.offerClaim(claim, role, now + CLAIM_MS);
    const offer = offerPairing('server', line, { bootstrap: this.o.bootstrap });
    const entry: Offered = { offer, claim, state: 'waiting', at: now };
    // Listed by an id of its own: `server pair` asks how its offer ended by it.
    const id = randomBytes(12).toString('base64url');
    this.offers.set(id, entry);
    void offer.done.then(async (end) => {
      // Claimed already: the app may ask before the offer has heard its last word.
      if (entry.state !== 'waiting') return;
      if (end !== 'paired') {
        await this.people.dropClaim(claim).catch(() => undefined);
        Object.assign(entry, { state: end, at: Date.now() });
        return;
      }
      // Taken: paired once the app, as its person, asks for the role the claim gives (answerAs), not before.
      this.o.log?.(`people: pairing words taken (${role === 'owner' ? 'for the owner' : role === 'admin' ? 'for an admin' : 'the owner where there is none, else an admin'}): waiting for the app to claim it`);
      Object.assign(entry, { taken: true, at: Date.now() });
      setTimeout(() => {
        if (entry.state !== 'waiting') return;
        Object.assign(entry, { state: 'unclaimed', at: Date.now() });
        this.o.log?.('people: pairing words taken, but no claim came from the app: no one was given a role');
        void this.people.dropClaim(claim).catch(() => undefined);
      }, CLAIM_WAIT_MS).unref?.();
    });
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<'late'>((resolve) => (timer = setTimeout(() => resolve('late'), ANNOUNCE_MS)));
    try {
      if ((await Promise.race([Promise.all([renewed, offer.ready]), late])) === 'late') {
        throw new NotListening('This server could not announce the words on the network within a minute: see that it reaches the internet, UDP included (its firewall, and --dht-port if set), then try again');
      }
    } catch (e) {
      this.offers.delete(id);
      await offer.cancel().catch(() => undefined);
      await this.people.dropClaim(claim).catch(() => undefined);
      throw e;
    } finally {
      clearTimeout(timer);
    }
    return { id, code: offer.code, expires: now + OFFER_MS };
  }

  /**
   * What to answer a request from a computer, as the identity it is from (`who`, checked over the connection by
   * serverAdd.ts): its name as it is now beside every answer but a refusal (0645), so the app keeps the name it shows
   * as the server's, every computer of its person's too, rather than the one its pairing words carried.
   */
  async answer(r: AddRequest, who: CheckedIdentity): Promise<AddAnswer> {
    const a = await this.answered(r, who);
    return a.t === 'refused' ? a : { ...a, name: this.o.name };
  }

  private async answered(r: AddRequest, who: CheckedIdentity): Promise<AddAnswer> {
    // Its log as kept here too, so a key a recovery replaced is refused.
    const me = await this.people.seen(who, (await serverAdds()).withKnownLog);
    // A device of the person's (0473 W1): not one they removed, and for routine requests alone.
    if (me.device) {
      if (await this.o.keyRevoked?.(me.key).catch(() => false)) return { t: 'refused', message: 'this device was removed from your devices: use one that is still yours' };
      if ((await serverAdds()).identityOnly(r, me.id)) return { t: 'refused', message: IDENTITY_ONLY };
    }
    const role = this.people.roleOf(me.id);
    if (r.t === 'component') return this.component(r, me, role);
    if (r.t === 'device-key' || r.t === 'device') return this.device(r, me, role);
    if (r.t === 'device-vault' || r.t === 'device-open') return this.openDevice(r, me);
    if (r.t !== 'add' && r.t !== 'keep-settings') return this.answerAs(r, me, role);
    if (!r.link.trim().startsWith('kuraa-invite:')) return role ? { t: 'refused', message: 'that is not an invite link' } : { t: 'refused', code: 'no-role', message: NO_ROLE };
    // Your settings' store to carry, sealed (0830): by a link for a server to it, as a workspace is handed over, and kept
    // as yours once joined.
    let settings: string | null = null;
    if (r.t === 'keep-settings') {
      const keep = this.o.keepSettings;
      if (!keep) return { t: 'refused', message: 'this server carries no one’s settings' };
      const l = await readInviteLink(r.link.trim()).catch(() => null);
      if (l?.grant?.role !== 'server') return { t: 'refused', message: 'that is not an invite link for a server' };
      settings = l.workspace.id;
    }
    const as = role ?? (await this.byAccount(r.link.trim(), me));
    if (!as) return { t: 'refused', code: 'no-role', message: NO_ROLE };
    if (typeof as === 'object') return { t: 'refused', message: as.refused };
    // Kept for a person with an account (0697): within what it keeps for each (0699), and remembered as theirs.
    const forPeople = as === 'account' ? this.o.forPeople?.() : null;
    let handed = () => undefined as void;
    if (forPeople) {
      // Counted as being handed until its join ends, so several at once do not all pass the limits (0702, low).
      const ws = await readInviteLink(r.link.trim()).then((l) => l.workspace.id, () => null);
      const hand = await forPeople.hand(me.id, ws, this.o.heldOf ?? (async () => ({ count: 0, bytes: 0 })));
      if ('refused' in hand) return { t: 'refused', message: hand.refused };
      handed = hand.done;
    }
    this.o.log?.(`people: ${settings ? 'their settings, sealed,' : 'a workspace'} handed over by ${me.name}, ${as === 'account' ? 'whose identity it keeps' : `its ${as}`}${r.by ? `, from ${r.by}` : ''}`);
    const joining = this.o.join(r.link.trim()).then(async (joined) => {
      if (settings) await this.o.keepSettings!({ id: me.id, name: me.name }, settings);
      return joined;
    });
    void joining.then(handed, handed);
    const quick = await Promise.race([
      joining.then(() => null, (e: Error) => e),
      new Promise<'slow'>((resolve) => setTimeout(() => resolve('slow'), QUICK_MS).unref?.()),
    ]);
    if (quick instanceof Error) return { t: 'refused', message: quick.message };
    if (quick === 'slow') joining.catch((e: Error) => this.o.log?.(`people: a workspace handed over did not join: ${e.message}`));
    return { t: 'joining' };
  }

  /**
   * A workspace handed over by someone with no role here (0697): taken where the server keeps their identity and the
   * workspaces of its accounts' people, and the link for a server was granted by them (their identity's key, or a device
   * of theirs it vouched for), so it is for a workspace they own (the workspace's devices let a server in only by its
   * owner's link). Null where they have no account here, or it keeps no workspaces of its accounts'.
   */
  private async byAccount(link: string, me: CheckedIdentity): Promise<'account' | { refused: string } | null> {
    const a = this.o.accounts?.();
    if (!a?.keepsWorkspaces || !(await a.holds(me.id))) return null;
    const grant = await readInviteLink(link).then((l) => l.grant, () => undefined);
    if (grant?.role !== 'server') return { refused: 'that is not an invite link for a server' };
    if (!(await a.keyOf(me.id, grant.granter))) return { refused: 'this server keeps the workspaces you own: that link was made by someone else' };
    return 'account';
  }

  /**
   * Made one of their devices (0702): for its owner and admins, and anyone in a workspace it holds; as their identity
   * (identityOnly), never a device of theirs.
   */
  private async device(r: Extract<AddRequest, { t: 'device-key' | 'device' }>, me: CheckedIdentity, role: ServerPeopleRole | null): Promise<AddAnswer> {
    const d = this.o.devices?.();
    if (!d) return { t: 'refused', message: 'this server has no web pages, so it can’t be one of your devices' };
    if (!(await d.may(me.id, role))) return { t: 'refused', message: role ? 'its owner has turned off using it as a device' : 'you are not among those it lets use it as a device' };
    try {
      if (r.t === 'device-key') return { t: 'device-key', ...(await d.keyFor(me.id)) };
      const made = await d.make(me, r.vouched, r.you, r.xwing);
      this.o.log?.(`people: ${me.name} made this server one of their devices`);
      return { t: 'device', ...made };
    } catch (e) {
      return { t: 'refused', message: (e as Error).message };
    }
  }

  /**
   * Your server device opened by a device of yours (0073, step 4b; its Decided, 7): its key as sealed to that device's box
   * key, which the device opens; then given back, for the server device to start with for a while. From a device alone,
   * which its vouch names a box key for: the identity's own key names none.
   */
  private async openDevice(r: Extract<AddRequest, { t: 'device-vault' | 'device-open' }>, me: CheckedIdentity): Promise<AddAnswer> {
    const d = this.o.devices?.();
    if (!d) return { t: 'refused', message: 'this server serves no browsers: it keeps no devices of yours' };
    if (!me.device?.box) return { t: 'refused', message: 'ask from a device of yours whose box key your identity names' };
    try {
      if (r.t === 'device-vault') return { t: 'device-vault', vault: await d.vaultFor(me.id, me.device.box) };
      const opened = await d.openFor(me.id, Buffer.from(r.vault, 'hex'));
      this.o.log?.(`people: ${me.name}'s server device opened by a device of theirs`);
      return { t: 'device-open', ...opened };
    } catch (e) {
      return { t: 'refused', message: (e as Error).message };
    }
  }

  /**
   * A request one of its components answers (1001 §3: `server.requests`): who may ask it checked here, as the identity
   * the request is from, before the component hears of it, and refused by its code (1000 R5); its body checked by the
   * request's schema, its answer by its own. A component that throws refuses, saying why.
   */
  private async component(r: Extract<AddRequest, { t: 'component' }>, me: CheckedIdentity, role: ServerPeopleRole | null): Promise<AddAnswer> {
    const request = this.o.parts?.()?.request(r.feature, r.kind);
    if (!request) return { t: 'refused', code: 'no-such-request', message: 'no component on this server answers that: it may be off here, or need updating' };
    const accounts = this.o.accounts?.() ?? null;
    const account = !!accounts && (await accounts.holds(me.id).catch(() => false));
    const may = request.who === 'anyone' || role === 'owner' || (request.who !== 'owner' && role === 'admin') || (request.who === 'account' && account);
    if (!may) {
      return request.who === 'owner' ? { t: 'refused', code: 'not-owner', message: 'only the server’s owner may do that' }
        : request.who === 'admin' ? { t: 'refused', code: 'no-role', message: NO_ROLE }
        : { t: 'refused', code: 'no-account', message: 'you have no account on this server' };
    }
    let body: unknown;
    try {
      body = request.body ? await checked(request.body, r.body, 'body') : r.body;
    } catch (e) {
      return { t: 'refused', code: 'bad-request', message: (e as Error).message };
    }
    try {
      const answer = await request.answer({ body, from: { id: me.id, name: me.name, role, account } });
      const reply = request.reply ? await checked(request.reply, answer, 'reply') : answer;
      return { t: 'component', body: JSON.parse(JSON.stringify(reply ?? null)) as unknown };
    } catch (e) {
      this.o.log?.(`components: ${r.feature}: its request ${r.kind}, asked by ${me.name}, refused: ${(e as Error).message}`);
      return { t: 'refused', code: 'failed', message: (e as Error).message };
    }
  }

  /** The rest, each as an identity: a claim honoured; the people listed; anyone leaving; the owner's acts. */
  private async answerAs(r: Exclude<AddRequest, { t: 'add' | 'keep-settings' | 'component' }>, me: CheckedIdentity, role: ServerPeopleRole | null): Promise<AddAnswer> {
    if (r.t === 'claim') {
      const got = await this.people.claim(r.claim, me);
      // Its offer paired now (`server pair` says so), the role given.
      for (const o of this.offers.values()) {
        if (o.claim !== r.claim || o.state !== 'waiting') continue;
        Object.assign(o, { state: 'paired', at: Date.now() });
        this.o.log?.(`people: ${me.name} claimed the pairing: now ${got === 'owner' ? 'the owner' : 'an admin'}`);
      }
      return { t: 'claimed', role: got };
    }
    if (!role) return { t: 'refused', code: 'no-role', message: NO_ROLE };
    if (r.t === 'people') {
      const reports = await this.o.reportsAt?.().catch(() => null);
      const newer = this.o.releases?.newer();
      return { t: 'people', ...this.people.list(), you: role, ...(this.o.release ? { release: this.o.release } : {}), ...(newer ? { newer } : {}), ...(reports ? { reports } : {}) };
    }
    // Its settings and how it stands (0638): for its owner and admins alike to see.
    if (r.t === 'settings') return this.o.settings ? { t: 'settings', settings: this.o.settings.shown() } : { t: 'refused', message: NOT_HERE };
    if (r.t === 'about') return this.o.about ? { t: 'about', about: await this.o.about() } : { t: 'refused', message: NOT_HERE };
    if (r.t === 'accounts') {
      if (!this.o.accounts) return { t: 'refused', message: NOT_HERE };
      const a = this.o.accounts();
      if (!a) return { t: 'accounts', accounts: { on: false, byInvitation: false, accounts: [], invitations: [] } };
      return { t: 'accounts', accounts: { on: true, byInvitation: a.offered.byInvitation, accounts: await a.list(), invitations: await a.invitations() } };
    }
    // The workspaces it gives its accounts' people (0698): its owner's and admins' alike, as who runs it sets them.
    if (r.t === 'given' || r.t === 'give' || r.t === 'give-links' || r.t === 'ungive') {
      const g = this.o.given?.();
      if (!g) return { t: 'refused', message: this.o.given ? 'accounts are off here: turn them on in its settings, and restart it' : NOT_HERE };
      try {
        if (r.t === 'given') {
          const h = await g.listHeld({ since: r.since, wait: r.wait });
          return { t: 'given', given: h.v, digest: h.digest };
        }
        if (r.t === 'ungive') return { t: 'ungiven', ...(await g.ungive(r.workspace)) };
        if (r.t === 'give') await g.give(r, { id: me.id, name: me.name });
        else await g.addLinks(r.workspace, r.links);
        return { t: 'given', given: await g.list() };
      } catch (e) {
        if (e instanceof GivenRefused) return { t: 'refused', message: e.message };
        throw e;
      }
    }
    // What it sets for its people (0699): shown its owner and admins; changed by its owner alone.
    if (r.t === 'for-people' || r.t === 'set-for-people') {
      const f = this.o.forPeople?.();
      if (!f) return { t: 'refused', message: this.o.forPeople ? 'accounts are off here: turn them on in its settings, and restart it' : NOT_HERE };
      if (r.t === 'for-people') return { t: 'for-people', forPeople: await f.shown() };
      if (role !== 'owner') return { t: 'refused', message: 'only the server’s owner may do that' };
      try {
        return { t: 'for-people', forPeople: await f.set(r, { id: me.id, name: me.name }) };
      } catch (e) {
        if (e instanceof ForPeopleRefused) return { t: 'refused', message: e.message };
        throw e;
      }
    }
    // Whoever asks retired into another identity of theirs (1010): their role here is its, whatever the role.
    if (r.t === 'succeed') {
      const log = resolveIdentity(r.events.map(readEvent).filter((e) => e !== null), r.id);
      if (!log || log.disputed) return { t: 'refused', message: 'whoever is to take your place is not an identity that can' };
      await this.people.succeed(me.id, { id: r.id, name: r.name, events: r.events });
      return { t: 'done' };
    }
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
    if (r.t === 'owner') {
      await this.people.makeOwner(r.id);
      return { t: 'done' };
    }
    // Someone invited, an invitation sent again or called off (0642): the owner's, where accounts are on as it runs.
    if (r.t === 'invite' || r.t === 'resend-invite' || r.t === 'cancel-invite') {
      const a = this.o.accounts?.();
      if (!a) return { t: 'refused', message: this.o.accounts ? 'accounts are off here: turn them on in its settings, and restart it' : NOT_HERE };
      if (r.t === 'cancel-invite') return (await a.cancelInvitation(r.email)).cancelled ? { t: 'done' } : { t: 'refused', message: 'no invitation to that address' };
      const by = { id: me.id, name: me.name };
      // Workspaces given here, given this address too (0698): named in the mail, and given as its account is made.
      const given = r.t === 'invite' && r.workspaces?.length ? this.o.given?.() : null;
      const brings = given ? (await given.list()).filter((w) => r.t === 'invite' && r.workspaces?.includes(w.workspace)) : [];
      const invitation = r.t === 'invite' ? await a.invite({ email: r.email, name: r.name }, by, brings.map((w) => w.name)) : await a.resendInvitation(r.email, by);
      if (given && brings.length) await given.addEmail(brings.map((w) => w.workspace), invitation.email);
      return { t: 'invited', invitation };
    }
    // How it runs (0638): the owner's.
    if (r.t === 'leave') {
      if (!this.o.leave) return { t: 'refused', message: NOT_HERE };
      await this.o.leave(r.workspace);
      this.o.log?.(`people: ${me.name}, its owner, had it let go of workspace ${r.workspace}`);
      return { t: 'done' };
    }
    const settings = this.o.settings;
    if (!settings) return { t: 'refused', message: NOT_HERE };
    if (r.t === 'set-settings') return { t: 'settings', settings: await settings.change(r.change, me) };
    if (r.t === 'test-mail') {
      await settings.testMail(r.to);
      return { t: 'done' };
    }
    // Updated (0951): the latest release put in place, then restarted to as below, where a service starts it again; by
    // hand, said to be restarted where it runs.
    if (r.t === 'update') {
      const releases = this.o.releases;
      if (!releases) return { t: 'refused', message: 'this server runs from the repository: update it with git pull' };
      const cannot = releases.cannot();
      if (cannot) return { t: 'refused', message: cannot };
      const version = await releases.update();
      this.o.log?.(version ? `settings: ${me.name}, its owner, put kuraa ${version} in place` : `settings: ${me.name}, its owner, looked for an update: it runs the latest`);
      if (!version || !settings.canRestart) return { t: 'updated', version, restarting: false };
      this.restartSoon(settings);
      return { t: 'updated', version, restarting: true };
    }
    // Restarted: its answer first, then it stops, saving everything, for its service to start it again.
    if (!settings.canRestart) return { t: 'refused', message: 'this server was started by hand: restart it where it runs' };
    this.o.log?.(`settings: ${me.name}, its owner, restarted it`);
    this.restartSoon(settings);
    return { t: 'done' };
  }

  /** Restarted a moment from now: its answer given time to reach the app first. */
  private restartSoon(settings: ServerSettingsFile): void {
    setTimeout(() => {
      try {
        settings.restart();
      } catch (e) {
        this.o.log?.(`settings: could not restart: ${(e as Error).message}`);
      }
    }, RESTART_AFTER_MS);
  }

  /** Its routes (0831 R4: a table, as the host's; R10e: from their definitions, SERVER_OWN), under the server's API, the access code checked. */
  private readonly routes: RouteIn<Asked>[] = [
    // Words making whoever takes them the owner where there is none, else an admin (0456); with role owner, the owner.
    serve(SERVER_OWN.pair, { body: { max: 4096 } }, async ({ body }) => {
      const { role } = await body(z.object({ role: z.literal('owner', { error: 'The one role pairing words may name is owner' }).optional() }));
      try {
        return withStatus(201, await this.offer(role ?? 'person', { renew: true }));
      } catch (e) {
        if (e instanceof NotListening) throw new HttpError(503, e.message);
        throw e;
      }
    }),
    // An offer's state, or the offer called off.
    serve(SERVER_OWN.offer, {}, async ({ params }) => {
      const o = this.offerOf(params.id);
      return { state: o.state, ...(o.taken ? { taken: true as const } : {}) };
    }),
    serve(SERVER_OWN.cancelOffer, {}, async ({ params }) => {
      await this.offerOf(params.id).offer.cancel();
      return { ok: true as const };
    }),
    // Its owner and admins (0451), from its shell: listed, an admin made the owner, anyone taken off.
    serve(SERVER_OWN.people, {}, async () => this.people.list()),
    serve(SERVER_OWN.makeOwner, {}, async ({ params }) => {
      const id = this.personOf(params.id);
      try {
        await this.people.makeOwner(id);
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      return { ok: true as const, id };
    }),
    serve(SERVER_OWN.remove, {}, async ({ params }) => {
      const id = this.personOf(params.id);
      return { ok: await this.people.remove(id), id };
    }),
  ];

  /** An offer made here, by its id; else refused (404). */
  private offerOf(id: string) {
    const o = this.offers.get(id);
    if (!o) throw new HttpError(404, 'No such pairing offered here');
    return o;
  }

  /** Someone with a role here, by their id or a part of it; else refused (404). */
  private personOf(part: string): string {
    const id = this.people.idOf(part);
    if (!id) throw new HttpError(404, NO_ONE);
    return id;
  }

  /** Its routes, under the server's API (the access code checked): true where it answered. */
  async api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    return dispatch(this.routes, { req, res, url, q: url.searchParams }, { log: (m) => this.o.log?.(m) });
  }
}
