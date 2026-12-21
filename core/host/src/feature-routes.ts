// A feature's routes as the host serves them (0417 §8): found by method and path (a typed route's `:params` matched),
// and served as their definition says: the query and body checked, who asked from the page's header, a signal aborted
// when the page stops asking, the reply checked as it is sent (a stream's chunk by chunk, 0907), and every failure in one
// shape, the core's routes' (1000 K7): `{ error, code, kind? }`. Until step 2 has moved every route, a route as feature 4
// wrote one is served as it was.
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ASKED_BY,
  RouteError,
  checked,
  codeOfStatus,
  isBytes,
  isStream,
  matchPath,
  pathsOverlap,
  queryObject,
  type BytesReply,
  type Method,
  type Person,
  type RouteErrorCode,
  type RouteFailure,
  type Stream,
  type StreamLine,
  STREAM_TYPE,
} from '@kuraa-writer/feature-kit';
import type { HostRoute, PartRoute } from '@kuraa-writer/host-kit';
import { errorBody, errorStatus, plainLine } from './error-kinds.js';
import { personOf } from './input.js';

/** A route found for a request: the route, and its path's params. */
export interface FoundRoute {
  route: PartRoute;
  params: Record<string, string>;
}

/** The route of a part's for a method and a path; undefined where it has none. */
export function findRoute(routes: readonly PartRoute[] | undefined, method: Method, path: string): FoundRoute | undefined {
  for (const r of routes ?? []) {
    if (r.def.method !== method) continue;
    const params = matchPath(r.def.path, path);
    if (params) return { route: r, params };
  }
  return undefined;
}

/** A route's method and path. */
const placeOf = (r: PartRoute) => ({ method: r.def.method, path: r.def.path });

/** A workspace part's routes that could be a person part's (the same method, a path that could be the same). */
export function overlapping(person: readonly PartRoute[] | undefined, workspace: readonly PartRoute[] | undefined): PartRoute[] {
  const mine = (person ?? []).map(placeOf);
  return (workspace ?? []).filter((r) => {
    const w = placeOf(r);
    return mine.some((p) => p.method === w.method && pathsOverlap(p.path, w.path));
  });
}

/** A request's body, whole, of at most `max` bytes (the route's in the host's table: bodyLimit, 0831 R4). */
async function bodyBytes(req: IncomingMessage, max: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new RouteError('too-large', 'That is more than a route takes.');
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}

/** What a request's content-type says, plainly. */
const typeOf = (req: IncomingMessage) => (req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();

/**
 * A body of JSON, only where it says it is (0136: a page anywhere can send a form's or plain text without the browser
 * asking first, never JSON), and a body of bytes only as `application/octet-stream`, for the same reason.
 */
async function bodyOf(req: IncomingMessage, bytes: boolean, max: number): Promise<unknown> {
  const type = typeOf(req);
  if (bytes) {
    if (type !== 'application/octet-stream') throw new RouteError('bad-request', 'A body of bytes says so (content-type: application/octet-stream).');
    return new Uint8Array(await bodyBytes(req, max));
  }
  if (type !== 'application/json') throw new RouteError('bad-request', 'A body says it is JSON (content-type: application/json).');
  const text = (await bodyBytes(req, max)).toString('utf8');
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new RouteError('bad-request', 'The body is not JSON.');
  }
}

/** Who asked, as the page says in its header. */
function askedBy(req: IncomingMessage): Person | null {
  const said = req.headers[ASKED_BY];
  if (typeof said !== 'string' || !said) return null;
  try {
    return personOf(JSON.parse(decodeURIComponent(said)));
  } catch {
    return null;
  }
}

/**
 * How a failure is sent: in the one shape, the core's routes' (1000 K7), unless `'coded'`, as before it,
 * `{ error: { code, message } }`: the server's web side's (core/server's serverWeb.ts) until it is moved.
 */
export type Failures = 'one' | 'coded';

/** A failure as it was sent before 1000 K7, its code and words together: what the server's web side still sends. */
export interface CodedFailure {
  error: { code: RouteErrorCode; message: string };
}

/**
 * A failure, with its status: a RouteError's own, else as a core route's (errorStatus: an HttpError's, a refusal 403, 500).
 * Sent as a core route's (errorBody: its kind, what else the host says of it, `needIdentity` for one needing your
 * identity's key), with its code; a 500's words a plain line, the rest logged by the caller.
 */
export function failureOf(e: unknown, failures: Failures = 'one'): { status: number; body: RouteFailure | CodedFailure } {
  const status = e instanceof RouteError ? e.status : errorStatus(e);
  const code = e instanceof RouteError ? e.code : codeOfStatus(status);
  if (failures === 'coded') return { status, body: { error: { code, message: status === 500 ? plainLine(e) : e instanceof Error ? e.message : String(e) } } };
  return { status, body: { ...errorBody(e, status), code } };
}

/** Send a reply of bytes (`sendFeatureFile`, http.ts), given so that this module need not import the server's. */
export type SendFile = (res: ServerResponse, status: number, file: BytesReply) => Promise<void>;

/** Whether a value is an AsyncIterable, as a stream's handler gives its chunks. */
const isAsyncIterable = (v: unknown): v is AsyncIterable<unknown> => !!v && typeof (v as AsyncIterable<unknown>)[Symbol.asyncIterator] === 'function';

/** Until a response can take more (`drain`), or it is gone: what it was given held meanwhile, not piled up (0907). */
function room(res: ServerResponse): Promise<void> {
  return new Promise((resolve) => {
    if (res.destroyed) return resolve();
    const done = () => {
      res.off('drain', done);
      res.off('close', done);
      resolve();
    };
    res.on('drain', done);
    res.on('close', done);
  });
}

/**
 * A stream's chunks sent as the handler gives them (0907), each checked by its schema, a line of JSON each
 * (`StreamLine`), `{ end: true }` after the last. The first is waited for before anything is sent, so that a stream that
 * fails at once fails as any route does, with its status; one that fails later says so on a line of its own. The page
 * gone (`signal`), the handler's iterator is ended (`return()`), so that its `finally` runs.
 */
async function sendStream(res: ServerResponse, stream: Stream, answer: unknown, signal: AbortSignal, log: (m: string) => void, failures: Failures): Promise<void> {
  if (!isAsyncIterable(answer)) throw new RouteError('failed', 'A stream\'s handler gives its chunks as an AsyncIterable');
  const chunks = answer[Symbol.asyncIterator]();
  /** The handler's chunks all given (or it failed giving one): nothing of it left to end. */
  let over = false;
  const next = async (): Promise<{ chunk: unknown } | null> => {
    let r: IteratorResult<unknown>;
    try {
      r = await chunks.next();
    } catch (e) {
      over = true;
      throw e;
    }
    if (r.done) {
      over = true;
      return null;
    }
    return { chunk: (await checked(stream.stream, r.value, 'reply')) ?? null };
  };
  try {
    let line = await next();
    if (res.writableEnded || res.destroyed) return;
    res.writeHead(200, {
      'content-type': STREAM_TYPE,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      // Each line sent as it is made, not held by a proxy in front (nginx, on a server) until there are many.
      'x-accel-buffering': 'no',
    });
    try {
      for (; line; line = await next()) {
        // The page gone while the handler made this one: nothing more sent.
        if (signal.aborted || res.destroyed) return;
        if (!res.write(`${JSON.stringify(line satisfies StreamLine)}\n`)) await room(res);
      }
      res.end(`${JSON.stringify({ end: true } satisfies StreamLine)}\n`);
    } catch (e) {
      // Failed on the way, its status sent: said on a line of its own.
      const f = failureOf(e, failures);
      if (f.status >= 500) log(`a stream failed: ${(e as Error).stack ?? String(e)}`);
      if (!res.destroyed) res.end(`${JSON.stringify(f.body as StreamLine)}\n`);
    }
  } finally {
    // Stopped before its end (the page gone, a chunk not as its route says): the handler's own `finally` run.
    if (!over) await chunks.return?.().catch(() => undefined);
  }
}

/** A typed route, served: its query and body checked, the handler given a signal, its reply checked and sent. */
export async function serveTyped(o: {
  route: HostRoute;
  params: Record<string, string>;
  req: IncomingMessage;
  res: ServerResponse;
  query: URLSearchParams;
  sendFile: SendFile;
  log: (m: string) => void;
  /** The most its body may be, in bytes. */
  maxBody: number;
  /** How its failures are sent: the one shape, unless `'coded'` (Failures). */
  failures?: Failures;
}): Promise<void> {
  const { route, req, res } = o;
  const def = route.def;
  // The page gone, or its own request aborted: the handler told, to stop what it does.
  const gone = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) gone.abort();
  });
  try {
    const query = def.query ? await checked(def.query, queryObject(o.query), 'query') : undefined;
    const raw = def.body ? await bodyOf(req, isBytes(def.body), o.maxBody) : undefined;
    const body = def.body && !isBytes(def.body) ? await checked(def.body, raw, 'body') : raw;
    const answer = await route.handle({ params: o.params as never, query: query as never, body: body as never, person: askedBy(req), signal: gone.signal });
    if (res.writableEnded || res.destroyed) return;
    if (isBytes(def.reply)) return await o.sendFile(res, 200, answer as BytesReply);
    if (isStream(def.reply)) return await sendStream(res, def.reply, answer, gone.signal, o.log, o.failures ?? 'coded');
    const reply = def.reply ? await checked(def.reply, answer, 'reply') : null;
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(reply ?? null));
  } catch (e) {
    const f = failureOf(e, o.failures ?? 'coded');
    if (f.status >= 500) o.log(`${def.method} ${def.path} failed: ${(e as Error).stack ?? String(e)}`);
    if (res.headersSent) return void res.end();
    res.writeHead(f.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(f.body));
  }
}
