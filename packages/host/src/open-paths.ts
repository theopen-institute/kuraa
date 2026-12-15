// What a hub, or a workspace's host, answers without its access code (0792 A5): a short list, each saying why, read
// before anything else. The code is asked of every other request before any route is chosen, so a route added anywhere
// is behind it; nothing reaches a route by falling past a chain of checks. Each open path is answered by what it names
// alone (a file of the page's, of a component's, of a download's, a program of the render page's), never by a route.
// The lists themselves are the hub's (hub-routes.ts, HUB_OPEN) and a host's (http.ts, HOST_OPEN).
import { statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve, sep } from 'node:path';

/** A request answered without the access code. */
export interface OpenPath<C> {
  /** Why it needs none: what it serves, and why that is anyone's to have. */
  why: string;
  /** Whether a request is this one, by its method and its path (as asked, not decoded). */
  is(method: string, path: string, c: C): boolean;
  /** Its answer: the file it names, or not found. */
  serve(c: C): Promise<void> | void;
}

/** The open path a request is, if it is one. */
export function openPathOf<C>(list: readonly OpenPath<C>[], method: string, path: string, c: C): OpenPath<C> | undefined {
  return list.find((o) => o.is(method, path, c));
}

/** Reading, which is all an open path answers: what a browser asks as it loads a file. */
export const READS: ReadonlySet<string> = new Set(['GET', 'HEAD']);

/** A component's client half's file (component-packages.ts, serveComponentFile). */
export const COMPONENT_FILE = /^\/components\/[^/]+\/[^/]+\/.+$/;

/** A download's file pages load (downloads.ts, serveDownloadFile). */
export const DOWNLOAD_FILE = /^\/downloads\/[^/]+\/[^/]+$/;

/** The first names of the paths a host or a hub answers itself (`/w/<id>/…`, `/api/…`, `/git/…`): never the page's files. */
const API_PART: ReadonlySet<string> = new Set(['w', 'api', 'git']);

/**
 * Whether a path is one of the page's own files: `/` (the page), or a file its folder has, by name; never a dotfile, a
 * name with `..`, `\` or a NUL in it, nor anything outside the folder, nor under the hub's or a host's API (API_PART). Any other path, even one the page's server would
 * answer with index.html, asks the access code: a route added there is behind it.
 */
export function pageFile(root: string | undefined, path: string): boolean {
  if (path === '/') return true;
  if (!root) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return false;
  }
  const parts = decoded.split('/').slice(1);
  if (parts.some((p) => !p || p.startsWith('.') || p.includes('\\') || p.includes('\0'))) return false;
  // The hub's API, a workspace's, its git: the page has no file there, so none is looked for on the disk (it was, for
  // each of their requests: 0831 R8).
  if (API_PART.has(parts[0]!) || (parts[0] === 'hub' && parts[1] === 'api')) return false;
  const base = resolve(root);
  const file = resolve(base, ...parts);
  return file.startsWith(base + sep) && statSync(file, { throwIfNoEntry: false })?.isFile() === true;
}

/** A browser's question before a request that sends the code (CORS): it sends none itself, and is answered with nothing. */
export function preflight<C extends { res: ServerResponse }>(): OpenPath<C> {
  return {
    why: 'A browser asks it (CORS) before a request with the access code, and sends none with it; answered with nothing but which pages may ask (origins.ts)',
    is: (method) => method === 'OPTIONS',
    serve: ({ res }) => {
      res.writeHead(204);
      res.end();
    },
  };
}

/** Not found, in plain words, as the files' servers say it. */
export function notFound(res: ServerResponse): void {
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('Not found');
}

/** The request and its answer, which every open path's context has. */
export interface OpenAsked {
  req: IncomingMessage;
  res: ServerResponse;
}
