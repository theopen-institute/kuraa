// The host's HTTP framework (0792 R4), apart from its routes: answers sent, bodies read and checked, the token a request
// gives and how it is compared, what a request asks for, the route table's types and lookup, and a core route served
// from its definition (`serve`: @kuraa-writer/core-routes, 0831 R10e). The routes (http.ts,
// and each family's *-routes.ts) and the hub's (hub-routes.ts) are written with these; this imports none of them.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { z } from 'zod';
import { create as contentDisposition } from 'content-disposition';
import type { Bytes, BytesReply, ParamsOf, StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import { matcherOf, paramNames, type CoreRoute } from '@kuraa-writer/core-routes';
import { hashing, sameSecret } from './base/crypto.js';
import { HttpError } from './base/errors.js';
import { errorBody, errorStatus } from './error-kinds.js';
import { checked, query } from './input.js';
import type { HostPorts } from './host-ports.js';
import { SLOW_MS } from './base/serial.js';

/**
 * The most a request's body may be where its route says nothing (0831 R4): words, settings, lists. A route that takes
 * more says so (`body.max`).
 */
export const BODY_MAX = 1024 * 1024;

/**
 * The most any route takes (a file made with its content, a feature's bytes, a theme's fonts), and so the most a hub
 * holds of a request for a host not open yet (hub-pass.ts).
 */
export const MAX_BODY = 64 * 1024 * 1024;

/** The most a part of a document or of settings may be (a header's fields, code to run, text appended, a drawing, your settings). */
export const PART_BODY = 8 * 1024 * 1024;

/** The limit each request's route says, set by dispatch before the route runs, for what reads its body (bodyLimit). */
const limits = new WeakMap<IncomingMessage, number>();

/** The most this request's body may be: as its route says (dispatch), else BODY_MAX. */
export function bodyLimit(req: IncomingMessage): number {
  return limits.get(req) ?? BODY_MAX;
}

/** Nothing there (204): asked where there may be none, and there is none. */
export function send204(res: ServerResponse): void {
  res.writeHead(204, { 'cache-control': 'no-store' });
  res.end();
}

export function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

/** A media type as a response names one: type/subtype, and parameters; anything else is sent as bytes. */
const MEDIA_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}(?:\s*;\s*[a-z0-9-]+=[a-z0-9._-]+)*$/i;

/**
 * A file a feature's route answers with (0196, step 10): its bytes, or streamed. Sent so that, opened alone on the
 * host's address, it runs nothing and reaches nothing, whatever its type says (as a rendered page is sent), and is
 * never read as another type than it says.
 */
export async function sendFeatureFile(res: ServerResponse, status: number, file: BytesReply): Promise<void> {
  const type = MEDIA_TYPE.test(file.type) ? file.type : 'application/octet-stream';
  const name = file.name?.replace(/[\u0000-\u001f\u007f/\\]/g, '').slice(0, 200);
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline' data:; font-src data:; media-src data:",
    ...(file.size !== undefined ? { 'content-length': file.size } : {}),
    // Its name as RFC 6266 says (the content-disposition library: a plain name where one will do, else one encoded
    // with a plain fallback; by hand, a name with an apostrophe was not one a browser could read).
    ...(file.download || name ? { 'content-disposition': contentDisposition(name || undefined, { type: file.download ? 'attachment' : 'inline' }) } : {}),
  });
  if (file.data instanceof Uint8Array) {
    res.end(file.data);
    return;
  }
  // The page gone stops it; one failing midway ends the answer short, which the page takes for a failure.
  try {
    await pipeline(Readable.from(file.data), res);
  } catch (e) {
    if (!res.destroyed) res.destroy(e as Error);
  }
}

/**
 * A request's body, as JSON, of at most `max` bytes (the route's: bodyLimit). Only one that says it is JSON (0136): a page anywhere can send a body as
 * a form's or as plain text without the browser asking this host first, and one that is JSON only
 * when it says so is never such a request. A request with no body need not say what it is.
 */
export async function readBody(req: IncomingMessage, max = bodyLimit(req)): Promise<Record<string, unknown>> {
  if ((req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase() !== 'application/json') {
    const none = req.headers['transfer-encoding'] === undefined && (req.headers['content-length'] === undefined || Number(req.headers['content-length']) === 0);
    if (none) return {};
    throw new HttpError(415, 'A request with a body says it is JSON (content-type: application/json)');
  }
  // More than its route takes (0831 R4): refused as said, before any is read, else as it comes.
  if (Number(req.headers['content-length'] ?? 0) > max) throw new HttpError(413, 'Request too large');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new HttpError(413, 'Request too large');
    chunks.push(c as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

/**
 * A request's body, as a JSON object (readBody), of at most `max` bytes (none said: its route's, bodyLimit): for what
 * reads one without a schema (@kuraa-writer/server's routes). Anything but an object is refused (400).
 */
export async function readJson(req: IncomingMessage, o: { max?: number } = {}): Promise<Record<string, unknown>> {
  const v: unknown = await readBody(req, o.max ?? bodyLimit(req));
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, 'Invalid JSON');
  return v as Record<string, unknown>;
}

/** A request's body, as JSON, checked against a schema (input.ts): refused (400) with what is wrong first. */
export async function readChecked<S extends z.ZodType>(req: IncomingMessage, schema: S): Promise<z.output<S>> {
  return checked(schema, await readBody(req));
}

/** The URL to reach a server listening at an address, from this computer. */
export function localUrl(addr: AddressInfo): string {
  const hostname = addr.address.includes(':') ? `[${addr.address}]` : addr.address;
  return `http://${hostname === '0.0.0.0' ? '127.0.0.1' : hostname}:${addr.port}`;
}

/**
 * The token a request gives. As a password (`git`: HTTP basic auth) only where git's clients ask,
 * under /git (0136): a browser keeps a name and password once given and sends them by itself, with
 * requests a page elsewhere makes too, so the API takes the token only as a header a page must set.
 */
export function tokenOf(req: IncomingMessage, o: { git?: boolean } = {}): string | null {
  const auth = req.headers.authorization ?? '';
  if (auth.startsWith('Bearer ')) return auth.slice(7);
  if (o.git && auth.startsWith('Basic ')) {
    // git sends the token as the password of HTTP basic auth.
    const decoded = Buffer.from(auth.slice(6), 'base64').toString('utf8');
    return decoded.slice(decoded.indexOf(':') + 1);
  }
  return null;
}

/** Whether a token given matches, in time that does not depend on where they differ. Nothing matches an empty one. */
export function sameToken(given: string | null | undefined, token: string): boolean {
  if (typeof given !== 'string' || !token) return false;
  const digest = (s: string) => hashing('sha256').update(s).digest();
  return sameSecret(digest(given), digest(token));
}

/** What every table's route is given: the request, what it asks for, and the groups of its path. */
export interface Asked {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  q: URLSearchParams;
  /** The groups of a pattern path. */
  params: string[];
}

/**
 * What a route is given; `H`, what it answers through: a workspace's host by its ports (0792 R1), those the route modules
 * use, or http.ts's own routes' ServedHost; for your identity's routes, PersonHere.
 */
export interface Context<H = HostPorts> extends Asked {
  host: H;
}

/**
 * A route of any table (0831 R4): a method (`*`: any, the rest of a group, refused in its words), a path (exact, or a
 * pattern whose groups the handler reads), the gate it is behind (`G`, checked by its table's dispatch before the route
 * reads anything sent), the most its body may be, and its handler, given `C`.
 */
export interface RouteIn<C extends Asked, G = never> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | '*';
  path: string | RegExp;
  gate?: G;
  /** The most its body may be, in bytes; none said, BODY_MAX. More is refused (413) as it is read (bodyLimit). */
  body?: { max: number };
  handle(c: C): Promise<void> | void;
}

/** A route of a host's table, answering through `H`. */
export type Route<H = HostPorts, G = never> = RouteIn<Context<H>, G>;

/** A core route's handler answered itself (bytes, text, nothing there): nothing more is sent. */
export const SENT: unique symbol = Symbol('sent');

/** A core route's reply sent with a status other than 200 (201: made; 202: under way; 409, 422: refused, said as the reply). */
export class WithStatus<T> {
  constructor(
    readonly status: number,
    readonly value: T,
  ) {}
}

/** A reply sent with `status`. */
export function withStatus<T>(status: number, value: T): WithStatus<T> {
  return new WithStatus(status, value);
}

type ShapeOf<D, K extends 'query' | 'body' | 'reply'> = D extends { readonly [P in K]?: infer S } ? S : never;
/** What a core route's query, body or reply is, as its definition says (its wire type); never for bytes. */
type WireOf<S> = S extends Bytes ? never : S extends StandardSchemaV1 ? StandardSchemaV1.InferInput<S> : never;
/**
 * A schema of the host's, for what a route is sent: it takes what the definition says is sent, or says what it does not.
 * Each field as its type; whether one may be left out is the schema's to say (one it catches may be: input.ts).
 */
type Taking<S extends z.ZodType, T> = [T] extends [never] ? { 'the route says it is sent none': never } : [T] extends [Partial<z.input<S>>] ? [Exclude<Needed<S>, Sent<T>>] extends [never] ? unknown : { 'it refuses what the route lets be left out': Exclude<Needed<S>, Sent<T>> } : { 'the route says it is sent what this does not take': T; 'it takes': z.input<S> };
/**
 * The fields a schema refuses to go without (1000 R2): those it takes that may not be undefined, unless it catches them
 * (input.ts: one it catches may be left out); through a transform, its object's. Of any other schema, none said.
 */
type Needed<S> = S extends z.ZodPipe<infer A, z.ZodType> ? Needed<A> : S extends z.ZodObject<infer Shape> ? { [K in keyof Shape]-?: Caught<Shape[K]> extends true ? never : undefined extends z.input<Shape[K]> ? never : K }[keyof Shape] : never;
/** Whether a field's schema catches what does not fit (`.catch`), itself or before a transform (passOver). */
type Caught<F> = F extends z.core.$ZodCatch ? true : F extends z.ZodPipe<infer A, z.ZodType> ? Caught<A> : false;
/** The fields a definition says are always sent: in every one of its shapes, never left out. */
type Sent<T> = [T] extends [object] ? { [K in keyof T]-?: object extends Pick<T, K> ? never : K }[keyof T] : never;

/** What a core route's handler gives back: its reply, sent (200), or with a status (withStatus); or SENT. */
export type CoreAnswer<D> = WireOf<ShapeOf<D, 'reply'>> | WithStatus<WireOf<ShapeOf<D, 'reply'>>> | typeof SENT;

/**
 * What a core route's handler is given (0831 R10e), in a table whose routes are given `C`: what every route of it is, its
 * path's params by name, and its query and body read and checked (input.ts) by schemas of the host's, each held by the
 * typechecker to take what the route's definition says the page sends.
 */
export type ServedIn<C extends Asked, D extends CoreRoute> = Omit<C, 'params'> & {
  params: ParamsOf<D['path']>;
  query<S extends z.ZodType>(schema: S & Taking<S, WireOf<ShapeOf<D, 'query'>>>): z.output<S>;
  /** None sent (a body the definition says may be left out) is read as {}. */
  body<S extends z.ZodType>(schema: S & Taking<S, Exclude<WireOf<ShapeOf<D, 'body'>>, undefined>>): Promise<z.output<S>>;
};

/** What a core route's handler is given in a host's table, answering through `H`. */
export type Served<H, D extends CoreRoute> = ServedIn<Context<H>, D>;

/**
 * A core route served from its definition (0831 R10e), in a table whose routes are given `C` (a host's, `Context`; the
 * hub's, hub-routes.ts): its method and path the definition's (a param matched by the pattern it says), and its
 * handler's answer sent as the definition's reply. `o`: its gate and the most its body may be.
 */
export function serve<C extends Asked, G, D extends CoreRoute>(def: D, o: { gate?: G; body?: { max: number } }, handle: (c: ServedIn<C, D>) => Promise<CoreAnswer<D>>): RouteIn<C, G> {
  const names = paramNames(def.path);
  return {
    method: def.method,
    path: matcherOf(def),
    ...o,
    async handle(c) {
      const params = Object.fromEntries(names.map((n, i) => [n, decodedParam(n, c.params[i]!)])) as ParamsOf<D['path']>;
      const answer = await handle({ ...c, params, query: (schema) => query(schema, c.q), body: (schema) => readChecked(c.req, schema) } as ServedIn<C, D>);
      if (answer === SENT) return;
      if (answer instanceof WithStatus) send(c.res, answer.status, answer.value);
      else send(c.res, 200, answer);
    },
  };
}

/**
 * A path's param as the page gave it (pathWith encodes each), decoded here once (1000 R2), as a component's route's is
 * (matchPath): an escape that is no UTF-8 is the asker's mistake (400), not the host's.
 */
function decodedParam(name: string, raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, `Not a ${name} that can be read: ${raw}`);
  }
}

/** `serve`, for a table whose routes answer through H, behind gates G: `const served = servedBy<H, G>()`. */
export interface ServeFor<H, G> {
  <D extends CoreRoute>(def: D, handle: (c: Served<H, D>) => Promise<CoreAnswer<D>>): RouteIn<Context<H>, G>;
  <D extends CoreRoute>(def: D, o: { gate?: G; body?: { max: number } }, handle: (c: Served<H, D>) => Promise<CoreAnswer<D>>): RouteIn<Context<H>, G>;
}

/** What a table serves its core routes by (serve), its host's type and its gates' said once. */
export function servedBy<H, G = never>(): ServeFor<H, G> {
  return (<D extends CoreRoute>(def: D, a: { gate?: G; body?: { max: number } } | ((c: Served<H, D>) => Promise<CoreAnswer<D>>), b?: (c: Served<H, D>) => Promise<CoreAnswer<D>>) =>
    typeof a === 'function' ? serve<Context<H>, G, D>(def, {}, a) : serve<Context<H>, G, D>(def, a, b!)) as ServeFor<H, G>;
}

/** The route for a request, and the groups of its path. */
export function findRoute<R extends Pick<RouteIn<never, unknown>, 'method' | 'path'>>(method: string, path: string, routes: readonly R[]): { route: R; params: string[] } | null {
  for (const r of routes) {
    if (r.method !== '*' && r.method !== method) continue;
    if (typeof r.path === 'string') {
      if (r.path === path) return { route: r, params: [] };
      continue;
    }
    const m = r.path.exec(path);
    if (m) return { route: r, params: m.slice(1) };
  }
  return null;
}

/**
 * What a route threw, answered as its kind says (0831 B2: errorStatus, errorBody), the same for every table; one that
 * went wrong (500) logged. Where the answer had begun, it is ended.
 */
export function sendError(res: ServerResponse, err: unknown, log: (m: string) => void): void {
  const status = errorStatus(err);
  if (status === 500) log(`error: ${(err as Error).stack ?? err}`);
  if (!res.headersSent) send(res, status, errorBody(err, status));
  else res.end();
}

/** How a table answers (dispatch). */
export interface DispatchOptions<C extends Asked = Asked, G = never> {
  /** Where its errors (500) and slow requests are said. */
  log(m: string): void;
  /** A route's gate checked, before it is run: throws to refuse. */
  check?(gate: G, c: C): void | Promise<void>;
  /** What a request no route takes is answered (404, in these words); none given, it is left to the caller. */
  none?: string;
  /** Whether a request a second or more in the answering is said, as the queue says what held it (serial.ts). */
  slow?: boolean;
  /**
   * What a route (or a gate) threw, answered in the table's own words (a server's sign-in page: its refusals each as it
   * says, anything else as that page says something went wrong); none given, as its kind says (sendError).
   */
  error?(err: unknown, c: Omit<C, 'params'>): void;
}

/**
 * A request answered by a table of routes (0831 R4), the one way every table answers: its route found and run, and
 * what it threw answered as its kind says (sendError). Whether a route took it: false only where none did and the
 * table was given no words for that (`none`), for the caller to go on. A table with refusals of its own answers them
 * itself (`error`).
 */
export async function dispatch<C extends Asked, G = never>(routes: readonly RouteIn<C, G>[], c: Omit<C, 'params'>, o: DispatchOptions<NoInfer<C>, NoInfer<G>>): Promise<boolean> {
  const { req, res, url } = c;
  try {
    const found = findRoute(req.method ?? 'GET', url.pathname, routes);
    if (!found) {
      if (o.none === undefined) return false;
      throw new HttpError(404, o.none);
    }
    const asked = { ...c, params: found.params } as C;
    if (found.route.gate !== undefined) {
      // A gate no one checks is a route open to all: refused, never answered.
      if (!o.check) throw new Error(`${req.method} ${url.pathname}: a route behind a gate in a table that checks none`);
      await o.check(found.route.gate, asked);
    }
    limits.set(req, found.route.body?.max ?? BODY_MAX);
    const started = Date.now();
    await found.route.handle(asked);
    const took = Date.now() - started;
    if (o.slow && took >= SLOW_MS) o.log(`slow: ${req.method} ${url.pathname} took ${took} ms`);
  } catch (err) {
    if (o.error) o.error(err, c);
    else sendError(res, err, o.log);
  }
  return true;
}

/**
 * What a request asks for, or null if it is no address (`//`, `//[`: 0136). Read before anything
 * else, token or not, so one that cannot be read must be an answer (400), never an error nobody caught.
 */
export function requestUrl(req: IncomingMessage): URL | null {
  try {
    return new URL(req.url ?? '/', 'http://localhost');
  } catch {
    return null;
  }
}
