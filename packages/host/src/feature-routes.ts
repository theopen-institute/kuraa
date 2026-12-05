// A feature's routes as the host serves them (0417 §8): found by method and path (a typed route's `:params` matched),
// and served as their definition says: the query and body checked, who asked from the page's header, a signal aborted
// when the page stops asking, the reply checked as it is sent, and every failure in one shape,
// `{ error: { code, message } }`. Until step 2 has moved every route, a route as feature 4 wrote one is served as it was.
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ASKED_BY,
  RouteError,
  checked,
  codeOfStatus,
  isBytes,
  matchPath,
  pathsOverlap,
  queryObject,
  type BytesReply,
  type Person,
  type RouteFailure,
} from '@kuraa/feature-kit';
import { isTyped, type FeatureRequest, type HostRoute, type PartRoute } from '@kuraa/feature-kit/host';
import { HttpError, NotAllowed } from './errors.js';
import { personOf } from './input.js';

/** A route found for a request: the route, and its path's params. */
export interface FoundRoute {
  route: PartRoute;
  params: Record<string, string>;
}

/** The route of a part's for a method and a path; undefined where it has none. */
export function findRoute(routes: readonly PartRoute[] | undefined, method: FeatureRequest['method'], path: string): FoundRoute | undefined {
  for (const r of routes ?? []) {
    if (isTyped(r)) {
      if (r.def.method !== method) continue;
      const params = matchPath(r.def.path, path);
      if (params) return { route: r, params };
    } else if (r.method === method && r.path === path) return { route: r, params: {} };
  }
  return undefined;
}

/** A route's method and path. */
const placeOf = (r: PartRoute) => (isTyped(r) ? { method: r.def.method, path: r.def.path } : { method: r.method, path: r.path });

/** A workspace part's routes that could be a person part's (the same method, a path that could be the same). */
export function overlapping(person: readonly PartRoute[] | undefined, workspace: readonly PartRoute[] | undefined): PartRoute[] {
  const mine = (person ?? []).map(placeOf);
  return (workspace ?? []).filter((r) => {
    const w = placeOf(r);
    return mine.some((p) => p.method === w.method && pathsOverlap(p.path, w.path));
  });
}

/** The most a body may be. */
const MAX_BODY = 64 * 1024 * 1024;

/** A request's body, whole. */
async function bodyBytes(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new RouteError('too-large', 'That is more than a route takes.');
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
async function bodyOf(req: IncomingMessage, bytes: boolean): Promise<unknown> {
  const type = typeOf(req);
  if (bytes) {
    if (type !== 'application/octet-stream') throw new RouteError('bad-request', 'A body of bytes says so (content-type: application/octet-stream).');
    return new Uint8Array(await bodyBytes(req));
  }
  if (type !== 'application/json') throw new RouteError('bad-request', 'A body says it is JSON (content-type: application/json).');
  const text = (await bodyBytes(req)).toString('utf8');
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

/** A failure, in the one shape, with its status. */
export function failureOf(e: unknown): { status: number; body: RouteFailure } {
  if (e instanceof RouteError) return { status: e.status, body: { error: { code: e.code, message: e.message } } };
  const status = e instanceof HttpError ? e.status : e instanceof NotAllowed ? 403 : 500;
  return { status, body: { error: { code: codeOfStatus(status), message: e instanceof Error ? e.message : String(e) } } };
}

/** Send a reply of bytes (`sendFeatureFile`, http.ts), given so that this module need not import the server's. */
export type SendFile = (res: ServerResponse, status: number, file: BytesReply) => Promise<void>;

/** A typed route, served: its query and body checked, the handler given a signal, its reply checked and sent. */
export async function serveTyped(o: {
  route: HostRoute;
  params: Record<string, string>;
  req: IncomingMessage;
  res: ServerResponse;
  query: URLSearchParams;
  sendFile: SendFile;
  log: (m: string) => void;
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
    const raw = def.body ? await bodyOf(req, isBytes(def.body)) : undefined;
    const body = def.body && !isBytes(def.body) ? await checked(def.body, raw, 'body') : raw;
    const answer = await route.handle({ params: o.params as never, query: query as never, body: body as never, person: askedBy(req), signal: gone.signal });
    if (res.writableEnded || res.destroyed) return;
    if (isBytes(def.reply)) return await o.sendFile(res, 200, answer as BytesReply);
    const reply = def.reply ? await checked(def.reply, answer, 'reply') : null;
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(reply ?? null));
  } catch (e) {
    const f = failureOf(e);
    if (f.status >= 500) o.log(`${def.method} ${def.path} failed: ${(e as Error).stack ?? String(e)}`);
    if (res.headersSent) return void res.end();
    res.writeHead(f.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(f.body));
  }
}
