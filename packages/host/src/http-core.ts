// The host's HTTP framework (0792 R4), apart from its routes: answers sent, bodies read and checked, the token a request
// gives and how it is compared, what a request asks for, and the route table's types and lookup. The routes (http.ts,
// and each family's *-routes.ts) and the hub's (hub-routes.ts) are written with these; this imports none of them.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { z } from 'zod';
import { create as contentDisposition } from 'content-disposition';
import type { BytesReply } from '@kuraa-writer/feature-kit';
import { hashing, sameSecret } from './crypto.js';
import { HttpError } from './errors.js';
import { checked } from './input.js';
import type { HostPorts } from './host-ports.js';

/** The most a JSON request body may be. Files are made with their content in one, so it is generous. */
export const MAX_BODY = 64 * 1024 * 1024;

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
 * A request's body, as JSON. Only one that says it is JSON (0136): a page anywhere can send a body as
 * a form's or as plain text without the browser asking this host first, and one that is JSON only
 * when it says so is never such a request. A request with no body need not say what it is.
 */
export async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  if ((req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase() !== 'application/json') {
    const none = req.headers['transfer-encoding'] === undefined && (req.headers['content-length'] === undefined || Number(req.headers['content-length']) === 0);
    if (none) return {};
    throw new HttpError(415, 'A request with a body says it is JSON (content-type: application/json)');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request too large');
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

/**
 * What a route is given; `H`, what it answers through: a workspace's host by its ports (0792 R1), those the route modules
 * use, or http.ts's own routes' ServedHost; for your identity's routes, PersonHere.
 */
export interface Context<H = HostPorts> {
  host: H;
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  q: URLSearchParams;
  /** The groups of a pattern path. */
  params: string[];
}

export interface Route<H = HostPorts> {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string | RegExp;
  handle(c: Context<H>): Promise<void> | void;
}

/** The route for a request, and the groups of its path. */
export function findRoute<H>(method: string, path: string, routes: readonly Route<H>[]): { route: Route<H>; params: string[] } | null {
  for (const r of routes) {
    if (r.method !== method) continue;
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
