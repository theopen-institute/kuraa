// The HTTP routes for rendering documents (renders.ts), served from their definitions (core-routes' RENDERS and
// DRAWINGS: 0831 R10e), added to http.ts's table. Searching is @kuraa-writer/search's (0124), on its own routes.
import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import type { Context, Route } from './http-core.js';
import { z } from 'zod';
import { PART_BODY, SENT, servedBy, withStatus } from './http-core.js';
import { DRAWINGS, RENDERS } from '@kuraa-writer/core-routes';
import type { HostPorts } from './host-ports.js';
import { body, checked, given, opaque, personOf } from './input.js';
import { HttpError } from './base/errors.js';
import { absent } from './base/files.js';
import { bookName, Comments, FORMAT_ID, type RenderFormat } from './renders.js';
import { STANDARD_FORMATS, type MadeFrom } from '@kuraa-writer/run-kit';
import { MAX_DRAWING } from '@kuraa-writer/drawing-check';
import type { Json } from '@kuraa-writer/feature-kit';
import { create as contentDisposition } from 'content-disposition';

/** A core route served from its definition (0831 R10e), answering through the host's ports. */
const served = servedBy<HostPorts>();

/** A document's path, or a folder's to compile it (0093): ending in `/`, the top level `/`. */
const pathOf = async (c: Pick<Context, 'host'>, asked: unknown): Promise<string> => {
  const v = checked(given('path'), asked);
  if (!v.endsWith('/')) return c.host.relPath(v);
  if (v === '/') return '/';
  const folder = c.host.relPath(v.replace(/\/+$/, ''));
  if (!folder || !(await stat(c.host.resolvePath(folder)).catch((e) => absent(e, undefined)))?.isDirectory()) throw new HttpError(404, 'No such folder');
  return `${folder}/`;
};

/** How a folder is compiled, as sent (any JSON, 0106): an object, else none said. */
const CompileIn = z.record(z.string(), z.unknown()).catch({});

/**
 * A render asked for: what of, as what, by whom, how a folder is compiled (0093, 0106; an object, else as Compile does
 * by default), the comments a document's Word render puts in (0216), as a device is sent them (0181), or whose of those the workspace holds on it (1118), and the name its
 * file gives as its author where it names none (0458: the person's own, if they chose to; else none, as before).
 */
const RenderIn = body({ path: opaque, format: opaque, by: opaque, compile: z.unknown().optional().transform((v) => CompileIn.parse(v)), comments: z.union([z.enum(['everyone', 'mine']), Comments]), author: z.string().max(400).optional().catch(undefined) });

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

/** The most a render's request may be (0831 R4): a document's comments come with it, for its Word render (0216). */
const RENDER_BODY = 16 * 1024 * 1024;

/** What a rendered page may do if opened on its own: show itself, nothing more (no scripts, no requests). */
const RENDER_CSP = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline' data:; font-src data:; media-src data:";

// Rendering documents to HTML, Word, PDF and EPUB, where code runs; outputs are kept in .git/kuraa/cache/renders.
/** The files an output was made from, put together as they were (0081), sent as a zip of that name. */
export async function sendMadeFrom(c: Pick<Context<HostPorts>, 'host' | 'res'>, made: MadeFrom, name: string): Promise<typeof SENT> {
  const bytes = await c.host.madeFromZip(made, name);
  c.res.writeHead(200, {
    'content-type': 'application/zip', 'content-length': bytes.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    'content-disposition': contentDisposition(`${name}.zip`),
  });
  c.res.end(bytes);
  return SENT;
}

export const renderRoutes: Route[] = [
  served(RENDERS.info, async (c) => c.host.renders.info(await pathOf(c, c.q.get('path')))),

  served(RENDERS.render, { body: { max: RENDER_BODY } }, async (c) => {
    const b = await c.body(RenderIn);
    const path = await pathOf(c, b.path);
    const comments = typeof b.comments === 'string' ? await c.host.commentsOf(path, b.comments) : b.comments;
    const { state } = await c.host.renders.render(path, formatOf(b.format), personOf(b.by), compileOf(path, b.compile), comments, undefined, b.author);
    return withStatus(state.state === 'failed' ? 422 : 202, state);
  }),

  served(RENDERS.file, async (c) => {
    const path = await pathOf(c, c.q.get('path'));
    const format = formatOf(c.q.get('format'));
    const bytes = await c.host.renders.output(path, format);
    if (!bytes) throw new HttpError(404, 'Not rendered yet');
    // Named and sent as its format says (0196, step 9): Kuraa's own, or as its renderer describes it.
    const info = c.host.renders.formatInfo(path, format) ?? STANDARD_FORMATS.find((f) => f.id === format) ?? { extension: `.${format}`, mediaType: 'application/octet-stream' };
    const name = `${path.endsWith('/') ? bookName(path) : basename(path).replace(/\.[^.]*$/, '')}${info.extension}`;
    c.res.writeHead(200, {
      'content-type': info.mediaType, 'content-length': bytes.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
      'content-disposition': contentDisposition(name),
      ...(/^text\/html\b/i.test(info.mediaType) ? { 'content-security-policy': RENDER_CSP } : {}),
    });
    c.res.end(bytes);
    return SENT;
  }),

  // A block's drawing, drawn in a page, kept for renders (0196, step 12): checked again here, refused saying why.
  served(DRAWINGS.keep, { body: { max: PART_BODY } }, async (c) => {
    const r = await c.host.drawings.keep(await c.body(DrawingIn));
    if ('problem' in r) throw new HttpError(422, r.problem);
    return r;
  }),

  // The files the latest output was made from, put together as they were (0081), as a zip.
  served(RENDERS.madeFrom, async (c) => {
    const path = await pathOf(c, c.q.get('path'));
    const format = formatOf(c.q.get('format'));
    const made = await c.host.renders.madeFrom(path, format);
    if (!made) throw new HttpError(404, 'This render does not say what it was made from: render it again.');
    const name = `${basename(path).replace(/\.[^.]*$/, '')}-${format}-made-from`;
    return sendMadeFrom(c, made, name);
  }),
];
