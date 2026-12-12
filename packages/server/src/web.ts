// A server's web side (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md): people in its
// workspaces sign in from a browser with a passkey, and work in the app as on a computer of their
// own, their seat (seats.ts). Always on wherever the web side is (`--web-domain`): there is no open
// sign-up, only people a workspace has in, or who open an invite link.
//
// Signing in, with no password and no email:
//   - someone with the Kuraa app: the page shows a short code; their app (Settings › You › Approve a
//     browser…) asks this server for it, and their identity vouches for their seat's key (approve);
//     the browser then makes a passkey. Another browser: the same code, approved from a browser signed in.
//   - someone who only uses a browser: an invite link opened here; their identity made here, committed
//     to a recovery key their browser makes and keeps (only its public half sent: join); a lost passkey
//     replaced with that recovery key (recover).
//   - after: their passkey (signin).
//
// Everything else, with a session, is their seat's hub: passed to it, HTTP and the rooms' WebSocket,
// with its access code, which the browser never sees. The page and requests that change anything must
// come from this origin; a session is a cookie (HttpOnly, Secure, SameSite), its token kept hashed.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer as createHttp, globalAgent, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { isIP, type AddressInfo, type Socket } from 'node:net';
import type { SecureContextOptions } from 'node:tls';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON } from '@simplewebauthn/server';
import { PUBLISHED_CSP, SIGN_IN_WORDS, forSeat, formatWords, parseWords, approvalCounts, checkVouched, deviceApprovalCounts, deviceWhoCounts, logGoesOn, whoCounts, randomWords, readInviteLink, serveStaticFrom, verifyHex, isHexKey, isSignature, keyNameMessage, vouchMessage, type Hub, type KeyPair } from '@kuraa-writer/host';
import crypto from 'hypercore-crypto';
import { createProxyServer } from 'http-proxy-3';
import ipaddr from 'ipaddr.js';
import proxyaddr from 'proxy-addr';
import type { Passkey, Seats, SeatEntry, Session } from './seats.js';
import type { PushRelay } from './push.js';
import { AccountRefused, type Account, type Accounts } from './accounts.js';
import type { GivenWorkspaces } from './given.js';
import type { ForPeople } from './forPeople.js';
import { SESSION_MOST_MS } from './seats.js';

export interface WebOptions {
  /** The domain people reach it at: what passkeys are made for (their relying party). Never taken from a request. */
  domain: string;
  /** Where its pages are, as a browser sees them: `https://<domain>` (with its port, if not 443), or `http://localhost:<port>`. */
  origin: string;
  /** Where it listens. */
  host: string;
  port: number;
  /** Its certificate and key, for HTTPS; none: plain HTTP, behind a proxy that does HTTPS (or on localhost). */
  tls?: SecureContextOptions | null;
  /**
   * Addresses of the proxy in front of it, or ranges of them (10.0.0.0/8; proxy-addr's names too: loopback,
   * linklocal, uniquelocal): the client's address taken from X-Forwarded-For only from these. Default: this computer.
   */
  trustProxy?: string[];
  /** The built web client: the app, and the sign-in page (auth.html). */
  staticDir: string;
  seats: Seats;
  /** The server's hub, its key and what it is called. */
  server: Hub;
  serverKey: string;
  /**
   * A secret of the server's own, the same at every start (index.ts: from its signing key): what it answers for an
   * identity it keeps no place for is made from it. None: one of this process's.
   */
  secret?: Buffer;
  name: string;
  /** The release it runs (none: from the repository), told to a person's app as it approves a code: compared there with its own. */
  release?: string | null;
  /** The wake relay (0400), where the server holds the app's push key: `/push/…`. */
  push?: PushRelay | null;
  /** Accounts (0611), where whoever runs the server offers them: `/auth/api/account/…`. */
  accounts?: Accounts | null;
  /** The workspaces it gives its accounts' people (0698), with them. */
  given?: GivenWorkspaces | null;
  /** What it sets for its accounts' people (0699), told them with the workspaces given them. */
  forPeople?: ForPeople | null;
  log?: (m: string) => void;
}

/** A code too old to approve (APPROVE_MS). */
const tooOld = (p: { created: number }) => Date.now() - p.created > APPROVE_MS;

/**
 * The identity's word for the key a waiting browser made of its own (0174, step 3; 0473 M6), as the app or a browser
 * approving it gives it: its vouch for that key, signed by the identity as the seat is vouched for (`v`). The word, or
 * undefined where it is not that.
 */
function presentWord(p: Pairing, v: { id: string; name: string; personKey: string } | null, proof: unknown): string | undefined {
  return p.present && v && isSignature(proof) && verifyHex(v.personKey, vouchMessage(p.present, v.id, v.name), proof) ? proof : undefined;
}

/** The session cookie: only ever sent over HTTPS (or to localhost), to this host alone, never to script. */
const COOKIE = '__Host-kuraa';
/** How long a code, a passkey's question or a sign-up waits. */
const PENDING_MS = 10 * 60_000;
/**
 * How old a code may be to be approved (0454: approvals said plainly): one someone was sent, or read out, has mostly
 * aged past it by the time it is typed. The page waiting shows a new one as its code reaches it.
 */
const APPROVE_MS = 2 * 60_000;
const TOO_OLD = 'That code is more than two minutes old. Approve only a browser you are holding now: it shows a new code, type that one';
/** Requests to the sign-in API that guess or cost (`counted`), from one address, a minute. */
const TRIES_A_MINUTE = 60;
/**
 * The most codes, passkeys' questions and sign-ups waiting at once, and addresses counted: past it, the one waiting
 * longest is let go of. Each address is limited (TRIES_A_MINUTE), an IPv6 one by its /64 (IPv6 gives anyone thousands
 * in one); many networks are not.
 */
const PENDING_MOST = 10_000;

/** Set a value in a map kept to `most`: those set longest ago let go of first. */
function keepAtMost<K, V>(map: Map<K, V>, key: K, value: V, most = PENDING_MOST): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > most) map.delete(map.keys().next().value as K);
}
/**
 * What of the sign-in API counts against an address: what guesses (a code typed, a password: 0611) or costs (a
 * pairing, or a passkey's question, kept; a passkey checked). Not a page asking after its own code, which it does every second and a half
 * while it waits (its id is not to be guessed), nor what a session asks: two people behind one address, pairing at
 * once, were both refused, and their codes given up.
 */
const counted = (path: string, method: string) =>
  path === '/pair' ? method === 'POST' : /^\/(signin|join|recover|confirm|approve-here|device)(\/|$)/.test(path);
/**
 * How lately someone must have shown it is them (signed in, or their passkey used again) to change how their seat is
 * signed in to: a passkey added or removed, a browser approved, a key kept. A page left open, or a cookie taken, is not
 * enough for what would outlast it.
 */
const FRESH_MS = 5 * 60_000;

interface Pairing {
  id: string;
  code: string;
  created: number;
  /** The browser waiting, as it says (its kind and system), told to the app approving it: approve only one's own. */
  browser: string;
  /** The key a new seat would have, kept until the code is approved. */
  pending: KeyPair;
  /** Approved: the seat, and the question its passkey answers. */
  seat?: string;
  challenge?: string;
  /** A shared or public computer (0173): approved, it is signed in at once, no passkey made on it. */
  shared?: boolean;
  /** The browser's own present key (0174, step 3), made as it asks: the app approving it vouches for it too. */
  present?: string;
  /** Its identity's word for that key, from the app approving it (hex), handed to the browser. */
  presentProof?: string;
  /** What that key is among its person's devices, and the seat it signs in through, as the identity signed them (0550): handed on with it. */
  presentName?: { keyName: string; seat: string; keyNameProof: string };
  /** A one-time public key of the browser's (ECDH P-256, base64url), for a browser approving it to hand it keys sealed for it. */
  box?: string;
  /** Those keys, sealed for it by the browser that approved it: passed on, unread. */
  keys?: unknown;
}

interface Asked {
  challenge: string;
  created: number;
  /** For a sign-up: the link and name, and the key its place here will have (0174); for a new passkey: the seat. */
  invitation?: string;
  name?: string;
  pending?: KeyPair;
  seat?: string;
  /** Signing in as on a shared or public computer (0173). */
  shared?: boolean;
  /** Their passkey asked for again, by a session of this seat (`/confirm`): not a question a passkey is made by. */
  confirm?: true;
  /** An account's passkey asked for (0643): answered by one of an account's, not a seat's. */
  account?: true;
  /** A recovery in the browser, checked and waiting for its passkey (0453, H3): taken only once that is made. */
  recovery?: { events: unknown; seatVouch: unknown; present: unknown };
  /** A passkey made by a server-device link (0702): the link, taken once the passkey is made. */
  device?: string;
}

/** How long a link for a passkey on a server made your device is good for, unused (0702). */
const DEVICE_LINK_MS = 60 * 60_000;

/** The app's icon as the web client's build carries it (0141), shown before anyone is signed in. */
const APP_ICONS = new Set(['/favicon.ico', '/apple-touch-icon.png']);

export class Web {
  private server: Server | null = null;
  private readonly pairings = new Map<string, Pairing>();
  /** One-time links for a passkey on a seat made its person's device (0702), by the token the link carries. */
  private readonly deviceLinks = new Map<string, { seat: string; created: number }>();
  private readonly asked = new Map<string, Asked>();
  private readonly tries = new Map<string, { n: number; since: number }>();
  /** The rooms' WebSockets passed on to seats: each one's seat, and the hash of the session that opened it. */
  private readonly sockets = new Map<Socket, { seat: string; session: string }>();
  /** The inline scripts each sign-in page's own policy lets run (its import map: 0196, step 6), by file, read once. */
  private readonly pageScripts = new Map<string, string>();
  private timer: NodeJS.Timeout | null = null;
  address: AddressInfo | null = null;

  /** The proxies whose word for a client's address is taken (proxy-addr): those named, or this computer. */
  private readonly trusted: (addr: string, i: number) => boolean;

  constructor(private readonly o: WebOptions) {
    o.seats.onSessionsEnded((seat) => this.endSockets(seat));
    this.proxy.on('proxyRes', (up, req, res) => this.answered(up, req, res));
    // Each request's own is answered by its callback (pass, upgrade); a browser gone mid-request, by none.
    this.proxy.on('error', () => undefined);
    try {
      this.trusted = proxyaddr.compile(o.trustProxy?.length ? o.trustProxy : ['loopback']);
    } catch (e) {
      throw new Error(`--trust-proxy takes addresses and ranges (192.0.2.7, 10.0.0.0/8, fd00::/8, loopback), not ${(e as Error).message.replace(/^invalid IP address: /, '')}`, { cause: e });
    }
  }

  private log(m: string): void {
    this.o.log?.(`web: ${m}`);
  }

  /**
   * A one-time link for a passkey on `seat`, made its person's device by their holder (0702): opened in a browser of
   * theirs, it makes a passkey there and signs that browser in, as no other way to their seat does without one.
   */
  deviceLink(seat: SeatEntry): { link: string; expires: number } {
    const token = randomBytes(24).toString('base64url');
    const created = Date.now();
    keepAtMost(this.deviceLinks, token, { seat: seat.id, created });
    return { link: `${this.o.origin}/auth/device#${token}`, expires: created + DEVICE_LINK_MS };
  }

  private deviceLinkOf(token: unknown): SeatEntry | null {
    const d = typeof token === 'string' ? this.deviceLinks.get(token) : undefined;
    if (!d || Date.now() - d.created > DEVICE_LINK_MS) return null;
    return this.o.seats.get(d.seat);
  }

  async start(): Promise<AddressInfo> {
    const handler = (req: IncomingMessage, res: ServerResponse) => void this.handle(req, res).catch((e: Error) => {
      this.log(`${req.method} ${req.url}: ${e.message}`);
      if (!res.headersSent) send(res, 500, { error: 'Something went wrong on the server' });
      else res.destroy();
    });
    this.server = this.o.tls ? createHttps({ ...this.o.tls, minVersion: 'TLSv1.2' }, handler) : createHttp(handler);
    this.server.on('upgrade', (req, socket, head) => void this.upgrade(req, socket as Socket, head).catch(() => socket.destroy()));
    await new Promise<void>((done, fail) => {
      this.server!.once('error', (e: NodeJS.ErrnoException) => fail(e.code === 'EACCES'
        ? new Error(`Port ${this.o.port} needs leave to be used: on Linux, sysctl net.ipv4.ip_unprivileged_port_start=80; or another --web-port, or --behind-proxy`)
        : e.code === 'EADDRINUSE' ? new Error(`Port ${this.o.port} is taken by something else: --web-port names another`) : e));
      this.server!.listen(this.o.port, this.o.host, () => done());
    });
    this.address = this.server.address() as AddressInfo;
    this.timer = setInterval(() => this.forget(), 60_000);
    this.timer.unref();
    this.log(`signing in at ${this.o.origin} (listening on ${this.o.host}:${this.address.port}${this.o.tls ? ', HTTPS' : ', plain HTTP'})`);
    return this.address;
  }

  /** A new certificate (renewed): taken for new connections, the server not stopped. */
  setTls(tls: SecureContextOptions): void {
    (this.server as unknown as { setSecureContext?: (o: SecureContextOptions) => void } | null)?.setSecureContext?.(tls);
  }

  async close(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    for (const s of this.sockets.keys()) s.destroy();
    // Every connection ended now, not waited for: a browser's page keeps its own open (kept alive, and requests passed
    // on to a seat), and close() alone waits for them to end, which took minutes with a page open (an update's
    // restart, held up). The seats, closed after this, keep what their rooms had.
    const closed = new Promise<void>((done) => (this.server ? this.server.close(() => done()) : done()));
    this.server?.closeAllConnections();
    await closed;
  }

  /** The wake relay's three calls (0400): `register`, `wake`, `forget`, each a POST of JSON. */
  private async pushed(req: IncomingMessage, res: ServerResponse, relay: PushRelay, call: string, method: string): Promise<void> {
    if (method !== 'POST') return send(res, 405, { error: 'POST' });
    let body: Record<string, unknown>;
    try {
      body = await readJson(req);
    } catch (e) {
      return send(res, e instanceof Refused ? e.status : 400, { error: (e as Error).message });
    }
    if (call === 'register') {
      const token = await relay.register(body.device, body.sandbox, body.renew);
      return token ? send(res, 200, { token }) : send(res, 400, { error: 'Not a push token' });
    }
    if (call === 'wake') {
      const woken = await relay.wake(body.token);
      return woken === 'unknown' ? send(res, 404, { error: 'No such wake token' }) : send(res, 202, { woken });
    }
    if (call === 'forget') return (await relay.forget(body.token)) ? send(res, 200, {}) : send(res, 404, { error: 'No such wake token' });
    return send(res, 404, { error: 'No such call' });
  }

  /**
   * An account's calls (0611, 0643), each a POST of JSON: some asked by a person's app (an ask, and what its grant lets
   * it do), some by this server's own page (a passcode, an invitation, a passkey made or used for an account).
   */
  private async account(req: IncomingMessage, res: ServerResponse, accounts: Accounts, call: string, method: string): Promise<void> {
    if (method !== 'POST') return send(res, 405, { error: 'POST' });
    try {
      const body = await readJson(req);
      switch (call) {
        // The page's (or, for a new address, the app's): a passcode mailed, and typed.
        case '/passcode':
          return send(res, 202, await accounts.passcode(body.email, body.address === true ? 'address' : 'any'));
        case '/confirm':
          return send(res, 200, await accounts.confirm(body.id, body.code));
        // An invitation's link (0642), on the page: a proof of the address, as a passcode confirmed gives.
        case '/invitation':
          return send(res, 200, await accounts.acceptInvitation(body));
        // An app's ask (0643), and what the page shows of it.
        case '/ask':
          return send(res, 201, accounts.ask(body));
        case '/ask/show':
          return send(res, 200, await accounts.askShown(body.ask));
        // The page: an account's passkey asked for (to approve an app's ask, or sign a browser in), and checked.
        case '/passkey/use':
          return send(res, 200, await this.accountAuthentication(accounts, body.ask));
        case '/passkey/used': {
          const { account, passkey } = await this.accountPasskey(accounts, body.challenge, body.response);
          return await this.withAccount(req, res, accounts, account, passkey, body);
        }
        // The page: a passkey made for an account, by an address proved: a new account, a passkey lost, or a move here.
        case '/passkey/new':
          return send(res, 200, await this.accountRegistration(accounts, body.proof));
        case '/passkey/made': {
          const said = accounts.proofSays(body.proof);
          if (!said || said.purpose === 'address') throw new AccountRefused(401, 'Confirm your address again: ask for a new passcode');
          const { passkey } = await this.registered(typeof body.challenge === 'string' ? body.challenge : '', body.response, req);
          // Moving an identity here (0643): approved by its new address, the passkey kept with the account once moved.
          if (said.purpose === 'make' && typeof body.app === 'string' && (await accounts.askShown(body.app)).for === 'move-in') {
            return send(res, 200, await accounts.approveMoveIn(body.app, body.proof, passkey));
          }
          const account = said.purpose === 'make' ? await accounts.create(body, passkey) : await accounts.addPasskey(body.proof, passkey);
          // A new account's log, for the page to put in the recovery key it made, which it shows its person to save (0702).
          return await this.withAccount(req, res, accounts, account, passkey, body, said.purpose === 'make' ? { events: account.events } : {});
        }
        // An app's, each with its grant.
        case '/signin':
          return send(res, 200, await accounts.signIn(body));
        case '/you':
          return send(res, 200, await accounts.keepYou(body));
        // A device of the account's person (0702): its passkeys listed, and a link to add one with.
        case '/passkeys/list':
          return send(res, 200, await accounts.passkeysFor(body));
        case '/passkeys/link':
          return send(res, 200, await accounts.passkeyLink(body));
        // A device of the account's person (0698): the workspaces given them, each a link bound to its key, or that they are in.
        // Asked with `wait` and `since` (the digest of its last answer), held until there is something new for it.
        case '/given': {
          const account = await accounts.deviceAsking(body);
          const given = this.o.given;
          if (!given) return send(res, 200, { given: [], digest: '' });
          const of = account.person;
          const member = async (ws: string) => (await this.o.server.workspacesOf(of)).some((w) => w.workspace === ws);
          // With what the server sets for them (0699): one answer, held until either changes.
          const forPeople = this.o.forPeople;
          const answer = async () => ({ given: await given.forPerson(of, account.email, body.key as string, member), ...(forPeople ? { sets: await forPeople.forYou() } : {}) });
          const ask = (signal?: AbortSignal) => given.heldForPerson(answer, { since: body.since, wait: body.wait, signal }).then((r) => ({ ...r.v, digest: r.digest }));
          return typeof body.wait === 'number' && body.wait > 0 ? held(res, ask) : send(res, 200, await ask());
        }
        case '/move-in/start':
          return send(res, 200, await accounts.moveInStart(body));
        case '/move-in/finish':
          return send(res, 201, await accounts.moveInFinish(body));
        case '/email':
          return send(res, 200, await accounts.changeEmail(body));
        case '/devices/forget':
          return send(res, 200, await accounts.forgetDevice(body));
        case '/act':
          return send(res, 200, await accounts.act(body));
        case '/move-out/start':
          return send(res, 200, await accounts.moveOutStart(body));
        case '/move-out/finish':
          await accounts.moveOutFinish(body);
          return send(res, 200, { ok: true });
        case '/remove':
          return send(res, 200, await accounts.remove(body));
      }
      return send(res, 404, { error: 'No such call' });
    } catch (e) {
      if (e instanceof AccountRefused) {
        if (typeof e.more.retryAfter === 'number') res.setHeader('retry-after', String(e.more.retryAfter));
        return send(res, e.status, { error: e.message, ...e.more });
      }
      if (e instanceof Refused) return send(res, e.status, { error: e.message, ...e.more });
      throw e;
    }
  }

  /**
   * An account's passkey asked for on the page (0643): for an app's ask naming an identity, one of that account's own;
   * else any (the browser finds it: no address to type). User verification asked for: it lends the identity's key.
   */
  private async accountAuthentication(accounts: Accounts, ask: unknown): Promise<{ challenge: string; options: unknown }> {
    const only = typeof ask === 'string' ? await accounts.askPasskeys(ask) : null;
    if (only && !only.length) throw new AccountRefused(409, 'Your account has no passkey yet: use your email address', { noPasskey: true });
    const options = await generateAuthenticationOptions({
      rpID: this.o.domain,
      userVerification: 'required',
      ...(only ? { allowCredentials: only.map((p) => ({ id: p.id, ...(p.transports ? { transports: p.transports } : {}) })) } : {}),
    });
    const challenge = randomBytes(16).toString('base64url');
    keepAtMost(this.asked, challenge, { challenge: options.challenge, created: Date.now(), account: true });
    return { challenge, options };
  }

  /** An account's passkey used on the page, checked against the question asked: the account, and the passkey as kept. */
  private async accountPasskey(accounts: Accounts, challenge: unknown, response: unknown): Promise<{ account: Account; passkey: Passkey }> {
    const asked = typeof challenge === 'string' ? this.asked.get(challenge) : undefined;
    if (typeof challenge === 'string') this.asked.delete(challenge);
    const r = response as AuthenticationResponseJSON | undefined;
    if (!asked?.account || Date.now() - asked.created > PENDING_MS || !r || typeof r.id !== 'string') throw new Refused(400, 'This took too long: start again');
    const found = await accounts.byCredential(r.id);
    if (!found) throw new Refused(403, 'This passkey does not sign in to an account here (removed, or made for another server): use your email address');
    const v = await verifyAuthenticationResponse({
      response: r, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: true,
      credential: { id: found.passkey.id, publicKey: new Uint8Array(Buffer.from(found.passkey.publicKey, 'base64url')), counter: found.passkey.counter, ...(found.passkey.transports ? { transports: found.passkey.transports } : {}) },
    }).catch(() => ({ verified: false as const, authenticationInfo: null }));
    if (!v.verified || !v.authenticationInfo) throw new Refused(403, 'The passkey was not accepted');
    await accounts.usedPasskey(found.account, found.passkey.id, v.authenticationInfo.newCounter);
    return found;
  }

  /** The options a browser makes an account's passkey by (0643), for the address a proof says (not used up yet). */
  private async accountRegistration(accounts: Accounts, proof: unknown): Promise<{ challenge: string; options: unknown }> {
    const said = accounts.proofSays(proof);
    if (!said || said.purpose === 'address') throw new AccountRefused(401, 'Confirm your address again: ask for a new passcode');
    const options = await generateRegistrationOptions({
      ...this.rp(),
      userName: said.email,
      userDisplayName: said.email,
      // One for each address: a passkey made again on the same device takes the place of the one before there.
      userID: new Uint8Array(createHash('sha256').update(`kuraa-account:${said.email}`).digest()),
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      // PRF, as a seat's (0174): the same passkey seals the person's keys in a browser they sign in to with it.
      extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
    });
    const challenge = randomBytes(16).toString('base64url');
    keepAtMost(this.asked, challenge, { challenge: options.challenge, created: Date.now() });
    return { challenge, options };
  }

  /**
   * What an account's passkey, used or made on the page, was for: an app's ask approved (its code, to give back), or a
   * browser's code (`pair`) approved by the account and signed in with that passkey; else just whose it is.
   */
  private async withAccount(req: IncomingMessage, res: ServerResponse, accounts: Accounts, account: Account, passkey: Passkey, body: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<void> {
    if (typeof body.app === 'string') return send(res, 200, { ...(await accounts.approve(body.app, account)), ...more });
    if (typeof body.pair === 'string') return this.pairByAccount(req, res, accounts, body.pair, account, passkey);
    return send(res, 200, { name: account.name, email: account.email, ...more });
  }

  private secret: Buffer | null = null;

  /** A key of no seat, for an identity this server keeps no place for: a key as a seat's is, the same each time. */
  private standIn(identity: string): string {
    this.secret ??= this.o.secret ?? randomBytes(32);
    return crypto.keyPair(createHmac('sha256', this.secret).update(`kuraa-no-seat\0${identity}`).digest()).publicKey.toString('hex');
  }

  /** Codes, questions and counts gone stale. */
  private forget(): void {
    const now = Date.now();
    for (const [k, p] of this.pairings) if (now - p.created > PENDING_MS) this.pairings.delete(k);
    for (const [k, a] of this.asked) if (now - a.created > PENDING_MS) this.asked.delete(k);
    for (const [k, t] of this.tries) if (now - t.since > 60_000) this.tries.delete(k);
    this.o.accounts?.forget();
  }


  /**
   * The address a request came from: the proxy's word for it (X-Forwarded-For), only from a proxy named (addresses or
   * ranges, `--trust-proxy`) or on this computer, and through a chain of them, each naming the one before.
   */
  private clientOf(req: IncomingMessage): string {
    const direct = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    const said = proxyaddr(req, this.trusted).replace(/^::ffff:/, '');
    return isIP(said) ? said : direct;
  }

  /**
   * What an address is counted by (TRIES_A_MINUTE): itself, or for IPv6 its /64, which one network is given whole, so
   * that a device's thousands of addresses count as one (0497).
   */
  private static countedAs(who: string): string {
    if (!ipaddr.IPv6.isValid(who) || ipaddr.IPv4.isValid(who)) return who;
    const v6 = ipaddr.IPv6.parse(who);
    if (v6.isIPv4MappedAddress()) return v6.toIPv4Address().toString();
    return `${ipaddr.IPv6.networkAddressFromCIDR(`${v6.toString()}/64`).toString()}/64`;
  }

  /** Whether an address has asked too often this minute (what of the sign-in API guesses or costs, codes looked up). */
  private tooOften(req: IncomingMessage): boolean {
    const who = Web.countedAs(this.clientOf(req));
    const now = Date.now();
    const t = this.tries.get(who);
    if (!t || now - t.since > 60_000) {
      keepAtMost(this.tries, who, { n: 1, since: now });
      return false;
    }
    t.n++;
    return t.n > TRIES_A_MINUTE;
  }

  /** What every answer says: not to be framed, nothing of the address passed on, HTTPS only from now on where it is. */
  private headers(res: ServerResponse): void {
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('x-content-type-options', 'nosniff');
    if (this.o.origin.startsWith('https:')) res.setHeader('strict-transport-security', 'max-age=31536000');
  }

  private sameOrigin(req: IncomingMessage): boolean {
    return req.headers.origin === this.o.origin;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    this.headers(res);
    const url = new URL(req.url ?? '/', this.o.origin);
    const path = url.pathname;
    const method = req.method ?? 'GET';
    const changes = !['GET', 'HEAD', 'OPTIONS'].includes(method);

    // Asked by a person's own Kuraa app, not a page: no cookie is read, so no page elsewhere can use it for them.
    // The code's words by hyphens, as the app sends them.
    const approve = /^\/auth\/api\/approve\/([A-Za-z-]{1,80})$/.exec(path);
    if (approve) {
      if (this.tooOften(req)) return send(res, 429, { error: 'Too many tries: wait a minute' });
      return this.approveFromApp(req, res, approve[1]!, method);
    }

    // Accounts (0611): asked by a person's app, and by this server's own pages; no cookie read. A page elsewhere is
    // refused by its Origin, which a browser always sends with what it posts.
    if (path === '/auth/api/account' || path.startsWith('/auth/api/account/')) {
      if (req.headers.origin !== undefined && !this.sameOrigin(req)) return send(res, 403, { error: 'Not from this server’s page' });
      if (!this.o.accounts) return send(res, 404, { error: 'This server keeps no accounts' });
      if (this.tooOften(req)) return send(res, 429, { error: 'Too many tries: wait a minute' });
      return this.account(req, res, this.o.accounts, path.slice('/auth/api/account'.length), method);
    }

    // The wake relay (0400): asked by phones and the devices they sync with, never a page; no cookie read.
    if (this.o.push && path.startsWith('/push/')) {
      if (this.tooOften(req)) return send(res, 429, { error: 'Too many tries: wait a minute' });
      return this.pushed(req, res, this.o.push, path.slice('/push/'.length), method);
    }

    // Pages published (0268), for anyone with the link: made from the server's own copy, never passed to a seat.
    const published = /^\/p\/([0-9a-f]{32})\/?$/.exec(path);
    if (published && (method === 'GET' || method === 'HEAD')) return this.published(res, published[1]!, method);
    if (path === '/robots.txt' && method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      return void res.end('User-agent: *\nDisallow: /p/\n');
    }

    // Anything that changes something, from this server's own pages alone.
    if (changes && !this.sameOrigin(req)) return send(res, 403, { error: 'Not from this server’s page' });

    if (path.startsWith('/auth/api/')) {
      const api = path.slice('/auth/api'.length);
      if (counted(api, method) && this.tooOften(req)) return send(res, 429, { error: 'Too many tries: wait a minute' });
      return this.api(req, res, api, method, url);
    }
    // The sign-in page, and the app's own files it uses (the client's code: nothing private), for anyone. The build's
    // paths are relative (base './'), so from /auth/ its files are asked for under /auth/assets/, the modules the
    // page shares (0196, step 6) under /auth/shared/, and the app's icon (0141) as /auth/favicon.ico and so on.
    if (path.startsWith('/auth/assets/') || path.startsWith('/auth/shared/') || (path.startsWith('/auth/') && APP_ICONS.has(path.slice('/auth'.length)))) {
      req.url = (req.url ?? '').slice('/auth'.length);
      serveStaticFrom(this.o.staticDir, req, res);
      return;
    }
    if (path === '/auth' || path.startsWith('/auth/')) return this.page(req, res, '/auth.html');
    if (path.startsWith('/assets/') || APP_ICONS.has(path)) {
      serveStaticFrom(this.o.staticDir, req, res);
      return;
    }

    const signedIn = await this.o.seats.sessionOf(cookieOf(req));
    if (!signedIn) {
      if (method === 'GET' && (req.headers.accept ?? '').includes('text/html')) {
        res.writeHead(303, { location: `/auth/${url.search}` });
        return void res.end();
      }
      return send(res, 401, { error: 'Sign in first' });
    }
    return this.pass(req, res, signedIn.seat, url, signedIn.session.shared === true);
  }

  /**
   * A page published (0268): the document as its snapshot has it, under a policy that lets it run nothing and gives it
   * an origin of its own (so nothing in it reaches this server as whoever opens it), kept from search engines. One
   * that never was, or is unpublished, is not found, alike.
   */
  private async published(res: ServerResponse, id: string, method: string): Promise<void> {
    const page = await this.o.server.publishedPage(id).catch((e: Error) => {
      this.o.log?.(`publication ${id}: ${e.message}`);
      return null;
    });
    res.setHeader('x-robots-tag', 'noindex, nofollow');
    res.setHeader('cache-control', 'no-cache');
    if (!page) return notice(res, 404, 'This page is not published', 'There is no page at this link: it may have been unpublished.', method);
    if ('waiting' in page) {
      res.setHeader('retry-after', '60');
      return notice(res, 503, 'This page is not here yet', page.waiting, method);
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PUBLISHED_CSP, 'content-length': page.html.length, etag: `"${page.version}"` });
    res.end(method === 'HEAD' ? undefined : page.html);
  }

  /** A page of the sign-in app, from the built client, with a policy of its own. */
  private page(req: IncomingMessage, res: ServerResponse, file: string): void {
    // The page's own import map (0196, step 6) is an inline script its policy lets in by its hash: this policy, sent
    // as well, must let it in too (a browser holds a page to both), or the page's modules never load and it is empty.
    res.setHeader('content-security-policy', `default-src 'self'; script-src 'self'${this.scriptsOf(file)}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
    res.setHeader('cache-control', 'no-store');
    req.url = file;
    serveStaticFrom(this.o.staticDir, req, res);
  }

  /** The hashes of inline scripts a built page's own policy names (` 'sha256-…'` each), or none where it cannot be read. */
  private scriptsOf(file: string): string {
    let kept = this.pageScripts.get(file);
    if (kept === undefined) {
      try {
        const html = readFileSync(join(this.o.staticDir, file), 'utf8');
        const policy = /script-src([^;"]*)/.exec(html)?.[1] ?? '';
        kept = (policy.match(/'sha256-[A-Za-z0-9+/=]+'/g) ?? []).map((h) => ` ${h}`).join('');
      } catch {
        kept = '';
      }
      this.pageScripts.set(file, kept);
    }
    return kept;
  }

  // The sign-in API ----------------------------------------------------------

  private rp() {
    return { rpName: `Kuraa (${this.o.name})`, rpID: this.o.domain };
  }

  /** The options a browser makes a passkey by, for a seat (or a person not yet one: a sign-up). */
  private async registration(userName: string, seat?: SeatEntry, shared = false): Promise<{ id: string; options: unknown }> {
    const exclude = seat ? (await this.o.seats.passkeys(seat.id)).map((p) => ({ id: p.id, transports: p.transports })) : [];
    const options = await generateRegistrationOptions({
      ...this.rp(),
      userName,
      userDisplayName: userName,
      userID: seat ? new Uint8Array(Buffer.from(seat.id.padEnd(32, '0'), 'hex')) : undefined,
      attestationType: 'none',
      excludeCredentials: exclude,
      // Found by the browser itself when signing in: no name to type.
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
      // Its PRF secret on (0174, step 2), which seals the person's keys in their browser: a security key gives one only
      // to a passkey made asking for it. Asked as `prf: {}`, which the page gives its input (auth.ts `createPasskey`):
      // Windows refuses a passkey asked for PRF with none.
      extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
      // On a shared computer (0173), a passkey kept on a phone or a security key, not on the computer.
      ...(shared ? { preferredAuthenticatorType: 'remoteDevice' as const } : {}),
    });
    const id = randomBytes(16).toString('base64url');
    keepAtMost(this.asked, id, { challenge: options.challenge, created: Date.now(), ...(seat ? { seat: seat.id } : {}), ...(shared ? { shared } : {}) });
    return { id, options };
  }

  /** A passkey made by a browser, checked against the question asked: what to keep of it, or why not. */
  private async registered(id: string, response: unknown, req: IncomingMessage): Promise<{ asked: Asked; passkey: import('./seats.js').Passkey }> {
    const asked = this.asked.get(id);
    this.asked.delete(id);
    // Each question answered once (0473 L10): a passkey step refused, or tried again, starts again.
    if (!asked || asked.confirm || Date.now() - asked.created > PENDING_MS) throw new Refused(400, 'This passkey step was tried already, or took too long: start again');
    const v = await verifyRegistrationResponse({ response: response as RegistrationResponseJSON, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: false }).catch((e: Error) => {
      throw new Refused(400, `The passkey was not accepted: ${e.message}`);
    });
    if (!v.verified) throw new Refused(400, 'The passkey was not accepted');
    const c = v.registrationInfo.credential;
    // One credential, one place (0453, L3): a passkey whose id another seat has would take its sign-ins (findPasskey
    // finds the first), so it is refused here, before anything it was made for is done.
    if ((await this.o.seats.findPasskey(c.id)) || (await this.o.accounts?.byCredential(c.id))) throw new Refused(400, 'This passkey is already used to sign in here: make a new one');
    return {
      asked,
      passkey: { id: c.id, publicKey: Buffer.from(c.publicKey).toString('base64url'), counter: c.counter, ...(c.transports ? { transports: c.transports } : {}), created: Date.now(), lastUsed: Date.now(), label: labelOf(req) },
    };
  }

  /**
   * Signed in: a session, as a cookie (on a shared computer, one the browser lets go of as it closes: 0173); with the
   * passkey it was signed in by, and a shared computer's own key, as its approval named it.
   */
  private async signIn(res: ServerResponse, seat: SeatEntry, req: IncomingMessage, shared = false, o: { credential?: string; made?: boolean; present?: string; unverified?: boolean } = {}): Promise<void> {
    const token = await this.o.seats.newSession(seat.id, labelOf(req), { shared, ...o });
    const age = shared ? '' : `; Max-Age=${Math.floor(SESSION_MOST_MS / 1000)}`;
    res.setHeader('set-cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax${age}`);
  }

  private async api(req: IncomingMessage, res: ServerResponse, path: string, method: string, url: URL): Promise<void> {
    try {
      const pair = /^\/pair\/([A-Za-z0-9_-]{22})(\/passkey)?$/.exec(path);
      if (path === '/info' && method === 'GET') {
        return send(res, 200, { name: this.o.name, domain: this.o.domain, key: this.o.serverKey, signedIn: !!(await this.o.seats.session(cookieOf(req))), accounts: this.o.accounts?.offered ?? null });
      }
      // Someone with the Kuraa app: a code for it to approve.
      if (path === '/pair' && method === 'POST') {
        const { shared, present, box } = await readJson(req).catch(() => ({}) as Record<string, unknown>);
        const id = randomBytes(16).toString('base64url');
        // Words, read aloud or typed (0172): as pairing words are (words.ts).
        const code = formatWords(randomWords(SIGN_IN_WORDS));
        keepAtMost(this.pairings, id, {
          id, code, created: Date.now(), browser: labelOf(req), pending: crypto.keyPair(), ...(shared === true ? { shared: true } : {}),
          // Its own key for changes to the workspace (0174, step 3), and where keys may be sealed for it.
          ...(isHexKey(present) ? { present } : {}),
          ...(typeof box === 'string' && /^[A-Za-z0-9_-]{40,200}$/.test(box) ? { box } : {}),
        });
        return send(res, 201, { id, code, expires: Date.now() + PENDING_MS });
      }
      // A code the page gives up on, for a new one (0473 L12): withdrawn, so an approval of it now is refused, and the
      // one approving told; where it was approved already, said, and the page takes that approval.
      if (pair && !pair[2] && method === 'DELETE') {
        const p = this.pairings.get(pair[1]!);
        if (p?.seat) return send(res, 409, { error: 'Approved already', approved: true });
        this.pairings.delete(pair[1]!);
        return send(res, 200, { ok: true });
      }
      if (pair && !pair[2] && method === 'GET') {
        const p = this.pairings.get(pair[1]!);
        if (!p) return send(res, 404, { error: 'This code is no longer waiting: start again' });
        if (!p.seat) return send(res, 200, { state: 'waiting' });
        const seat = this.o.seats.get(p.seat);
        if (!seat) return send(res, 404, { error: 'Start again' });
        // Its keys (0174, step 3): the app's word for the key it made, or keys another browser sealed for it.
        const v = await this.o.seats.vouched(seat.id);
        const given = { ...(p.presentProof && v ? { present: { id: v.id, name: v.name, personKey: v.personKey, proof: p.presentProof, ...(p.presentName ?? {}) } } : {}), ...(p.keys ? { keys: p.keys } : {}) };
        // A shared computer: the approval signs it in, for this visit; no passkey is left on it (0173).
        if (p.shared) {
          this.pairings.delete(p.id);
          await this.signIn(res, seat, req, true, p.present ? { present: p.present } : {});
          this.log(`${seat.name} signed in on a shared computer`);
          return send(res, 200, { state: 'signed-in', name: seat.name, ...given });
        }
        if (!p.challenge) {
          const r = await this.registration(seat.name, seat);
          p.challenge = r.id;
          return send(res, 200, { state: 'approved', name: seat.name, ask: r.id, options: r.options, ...given });
        }
        return send(res, 200, { state: 'approved', name: seat.name, ...given });
      }
      if (pair && pair[2] && method === 'POST') {
        const p = this.pairings.get(pair[1]!);
        const { response } = await readJson(req);
        if (!p?.seat || !p.challenge) return send(res, 404, { error: 'This code is no longer waiting: start again' });
        const { passkey } = await this.registered(p.challenge, response, req);
        this.pairings.delete(p.id);
        const seat = this.o.seats.get(p.seat)!;
        // That browser, among your devices, by the key the app's approval named for it (0473, H3): removed there, this
        // passkey and the sessions it signs in end with it.
        const browser = p.present && p.presentProof ? p.present : undefined;
        await this.o.seats.addPasskey(seat.id, { ...passkey, ...(browser ? { present: browser } : {}) });
        await this.signIn(res, seat, req, false, { credential: passkey.id, made: true, ...(browser ? { present: browser } : {}) });
        this.log(`${seat.name} signed in, with a new passkey`);
        return send(res, 200, { name: seat.name, credential: passkey.id });
      }

      // A passkey made by the link the holder gave, making this server one of their devices (0702): asked, then made.
      if (path === '/device' && method === 'POST') {
        const { token } = await readJson(req);
        const seat = this.deviceLinkOf(token);
        if (!seat) return send(res, 404, { error: 'This link was used already, or is too old: make this server one of your devices again, from the Kuraa app' });
        const r = await this.registration(seat.name, seat);
        Object.assign(this.asked.get(r.id)!, { device: token as string });
        return send(res, 200, { ask: r.id, options: r.options, name: seat.name });
      }
      if (path === '/device/finish' && method === 'POST') {
        const { ask, response } = await readJson(req);
        if (typeof ask !== 'string') return send(res, 400, { error: 'Start again' });
        const { asked, passkey } = await this.registered(ask, response, req);
        const seat = this.deviceLinkOf(asked.device);
        if (!seat || seat.id !== asked.seat) return send(res, 404, { error: 'This link was used already, or is too old: make this server one of your devices again, from the Kuraa app' });
        this.deviceLinks.delete(asked.device!);
        await this.o.seats.addPasskey(seat.id, passkey);
        await this.signIn(res, seat, req, false, { credential: passkey.id, made: true });
        this.log(`${seat.name} signed in, with a passkey made by the link their device gave`);
        return send(res, 200, { name: seat.name, credential: passkey.id });
      }

      // Their passkey.
      if (path === '/signin' && method === 'POST') {
        const options = await generateAuthenticationOptions({ rpID: this.o.domain, userVerification: 'preferred' });
        const id = randomBytes(16).toString('base64url');
        keepAtMost(this.asked, id, { challenge: options.challenge, created: Date.now() });
        return send(res, 200, { ask: id, options });
      }
      if (path === '/signin/finish' && method === 'POST') {
        const { ask, response, shared } = await readJson(req);
        const asked = typeof ask === 'string' ? this.asked.get(ask) : undefined;
        if (typeof ask === 'string') this.asked.delete(ask);
        const r = response as AuthenticationResponseJSON | undefined;
        if (!asked || !r || typeof r.id !== 'string') return send(res, 400, { error: 'This took too long: start again' });
        const found = await this.o.seats.findPasskey(r.id);
        // An account's passkey (0643) not yet signed in to a place here: by “I have an account here”, which makes it one.
        if (!found && (await this.o.accounts?.byCredential(r.id))) return send(res, 409, { error: 'This is your account’s passkey: sign in with it under “I have an account here” the first time', account: true });
        if (!found) return send(res, 403, { error: 'This passkey does not sign in to this server (removed, or made for another)' });
        const v = await verifyAuthenticationResponse({
          response: r, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: false,
          credential: { id: found.passkey.id, publicKey: new Uint8Array(Buffer.from(found.passkey.publicKey, 'base64url')), counter: found.passkey.counter, ...(found.passkey.transports ? { transports: found.passkey.transports } : {}) },
        }).catch(() => ({ verified: false as const, authenticationInfo: null }));
        if (!v.verified || !v.authenticationInfo) return send(res, 403, { error: 'The passkey was not accepted' });
        await this.o.seats.usedPasskey(found.seat.id, found.passkey.id, v.authenticationInfo.newCounter);
        // Confirmed lately only where the passkey verified its user (0453, L4), as `/confirm` asks: else what changes how
        // the seat is signed in to asks for the passkey again first.
        await this.signIn(res, found.seat, req, shared === true, { credential: found.passkey.id, unverified: !v.authenticationInfo.userVerified });
        return send(res, 200, { name: found.seat.name });
      }

      // Someone who only uses a browser: an invite link, their name, a passkey; their identity made in their browser
      // (0174, step 2), with a recovery key and a present key, which never come here but as their browser seals them.
      if (path === '/join' && method === 'POST') {
        const { invitation, name, shared } = await readJson(req);
        if (typeof invitation !== 'string' || typeof name !== 'string' || !name.trim() || name.length > 80) return send(res, 400, { error: 'An invite link and your name, please' });
        let link;
        try {
          link = await readInviteLink(invitation);
        } catch {
          return send(res, 400, { error: 'That is not an invite link (it starts with kuraa-invite:)' });
        }
        if (link.expires !== 0 && link.expires < Date.now()) return send(res, 400, { error: 'This invite link has expired: ask for a new one' });
        if (link.grant?.role === 'server') return send(res, 400, { error: 'This link is for a server, not a person' });
        if (!(await this.o.server.source(link.workspace.id))) return send(res, 400, { error: `This link is for a workspace ${this.o.name} does not hold: open it in the Kuraa app, or on that workspace’s server` });
        const r = await this.registration(name.trim(), undefined, shared === true);
        // The key their place here will have, for their identity to vouch for (marked held) in their browser.
        const pending = crypto.keyPair();
        Object.assign(this.asked.get(r.id)!, { invitation: invitation.trim(), name: name.trim(), pending });
        return send(res, 200, { ask: r.id, options: r.options, seatKey: pending.publicKey.toString('hex') });
      }
      if (path === '/join/finish' && method === 'POST') {
        const { ask, response, events, seatVouch, present } = await readJson(req);
        if (typeof ask !== 'string') return send(res, 400, { error: 'Start again' });
        const { asked, passkey } = await this.registered(ask, response, req);
        if (!asked.invitation || !asked.name || !asked.pending) return send(res, 400, { error: 'Start again' });
        let made;
        try {
          made = await this.o.seats.createFromBrowser({ events, seatVouch, present, pending: asked.pending });
        } catch (e) {
          return send(res, 400, { error: (e as Error).message });
        }
        try {
          // That browser, by its present key as checked (0473, H3): removed from your devices, its passkey goes.
          const browser = (await this.o.seats.present(made.seat.id))[0]?.key;
          await this.o.seats.addPasskey(made.seat.id, { ...passkey, ...(browser ? { present: browser } : {}) });
          const hub = await this.o.seats.open(made.seat.id);
          await hub.hub.join(asked.invitation);
        } catch (e) {
          await made.undo();
          return send(res, 400, { error: `Could not join: ${(e as Error).message}` });
        }
        await this.signIn(res, made.seat, req, asked.shared === true, { credential: passkey.id, made: true });
        this.log(`${made.seat.name} joined from a browser`);
        return send(res, 200, { name: made.seat.name, credential: passkey.id });
      }

      // A lost passkey (or an identity this server kept, 0170, taken into the browser): recovered there with the
      // recovery key, which never comes here (0174, step 2). First the key of their place here, to vouch for.
      if (path === '/recover/seat' && method === 'POST') {
        const { id } = await readJson(req);
        if (!isHexKey(id)) return send(res, 400, { error: 'Which identity? Its id' });
        // An identity it keeps no place for is answered as one it does, with a key of no seat (the same each time it
        // is asked): whose identity has a place here is told no one who cannot recover it (the recovery says it, below).
        const found = await this.o.seats.seatOfIdentity(id);
        return send(res, 200, { seatKey: found?.key ?? this.standIn(id) });
      }
      if (path === '/recover' && method === 'POST') {
        const { events, seatVouch, present, shared } = await readJson(req);
        let seat;
        try {
          // Checked, not taken (0453, H3): its passkeys, sessions and vault go only once the new passkey is made, so a
          // page closed or a passkey refused before then leaves the recovery key it used as good as it was.
          seat = await this.o.seats.recoverInBrowser({ events, seatVouch, present }, { check: true });
        } catch (e) {
          return send(res, 400, { error: (e as Error).message });
        }
        const r = await this.registration(seat.name, seat, shared === true);
        Object.assign(this.asked.get(r.id)!, { recovery: { events, seatVouch, present } });
        return send(res, 200, { ask: r.id, options: r.options, name: seat.name });
      }
      if (path === '/recover/finish' && method === 'POST') {
        const { ask, response } = await readJson(req);
        if (typeof ask !== 'string') return send(res, 400, { error: 'Start again' });
        const { asked, passkey } = await this.registered(ask, response, req);
        const seat = asked.seat ? this.o.seats.get(asked.seat) : null;
        if (!seat || !asked.recovery) return send(res, 400, { error: 'Start again' });
        // The passkey made: now the recovery is taken, checked again as it is (another may have come first).
        try {
          await this.o.seats.recoverInBrowser(asked.recovery);
        } catch (e) {
          return send(res, 400, { error: (e as Error).message });
        }
        // That browser, by the present key the recovery made it (0473, H3).
        const browser = (await this.o.seats.present(seat.id))[0]?.key;
        await this.o.seats.addPasskey(seat.id, { ...passkey, ...(browser ? { present: browser } : {}) });
        await this.signIn(res, seat, req, asked.shared === true, { credential: passkey.id, made: true });
        return send(res, 200, { name: seat.name, credential: passkey.id });
      }

      // Signed in: who, their passkeys, another passkey, another browser approved, signing out.
      const cookie = cookieOf(req);
      const signedIn = await this.o.seats.sessionOf(cookie);
      if (!signedIn) return send(res, 401, { error: 'Sign in first' });
      const { seat, session } = signedIn;
      if (path === '/me' && method === 'GET') {
        const passkeys = (await this.o.seats.passkeys(seat.id)).map((p) => ({ id: p.id, label: p.label, created: p.created, lastUsed: p.lastUsed }));
        // Its id: whose storage in this browser to forget on signing out (0173). `confirmed`: whether what changes how
        // they sign in is open to them now, or asks for their passkey first (`mayChange`).
        return send(res, 200, { name: seat.name, kind: seat.kind, passkeys, sessions: (await this.o.seats.sessions(seat.id)).length, server: this.o.name, seat: seat.id, shared: session.shared === true, confirmed: !session.shared && fresh(session) });
      }
      // Their passkey again, for what changes how they sign in (`mayChange`): one of this seat's own, with user
      // verification (their fingerprint, face or PIN), as having the page, or its cookie, is not being them.
      if (path === '/confirm' && method === 'POST') {
        const allowCredentials = (await this.o.seats.passkeys(seat.id)).map((p) => ({ id: p.id, ...(p.transports ? { transports: p.transports } : {}) }));
        const options = await generateAuthenticationOptions({ rpID: this.o.domain, userVerification: 'required', allowCredentials });
        const id = randomBytes(16).toString('base64url');
        keepAtMost(this.asked, id, { challenge: options.challenge, created: Date.now(), seat: seat.id, confirm: true });
        return send(res, 200, { ask: id, options });
      }
      if (path === '/confirm/finish' && method === 'POST') {
        const { ask, response } = await readJson(req);
        const asked = typeof ask === 'string' ? this.asked.get(ask) : undefined;
        if (typeof ask === 'string') this.asked.delete(ask);
        const r = response as AuthenticationResponseJSON | undefined;
        if (!asked?.confirm || asked.seat !== seat.id || Date.now() - asked.created > PENDING_MS || !r || typeof r.id !== 'string') return send(res, 400, { error: 'This took too long: start again' });
        const passkey = (await this.o.seats.passkeys(seat.id)).find((p) => p.id === r.id);
        if (!passkey) return send(res, 403, { error: 'This passkey does not sign in to your place here' });
        const v = await verifyAuthenticationResponse({
          response: r, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: true,
          credential: { id: passkey.id, publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')), counter: passkey.counter, ...(passkey.transports ? { transports: passkey.transports } : {}) },
        }).catch(() => ({ verified: false as const, authenticationInfo: null }));
        if (!v.verified || !v.authenticationInfo) return send(res, 403, { error: 'The passkey was not accepted' });
        await this.o.seats.usedPasskey(seat.id, passkey.id, v.authenticationInfo.newCounter);
        await this.o.seats.verified(cookie!);
        return send(res, 200, { ok: true });
      }
      // Their keys, sealed in their browser by each passkey (0174, step 2): what this server keeps of them, unread.
      if (path === '/vault' && method === 'GET') {
        const present = await this.o.seats.present(seat.id);
        return send(res, 200, { present: present.map((p) => p.key), sealed: await this.o.seats.vault(seat.id) });
      }
      if (path === '/vault' && method === 'POST') {
        const { credential, sealed } = await readJson(req);
        // The passkey made as this session signed in (joining, recovering, approved), sealing its keys the first time:
        // taken however long ago that was (0473 M5: the page that asks has nothing to confirm with, and the keys it
        // holds are lost when it closes). Anything else, as any change to how the seat is signed in to.
        const first = session.made && typeof credential === 'string' && credential === session.credential && !(credential in (await this.o.seats.vault(seat.id)));
        if (!first) this.mayChange(session);
        if (typeof credential !== 'string' || !(await this.o.seats.present(seat.id)).length) return send(res, 400, { error: 'Your keys are not kept in your browser here' });
        try {
          await this.o.seats.seal(seat.id, credential, sealed);
        } catch (e) {
          return send(res, 400, { error: (e as Error).message });
        }
        return send(res, 200, { ok: true });
      }
      if (path === '/passkeys' && method === 'POST') {
        this.mayChange(session);
        const r = await this.registration(seat.name, seat);
        return send(res, 200, { ask: r.id, options: r.options });
      }
      if (path === '/passkeys/finish' && method === 'POST') {
        const { ask, response } = await readJson(req);
        if (typeof ask !== 'string') return send(res, 400, { error: 'Start again' });
        // Asked for by a session that may (`/passkeys`); never finished on a shared computer.
        if (session.shared) this.mayChange(session);
        const { asked, passkey } = await this.registered(ask, response, req);
        if (asked.seat !== seat.id) return send(res, 400, { error: 'Start again' });
        await this.o.seats.addPasskey(seat.id, passkey);
        return send(res, 200, { ok: true, credential: passkey.id });
      }
      const passkey = /^\/passkeys\/([A-Za-z0-9_-]{1,512})$/.exec(path);
      if (passkey && method === 'DELETE') {
        this.mayChange(session);
        try {
          await this.o.seats.removePasskey(seat.id, passkey[1]!, { keep: cookie });
        } catch (e) {
          return send(res, 409, { error: (e as Error).message });
        }
        return send(res, 200, { ok: true });
      }
      // A browser's own present key (0174, step 3), its identity's word for it given to it (by the app approving it, or
      // a browser holding the identity), with the key's own: theirs from now on, signing changes from that browser.
      if (path === '/present' && method === 'POST') {
        const given = await readJson(req);
        // On a shared computer, only the key its approval named, as it signs in.
        if (!(session.shared && session.present && given.key === session.present && fresh(session))) this.mayChange(session);
        try {
          await this.o.seats.addPresent(seat.id, given);
        } catch (e) {
          return send(res, 400, { error: (e as Error).message });
        }
        return send(res, 200, { ok: true });
      }
      // Approving another browser: first which one is waiting, and where to seal keys for it (0174, step 3); and what
      // the identity signs for that browser's own key (0473 M6), where this browser holds it: whose seat, as vouched.
      if (path === '/approve-here/ask' && method === 'POST') {
        this.mayChange(session);
        const { code } = await readJson(req);
        const p = typeof code === 'string' ? this.pairingByCode(code) : null;
        if (!p || p.seat) return send(res, 404, { error: 'No browser is waiting with that code' });
        if (tooOld(p)) return send(res, 410, { error: TOO_OLD });
        const v = await this.o.seats.vouched(seat.id);
        // The browser waiting, as it says, and how long it has waited (0473 W4): said to the person before they approve it.
        return send(res, 200, { browser: p.browser, waited: Date.now() - p.created, box: p.box ?? null, present: p.present ?? null, vouch: v ? { id: v.id, name: v.name, personKey: v.personKey } : null });
      }
      if (path === '/approve-here' && method === 'POST') {
        this.mayChange(session);
        const { code, keys, present } = await readJson(req);
        const p = typeof code === 'string' ? this.pairingByCode(code) : null;
        if (!p || p.seat) return send(res, 404, { error: 'No browser is waiting with that code' });
        if (tooOld(p)) return send(res, 410, { error: TOO_OLD });
        // The identity's word for that browser's own key (0473 M6), as the app gives it: checked as the app's is.
        const proof = (present as { proof?: unknown } | null)?.proof;
        const v = await this.o.seats.vouched(seat.id);
        // Approved meanwhile, by another (0473 L9): the first approval stands, whole.
        if (p.seat) return send(res, 409, { error: 'That browser was approved meanwhile' });
        // Keys sealed for it by this browser (ECDH to its one-time key): passed on, never read here.
        if (keys && p.box && JSON.stringify(keys).length < 8000) p.keys = keys;
        const word = presentWord(p, v, proof);
        if (word) p.presentProof = word;
        p.seat = seat.id;
        this.log(`${seat.name} approved another browser`);
        return send(res, 200, { ok: true });
      }
      if (path === '/signout' && method === 'POST') {
        // Its present key, kept in that tab alone, revoked by its own word as it signs out (0454).
        const { present } = await readJson(req).catch(() => ({}) as Record<string, unknown>);
        const p = present as { key?: unknown; proof?: unknown } | undefined;
        if (typeof p?.key === 'string' && typeof p.proof === 'string' && (await this.o.seats.retirePresent(seat.id, p.key, p.proof).catch(() => false))) {
          this.log(`${seat.name} signed a browser out, its key revoked`);
        }
        await this.o.seats.endSessions(seat.id, { only: cookie });
        res.setHeader('set-cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
        return send(res, 200, { ok: true });
      }
      if (path === '/signout-others' && method === 'POST') {
        await this.o.seats.endSessions(seat.id, { keep: cookie });
        return send(res, 200, { ok: true });
      }
      void url;
      return send(res, 404, { error: 'Not found' });
    } catch (e) {
      if (e instanceof Refused) return send(res, e.status, { error: e.message, ...e.more });
      throw e;
    }
  }

  /**
   * Whether a session may change how its seat is signed in to, or the keys it keeps: a passkey added or removed, a
   * browser approved, a key kept (refused, if not). Never on a shared computer (0173), whose page the next person at
   * it may find still signed in; elsewhere, only with the person's passkey used lately (`FRESH_MS`, `/confirm`), so
   * that neither a page left open nor a cookie taken leaves a way in that outlasts it.
   */
  private mayChange(session: Session): void {
    if (session.shared) throw new Refused(403, 'Signed in as on a shared computer: do this from a computer or phone of your own');
    if (!fresh(session)) throw new Refused(403, 'Confirm it is you with your passkey first', { confirm: true });
  }

  /** The browser waiting with the code typed (read as words.ts reads words), if one is. */
  private pairingByCode(code: string): Pairing | null {
    const words = parseWords(code, SIGN_IN_WORDS);
    if (!words) return null;
    const c = formatWords(words);
    for (const p of this.pairings.values()) if (p.code === c && Date.now() - p.created < PENDING_MS) return p;
    return null;
  }

  /**
   * A person's own Kuraa app, approving the code a browser shows (0170): asked
   * first (GET) which server this is and which key to vouch for, for its person;
   * then given their identity's word for it (POST). Only someone a workspace here
   * has in.
   */
  private async approveFromApp(req: IncomingMessage, res: ServerResponse, code: string, method: string): Promise<void> {
    const p = this.pairingByCode(code);
    if (!p || p.seat) return send(res, 404, { error: 'No browser is waiting with that code on this server: check it, or start again there' });
    if (tooOld(p)) return send(res, 410, { error: TOO_OLD });
    // `code`: the key made for this code alone, which the approval signs with the server's (0453, C1). Nothing about
    // whom the server has in, nor their seats, until an identity says who it is for this code (0453, L1: `who`, below).
    const codeKey = p.pending.publicKey.toString('hex');
    if (method === 'GET') {
      return send(res, 200, { name: this.o.name, domain: this.o.domain, server: this.o.serverKey, code: codeKey, release: this.o.release ?? null, browser: p.browser, asked: p.created, present: p.present ?? null });
    }
    if (method !== 'POST') return send(res, 405, { error: 'Not allowed' });
    const { who, vouched, approval, present, you, device } = await readJson(req);
    if ((who as { device?: unknown } | null)?.device !== undefined) {
      // A device of theirs without the identity's key (0473 W3): who it is, by its own key, vouched for; then only into
      // the place their identity approved here before.
      const placed = await this.placeByDevice(who, codeKey);
      if ('status' in placed) return send(res, placed.status, placed.body);
      return send(res, 200, { key: placed.seatKey, byDevice: true });
    }
    if (device !== undefined) {
      const placed = await this.placeByDevice(device, codeKey);
      if ('status' in placed) return send(res, placed.status, placed.body);
      if (!deviceApprovalCounts(placed.device, approval, this.o.serverKey, codeKey, placed.seatKey, placed.seat.person)) {
        return send(res, 400, { error: 'The approval is not signed for this code on this server: update the Kuraa app, and start again in the browser' });
      }
      // Approved meanwhile, by another (0473 L9): the first approval stands.
      if (p.seat) return send(res, 409, { error: 'That browser was approved meanwhile' });
      // Into the seat as it is: its vouch, by the identity, unchanged; no key of the browser's own vouched for.
      p.seat = placed.seat.id;
      this.log(`${placed.seat.name} approved a browser from a device of theirs`);
      return send(res, 200, { ok: true });
    }
    if (who !== undefined) {
      // Who is approving, signed by their identity's key now for this code: only then whether they are in, and their
      // seat's key (an existing seat's, the same for every code; a new one's, this code's own).
      const person = typeof (who as { person?: unknown } | null)?.person === 'string' ? (who as { person: string }).person : '';
      const known = isHexKey(person) ? await this.o.server.identityLog(person) : null;
      if (!known || !whoCounts(who, known, this.o.serverKey, codeKey)) return send(res, 403, { error: `None of the workspaces on ${this.o.name} has you in, as your identity is now` });
      if (!(await this.o.server.workspacesOf(person)).length) return send(res, 403, { error: `None of the workspaces on ${this.o.name} has you in` });
      return send(res, 200, { key: await this.o.seats.keyFor(person, p.pending) });
    }
    const seatKey = await this.o.seats.keyFor((vouched as { id?: string } | null)?.id ?? '', p.pending);
    const checked = checkVouched(vouched, seatKey);
    if ('why' in checked) return send(res, 400, { error: checked.why });
    const v = checked.vouched;
    // This approval, of this code on this server, by the identity's key now (0453, C1): a vouch alone is in every
    // workspace's records, for anyone in them to read.
    if (!approvalCounts(v, approval, this.o.serverKey, codeKey, seatKey)) {
      return send(res, 400, { error: 'The approval is not signed for this code on this server: update the Kuraa app, and start again in the browser' });
    }
    // Its identity's log as this server's workspaces know it: an approval's may not be shorter, nor go another way (a
    // key no longer the identity's, with its log cut short before the recovery that replaced it).
    const known = await this.o.server.identityLog(v.id);
    if (known && !logGoesOn(v.events, known)) return send(res, 400, { error: 'Your identity has changed since this approval was made (recovered, or moved): approve again from a device that has it as it is now' });
    // The app's word for the browser's own key (0174, step 3), checked as far as it can be without the key's own.
    const proof = (present as { key?: unknown; proof?: unknown } | null)?.proof;
    const presentProof = (present as { key?: unknown } | null)?.key === p.present ? presentWord(p, v, proof) : undefined;
    // What it is among their devices (0550), where the app said: kept only as their identity signed it, for this seat.
    const named = present as { keyName?: unknown; seat?: unknown; keyNameProof?: unknown } | null;
    const presentName = presentProof && p.present && typeof named?.keyName === 'string' && named.keyName.trim() && !named.keyName.includes('\0') && named.keyName.length <= 200
      && named.seat === seatKey && typeof named.keyNameProof === 'string' && /^[0-9a-f]+$/.test(named.keyNameProof)
      && verifyHex(v.personKey, keyNameMessage(p.present, v.id, named.keyName, seatKey), named.keyNameProof)
      ? { keyName: named.keyName, seat: seatKey, keyNameProof: named.keyNameProof } : undefined;
    if (!(await this.o.server.workspacesOf(v.id)).length) return send(res, 403, { error: `None of the workspaces on ${this.o.name} has you in` });
    try {
      // Their settings' store (0384), for the seat to take from their computer: checked, and nothing sealed in it.
      const seat = await this.o.seats.approve(v, p.pending, forSeat(you));
      // Approved meanwhile, by another (0473 L9): the first approval stands.
      if (p.seat) return send(res, 409, { error: 'That browser was approved meanwhile' });
      if (presentProof) p.presentProof = presentProof;
      if (presentName) p.presentName = presentName;
      p.seat = seat.id;
    } catch (e) {
      return send(res, 409, { error: (e as Error).message });
    }
    return send(res, 200, { ok: true });
  }

  /**
   * A browser's code approved by an account here (0611), its passkey used or made on the page (0643): the identity this
   * server keeps vouches for the seat's key (and the browser's own key, where it made one), as the app would approving
   * the code, and the browser is signed in with that passkey, which signs in to the seat from then on too (one passkey
   * for a person here, not two). The page then seals its keys with it, or (a shared computer) keeps them for the tab.
   */
  private async pairByAccount(req: IncomingMessage, res: ServerResponse, accounts: Accounts, id: string, account: Account, passkey: Passkey): Promise<void> {
    const p = this.pairings.get(id);
    if (!p || p.seat) return send(res, 404, { error: 'This code is no longer waiting: start again' });
    if (tooOld(p)) return send(res, 410, { error: TOO_OLD });
    try {
      const got = await accounts.vouchSeat(account, async (person) => {
        if (!(await this.o.server.workspacesOf(person)).length) throw new AccountRefused(403, `None of the workspaces on ${this.o.name} has you in yet: once one does, sign in here; in the Kuraa app, you can sign in now`);
        return this.o.seats.keyFor(person, p.pending);
      }, p.present);
      const seat = await this.o.seats.approve(got.vouched, p.pending, forSeat(got.you));
      // Approved meanwhile, by another (0473 L9): the first approval stands.
      if (p.seat) return send(res, 409, { error: 'That browser was approved meanwhile' });
      p.seat = seat.id;
      this.pairings.delete(p.id);
      const elsewhere = await this.o.seats.findPasskey(passkey.id);
      if (elsewhere && elsewhere.seat.id !== seat.id) return send(res, 409, { error: 'This passkey signs in to another place here' });
      if (!elsewhere) await this.o.seats.addPasskey(seat.id, { ...passkey, ...(p.present ? { present: p.present } : {}) });
      const v = await this.o.seats.vouched(seat.id);
      const present = got.presentProof && v && p.present ? { present: { id: v.id, name: v.name, personKey: v.personKey, proof: got.presentProof } } : {};
      await this.signIn(res, seat, req, p.shared === true, { credential: passkey.id, ...(p.shared ? (p.present ? { present: p.present } : {}) : { made: true }) });
      this.log(`${seat.name} signed in to a browser with their account`);
      return send(res, 200, { state: p.shared ? 'signed-in' : 'account', name: seat.name, credential: passkey.id, ...present });
    } catch (e) {
      if (e instanceof AccountRefused) return send(res, e.status, { error: e.message, ...e.more });
      return send(res, 409, { error: (e as Error).message });
    }
  }

  /**
   * A device's word for a code (0473 W3), checked: counted by the identity's log as this server's workspaces know it,
   * not removed in any of them, someone they have in, with a place here their identity approved (not one whose identity
   * is in a browser or kept here, which signs in by its passkey). That place and its key, or what to answer.
   */
  private async placeByDevice(word: unknown, codeKey: string): Promise<{ seat: SeatEntry; seatKey: string; device: string } | { status: number; body: Record<string, unknown> }> {
    const person = typeof (word as { person?: unknown } | null)?.person === 'string' ? (word as { person: string }).person : '';
    const known = isHexKey(person) ? await this.o.server.identityLog(person) : null;
    const d = known ? deviceWhoCounts(word, known, this.o.serverKey, codeKey) : null;
    if (!d || (await this.o.server.keyRevoked(d.key))) return { status: 403, body: { error: `None of the workspaces on ${this.o.name} has you in, as your identity is now, from this device` } };
    if (!(await this.o.server.workspacesOf(d.person)).length) return { status: 403, body: { error: `None of the workspaces on ${this.o.name} has you in` } };
    const seat = this.o.seats.byPerson(d.person);
    const v = seat?.kind === 'vouched' ? await this.o.seats.vouched(seat.id) : null;
    const seatKey = seat && v ? (await this.o.seats.key(seat.id)).publicKey.toString('hex') : null;
    if (!seat || !v || !seatKey || (await this.o.server.keyRevoked(seatKey))) {
      return { status: 409, body: { error: `Your first sign-in on ${this.o.name} is approved by your identity: approve it from the device keeping your identity`, firstHere: true } };
    }
    return { seat, seatKey, device: d.key };
  }

  // Passing on to a seat -----------------------------------------------------

  /**
   * Requests and the rooms' WebSockets passed on to seats' hubs (http-proxy-3): as from this computer (its host and
   * origin the hub's), with the hub's access code for the browser's cookie, and nothing of the browser's address. The
   * browser gone (a clone or a download cancelled, a page left with a long poll open), so is the request to the seat,
   * whose work for it stops then, not when it would have finished (as the hub's own proxy does).
   */
  private readonly proxy = createProxyServer({ changeOrigin: true, agent: globalAgent });
  /** The app's pages being passed on, each with the meta tag saying who is signed in, to be put in it. */
  private readonly pages = new WeakMap<IncomingMessage, string>();

  /** What of a browser's request is not passed on to a seat's hub, and its origin as the hub's. */
  private static forSeat(req: IncomingMessage, target: URL): void {
    delete req.headers.cookie;
    delete req.headers.authorization;
    delete req.headers['x-forwarded-for'];
    if (req.headers.origin) req.headers.origin = target.origin;
  }

  /** A seat's answer: cut off part way, so is the browser's, which would otherwise wait for the rest for ever. */
  private answered(up: IncomingMessage, req: IncomingMessage, res: ServerResponse): void {
    up.on('aborted', () => res.destroy());
    up.on('error', () => res.destroy());
    const meta = this.pages.get(req);
    if (meta === undefined) return;
    // The app's page, whole, to say in it who is signed in (a meta tag: no script of the server's own).
    const h = { ...up.headers };
    if (!String(h['content-type'] ?? '').includes('text/html')) {
      res.writeHead(up.statusCode ?? 502, h);
      up.pipe(res);
      return;
    }
    const parts: Buffer[] = [];
    up.on('data', (d: Buffer) => parts.push(d));
    up.on('end', () => {
      const html = Buffer.from(Buffer.concat(parts).toString('utf8').replace('<head>', `<head>\n    ${meta}`));
      delete h['content-length'];
      delete h.etag;
      res.writeHead(up.statusCode ?? 200, { ...h, 'content-length': html.length, 'cache-control': 'no-store' });
      res.end(html);
    });
  }

  /** A request to the seat's hub, with its access code, as from this computer; the app's page told whose it is. */
  private async pass(req: IncomingMessage, res: ServerResponse, seat: SeatEntry, url: URL, shared: boolean): Promise<void> {
    const hub = await this.o.seats.open(seat.id);
    this.o.seats.touch(seat.id);
    const target = new URL(hub.url);
    Web.forSeat(req, target);
    const page = req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html');
    if (page) {
      // The seat's id says whose storage in the browser this page uses, and `shared` that it keeps none (0173).
      // `keys`: changes to the workspace are signed in their browsers, by a present key of each (0174, steps 2 and 3).
      this.pages.set(req, `<meta name="kuraa-signed-in" content="${escapeAttr(JSON.stringify({ name: seat.name, server: this.o.name, seat: seat.id, ...(shared ? { shared } : {}), ...(seat.kind !== 'held' ? { keys: true } : {}) }))}" />`);
      delete req.headers['accept-encoding'];
    }
    this.proxy.web(req, res, { target, headers: { authorization: `Bearer ${hub.token}` }, ...(page ? { selfHandleResponse: true } : {}) }, () => {
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) res.destroy();
      else send(res, 502, { error: 'Your seat on the server did not answer' });
    });
  }

  /**
   * The rooms' WebSocket, to the seat's hub: from this server's page alone, with a session, and for as long as that
   * session lasts. A session is checked once, as its WebSocket opens; one ended later (signing out, everywhere else
   * too, a passkey removed, a recovery) closes those it opened (`endSockets`), or a cookie taken would go on editing.
   */
  private async upgrade(req: IncomingMessage, socket: Socket, head: Buffer): Promise<void> {
    const signedIn = this.sameOrigin(req) ? await this.o.seats.sessionOf(cookieOf(req)) : null;
    if (!signedIn) return void socket.destroy();
    const { seat, session } = signedIn;
    // Kept by its session from now on, the seat still starting too, so that its ending closes it.
    this.sockets.set(socket, { seat: seat.id, session: session.hash });
    let passed = false;
    const done = () => {
      if (!this.sockets.delete(socket)) return;
      if (passed) this.o.seats.touch(seat.id, -1);
      socket.destroy();
    };
    socket.on('error', done);
    socket.on('close', done);
    const hub = await this.o.seats.open(seat.id).catch((e: unknown) => {
      done();
      throw e;
    });
    // Its session ended while the seat started (and the session read again, for an ending that came between its being
    // read above and the socket kept): closed, never passed on.
    if (socket.destroyed || !this.sockets.has(socket) || !(await this.o.seats.sessions(seat.id)).some((s) => s.hash === session.hash)) return done();
    const target = new URL(hub.url);
    Web.forSeat(req, target);
    passed = true;
    this.o.seats.touch(seat.id, 1);
    // Closed at either end, so is the other (the seat's, by http-proxy-3; this one's, by `done`).
    this.proxy.ws(req, socket, head, { target, headers: { authorization: `Bearer ${hub.token}` } }, done);
  }

  /** The WebSockets of a seat's sessions that have ended, closed (`Seats.onSessionsEnded`). */
  private async endSockets(seat: string): Promise<void> {
    if (![...this.sockets.values()].some((k) => k.seat === seat)) return;
    const live = new Set((await this.o.seats.sessions(seat)).map((s) => s.hash));
    for (const [socket, k] of this.sockets) if (k.seat === seat && !live.has(k.session)) socket.destroy();
  }
}

/** A short page saying why there is nothing to show (a page published, 0268): plain, its own, running nothing. */
function notice(res: ServerResponse, status: number, title: string, text: string, method: string): void {
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:36em;margin:15vh auto;padding:0 16px;color:#222;background:#fff}@media (prefers-color-scheme:dark){body{color:#ddd;background:#1b1b1b}}h1{font-size:1.3em;font-weight:600}</style></head><body><h1>${esc(title)}</h1><p>${esc(text)}</p></body></html>`;
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PUBLISHED_CSP });
  res.end(method === 'HEAD' ? undefined : html);
}

class Refused extends Error {
  constructor(readonly status: number, message: string, readonly more: Record<string, unknown> = {}) {
    super(message);
  }
}

/** Whether a session's person showed it was them lately (`FRESH_MS`). */
const fresh = (s: Session) => typeof s.verified === 'number' && Date.now() - s.verified < FRESH_MS;

function send(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

/** How often a held answer says it is still there: a proxy (nginx's is 60 seconds) drops a connection silent for longer. */
const HELD_BEAT_MS = 25_000;

/**
 * An answer held until there is something to say (0698): its status and headers at once, then a space every so often
 * (JSON allows them before it), then the answer. Asked no more once the asker has gone. A failure while held is said in
 * the body, as `{ error }`, its status already sent.
 */
async function held(res: ServerResponse, answer: (signal: AbortSignal) => Promise<unknown>): Promise<void> {
  const gone = new AbortController();
  res.on('close', () => gone.abort());
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  res.write(' ');
  const beat = setInterval(() => res.write(' '), HELD_BEAT_MS);
  beat.unref?.();
  try {
    const v = await answer(gone.signal);
    if (!gone.signal.aborted) res.end(JSON.stringify(v));
  } catch (e) {
    if (!gone.signal.aborted) res.end(JSON.stringify({ error: (e as Error).message }));
  } finally {
    clearInterval(beat);
  }
}

/** A JSON body, of at most 256 KiB: `{}` for none, refused for anything else. */
async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > 256 * 1024) throw new Refused(413, 'Too much');
    parts.push(chunk);
  }
  if (!size) return {};
  try {
    const v = JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v as Record<string, unknown>;
  } catch {
    throw new Refused(400, 'Not JSON');
  }
}

function cookieOf(req: IncomingMessage): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return undefined;
}

/** What made a request, as its browser says, short: for a person's list of passkeys and sessions. */
function labelOf(req: IncomingMessage): string {
  const ua = String(req.headers['user-agent'] ?? '');
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'A browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
