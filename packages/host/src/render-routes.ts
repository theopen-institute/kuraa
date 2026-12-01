// The HTTP routes for rendering documents (renders.ts), added to http.ts's
// table. Searching is @kuraa/search's (0124), on its own routes.
import { statSync } from 'node:fs';
import { basename } from 'node:path';
import type { Context, Route } from './http.js';
import { z } from 'zod';
import { readChecked, send } from './http.js';
import { body, checked, given, opaque, personOf } from './input.js';
import { HttpError } from './errors.js';
import { bookName, FORMAT_ID, type RenderFormat } from './renders.js';
import { STANDARD_FORMATS } from '@kuraa/run-kit';
import { MAX_DRAWING } from '@kuraa/editor-kit/drawing';
import type { Json } from '@kuraa/feature-kit';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

/** A document's comments put into its Word render (0216), as the annotations feature gives them: bounded, as any request is. */
const Comments = z.array(z.object({
  quote: z.object({ exact: z.string().min(1).max(20_000), prefix: z.string().max(200).optional(), suffix: z.string().max(200).optional() }).nullable(),
  by: z.string().max(200),
  text: z.string().max(20_000),
  highlightOnly: z.boolean().optional(),
  replies: z.array(z.object({ by: z.string().max(200), text: z.string().max(20_000) })).max(500),
})).max(2_000).optional();


/** A document's path, or a folder's to compile it (0093): ending in `/`, the top level `/`. */
const pathOf = (c: Context, asked: unknown) => {
  const v = checked(given('path'), asked);
  if (!v.endsWith('/')) return c.host.relPath(v);
  if (v === '/') return '/';
  const folder = c.host.relPath(v.replace(/\/+$/, ''));
  if (!folder || !statSync(c.host.resolvePath(folder), { throwIfNoEntry: false })?.isDirectory()) throw new HttpError(404, 'No such folder');
  return `${folder}/`;
};

/**
 * A render asked for: what of, as what, by whom, how a folder is compiled (0093, 0106; an object, else as Compile does
 * by default), and the comments a document's Word render puts in (0216), as a device is sent them (0181).
 */
const RenderIn = body({ path: opaque, format: opaque, by: opaque, compile: z.record(z.string(), z.unknown()).catch({}), comments: Comments });

/** How a folder is compiled, as asked: the body's `compile`, passed as it is to the feature that compiles folders (0126). */
const compileOf = (path: string, compile: Record<string, unknown>): Json | undefined => (path.endsWith('/') ? (compile as Json) : undefined);

// Kuraa's own formats, or one a renderer here describes (0196, step 9): which a document renders to, its renderers say.
const Format = z.string({ error: 'Not a format: html, docx, pdf, epub, or one a renderer here makes' }).regex(FORMAT_ID, { error: 'Not a format: html, docx, pdf, epub, or one a renderer here makes' });
const formatOf = (v: unknown): RenderFormat => checked(Format, v);

/** A block's drawing sent to be kept (0196, step 12): what it was drawn from, by what, and the drawing. */
const DrawingIn = body({
  language: z.string({ error: 'A drawing says its block\'s language' }).max(40),
  text: z.string({ error: 'A drawing says its block\'s text' }).max(1024 * 1024),
  renderer: z.string({ error: 'A drawing says what drew it' }).max(200),
  version: z.string({ error: 'A drawing says its renderer\'s version' }).max(100),
  svg: z.string({ error: 'A drawing is SVG' }).max(MAX_DRAWING, { error: 'The drawing is too large to keep' }),
});

/** What a rendered page may do if opened on its own: show itself, nothing more (no scripts, no requests). */
const RENDER_CSP = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline' data:; font-src data:; media-src data:";

// Rendering documents to HTML, Word, PDF and EPUB, where code runs; outputs are kept in .git/kuraa/renders.
export const renderRoutes: Route[] = [
  route('GET', '/api/renders', async (c) => send(c.res, 200, await c.host.renders.info(pathOf(c, c.q.get('path'))))),

  route('POST', '/api/renders', async (c) => {
    const b = await readChecked(c.req, RenderIn);
    const path = pathOf(c, b.path);
    const { state } = await c.host.renders.render(path, formatOf(b.format), personOf(b.by), compileOf(path, b.compile), b.comments);
    send(c.res, state.state === 'failed' ? 422 : 202, state);
  }),

  route('GET', '/api/renders/file', async (c) => {
    const path = pathOf(c, c.q.get('path'));
    const format = formatOf(c.q.get('format'));
    const bytes = await c.host.renders.output(path, format);
    if (!bytes) throw new HttpError(404, 'Not rendered yet');
    // Named and sent as its format says (0196, step 9): Kuraa's own, or as its renderer describes it.
    const info = c.host.renders.formatInfo(path, format) ?? STANDARD_FORMATS.find((f) => f.id === format) ?? { extension: `.${format}`, mediaType: 'application/octet-stream' };
    const name = `${path.endsWith('/') ? bookName(path) : basename(path).replace(/\.[^.]*$/, '')}${info.extension}`;
    c.res.writeHead(200, {
      'content-type': info.mediaType, 'content-length': bytes.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      ...(/^text\/html\b/i.test(info.mediaType) ? { 'content-security-policy': RENDER_CSP } : {}),
    });
    c.res.end(bytes);
  }),

  // A block's drawing, drawn in a page, kept for renders (0196, step 12): checked again here, refused saying why.
  route('POST', '/api/drawings', async (c) => {
    const b = await readChecked(c.req, DrawingIn);
    const r = await c.host.drawings.keep(b);
    if ('problem' in r) throw new HttpError(422, r.problem);
    send(c.res, 200, r);
  }),

  // The files the latest output was made from, put together as they were (0081), as a zip.
  route('GET', '/api/renders/made-from', async (c) => {
    const path = pathOf(c, c.q.get('path'));
    const format = formatOf(c.q.get('format'));
    const made = await c.host.renders.madeFrom(path, format);
    if (!made) throw new HttpError(404, 'This render does not say what it was made from: render it again.');
    const name = `${basename(path).replace(/\.[^.]*$/, '')}-${format}-made-from`;
    const bytes = await c.host.madeFromZip(made, name);
    c.res.writeHead(200, {
      'content-type': 'application/zip', 'content-length': bytes.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${name}.zip`)}`,
    });
    c.res.end(bytes);
  }),
];
