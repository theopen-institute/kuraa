// A server's web side (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md): people in its
// workspaces sign in from a browser with a passkey, and work in the app as on a computer of their
// own, their server device (serverDevices.ts). Always on wherever the web side is (`--web-domain`): there is no open
// sign-up, only people a workspace has in.
//
// Signing in, with no password (0702):
//   - someone with the Kuraa app: the device holding their identity makes this server one of their
//     devices, and gives a link that makes a passkey in a browser (device).
//   - someone with an account here (0611): its passkey, or one made by a passcode to its address; the
//     identity the server keeps vouches for their server device's key.
//   - after: their passkey (signin).
//
// Everything else, with a session, is their server device's hub: passed to it, HTTP and the rooms' WebSocket,
// with its access code, which the browser never sees. The page and requests that change anything must
// come from this origin; a session is a cookie (HttpOnly, Secure, SameSite), its token kept hashed.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer as createHttp, globalAgent, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { isIP, type AddressInfo, type Socket } from 'node:net';
import type { SecureContextOptions } from 'node:tls';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON } from '@simplewebauthn/server';
import { HttpError, PUBLISHED_CSP, REPORT_MOST, StaticFiles, dispatch, forServerDevice, readJson as readJsonOf, send, serverInfoMessage, type Asked as Request, type HubQueries, type RouteIn } from '@kuraa-writer/host';
import { createProxyServer } from 'http-proxy-3';
import proxyaddr from 'proxy-addr';
import type { Passkey, ServerDevices, ServerDeviceEntry, Session } from './serverDevices.js';
import type { PushRelay } from './push.js';
import { ReportRefused, type ReportInbox } from './reports.js';
import { AccountRefused, MAIL_ALL_AN_HOUR, passkeyWaits, type Account, type Accounts } from './accounts.js';
import { HeldByNetwork, Paced, networksOf } from './networks.js';
import type { GivenWorkspaces } from './given.js';
import type { ForPeople } from './forPeople.js';
import { SESSION_MOST_MS } from './serverDevices.js';
import { NO_PRF, prfAsked, prfOf } from './vault.js';
import { ServerDeviceLocked, ServerDeviceNotOffered } from './serverDeviceVault.js';
import { answerRoute, isRoute, sampleOf, type ContributedRoute } from './serverWeb.js';
import type { ServerPace } from '@kuraa-writer/host-kit';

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
  serverDevices: ServerDevices;
  /** What the server's hub's workspaces say (HubQueries), its key and what it is called. */
  server: HubQueries;
  serverKey: string;
  /** Signs with the server's key (0709): its sign-in page's word for it, `/info`. */
  sign?: (message: Buffer) => string;
  /** The DHT key it listens on for its people's requests (serverAdd.ts): said by `/info`, to be made a device by its address (0702). */
  listenAt?: string;
  /**
   * The DHT key it waits under at the meeting point (0806, step 2): said by `/info`, unsigned, for a device with a recovery
   * key that is given its address (what it answers there is checked by that device, and sealed to it).
   */
  meetAt?: string;
  name: string;
  /** The wake relay (0400), where the server holds the app's push key: `/push/…`. */
  push?: PushRelay | null;
  /** Accounts (0611), where whoever runs the server offers them: `/auth/api/account/…`. */
  accounts?: Accounts | null;
  /** Its reports inbox (0936): `/reports`, while whoever runs it takes them (`kuraa server reports on`). */
  reports?: ReportInbox | null;
  /** The workspaces it gives its accounts' people (0698), with them. */
  given?: GivenWorkspaces | null;
  /** What it sets for its accounts' people (0699), told them with the workspaces given them. */
  forPeople?: ForPeople | null;
  /** Its components' routes (1001 §3: `server.web`), answered with no session after its own (`opens`). */
  parts?: { routes(): readonly ContributedRoute[] } | null;
  log?: (m: string) => void;
}

/** The session cookie: only ever sent over HTTPS (or to localhost), to this host alone, never to script. */
const COOKIE = '__Host-kuraa';
/** How long a code, a passkey's question or a sign-up waits. */
const PENDING_MS = 10 * 60_000;
/**
 * Requests to the sign-in API that guess or cost (`counted`), a minute: from one address (an IPv6 one by its /64), and
 * from one IPv6 /48 (networks.ts, 0969 S-3): four addresses' worth, as a site's few people sign in at once, where by /64
 * alone a /48 had 65,536 times one's.
 */
const TRIES = { per: 60_000, each: 60, site: 240 };
/** Pages published asked for (0831 R3), a minute, counted apart from the tries: as many. */
const PAGE_TRIES = TRIES;
/**
 * The most codes and sign-ups waiting at once, and passkeys' questions (each kept by the network that asked: networks.ts):
 * past it, for questions, the oldest of the network holding most let go of.
 */
const PENDING_MOST = 10_000;
/**
 * Passkeys' questions waiting at once from one network (an IPv4 address, an IPv6 /48) or one signed-in server device
 * (0969, S-3): past it, its own oldest let go of, never anyone else's. As many as a crowd behind one address opens sign-in
 * pages in the ten minutes a question waits.
 */
const QUESTIONS_FROM_ONE = 100;
const HOUR_MS = 60 * 60_000;
/**
 * Passcodes mailed (0702, low), an hour: asked from one address (as TRIES counts them), three addresses' worth from one
 * IPv6 /48 (0969, S-3), and from all (MAIL_ALL_AN_HOUR, the accounts'), so that no one sends this server's mail to
 * address after address.
 */
const MAIL_ASKED = { per: HOUR_MS, each: 10, site: 30 };
/**
 * Of MAIL_ALL_AN_HOUR, how many any network may ask for (0969, S-3): the rest only by networks that have asked for none
 * this hour, so that a flood from a few dozen networks, using up the hour's, leaves the last fifth for everyone else.
 */
const MAIL_SHARED_AN_HOUR = MAIL_ALL_AN_HOUR * 0.8;
/** Reports (0936) taken in an hour: from one address, and three addresses' worth from one IPv6 /48 (0969, S-3). */
const REPORTS_SENT = { per: HOUR_MS, each: 20, site: 60 };
/**
 * A component's route's tries (1001 §3), by the pace it names, counted for each component apart, never with the core's
 * own: a page's as pages published are, a device's as the wake relay is, an upload's as reports are.
 */
const PACES: Record<ServerPace, { per: number; each: number; site: number }> = { page: PAGE_TRIES, device: TRIES, upload: REPORTS_SENT };
/**
 * Reports being received at once (0969, S-2): from one network (an IPv4 address, an IPv6 /48), and from all; past either,
 * refused at once. A device sends its reports one at a time; each is written to the disk as it comes, so these bound open
 * files and connections, not memory.
 */
const REPORTS_COMING = { each: 2, all: 8 };

/** Set a value in a map kept to `most`: those set longest ago let go of first. */
function keepAtMost<K, V>(map: Map<K, V>, key: K, value: V, most = PENDING_MOST): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > most) map.delete(map.keys().next().value as K);
}
/**
 * What of the sign-in API counts against an address: what guesses (a link's token, a password: 0611) or costs (a
 * passkey's question, kept; a passkey checked). Not what a session asks: two people behind one address were both
 * refused once.
 */
const counted = (path: string) => /^\/(signin|confirm|device)(\/|$)/.test(path);
/**
 * How lately someone must have shown it is them (signed in, or their passkey used again) to change how their server device is
 * signed in to: a passkey added or removed, a browser approved, a key kept. A page left open, or a cookie taken, is not
 * enough for what would outlast it.
 */
const FRESH_MS = 5 * 60_000;


interface Asked {
  challenge: string;
  created: number;
  /** For a new passkey: the server device. */
  serverDevice?: string;
  /** Signing in as on a shared or public computer (0173). */
  shared?: boolean;
  /** Their passkey asked for again, by a session of this server device (`/confirm`): not a question a passkey is made by. */
  confirm?: true;
  /** An account's passkey asked for (0643): answered by one of an account's, not a server device's. */
  account?: true;
  /** A passkey made by a server-device link (0702): the link, taken once the passkey is made. */
  device?: string;
  /** Asked by `/signin`: answered only at `/signin/finish`. */
  signin?: true;
}

/** How long a link for a passkey on a server made your device is good for, unused (0702). */
const DEVICE_LINK_MS = 60 * 60_000;

/** The app's icon as the web client's build carries it (0141), shown before anyone is signed in. */
const APP_ICONS = new Set(['/favicon.ico', '/apple-touch-icon.png']);

/**
 * What the sign-in page's API answers with no session (0170, 0702): what the server is, a passkey made by the link a
 * device of yours gave, and a passkey used to sign in. Every other call of /auth/api asks a session first.
 */
export const AUTH_API_OPEN: ReadonlySet<string> = new Set(['GET /info', 'POST /device', 'POST /device/finish', 'POST /signin', 'POST /signin/finish']);

/** Where the sign-in page's API is (0170). */
const API = '/auth/api';

/** A session, and the server device it signs in to. */
type SignedIn = NonNullable<Awaited<ReturnType<ServerDevices['sessionOf']>>>;

/** What a call of the sign-in API is given (0831 R4): the request, its session's cookie, and the session, read once. */
interface ApiAsked extends Request {
  cookie: string | undefined;
  /** The session the cookie is, read once however often asked: refused (401) where there is none. */
  signedIn(): Promise<SignedIn>;
}

/** What an account's call is given: the request, and the accounts this server keeps (0611). */
interface AccountAsked extends Request {
  accounts: Accounts;
}

/** An account's call, under the sign-in API's: a POST of JSON, its body read before it is answered. */
function post(path: string, handle: (body: Record<string, unknown>, c: AccountAsked) => Promise<void> | void): RouteIn<AccountAsked> {
  return { method: 'POST', path: `${API}/account${path}`, handle: async (c) => handle(await readJson(c.req), c) };
}

/** A call of the sign-in API, under it: open where AUTH_API_OPEN names it, else behind a session (`session`). */
function call(method: 'GET' | 'POST' | 'DELETE', path: string | RegExp, handle: RouteIn<ApiAsked>['handle']): RouteIn<ApiAsked, 'session'> {
  const open = typeof path === 'string' && AUTH_API_OPEN.has(`${method} ${path}`);
  return { method, path: typeof path === 'string' ? API + path : path, ...(open ? {} : { gate: 'session' as const }), handle };
}

/** A page published (0268), by its id. */
const PUBLISHED = /^\/p\/([0-9a-f]{32})\/?$/;

/** A request the web side answers with no session (Web.opens, 0792 A5). */
export interface WebOpen {
  /** Why it needs none. */
  why: string;
  /** Asked before the checks of where a request comes from: it reads no cookie. */
  anyOrigin?: true;
  /** Whether a request is this one, by its path (as the URL reads it) and method. */
  is(path: string, method: string): boolean;
  answer(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> | void;
}

export class Web {
  private server: Server | null = null;
  /** One-time links for a passkey on a server device made its person's device (0702), by the token the link carries. */
  private readonly deviceLinks = new Map<string, { serverDevice: string; created: number }>();
  /** Passkeys' questions, each kept by the network that asked (or the server device whose session asked: 0969, S-3). */
  private readonly asked = new HeldByNetwork<Asked>({ most: PENDING_MOST, eachMost: QUESTIONS_FROM_ONE });
  private readonly tries = new Paced(TRIES);
  /** Pages published asked for, counted apart from the tries (0831 R3): reading them never keeps anyone from signing in. */
  private readonly pageTries = new Paced(PAGE_TRIES);
  /** Passcodes asked for, this last hour: from each network (MAIL_ASKED), and when from all. */
  private readonly mailAsked = new Paced(MAIL_ASKED);
  private mailAskedAll: number[] = [];
  /** Reports sent (0936), this last hour, from each network (REPORTS_SENT). */
  private readonly reportsSent = new Paced(REPORTS_SENT);
  /** Reports being received now (REPORTS_COMING), by network. */
  private readonly reportsComing = new Map<string, number>();
  /** Its components' routes' tries (1001 §3), by component and pace (`<id> <pace>`). */
  private readonly partTries = new Map<string, Paced>();
  /** Each component's route as the table has it: its open path, or null where the core answers its path itself. */
  private readonly partOpens = new WeakMap<ContributedRoute, WebOpen | null>();
  /** The rooms' WebSockets passed on to server devices: each one's server device, and the hash of the session that opened it. */
  private readonly sockets = new Map<Socket, { serverDevice: string; session: string }>();
  /** The inline scripts each sign-in page's own policy lets run (its import map: 0196, step 6), by file, read once. */
  private readonly pageScripts = new Map<string, string>();
  private timer: NodeJS.Timeout | null = null;
  address: AddressInfo | null = null;

  /** The proxies whose word for a client's address is taken (proxy-addr): those named, or this computer. */
  private readonly trusted: (addr: string, i: number) => boolean;
  /** The built client's files (its staticDir), as this server serves them. */
  private readonly pageFiles: StaticFiles;

  constructor(private readonly o: WebOptions) {
    this.pageFiles = new StaticFiles(o.staticDir);
    o.serverDevices.onSessionsEnded((serverDevice) => this.endSockets(serverDevice));
    // A server device's process gone unasked (0795): its rooms' WebSockets closed, so its pages open them again, which starts it again.
    o.serverDevices.onDied((serverDevice) => {
      for (const [socket, k] of this.sockets) if (k.serverDevice === serverDevice) socket.destroy();
    });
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

  /** Something gone wrong answering a request: logged, and said as that (500), never what it was. */
  private failed(req: IncomingMessage, res: ServerResponse, e: unknown): void {
    this.log(`${req.method} ${req.url}: ${(e as Error).message}`);
    if (!res.headersSent) send(res, 500, { error: 'Something went wrong on the server' });
    else res.destroy();
  }

  /**
   * A one-time link for a passkey on `serverDevice`, made its person's device by their holder (0702): opened in a browser of
   * theirs, it makes a passkey there and signs that browser in, as no other way to their server device does without one.
   */
  deviceLink(serverDevice: ServerDeviceEntry): { link: string; expires: number } {
    const token = randomBytes(24).toString('base64url');
    const created = Date.now();
    keepAtMost(this.deviceLinks, token, { serverDevice: serverDevice.id, created });
    return { link: `${this.o.origin}/auth/device#${token}`, expires: created + DEVICE_LINK_MS };
  }

  private deviceLinkOf(token: unknown): ServerDeviceEntry | null {
    const d = typeof token === 'string' ? this.deviceLinks.get(token) : undefined;
    if (!d || Date.now() - d.created > DEVICE_LINK_MS) return null;
    return this.o.serverDevices.get(d.serverDevice);
  }

  async start(): Promise<AddressInfo> {
    const handler = (req: IncomingMessage, res: ServerResponse) => void this.handle(req, res).catch((e: unknown) => this.failed(req, res, e));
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
    // on to a server device), and close() alone waits for them to end, which took minutes with a page open (an update's
    // restart, held up). The server devices, closed after this, keep what their rooms had.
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
      if (token === 'full') return send(res, 503, { error: 'This relay has as many phones as it takes' });
      if (token === 'later') return send(res, 503, { error: 'Apple’s push service could not be reached: try again later' });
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
   * An account's calls (0611, 0643; a table, 0831 R4), each a POST of JSON, its body read before it is answered: some
   * asked by a person's app (an ask, and what its grant lets it do), some by this server's own page (a passcode, an
   * invitation, a passkey made or used for an account).
   */
  private readonly accountCalls: RouteIn<AccountAsked>[] = [
    // The page's (or, for a new address, the app's): a passcode mailed, and typed.
    post('/passcode', async (body, { req, res, accounts }) => {
      if (this.mailTooOften(req)) return send(res, 429, { error: 'Too many passcodes asked for: wait a while' });
      send(res, 202, await accounts.passcode(body.email, body.address === true ? 'address' : 'any'));
    }),
    post('/confirm', async (body, { res, accounts }) => send(res, 200, await accounts.confirm(body.id, body.code))),
    // An invitation's link (0642), on the page: a proof of the address, as a passcode confirmed gives.
    post('/invitation', async (body, { res, accounts }) => send(res, 200, await accounts.acceptInvitation(body))),
    // An app's ask (0643), and what the page shows of it.
    post('/ask', (body, { req, res, accounts }) => send(res, 201, accounts.ask(body, this.clientOf(req)))),
    // With where and when it was asked (0709), and whether from this page's network: an ask someone else sent you,
    // to approve as if it were yours, comes from theirs.
    post('/ask/show', (body, { req, res, accounts }) => {
      const shown = accounts.askShown(body.ask);
      send(res, 200, { ...shown, sameNetwork: !!shown.from && Web.countedAs(shown.from) === Web.countedAs(this.clientOf(req)) });
    }),
    // The page: an account's passkey asked for (to approve an app's ask, or sign a browser in), and checked.
    post('/passkey/use', async (_body, { req, res }) => send(res, 200, await this.accountAuthentication(this.clientOf(req)))),
    post('/passkey/used', async (body, { req, res, accounts }) => {
      const { account, passkey } = await this.accountPasskey(accounts, body.challenge, body.response);
      // Passkeys added by mail stopped before they open anything (0805), by one of the account's that opens: all that
      // wait, or one.
      if (body.stop !== undefined) {
        if (body.stop !== 'all' && (typeof body.stop !== 'string' || !/^[A-Za-z0-9_-]{1,512}$/.test(body.stop))) return send(res, 400, { error: 'Which passkey to stop' });
        return send(res, 200, { stopped: await accounts.stopWaiting(account, passkey.id, body.stop) });
      }
      await this.withAccount(req, res, accounts, account, passkey, prfOf(body.prf), body);
    }),
    // The page: a passkey made for an account, by an address proved: a new account, a passkey lost, or a move here.
    post('/passkey/new', async (body, { req, res, accounts }) => send(res, 200, await this.accountRegistration(accounts, body.proof, this.clientOf(req)))),
    post('/passkey/made', async (body, { req, res, accounts }) => {
      const said = accounts.proofSays(body.proof);
      if (!said || said.purpose === 'address') throw new AccountRefused(401, 'Confirm your address again: ask for a new passcode');
      // Its PRF, which seals the identity for it (0709): without it, refused before anything is made with it, but where
      // the server keeps a copy by its recovery key, which opens the identity for that passkey then.
      const prf = prfOf(body.prf);
      if (!prf && !accounts.recovers) throw new AccountRefused(400, NO_PRF, { prf: false });
      const { passkey } = await this.registered(typeof body.challenge === 'string' ? body.challenge : '', body.response, req);
      // Moving an identity here (0643): approved by its new address, the passkey kept with the account once moved.
      if (said.purpose === 'make' && typeof body.app === 'string' && accounts.askShown(body.app).for === 'move-in') {
        return send(res, 200, await accounts.approveMoveIn(body.app, body.proof, passkey, prf));
      }
      const account = said.purpose === 'make' ? await accounts.create(body, passkey, prf) : await accounts.addPasskey(body.proof, passkey, prf);
      // One added by mail to an identity its passkeys seal (0709) unlocks nothing: said, and nothing done with it. Nor one
      // that waits before it opens anything (0805): said with when, the passkey kept (not refused, which would have the
      // page tell the browser to forget it).
      if ('locked' in account && account.locked) return send(res, 200, { name: account.name, email: account.email, locked: true });
      if ('waits' in account && account.waits) return send(res, 200, { name: account.name, email: account.email, waits: account.waits });
      // A new account's log, for the page to put in the recovery key it made, which it shows its person to save (0702).
      await this.withAccount(req, res, accounts, account, passkey, prf, body, said.purpose === 'make' ? { events: account.events } : {});
    }),
    // An app's, each with its grant.
    post('/signin', async (body, { res, accounts }) => send(res, 200, await accounts.signIn(body))),
    post('/you', async (body, { res, accounts }) => send(res, 200, await accounts.keepYou(body))),
    // A device of the account's person (0702): its passkeys listed, and a link to add one with.
    post('/passkeys/list', async (body, { res, accounts }) => send(res, 200, await accounts.passkeysFor(body))),
    post('/passkeys/link', async (body, { res, accounts }) => send(res, 200, await accounts.passkeyLink(body))),
    // A device of the account's person (0698): the workspaces given them, each a link bound to its key, or that they are in.
    // Asked with `wait` and `since` (the digest of its last answer), held until there is something new for it.
    post('/given', async (body, { res, accounts }) => {
      const account = await accounts.deviceAsking(body);
      const given = this.o.given;
      if (!given) return send(res, 200, { given: [], digest: '' });
      const of = account.person;
      const member = async (ws: string) => (await this.o.server.workspacesOf(of)).some((w) => w.workspace === ws);
      // With what the server sets for them (0699): one answer, held until either changes.
      const forPeople = this.o.forPeople;
      // The links its app says were refused (0702, low): replaced as it is first answered, not again as it is held.
      let failed = Array.isArray(body.failed) ? body.failed.filter((w): w is string => typeof w === 'string').slice(0, 100) : [];
      const answer = async () => {
        const said = failed;
        failed = [];
        return { given: await given.forPerson(of, account.email, body.key as string, member, said), ...(forPeople ? { sets: await forPeople.forYou() } : {}) };
      };
      const ask = (signal?: AbortSignal) => given.heldForPerson(answer, { since: body.since, wait: body.wait, signal }).then((r) => ({ ...r.v, digest: r.digest }));
      if (typeof body.wait === 'number' && body.wait > 0) await held(res, ask);
      else send(res, 200, await ask());
    }),
    post('/move-in/start', async (body, { res, accounts }) => send(res, 200, await accounts.moveInStart(body))),
    post('/move-in/finish', async (body, { res, accounts }) => send(res, 201, await accounts.moveInFinish(body))),
    post('/email', async (body, { res, accounts }) => send(res, 200, await accounts.changeEmail(body))),
    post('/devices/forget', async (body, { res, accounts }) => send(res, 200, await accounts.forgetDevice(body))),
    post('/act', async (body, { res, accounts }) => send(res, 200, await accounts.act(body))),
    post('/move-out/start', async (body, { res, accounts }) => send(res, 200, await accounts.moveOutStart(body))),
    post('/move-out/finish', async (body, { res, accounts }) => {
      await accounts.moveOutFinish(body);
      send(res, 200, { ok: true });
    }),
    post('/remove', async (body, { res, accounts }) => send(res, 200, await accounts.remove(body))),
    // Any other: POST alone (asked first, of every call), then no such call, its body read as every call's is.
    {
      method: '*',
      path: /^/,
      handle: async ({ req, res }) => {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
        await readJson(req);
        send(res, 404, { error: 'No such call' });
      },
    },
  ];

  /** An account's call: its route found (accountCalls), then answered, refused as accounts refuse. */
  private async account(req: IncomingMessage, res: ServerResponse, url: URL, accounts: Accounts): Promise<void> {
    await dispatch(this.accountCalls, { req, res, url, q: url.searchParams, accounts }, {
      log: (m) => this.log(m),
      error: (e, c) => (e instanceof AccountRefused || e instanceof Refused ? refuse(c.res, e) : this.failed(c.req, c.res, e)),
    });
  }

  /**
   * An account's passkey asked for on the page (0643): any of the browser's for this server (it finds it: no address to
   * type), never those of the identity an app's ask names (0702, low), as anyone can ask for any identity and its
   * passkeys, or that it has none, would say which this server keeps; one of another account's is refused as it
   * approves. User verification asked for: it lends the identity's key.
   */
  private async accountAuthentication(from: string): Promise<{ challenge: string; options: unknown }> {
    // Its PRF asked for (0709): what opens the identity's key, kept here sealed for it.
    const options = await generateAuthenticationOptions({ rpID: this.o.domain, userVerification: 'required', extensions: prfAsked() as never });
    const challenge = randomBytes(16).toString('base64url');
    this.asked.set(challenge, { challenge: options.challenge, created: Date.now(), account: true }, from);
    return { challenge, options };
  }

  /**
   * An account's passkey used under the first screen's Sign in (0948), where no server device's passkey signs in by it:
   * the browser signed in by the account, as `/account/passkey/used` with `browser` does, and true; false where it is no
   * account's. Only with its person's fingerprint, face or PIN, as it lends the identity's key: used without, answered
   * `account`, for the page to ask for it again with them (`/account/passkey/use`).
   */
  private async signedInAsAccount(req: IncomingMessage, res: ServerResponse, challenge: string, r: AuthenticationResponseJSON, prf: unknown, shared: boolean): Promise<boolean> {
    const accounts = this.o.accounts;
    const found = accounts ? await accounts.byCredential(r.id) : null;
    if (!accounts || !found) return false;
    const v = await verifyAuthenticationResponse({
      response: r, expectedChallenge: challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: false,
      credential: { id: found.passkey.id, publicKey: new Uint8Array(Buffer.from(found.passkey.publicKey, 'base64url')), counter: found.passkey.counter, ...(found.passkey.transports ? { transports: found.passkey.transports } : {}) },
    }).catch(() => ({ verified: false as const, authenticationInfo: null }));
    if (!v.verified || !v.authenticationInfo) {
      send(res, 403, { error: 'The passkey was not accepted' });
      return true;
    }
    if (!v.authenticationInfo.userVerified) {
      send(res, 409, { error: 'Confirm it’s you with your fingerprint, face or PIN', account: true });
      return true;
    }
    await accounts.usedPasskey(found.account, found.passkey.id, v.authenticationInfo.newCounter);
    await this.withAccount(req, res, accounts, found.account, found.passkey, prfOf(prf), { browser: true, shared });
    return true;
  }

  /** An account's passkey used on the page, checked against the question asked: the account, and the passkey as kept. */
  private async accountPasskey(accounts: Accounts, challenge: unknown, response: unknown): Promise<{ account: Account; passkey: Passkey }> {
    const asked = typeof challenge === 'string' ? this.asked.get(challenge) : undefined;
    if (typeof challenge === 'string') this.asked.delete(challenge);
    const r = response as AuthenticationResponseJSON | undefined;
    if (!asked?.account || Date.now() - asked.created > PENDING_MS || !r || typeof r.id !== 'string') throw new Refused(400, 'This took too long: start again');
    const found = await accounts.byCredential(r.id);
    if (!found) throw new Refused(403, 'This computer doesn’t know you here yet. Use your email address');
    const v = await verifyAuthenticationResponse({
      response: r, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: true,
      credential: { id: found.passkey.id, publicKey: new Uint8Array(Buffer.from(found.passkey.publicKey, 'base64url')), counter: found.passkey.counter, ...(found.passkey.transports ? { transports: found.passkey.transports } : {}) },
    }).catch(() => ({ verified: false as const, authenticationInfo: null }));
    if (!v.verified || !v.authenticationInfo) throw new Refused(403, 'The passkey was not accepted');
    await accounts.usedPasskey(found.account, found.passkey.id, v.authenticationInfo.newCounter);
    return found;
  }

  /** The options a browser makes an account's passkey by (0643), for the address a proof says (not used up yet). */
  private async accountRegistration(accounts: Accounts, proof: unknown, from: string): Promise<{ challenge: string; options: unknown }> {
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
      // Its PRF asked for as it is made (0709), where the authenticator gives it then; the page asks again where not.
      extensions: prfAsked() as never,
    });
    const challenge = randomBytes(16).toString('base64url');
    this.asked.set(challenge, { challenge: options.challenge, created: Date.now() }, from);
    return { challenge, options };
  }

  /**
   * What an account's passkey, used or made on the page, was for: an app's ask approved (its code, to give back), or
   * this browser signed in by it (`browser`, 0702: no code); else just whose it is.
   */
  private async withAccount(req: IncomingMessage, res: ServerResponse, accounts: Accounts, account: Account, passkey: Passkey, prf: Buffer | null, body: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<void> {
    // Passkeys added by mail that wait to open the identity (0805), told at this passkey's use: the page asks whether to
    // stop them.
    const waiting = accounts.waitingOf(account);
    if (waiting.length) more = { ...more, waiting };
    if (typeof body.app === 'string') return send(res, 200, { ...(await accounts.approve(body.app, account, passkey.id, prf)), ...more });
    if (body.browser === true) return this.browserByAccount(req, res, accounts, account, passkey, prf, body.shared === true, more);
    return send(res, 200, { name: account.name, email: account.email, ...more });
  }

  /** Codes, questions and counts gone stale. */
  private forget(): void {
    const now = Date.now();
    for (const [k, a] of this.asked) if (now - a.created > PENDING_MS) this.asked.delete(k);
    for (const paced of [this.tries, this.pageTries, this.mailAsked, this.reportsSent, ...this.partTries.values()]) paced.forget(now);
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
   * What an address is counted by alone: itself, or for IPv6 its /64, which one network is given whole, so that a device's
   * thousands of addresses count as one (0497). Its /48 is counted too (networks.ts).
   */
  private static countedAs(who: string): string {
    const n = networksOf(who);
    return n.each ?? n.site;
  }

  /**
   * Whether an address has asked too often this minute (what of the sign-in API guesses or costs, codes looked up), by
   * the count given: the tries, or pages published asked for (pageTries). Counted if not.
   */
  private tooOften(req: IncomingMessage, tries = this.tries): boolean {
    return tries.tooOften(this.clientOf(req));
  }

  /** Whether an address has sent too many reports this hour (REPORTS_SENT); counted if not. */
  private reportsTooOften(req: IncomingMessage): boolean {
    return this.reportsSent.tooOften(this.clientOf(req));
  }

  /**
   * Whether passcodes have been asked for too often this hour, from this network or from all (past MAIL_SHARED_AN_HOUR,
   * from one that has asked already this hour); counted if not.
   */
  private mailTooOften(req: IncomingMessage): boolean {
    const now = Date.now();
    const who = this.clientOf(req);
    this.mailAskedAll = this.mailAskedAll.filter((t) => now - t < HOUR_MS);
    if (this.mailAskedAll.length >= MAIL_ALL_AN_HOUR) return true;
    if (this.mailAskedAll.length >= MAIL_SHARED_AN_HOUR && this.mailAsked.counted(who, now)) return true;
    if (this.mailAsked.tooOften(who, now)) return true;
    this.mailAskedAll.push(now);
    return false;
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

  /**
   * What this server's web side answers with no session (0792 A5), in the order asked, each saying why: its own, then its
   * components' routes (1001 §3), then nothing else under `/c/`; everything else is a signed-in person's server device's,
   * by their session (pass). `anyOrigin`: asked before the checks of where a request comes from, as it reads no cookie
   * (so a page elsewhere gains nothing by asking it); the rest after them.
   */
  get opens(): readonly WebOpen[] {
    return [...this.own, ...this.contributed(), COMPONENTS_LEFT];
  }

  /**
   * Its components' routes as open paths (1001 §3): each paced by the pace it names, for its component apart; one whose
   * path the core answers itself, said once in the log and left out.
   */
  private contributed(): WebOpen[] {
    const out: WebOpen[] = [];
    for (const c of this.o.parts?.routes() ?? []) {
      let open = this.partOpens.get(c);
      if (open === undefined) {
        const at = sampleOf(c.place);
        open = this.own.some((o) => o.is(at, c.route.def.method)) ? null : this.routeOpen(c);
        if (!open) this.log(`${c.feature}: a route not answered: ${c.route.def.method} /${c.place} is a path the server answers itself`);
        this.partOpens.set(c, open);
      }
      if (open) out.push(open);
    }
    return out;
  }

  /** A component's route as an open path: its tries counted, then answered (serverWeb.ts). */
  private routeOpen(c: ContributedRoute): WebOpen {
    const key = `${c.feature} ${c.route.pace}`;
    return {
      why: `${c.feature}: ${c.route.why}`,
      ...(c.route.anyOrigin ? { anyOrigin: true as const } : {}),
      is: (path, method) => isRoute(c, path, method),
      answer: (req, res, url) => {
        let paced = this.partTries.get(key);
        if (!paced) this.partTries.set(key, (paced = new Paced(PACES[c.route.pace])));
        if (this.tooOften(req, paced)) {
          res.setHeader('retry-after', c.route.pace === 'upload' ? '3600' : '60');
          return send(res, 429, { error: c.route.pace === 'upload' ? 'Too many from here: try again later' : 'Too many tries: wait a minute' });
        }
        return answerRoute(c, req, res, url, (m) => this.log(m));
      },
    };
  }

  /** The core's own open paths (0792 A5). */
  private readonly own: readonly WebOpen[] = [
    {
      why: 'Accounts (0611): asked by a person’s app, and by this server’s own pages, by a passkey or a code mailed to an address; no cookie read, and a page elsewhere refused by its Origin, which a browser always sends with what it posts',
      anyOrigin: true,
      is: (path) => path === '/auth/api/account' || path.startsWith('/auth/api/account/'),
      answer: (req, res, url) => {
        if (req.headers.origin !== undefined && !this.sameOrigin(req)) return send(res, 403, { error: 'Not from this server’s page' });
        if (!this.o.accounts) return send(res, 404, { error: 'This server keeps no accounts' });
        if (this.tooOften(req)) return send(res, 429, { error: 'Too many tries: wait a minute' });
        return this.account(req, res, url, this.o.accounts);
      },
    },
    {
      why: 'The wake relay (0400): asked by phones and the devices they sync with, by the wake token they were told, never a page; no cookie read',
      anyOrigin: true,
      is: (path) => !!this.o.push && path.startsWith('/push/'),
      answer: (req, res, url) => {
        if (this.tooOften(req)) return send(res, 429, { error: 'Too many tries: wait a minute' });
        return this.pushed(req, res, this.o.push!, url.pathname.slice('/push/'.length), req.method ?? 'GET');
      },
    },
    {
      why: 'Pages published (0268), for anyone with the link: made from the server’s own copy, never passed to a server device; in a sealed workspace, which it holds nothing of, made by a reader’s server device while one runs (0757); paced as the other open paths are, by a count of its own (0831 R3)',
      anyOrigin: true,
      is: (path, method) => PUBLISHED.test(path) && (method === 'GET' || method === 'HEAD'),
      answer: (req, res, url) => {
        if (this.tooOften(req, this.pageTries)) {
          res.setHeader('retry-after', '60');
          return notice(res, 429, 'Too many pages asked for', 'Too many requests from here. Wait a minute, and try again.', req.method ?? 'GET');
        }
        return this.published(res, PUBLISHED.exec(url.pathname)![1]!, req.method ?? 'GET');
      },
    },
    {
      why: 'Reports of what went wrong (0936), sent by people’s devices sealed to the inbox’s key, while whoever runs the server takes them: its key, and a report kept; no cookie read, paced by a count of its own',
      anyOrigin: true,
      is: (path, method) => (path === '/reports/key' && method === 'GET') || (path === '/reports' && method === 'POST'),
      answer: async (req, res, url) => {
        const key = await this.o.reports?.key();
        if (!key) return send(res, 404, { error: 'This server takes no reports' });
        if (url.pathname === '/reports/key') return send(res, 200, { key });
        // Refused before anything is counted or read where too many come at once (0969, S-2), or it says it is too large.
        const site = networksOf(this.clientOf(req)).site;
        const coming = [...this.reportsComing.values()].reduce((n, c) => n + c, 0);
        if (coming >= REPORTS_COMING.all || (this.reportsComing.get(site) ?? 0) >= REPORTS_COMING.each) {
          res.setHeader('retry-after', '60');
          return send(res, 503, { error: 'Too many reports coming at once: try again later' });
        }
        if (Number(req.headers['content-length'] ?? 0) > REPORT_MOST) return send(res, 413, { error: 'Too large' });
        if (this.reportsTooOften(req)) return send(res, 429, { error: 'Too many reports from here: try again later' });
        this.reportsComing.set(site, (this.reportsComing.get(site) ?? 0) + 1);
        try {
          // Written to the inbox's folder as it comes, never held whole here.
          const id = await this.o.reports!.keepFrom(req, REPORT_MOST);
          this.o.log?.(`reports: one kept (${id})`);
          return send(res, 201, { id });
        } catch (e) {
          if (e instanceof ReportRefused) return send(res, e.status, { error: e.message });
          // The body ended before it was whole (its sender gone): nothing to answer.
          if (req.destroyed || !req.complete) return void res.destroy();
          throw e;
        } finally {
          const left = (this.reportsComing.get(site) ?? 1) - 1;
          if (left > 0) this.reportsComing.set(site, left);
          else this.reportsComing.delete(site);
        }
      },
    },
    {
      why: 'What search engines are told: to leave published pages out',
      anyOrigin: true,
      is: (path, method) => path === '/robots.txt' && method === 'GET',
      answer: (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('User-agent: *\nDisallow: /p/\n');
      },
    },
    {
      why: 'Signing in (0170, 0702): what the server is (info), a passkey made by a device’s link, and a passkey used; the rest of /auth/api asks a session (api)',
      is: (path) => path.startsWith('/auth/api/'),
      answer: (req, res, url) => {
        const api = url.pathname.slice('/auth/api'.length);
        if (counted(api) && this.tooOften(req)) return send(res, 429, { error: 'Too many tries: wait a minute' });
        return this.api(req, res, url);
      },
    },
    {
      // The build's paths are relative (base './'), so from /auth/ its files are asked for under /auth/assets/, the
      // modules the page shares (0196, step 6) under /auth/shared/, and the app's icon (0141) as /auth/favicon.ico.
      why: 'The sign-in page’s files: the app’s code, nothing of anyone’s',
      is: (path) => path.startsWith('/auth/assets/') || path.startsWith('/auth/shared/') || (path.startsWith('/auth/') && APP_ICONS.has(path.slice('/auth'.length))),
      answer: (req, res) => {
        req.url = (req.url ?? '').slice('/auth'.length);
        this.pageFiles.serve(req, res);
      },
    },
    {
      why: 'The sign-in page, under a policy of its own, at whatever /auth/ path a link names (an invitation, a device’s link)',
      is: (path) => path === '/auth' || path.startsWith('/auth/'),
      answer: (req, res) => this.page(req, res, '/auth.html'),
    },
    {
      why: 'The app’s own files and its icons: its code, nothing of anyone’s',
      is: (path) => path.startsWith('/assets/') || APP_ICONS.has(path),
      answer: (req, res) => void this.pageFiles.serve(req, res),
    },
  ];

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    this.headers(res);
    const url = new URL(req.url ?? '/', this.o.origin);
    const path = url.pathname;
    const method = req.method ?? 'GET';
    const changes = !['GET', 'HEAD', 'OPTIONS'].includes(method);

    const open = this.opens.find((o) => o.is(path, method));
    if (!open?.anyOrigin) {
      // Anything that changes something, from this server's own pages alone.
      if (changes && !this.sameOrigin(req)) return send(res, 403, { error: 'Not from this server’s page' });
      // And by the browser's own word for where a request comes from (0709, Fetch Metadata): from another site, or a
      // sibling of this one (a page published on its own origin), nothing but its person's own navigation to it.
      const site = req.headers['sec-fetch-site'];
      if ((site === 'cross-site' || site === 'same-site') && (changes || req.headers['sec-fetch-mode'] !== 'navigate')) return send(res, 403, { error: 'Not from this server’s page' });
    }
    if (open) return open.answer(req, res, url);

    const signedIn = await this.o.serverDevices.sessionOf(cookieOf(req));
    if (!signedIn) {
      if (method === 'GET' && (req.headers.accept ?? '').includes('text/html')) {
        res.writeHead(303, { location: `/auth/${url.search}` });
        return void res.end();
      }
      return send(res, 401, { error: 'Sign in first' });
    }
    return this.pass(req, res, signedIn.serverDevice, url, signedIn.session.shared === true);
  }

  /**
   * A page published (0268): the document as its snapshot has it, under a policy that lets it run nothing and gives it
   * an origin of its own (so nothing in it reaches this server as whoever opens it), kept from search engines. One
   * that never was, or is unpublished, is not found, alike.
   */
  private async published(res: ServerResponse, id: string, method: string): Promise<void> {
    const failed = (e: Error) => {
      this.o.log?.(`publication ${id}: ${e.message}`);
      return null;
    };
    let page = await this.o.server.publishedPage(id).catch(failed);
    // A sealed workspace's (0757): the server says it waits for a reader; one whose server device runs now makes it.
    if (page && 'waiting' in page) {
      const theirs = await this.o.serverDevices.publishedPage(id).catch(failed);
      if (theirs && !('waiting' in theirs)) page = theirs;
    }
    res.setHeader('x-robots-tag', 'noindex, nofollow');
    res.setHeader('cache-control', 'no-cache');
    if (!page) return notice(res, 404, 'This page is not published', 'There is no page at this link. It may have been unpublished.', method);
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
    this.pageFiles.serve(req, res);
  }

  /** The hashes of inline scripts a built page's own policy names (` 'sha256-…'` each), or none where it cannot be read. */
  private scriptsOf(file: string): string {
    let kept = this.pageScripts.get(file);
    if (kept === undefined) {
      try {
        const html = readFileSync(join(this.o.staticDir, file), 'utf8');
        const policy = /script-src([^;"]*)/.exec(html)?.[1] ?? '';
        kept = (policy.match(/'sha256-[A-Za-z0-9+/=]+'/g) ?? []).map((h) => ` ${h}`).join('');
        // eslint-disable-next-line kuraa/read-not-absent -- stricter page policy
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

  /** The options a browser makes a passkey by, for a server device (or a person not yet one: a sign-up). */
  private async registration(userName: string, serverDevice?: ServerDeviceEntry, shared = false): Promise<{ id: string; options: unknown }> {
    const exclude = serverDevice ? (await this.o.serverDevices.passkeys(serverDevice.id)).map((p) => ({ id: p.id, transports: p.transports })) : [];
    const options = await generateRegistrationOptions({
      ...this.rp(),
      userName,
      userDisplayName: userName,
      userID: serverDevice ? new Uint8Array(Buffer.from(serverDevice.id.padEnd(32, '0'), 'hex')) : undefined,
      attestationType: 'none',
      excludeCredentials: exclude,
      // Found by the browser itself when signing in: no name to type.
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
      // On a shared computer (0173), a passkey kept on a phone or a security key, not on the computer.
      ...(shared ? { preferredAuthenticatorType: 'remoteDevice' as const } : {}),
      // Its PRF, which seals the server device's keys (0709).
      extensions: prfAsked() as never,
    });
    const id = randomBytes(16).toString('base64url');
    // Asked by a session of the server device's (a passkey added) or by its device's link: kept as the server device's own.
    this.asked.set(id, { challenge: options.challenge, created: Date.now(), ...(serverDevice ? { serverDevice: serverDevice.id } : {}), ...(shared ? { shared } : {}) }, `server device ${serverDevice?.id ?? ''}`);
    return { id, options };
  }

  /** A passkey made by a browser, checked against the question asked: what to keep of it, or why not. */
  private async registered(id: string, response: unknown, req: IncomingMessage): Promise<{ asked: Asked; passkey: import('./serverDevices.js').Passkey }> {
    const asked = this.asked.get(id);
    this.asked.delete(id);
    // Each question answered once (0473 L10): a passkey step refused, or tried again, starts again.
    if (!asked || asked.confirm || Date.now() - asked.created > PENDING_MS) throw new Refused(400, 'This passkey step has expired. Start again');
    const v = await verifyRegistrationResponse({ response: response as RegistrationResponseJSON, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: false }).catch((e: Error) => {
      throw new Refused(400, `The passkey was not accepted: ${e.message}`);
    });
    if (!v.verified) throw new Refused(400, 'The passkey was not accepted');
    const c = v.registrationInfo.credential;
    // One credential, one person (0453, L3): a passkey whose id another's store has (a server device's, an account's: 0713)
    // would take its sign-ins (findPasskey finds the first), so it is refused here, before anything it was made for is done.
    if ((await this.o.serverDevices.findPasskey(c.id)) || (await this.o.accounts?.byCredential(c.id))) throw new Refused(400, 'This passkey already signs in here. Make a new one');
    return {
      asked,
      passkey: { id: c.id, publicKey: Buffer.from(c.publicKey).toString('base64url'), counter: c.counter, ...(c.transports ? { transports: c.transports } : {}), created: Date.now(), lastUsed: Date.now(), label: labelOf(req) },
    };
  }

  /**
   * Signed in: a session, as a cookie (on a shared computer, one the browser lets go of as it closes: 0173); with the
   * passkey it was signed in by.
   */
  private async signIn(res: ServerResponse, serverDevice: ServerDeviceEntry, req: IncomingMessage, shared = false, o: { credential?: string; made?: boolean; unverified?: boolean; vault?: Buffer | null } = {}): Promise<void> {
    const token = await this.o.serverDevices.newSession(serverDevice.id, labelOf(req), { shared, ...o });
    const age = shared ? '' : `; Max-Age=${Math.floor(SESSION_MOST_MS / 1000)}`;
    res.setHeader('set-cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict${age}`);
  }

  /**
   * The sign-in API's calls (0170, 0702; a table, 0831 R4): those AUTH_API_OPEN names answered with no session, every
   * other behind one (`session`), read before its call is chosen, as a call this table does not know is too.
   */
  private readonly apiCalls: RouteIn<ApiAsked, 'session'>[] = [
    call('GET', '/info', async ({ req, res }) => {
      // Signed by its key (0709): its origin, its key and where it listens, which no page of another's can say as its own.
      const proof = this.o.sign?.(serverInfoMessage(this.o.origin, this.o.serverKey, this.o.listenAt ?? ''));
      send(res, 200, { name: this.o.name, domain: this.o.domain, key: this.o.serverKey, ...(this.o.listenAt ? { at: this.o.listenAt } : {}), ...(this.o.meetAt ? { meet: this.o.meetAt } : {}), ...(proof ? { proof } : {}), signedIn: !!(await this.o.serverDevices.session(cookieOf(req))), accounts: this.o.accounts?.offered ?? null });
    }),
    // A passkey made by the link the holder gave, making this server one of their devices (0702): asked, then made.
    call('POST', '/device', async ({ req, res }) => {
      const { token } = await readJson(req);
      const serverDevice = this.deviceLinkOf(token);
      if (!serverDevice) return send(res, 404, { error: 'This link was used or has expired. Make a new one in the Kuraa app' });
      const r = await this.registration(serverDevice.name, serverDevice);
      Object.assign(this.asked.get(r.id)!, { device: token as string });
      send(res, 200, { ask: r.id, options: r.options, name: serverDevice.name });
    }),
    call('POST', '/device/finish', async ({ req, res }) => {
      const { ask, response, prf: given } = await readJson(req);
      if (typeof ask !== 'string') return send(res, 400, { error: 'Start again' });
      // Its PRF, which seals this device's keys here (0709): without it, refused before anything is made with it.
      const prf = prfOf(given);
      if (!prf) return send(res, 400, { error: NO_PRF, prf: false });
      const { asked, passkey } = await this.registered(ask, response, req);
      const serverDevice = this.deviceLinkOf(asked.device);
      if (!serverDevice || serverDevice.id !== asked.serverDevice) return send(res, 404, { error: 'This link was used or has expired. Make a new one in the Kuraa app' });
      // The new server device's vault key, wrapped by the passkey's PRF.
      const vault = await this.o.serverDevices.unlock(serverDevice.id, { prf, fresh: true });
      this.deviceLinks.delete(asked.device!);
      await this.o.serverDevices.addPasskey(serverDevice.id, passkey, { vault, prf });
      await this.signIn(res, serverDevice, req, false, { credential: passkey.id, made: true, vault });
      this.log(`${serverDevice.name} signed in, with a passkey made by the link their device gave`);
      send(res, 200, { name: serverDevice.name, credential: passkey.id });
    }),

    // Their passkey.
    call('POST', '/signin', async ({ req, res }) => {
      const options = { ...(await generateAuthenticationOptions({ rpID: this.o.domain, userVerification: 'preferred' })), extensions: prfAsked() };
      const id = randomBytes(16).toString('base64url');
      this.asked.set(id, { challenge: options.challenge, created: Date.now(), signin: true }, this.clientOf(req));
      send(res, 200, { ask: id, options });
    }),
    call('POST', '/signin/finish', async ({ req, res }) => {
      const { ask, response, shared, prf: given } = await readJson(req);
      const asked = typeof ask === 'string' ? this.asked.get(ask) : undefined;
      if (typeof ask === 'string') this.asked.delete(ask);
      const r = response as AuthenticationResponseJSON | undefined;
      // Only this question, asked for it, within its time (as every other is): not one asked for another step.
      if (!asked?.signin || Date.now() - asked.created > PENDING_MS || !r || typeof r.id !== 'string') return send(res, 400, { error: 'This took too long: start again' });
      const found = await this.o.serverDevices.findPasskey(r.id);
      // An account's passkey (0643) with no server device here yet: the account signs this browser in, which makes it
      // (0948: one Sign in for both).
      if (!found && (await this.signedInAsAccount(req, res, asked.challenge, r, given, shared === true))) return;
      if (!found) return send(res, 403, { error: 'This computer doesn’t know you here yet' });
      // Not offered them (0950): its owner lets only its owner and admins, or no one, use it as a device; an account's person may.
      if (!(await this.o.serverDevices.mayUse(found.serverDevice.person))) return send(res, 403, { error: new ServerDeviceNotOffered().message });
      const v = await verifyAuthenticationResponse({
        response: r, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: false,
        credential: { id: found.passkey.id, publicKey: new Uint8Array(Buffer.from(found.passkey.publicKey, 'base64url')), counter: found.passkey.counter, ...(found.passkey.transports ? { transports: found.passkey.transports } : {}) },
      }).catch(() => ({ verified: false as const, authenticationInfo: null }));
      if (!v.verified || !v.authenticationInfo) return send(res, 403, { error: 'The passkey was not accepted' });
      // Added to their account by mail and still waiting (0805): it signs in to nothing yet, here no more than to the
      // account (0969, S-4), where a server device's keys not sealed by passkeys (from before 0709) would have let it in.
      const waits = waitsOf(found.passkey);
      if (waits) return send(res, 403, { error: passkeyWaits(waits), waits });
      // The server device's keys opened by the passkey's PRF (0709); a server device from before sealed by it now. One that cannot open them
      // signs in to nothing.
      const prf = prfOf(given);
      let vault: Buffer | null;
      try {
        vault = await this.o.serverDevices.unlock(found.serverDevice.id, { passkey: found.passkey.id, prf });
      } catch (e) {
        if (!(e instanceof ServerDeviceLocked)) throw e;
        // An account's passkey that does not open the server device itself (one with no PRF, 0709, or one that has not signed a
        // browser in since the server device was made, 0713): by the account, whose key opens it (0948).
        if (await this.signedInAsAccount(req, res, asked.challenge, r, given, shared === true)) return;
        return send(res, 403, { error: e.message, locked: true });
      }
      await this.o.serverDevices.usedPasskey(found.serverDevice.id, found.passkey.id, v.authenticationInfo.newCounter);
      if (vault && prf && !found.passkey.vault) await this.o.serverDevices.keepWays(found.serverDevice.id, vault, { passkey: found.passkey.id, prf });
      // Confirmed lately only where the passkey verified its user (0453, L4), as `/confirm` asks: else what changes how
      // the server device is signed in to asks for the passkey again first.
      await this.signIn(res, found.serverDevice, req, shared === true, { credential: found.passkey.id, unverified: !v.authenticationInfo.userVerified, vault });
      // `unsealed`: a server device from before 0709, its keys as they are until a passkey with a PRF signs in or is added.
      // `waiting`: passkeys added to their account by mail that wait to open anything (0805), for the page to ask whether
      // to stop them (this session may).
      const waiting = (await this.o.accounts?.waitingFor(found.serverDevice.person)) ?? [];
      send(res, 200, { name: found.serverDevice.name, ...(vault ? {} : { unsealed: true }), ...(waiting.length ? { waiting } : {}) });
    }),

    // Signed in: who, their passkeys, another passkey, signing out.
    call('GET', '/me', async ({ res, signedIn }) => {
      const { serverDevice, session } = await signedIn();
      // Which open the server device's keys (0709): one that does not signs in to nothing once the server device stops.
      const sealedBy = await this.o.serverDevices.sealedBy(serverDevice.id);
      // One added to their account by mail that waits (0805): said with when it opens, for any session of theirs to stop.
      const passkeys = (await this.o.serverDevices.passkeys(serverDevice.id)).map((p) => ({ id: p.id, label: p.label, created: p.created, lastUsed: p.lastUsed, opens: !sealedBy.sealed || sealedBy.passkeys.has(p.id), ...(waitsOf(p) ? { waits: waitsOf(p) } : {}) }));
      // Its id: whose storage in this browser to forget on signing out (0173). `confirmed`: whether what changes how
      // they sign in is open to them now, or asks for their passkey first (`mayChange`).
      send(res, 200, { name: serverDevice.name, kind: serverDevice.kind, passkeys, sealed: sealedBy.sealed, sessions: (await this.o.serverDevices.sessions(serverDevice.id)).length, server: this.o.name, serverDevice: serverDevice.id, shared: session.shared === true, confirmed: !session.shared && fresh(session) });
    }),
    // Their passkey again, for what changes how they sign in (`mayChange`): one of this server device's own, with user
    // verification (their fingerprint, face or PIN), as having the page, or its cookie, is not being them.
    call('POST', '/confirm', async ({ res, signedIn }) => {
      const { serverDevice } = await signedIn();
      // Never one that waits (0805, 0969 S-4): it confirms nothing before its time.
      const allowCredentials = (await this.o.serverDevices.passkeys(serverDevice.id)).filter((p) => !waitsOf(p)).map((p) => ({ id: p.id, ...(p.transports ? { transports: p.transports } : {}) }));
      const options = { ...(await generateAuthenticationOptions({ rpID: this.o.domain, userVerification: 'required', allowCredentials })), extensions: prfAsked() };
      const id = randomBytes(16).toString('base64url');
      this.asked.set(id, { challenge: options.challenge, created: Date.now(), serverDevice: serverDevice.id, confirm: true }, `server device ${serverDevice.id}`);
      send(res, 200, { ask: id, options });
    }),
    call('POST', '/confirm/finish', async ({ req, res, cookie, signedIn }) => {
      const { serverDevice } = await signedIn();
      const { ask, response, prf } = await readJson(req);
      const asked = typeof ask === 'string' ? this.asked.get(ask) : undefined;
      if (typeof ask === 'string') this.asked.delete(ask);
      const r = response as AuthenticationResponseJSON | undefined;
      if (!asked?.confirm || asked.serverDevice !== serverDevice.id || Date.now() - asked.created > PENDING_MS || !r || typeof r.id !== 'string') return send(res, 400, { error: 'This took too long: start again' });
      const passkey = (await this.o.serverDevices.passkeys(serverDevice.id)).find((p) => p.id === r.id);
      if (!passkey) return send(res, 403, { error: 'This passkey does not sign in to your place here' });
      const waits = waitsOf(passkey);
      if (waits) return send(res, 403, { error: passkeyWaits(waits), waits });
      const v = await verifyAuthenticationResponse({
        response: r, expectedChallenge: asked.challenge, expectedOrigin: this.o.origin, expectedRPID: this.o.domain, requireUserVerification: true,
        credential: { id: passkey.id, publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')), counter: passkey.counter, ...(passkey.transports ? { transports: passkey.transports } : {}) },
      }).catch(() => ({ verified: false as const, authenticationInfo: null }));
      if (!v.verified || !v.authenticationInfo) return send(res, 403, { error: 'The passkey was not accepted' });
      await this.o.serverDevices.usedPasskey(serverDevice.id, passkey.id, v.authenticationInfo.newCounter);
      await this.o.serverDevices.verified(cookie!);
      await this.passkeyOpens(serverDevice, passkey, prfOf(prf), cookie);
      send(res, 200, { ok: true });
    }),
    call('POST', '/passkeys', async ({ res, signedIn }) => {
      const { serverDevice, session } = await signedIn();
      this.mayChange(session);
      const r = await this.registration(serverDevice.name, serverDevice);
      send(res, 200, { ask: r.id, options: r.options });
    }),
    call('POST', '/passkeys/finish', async ({ req, res, cookie, signedIn }) => {
      const { serverDevice, session } = await signedIn();
      const { ask, response, prf: given } = await readJson(req);
      if (typeof ask !== 'string') return send(res, 400, { error: 'Start again' });
      // Asked for by a session that may (`/passkeys`); never finished on a shared computer.
      if (session.shared) this.mayChange(session);
      // Its PRF, which seals the server device's keys (0709): one without signs in to nothing, so is not added.
      const prf = prfOf(given);
      if (!prf) return send(res, 400, { error: NO_PRF, prf: false });
      const { asked, passkey } = await this.registered(ask, response, req);
      if (asked.serverDevice !== serverDevice.id) return send(res, 400, { error: 'Start again' });
      // The server device's vault key as this session opens it.
      let vault: Buffer | null;
      try {
        vault = (await this.o.serverDevices.sessionVault(cookie)) ?? (await this.o.serverDevices.unlock(serverDevice.id, { prf }));
      } catch (e) {
        if (e instanceof ServerDeviceLocked) return send(res, 403, { error: e.message, locked: true });
        throw e;
      }
      await this.o.serverDevices.addPasskey(serverDevice.id, passkey, { vault, prf });
      send(res, 200, { ok: true, credential: passkey.id });
    }),
    call('DELETE', /^\/auth\/api\/passkeys\/([A-Za-z0-9_-]{1,512})$/, async ({ res, params, cookie, signedIn }) => {
      const { serverDevice, session } = await signedIn();
      // One added to their account by mail that waits to open anything (0805): stopped by any session of theirs, as
      // stopping it takes away and adds nothing. Anything else, by one that may change how they sign in.
      const waits = waitsOf((await this.o.serverDevices.passkeys(serverDevice.id)).find((p) => p.id === params[0]));
      if (!waits) this.mayChange(session);
      try {
        // From wherever their passkeys are kept: their account's, where they have one (0713), which it approved for too.
        await this.o.serverDevices.removePasskey(serverDevice.id, params[0]!, { keep: cookie });
      } catch (e) {
        return send(res, 409, { error: (e as Error).message });
      }
      send(res, 200, { ok: true });
    }),
    call('POST', '/signout', async ({ res, cookie, signedIn }) => {
      const { serverDevice } = await signedIn();
      await this.o.serverDevices.endSessions(serverDevice.id, { only: cookie });
      res.setHeader('set-cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
      send(res, 200, { ok: true });
    }),
    call('POST', '/signout-others', async ({ res, cookie, signedIn }) => {
      const { serverDevice } = await signedIn();
      await this.o.serverDevices.endSessions(serverDevice.id, { keep: cookie });
      send(res, 200, { ok: true });
    }),
    // Any other call: none, said only to a session.
    { method: '*', path: /^/, gate: 'session', handle: ({ res }) => send(res, 404, { error: 'Not found' }) },
  ];

  /** A call of the sign-in API: its route found (apiCalls), its session asked where it asks one, then answered. */
  private async api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const cookie = cookieOf(req);
    let read: Promise<SignedIn | null> | undefined;
    const signedIn = async (): Promise<SignedIn> => {
      const s = await (read ??= this.o.serverDevices.sessionOf(cookie));
      if (!s) throw new Refused(401, 'Sign in first');
      return s;
    };
    await dispatch(this.apiCalls, { req, res, url, q: url.searchParams, cookie, signedIn }, {
      log: (m) => this.log(m),
      check: async (_gate, c) => void (await c.signedIn()),
      error: (e, c) => (e instanceof Refused ? refuse(c.res, e) : this.failed(c.req, c.res, e)),
    });
  }

  /**
   * Whether a session may change how its server device is signed in to, or the keys it keeps: a passkey added or removed, a
   * browser approved, a key kept (refused, if not). Never on a shared computer (0173), whose page the next person at
   * it may find still signed in; elsewhere, only with the person's passkey used lately (`FRESH_MS`, `/confirm`), so
   * that neither a page left open nor a cookie taken leaves a way in that outlasts it.
   */
  private mayChange(session: Session): void {
    if (session.shared) throw new Refused(403, 'Not on a shared computer. Do this from a device of your own');
    if (!fresh(session)) throw new Refused(403, 'Confirm it’s you first', { confirm: true });
  }

  /**
   * A passkey of the server device's used again with its PRF (0709), one that did not open the server device's keys: made one that does, by
   * the vault key the session opens.
   */
  private async passkeyOpens(serverDevice: ServerDeviceEntry, passkey: Passkey, prf: Buffer | null, cookie: string | undefined): Promise<void> {
    if (!prf || passkey.vault) return;
    const vault = (await this.o.serverDevices.sessionVault(cookie)) ?? (await this.o.serverDevices.unlock(serverDevice.id, { prf }).catch(() => null));
    if (vault) await this.o.serverDevices.keepWays(serverDevice.id, vault, { passkey: passkey.id, prf });
  }

  /**
   * This browser signed in by an account here (0611), its passkey used or made on the page (0643), with no code (0702):
   * the identity this server keeps vouches for the key of its person's server device, as for any device of theirs, and the
   * browser is signed in with that passkey, which signs in to the server device from then on too: the account's passkeys are
   * its server device's (0713, one store), each given its wrap of the server device's vault key as it first signs a browser in.
   */
  private async browserByAccount(req: IncomingMessage, res: ServerResponse, accounts: Accounts, account: Account, passkey: Passkey, prf: Buffer | null, shared: boolean, more: Record<string, unknown> = {}): Promise<void> {
    try {
      const person = account.person;
      if (!(await this.o.server.workspacesOf(person)).length) throw new AccountRefused(403, `No workspace on ${this.o.name} has you in yet. Sign in here once one does, or in the Kuraa app now`);
      // A passkey of another server device's refused before anything is vouched or approved (0702, low): nothing left half done.
      const elsewhere = await this.o.serverDevices.findPasskey(passkey.id);
      if (elsewhere && elsewhere.serverDevice.id !== this.o.serverDevices.byPerson(person)?.id) return send(res, 409, { error: 'This passkey signs in to another place here' });
      const key = await this.o.serverDevices.deviceKey(person);
      const box = await this.o.serverDevices.deviceBox(person);
      const unlocked = await accounts.unlock(account, passkey.id, prf);
      const had = this.o.serverDevices.byPerson(person);
      // Its X-Wing key too, where it is not made yet (0779): named by the identity kept here in the same act.
      const xwing = this.o.serverDevices.deviceXwing(person);
      const got = await accounts.vouchServerDevice(account, unlocked, async () => ({ key, box, ...xwing }), had ? await this.o.serverDevices.vouched(had.id) : null);
      const serverDevice = await this.o.serverDevices.approve(got.vouched, forServerDevice(got.you), got.xwing);
      // The server device's keys (0709), opened as the account's are: by the passkey's PRF, or the account's vault key, both of
      // which then wrap the server device's vault key too, the passkey's wrap kept on it, in the account (0713).
      const vault = await this.o.serverDevices.unlock(serverDevice.id, { passkey: passkey.id, prf, account: unlocked.vault, fresh: true });
      if (vault) await this.o.serverDevices.keepWays(serverDevice.id, vault, { passkey: passkey.id, prf, account: unlocked.vault });
      await this.signIn(res, serverDevice, req, shared, { credential: passkey.id, ...(shared ? {} : { made: true }), vault });
      this.log(`${serverDevice.name} signed in to a browser with their account`);
      return send(res, 200, { state: shared ? 'signed-in' : 'account', name: serverDevice.name, credential: passkey.id, ...more });
    } catch (e) {
      if (e instanceof AccountRefused) return send(res, e.status, { error: e.message, ...e.more });
      return send(res, 409, { error: (e as Error).message });
    }
  }

  // Passing on to a server device -----------------------------------------------------

  /**
   * Requests and the rooms' WebSockets passed on to server devices' hubs (http-proxy-3): as from this computer (its host and
   * origin the hub's), with the hub's access code for the browser's cookie, and nothing of the browser's address. The
   * browser gone (a clone or a download cancelled, a page left with a long poll open), so is the request to the server device,
   * whose work for it stops then, not when it would have finished (as the hub's own proxy does).
   */
  private readonly proxy = createProxyServer({ changeOrigin: true, agent: globalAgent });
  /** The app's pages being passed on, each with the meta tag saying who is signed in, to be put in it. */
  private readonly pages = new WeakMap<IncomingMessage, string>();

  /** What of a browser's request is not passed on to a server device's hub, and its origin as the hub's. */
  private static forServerDevice(req: IncomingMessage, target: URL): void {
    delete req.headers.cookie;
    delete req.headers.authorization;
    delete req.headers['x-forwarded-for'];
    if (req.headers.origin) req.headers.origin = target.origin;
  }

  /** A server device's answer: cut off part way, so is the browser's, which would otherwise wait for the rest for ever. */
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

  /** A request to the server device's hub, with its access code, as from this computer; the app's page told whose it is. */
  private async pass(req: IncomingMessage, res: ServerResponse, serverDevice: ServerDeviceEntry, url: URL, shared: boolean): Promise<void> {
    // Started, where it is not running, by the vault key its session's cookie opens (0709).
    const cookie = cookieOf(req);
    let hub: Awaited<ReturnType<ServerDevices['open']>>;
    try {
      hub = await this.o.serverDevices.open(serverDevice.id, () => this.o.serverDevices.sessionVault(cookie));
    } catch (e) {
      if (!(e instanceof ServerDeviceLocked || e instanceof ServerDeviceNotOffered)) throw e;
      // A session that cannot open the server device's keys signs in again, with a passkey that can; one no longer offered
      // them (0950) is told so as it does.
      await this.o.serverDevices.endSessions(serverDevice.id, { only: cookie });
      if (req.method === 'GET' && (req.headers.accept ?? '').includes('text/html')) {
        res.writeHead(303, { location: '/auth/', 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
        return void res.end();
      }
      return send(res, 401, { error: e.message });
    }
    this.o.serverDevices.touch(serverDevice.id);
    const target = new URL(hub.url);
    Web.forServerDevice(req, target);
    const page = req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html');
    if (page) {
      // The server device's id says whose storage in the browser this page uses, and `shared` that it keeps none (0173).
      this.pages.set(req, `<meta name="kuraa-signed-in" content="${escapeAttr(JSON.stringify({ name: serverDevice.name, server: this.o.name, serverDevice: serverDevice.id, ...(shared ? { shared } : {}) }))}" />`);
      delete req.headers['accept-encoding'];
    }
    this.proxy.web(req, res, { target, headers: { authorization: `Bearer ${hub.token}` }, ...(page ? { selfHandleResponse: true } : {}) }, () => {
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) res.destroy();
      else send(res, 502, { error: 'Your device on the server did not answer' });
    });
  }

  /**
   * The rooms' WebSocket, to the server device's hub: from this server's page alone, with a session, and for as long as that
   * session lasts. A session is checked once, as its WebSocket opens; one ended later (signing out, everywhere else
   * too, a passkey removed, a recovery) closes those it opened (`endSockets`), or a cookie taken would go on editing.
   */
  private async upgrade(req: IncomingMessage, socket: Socket, head: Buffer): Promise<void> {
    const signedIn = this.sameOrigin(req) ? await this.o.serverDevices.sessionOf(cookieOf(req)) : null;
    if (!signedIn) return void socket.destroy();
    const { serverDevice, session } = signedIn;
    // Kept by its session from now on, the server device still starting too, so that its ending closes it.
    this.sockets.set(socket, { serverDevice: serverDevice.id, session: session.hash });
    let passed = false;
    const done = () => {
      if (!this.sockets.delete(socket)) return;
      if (passed) this.o.serverDevices.touch(serverDevice.id, -1);
      socket.destroy();
    };
    socket.on('error', done);
    socket.on('close', done);
    const cookie = cookieOf(req);
    const hub = await this.o.serverDevices.open(serverDevice.id, () => this.o.serverDevices.sessionVault(cookie)).catch((e: unknown) => {
      done();
      throw e;
    });
    // Its session ended while the server device started (and the session read again, for an ending that came between its being
    // read above and the socket kept): closed, never passed on.
    if (socket.destroyed || !this.sockets.has(socket) || !(await this.o.serverDevices.sessions(serverDevice.id)).some((s) => s.hash === session.hash)) return done();
    const target = new URL(hub.url);
    Web.forServerDevice(req, target);
    passed = true;
    this.o.serverDevices.touch(serverDevice.id, 1);
    // Closed at either end, so is the other (the server device's, by http-proxy-3; this one's, by `done`).
    this.proxy.ws(req, socket, head, { target, headers: { authorization: `Bearer ${hub.token}` } }, done);
  }

  /** The WebSockets of a server device's sessions that have ended, closed (`Server devices.onSessionsEnded`). */
  private async endSockets(serverDevice: string): Promise<void> {
    if (![...this.sockets.values()].some((k) => k.serverDevice === serverDevice)) return;
    const live = new Set((await this.o.serverDevices.sessions(serverDevice)).map((s) => s.hash));
    for (const [socket, k] of this.sockets) if (k.serverDevice === serverDevice && !live.has(k.session)) socket.destroy();
  }
}

/** Under `/c/`, what no component on answers (1001 §3): not found, nothing read, never passed to a server device. */
const COMPONENTS_LEFT: WebOpen = {
  why: 'A component’s paths (1001): one that no component on here answers, not found; never a person’s server device’s',
  anyOrigin: true,
  is: (path) => path === '/c' || path.startsWith('/c/'),
  answer: (_req, res) => send(res, 404, { error: 'No component here answers that' }),
};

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

/** A refusal answered as it says: its status, its words, and what more it says (an account's, when to try again). */
function refuse(res: ServerResponse, e: Refused | AccountRefused): void {
  if (e instanceof AccountRefused && typeof e.more.retryAfter === 'number') res.setHeader('retry-after', String(e.more.retryAfter));
  send(res, e.status, { error: e.message, ...e.more });
}

/** When a passkey added to an account by mail opens anything (0805), where it waits still; else null. */
const waitsOf = (p: Passkey | undefined): number | null => {
  const w = (p as { waits?: unknown } | undefined)?.waits;
  return typeof w === 'number' && w > Date.now() ? w : null;
};

/** Whether a session's person showed it was them lately (`FRESH_MS`). */
const fresh = (s: Session) => typeof s.verified === 'number' && Date.now() - s.verified < FRESH_MS;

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

/** A JSON body (the host's readJson, 0831 R4), of at most 256 KiB: `{}` for none, refused as this page refuses. */
const readJson = (req: IncomingMessage): Promise<Record<string, unknown>> =>
  readJsonOf(req, { max: 256 * 1024 }).catch((e: unknown) => {
    throw e instanceof HttpError ? new Refused(e.status, e.message) : e;
  });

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
