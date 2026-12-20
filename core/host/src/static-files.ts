// The built web client's files, as a host on its own, a hub and a server's web serve them (0792 R4): each keeps its
// own StaticFiles for its folder, and what sirv listed of it, in place of caches shared by the whole process.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import * as zlibModule from 'node:zlib';
import sirv from 'sirv';
import { requestUrl } from './http-core.js';

/**
 * The answers to requests that named a file by its content (`keptForGood`), which sirv's `setHeaders` is not told: it
 * gets the path alone, and a shared module's hash is in the query (`?v=`).
 */
const NAMED_BY_CONTENT = new WeakSet<ServerResponse>();

/**
 * How long a file of the web client is kept by the browser: those named by their content for good (Vite's assets/, and
 * the shared modules and chunks, 0981: on this computer too, where each was asked about again at every start), the rest
 * asked again.
 */
function cacheFor(res: ServerResponse, pathname: string): void {
  res.setHeader('cache-control', pathname.startsWith('/assets/') || NAMED_BY_CONTENT.has(res) ? 'public, max-age=31536000, immutable' : 'no-cache');
  // The render page and its worker (0300), which a worker takes from its own headers, not from the page.
  if (pathname === '/render.html' || /^\/assets\/render-worker-[\w-]+\.js$/.test(pathname)) res.setHeader('content-security-policy', RENDER_PAGE_CSP);
}

/**
 * Whether a file of the web client is named by its content, so a browser may keep it for good: Vite's (assets/), and the
 * modules components share (shared/, 0333), each asked for by the import map with its content's hash (`?v=`) or named
 * by it (a chunk). Asked again otherwise (0911: the shared ones were asked again on every load, some 70 of them).
 */
export function keptForGood(pathname: string, search: string): boolean {
  if (pathname.startsWith('/assets/')) return true;
  if (!pathname.startsWith('/shared/')) return false;
  return /(?:^|&|\?)v=[\w-]+/.test(search) || /^\/shared\/chunk-[\w-]+\.js$/.test(pathname);
}

/** The files worth compressing, and their types (as sirv names them). */
const COMPRESSIBLE: Record<string, string> = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
  '.txt': 'text/plain',
};
/** Below this, a file is sent as it is: compressing it would save less than the headers it costs. */
const COMPRESS_FROM = 1024;
// Each where the runtime has it: Bare's zlib (the phone's host) has no Brotli, and the host must start there all the same.
const brotli = typeof zlibModule.brotliCompress === 'function' ? promisify(zlibModule.brotliCompress) : null;
const gzipped = typeof zlibModule.gzip === 'function' ? promisify(zlibModule.gzip) : null;

/**
 * Whether a request comes from a browser on this computer (the desktop app's page, a phone's, `pnpm dev`): its files
 * are not worth compressing there (0911). A request passed on by a proxy on this computer (nginx before a server's
 * host, Cloudflare's tunnel) says where it came from, and is from elsewhere.
 */
function fromThisComputer(req: IncomingMessage): boolean {
  const at = req.socket.remoteAddress ?? '';
  const loopback = at === '127.0.0.1' || at === '::1' || at === '::ffff:127.0.0.1';
  const h = req.headers;
  return loopback && !h['x-forwarded-for'] && !h.forwarded && !h['x-real-ip'] && !h['cf-connecting-ip'];
}

/** The encoding to send a file in, of those the browser takes and this runtime makes: Brotli, else gzip; null for neither. */
function encodingFor(req: IncomingMessage): 'br' | 'gzip' | null {
  const accepts = String(req.headers['accept-encoding'] ?? '');
  if (brotli && /\bbr\b/.test(accepts)) return 'br';
  if (gzipped && /\bgzip\b/.test(accepts)) return 'gzip';
  return null;
}

/**
 * The render page's policy (0300; render.html says the same): WebAssembly compiled, workers of its own, its host to
 * connect to and nothing else.
 */
export const RENDER_PAGE_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' ws://127.0.0.1:* ws://localhost:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/**
 * No page of the web client is shown in another's frame (0972): a page of the same site (the same address at another
 * port) would have it with the person's own storage, their access code and the app in it, and could lead their clicks.
 * The page's own policy is a `<meta>`, where `frame-ancestors` counts for nothing, so it is said in a header:
 * `X-Frame-Options`, and not a policy of `frame-ancestors 'none'`, which WebKit hands on to the frames the page makes
 * itself (`blob:`: a book's chapters) and then refuses them, as they have an ancestor (tried: epub-files.spec.ts in
 * WebKit; Chromium shows them). A policy what serves the page set itself (a server's sign-in pages, the render page's)
 * is as it was. Nothing frames the app's page: the desktop and phone apps show it on its own.
 */
function notFramed(res: ServerResponse): void {
  res.setHeader('x-frame-options', 'DENY');
}

/**
 * The built web client's files in a folder (sirv), index.html for any path that names no file and has no extension. Only
 * the files in the folder when it was listed are served (sirv's production mode), never one outside it, nor a
 * dotfile; listed again when index.html changes (the client built again while the host runs). Kept by what serves
 * them (a host on its own, a hub, a server's web), each with its own folder.
 */
export class StaticFiles {
  /** sirv's server for the folder, made from its files as they were when its index.html was last written. */
  private listed: { serve: ReturnType<typeof sirv>; index: number } | null = null;
  /** index.html with a tag in its head (`serve`'s `head`), made again when index.html changes. */
  private headed: { index: number; head: string; html: Buffer } | null = null;
  /**
   * Files compressed for browsers elsewhere (0911), by path and encoding, as the file was when compressed (its time and
   * size): each compressed once, as first asked for, and kept while the host runs. A compression under way is shared.
   */
  private readonly compressed: Compressed = new Map();

  constructor(readonly root: string | undefined) {}

  /**
   * A file of the folder for a request, or index.html. `head`, where given, goes into index.html's head wherever it is
   * served (0402: whose page it is, on a device several people use).
   */
  serve(req: IncomingMessage, res: ServerResponse, head?: string): boolean {
    notFramed(res);
    const root = this.root;
    if (!root) {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('Kuraa host. Open the web client and point it at this URL.');
      return true;
    }
    try {
      decodeURIComponent(requestUrl(req)?.pathname ?? '');
    } catch {
      res.writeHead(400);
      res.end('Bad path');
      return true;
    }
    const base = resolve(root);
    const index = statSync(join(base, 'index.html'), { throwIfNoEntry: false });
    if (!index?.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return true;
    }
    if (head && servesIndex(base, req)) {
      let h = this.headed;
      if (h?.index !== index.mtimeMs || h.head !== head) {
        const html = readFileSync(join(base, 'index.html'), 'utf8');
        const at = html.indexOf('</head>');
        h = { index: index.mtimeMs, head, html: Buffer.from(at < 0 ? head + html : html.slice(0, at) + head + html.slice(at)) };
        this.headed = h;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-length': h.html.length });
      res.end(req.method === 'HEAD' ? undefined : h.html);
      return true;
    }
    if (servedCompressed(this.compressed, base, req, res)) return true;
    let s = this.listed;
    if (s?.index !== index.mtimeMs) {
      s = { serve: sirv(base, { single: true, etag: true, setHeaders: cacheFor }), index: index.mtimeMs };
      this.listed = s;
    }
    const url = requestUrl(req);
    if (url && keptForGood(url.pathname, url.search)) NAMED_BY_CONTENT.add(res);
    s.serve(req, res, () => {
      res.writeHead(404);
      res.end('Not found');
    });
    return true;
  }
}

/** Files compressed, by path and encoding, as each was when compressed (its time and size). */
type Compressed = Map<string, { mtimeMs: number; size: number; body: Promise<Buffer> }>;

/**
 * Whether it is sending a file of the folder compressed (0911): a script, a style or the like, to a browser elsewhere
 * that takes Brotli or gzip. Otherwise sirv sends it as it is.
 */
function servedCompressed(cache: Compressed, base: string, req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const url = requestUrl(req);
  if (!url) return false;
  const type = COMPRESSIBLE[extname(url.pathname).toLowerCase()];
  const encoding = type ? encodingFor(req) : null;
  if (!type || !encoding || fromThisComputer(req)) return false;
  const path = decodeURIComponent(url.pathname);
  const file = resolve(base, `.${path}`);
  // Within the folder, never a dotfile (as sirv serves it).
  if (!file.startsWith(base + sep) || path.split('/').some((part) => part.startsWith('.'))) return false;
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size < COMPRESS_FROM) return false;
  const tag = `W/"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}-${encoding}"`;
  const headers: Record<string, string> = {
    'content-type': type,
    'cache-control': keptForGood(url.pathname, url.search) ? 'public, max-age=31536000, immutable' : 'no-cache',
    vary: 'accept-encoding',
    etag: tag,
  };
  if (req.headers['if-none-match'] === tag) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }
  const key = `${file}\0${encoding}`;
  let kept = cache.get(key);
  if (!kept || kept.mtimeMs !== stat.mtimeMs || kept.size !== stat.size) {
    // Quick enough to wait for on a first visit (some 80 ms for the 3 MB of the page's main script), small enough to keep.
    const body = readFile(file).then((raw) =>
      encoding === 'br'
        ? brotli!(raw, { params: { [zlibModule.constants.BROTLI_PARAM_QUALITY]: 6, [zlibModule.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
        : gzipped!(raw, { level: 6 }),
    );
    kept = { mtimeMs: stat.mtimeMs, size: stat.size, body };
    cache.set(key, kept);
    body.catch(() => cache.delete(key));
  }
  kept.body.then(
    (body) => {
      res.writeHead(200, { ...headers, 'content-encoding': encoding, 'content-length': String(body.length) });
      res.end(req.method === 'HEAD' ? undefined : body);
    },
    () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    },
  );
  return true;
}

/** Whether sirv would answer with index.html: a GET or HEAD for no file of the folder's, with no extension (single mode). */
function servesIndex(base: string, req: IncomingMessage): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const path = decodeURIComponent(requestUrl(req)?.pathname ?? '/');
  if (path === '/' || path === '/index.html') return true;
  if (extname(path)) return false;
  const file = resolve(base, `.${path}`);
  return !(file.startsWith(base + sep) && statSync(file, { throwIfNoEntry: false })?.isFile());
}
