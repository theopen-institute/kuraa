// The built web client's files, as a host on its own, a hub and a server's web serve them (0792 R4): each keeps its
// own StaticFiles for its folder, and what sirv listed of it, in place of caches shared by the whole process.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import sirv from 'sirv';
import { requestUrl } from './http-core.js';

/** How long a file of the web client is kept by the browser: those Vite names by their content (assets/) for good, the rest asked again. */
function cacheFor(res: ServerResponse, pathname: string): void {
  res.setHeader('cache-control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  // The render page and its worker (0300), which a worker takes from its own headers, not from the page.
  if (pathname === '/render.html' || /^\/assets\/render-worker-[\w-]+\.js$/.test(pathname)) res.setHeader('content-security-policy', RENDER_PAGE_CSP);
}

/**
 * The render page's policy (0300; render.html says the same): WebAssembly compiled, workers of its own, its host to
 * connect to and nothing else.
 */
export const RENDER_PAGE_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' ws://127.0.0.1:* ws://localhost:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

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

  constructor(readonly root: string | undefined) {}

  /**
   * A file of the folder for a request, or index.html. `head`, where given, goes into index.html's head wherever it is
   * served (0402: whose page it is, on a device several people use).
   */
  serve(req: IncomingMessage, res: ServerResponse, head?: string): boolean {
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
    let s = this.listed;
    if (s?.index !== index.mtimeMs) {
      s = { serve: sirv(base, { single: true, etag: true, setHeaders: cacheFor }), index: index.mtimeMs };
      this.listed = s;
    }
    s.serve(req, res, () => {
      res.writeHead(404);
      res.end('Not found');
    });
    return true;
  }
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
