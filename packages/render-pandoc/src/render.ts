// A Markdown document rendered by pandoc.wasm, and Typst for a PDF (decisions
// 0107, 0113), with nothing of the computer's open to either but what this
// render's scratch folder holds:
//
//   1. the document, copied into scratch/work, read by pandoc into its syntax
//      tree (JSON);
//   2. each file the tree refers to (images, in HTML too; the bibliography,
//      CSL, styles, a Word template, a cover), and the workspace's own
//      bibliography the host names (0195), asked of the host
//      (RendererContext.read: inside the workspace, no links, not .git, not
//      hidden from the document's readers) and copied in beside it, the tree
//      pointing at the copy; an image that cannot be had is its description;
//   3. the tree written to the format by pandoc, seeing scratch/work and
//      scratch/out alone;
//   4. for a PDF, Typst (typst.ts, WebAssembly, sealed: typst.ts) on what
//      pandoc wrote, given the copies and its own fonts and nothing else: no
//      file of the computer's, no package, nothing of Node's, so a document's
//      own Typst can do no more.
//
// pandoc and Typst run in the host, or are handed as jobs to where WebAssembly
// runs for a host that runs none (0300: programs.ts); this is the same either way.
import { appendFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join, posix, relative, resolve, sep } from 'node:path';
import type { RenderFormat, RenderRequest, RenderResult, RendererContext } from '@kuraa-writer/run-kit';
import { headerOf, headerOptions } from './header.js';
import { alignWordStyles, layOut, type LayoutFormat } from './layout.js';
import { applyLooks, lookWordHeadings, lookWordStyles } from './looks.js';
import { cropImages, cropWordImages, type PixelSize } from './crop.js';
import { imageSize } from 'image-size';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Programs } from './programs.js';
import { resolveLinks } from './links.js';
import { chunksAsClasses, placeDrawings } from './drawings.js';
import { putComments, type CommentsPut } from './sent-comments.js';

const NAMES: Record<RenderFormat, string> = { html: 'HTML', docx: 'Word', pdf: 'PDF', epub: 'EPUB' };
/** What a render's log keeps. */
const MAX_LOG = 400_000;

const inside = (root: string, p: string) => p === root || p.startsWith(root.endsWith(sep) ? root : root + sep);
const toPosix = (p: string) => p.split(sep).join('/');

type Node = { t?: string; c?: unknown };

/** Every object in pandoc's JSON, depth first. */
function each(v: unknown, fn: (n: Node) => void): void {
  if (Array.isArray(v)) for (const x of v) each(x, fn);
  else if (v && typeof v === 'object') {
    fn(v as Node);
    for (const x of Object.values(v)) each(x, fn);
  }
}

/** A reference that is not a file here: a web address, data. */
const notAFile = (ref: string) => /^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith('//') || ref.startsWith('#');

export async function renderMarkdown(ctx: RendererContext, req: RenderRequest, programs: Programs): Promise<RenderResult> {
  const deadline = Date.now() + ctx.timeLimitMs;
  const left = () => Math.max(1000, deadline - Date.now());
  // One of Kuraa's own formats, the only ones it renders to (its `formats`).
  const ext = req.format as LayoutFormat;
  const work = join(ctx.scratch, 'work');
  const out = join(ctx.scratch, 'out');
  const logFile = join(ctx.scratch, 'render.log');
  await Promise.all([mkdir(work, { recursive: true }), mkdir(out, { recursive: true })]);
  await writeFile(logFile, '');
  const notes: string[] = [];
  const log = async () => {
    const text = (await readFile(logFile, 'utf8').catch(() => '')).trim();
    return text.length > MAX_LOG ? `…\n${text.slice(-MAX_LOG)}` : text;
  };

  // The document, in the workspace or (a book joined from several: 0093) made by the host beside the files it names.
  const workspace = resolve(ctx.workspace);
  const input = resolve(req.input);
  // Made by the host in this render's scratch (which may itself be inside the workspace, in .git), or a document of the workspace.
  const fromWorkspace = !inside(resolve(ctx.scratch), input) && inside(workspace, input);
  const own = dirname(input);
  const text = await readFile(input, 'utf8');
  const key = fromWorkspace ? `ws/${toPosix(relative(workspace, input))}` : `in/${basename(input)}`;
  await mkdir(dirname(join(work, key)), { recursive: true });
  // Blocks drawn that are written as chunks (```{mermaid}) read as blocks (0196, step 12).
  await writeFile(join(work, key), chunksAsClasses(text, req.drawings));

  /** A file it refers to, copied in: where pandoc sees the copy, or null. */
  const provided = new Map<string, Promise<string | null>>();
  const provide = (ref: string): Promise<string | null> => {
    if (!provided.has(ref)) provided.set(ref, (async () => {
      if (notAFile(ref)) return null;
      let decoded = ref;
      try {
        decoded = decodeURI(ref);
      } catch { /* as it is */ }
      for (const dir of [own, ...(req.resources ?? []).map((r) => resolve(r))]) {
        for (const name of new Set([ref, decoded])) {
          const abs = resolve(dir, name);
          let bytes: Buffer | null;
          let to: string;
          if (!fromWorkspace && inside(own, abs) && abs !== own) {
            // Beside a joined book: what the host put there (a template, a cover), as plain files.
            const st = await lstat(abs).catch(() => null);
            bytes = st?.isFile() ? await readFile(abs) : null;
            to = `in/${toPosix(relative(own, abs))}`;
          } else if (inside(workspace, abs) && abs !== workspace) {
            const rel = toPosix(relative(workspace, abs));
            bytes = await ctx.read(rel);
            to = `ws/${rel}`;
          } else continue;
          if (!bytes) continue;
          await mkdir(dirname(join(work, to)), { recursive: true });
          await writeFile(join(work, to), bytes);
          return `/work/${to}`;
        }
      }
      return null;
    })());
    return provided.get(ref)!;
  };

  /** A workspace file the host names (0195: the workspace's own bibliography), copied in as provide() copies what the document names. */
  const provideOwn = async (path: string): Promise<string | null> => {
    const abs = resolve(path);
    if (!inside(workspace, abs) || abs === workspace) return null;
    const rel = toPosix(relative(workspace, abs));
    const bytes = await ctx.read(rel);
    if (!bytes) return null;
    await mkdir(dirname(join(work, 'ws', rel)), { recursive: true });
    await writeFile(join(work, 'ws', rel), bytes);
    return `/work/ws/${rel}`;
  };

  const pandoc = async (args: string[]) => {
    await appendFile(logFile, `pandoc ${args.join(' ')}\n`);
    const r = await programs.pandoc(args, { scratch: ctx.scratch, log: logFile, timeLimitMs: left(), signal: ctx.signal });
    if (r.stopped) return r.stopped;
    if (r.code !== 0) {
      const said = (await log()).split('\n').filter((l) => l.trim() && !/^\[WARNING\]/.test(l) && !l.startsWith('pandoc /'));
      return `pandoc: ${said.at(-1) ?? `it stopped with status ${r.code}`}`;
    }
    return null;
  };

  // 1. The document as pandoc's tree.
  ctx.status('Reading the document…');
  const read = await pandoc([`/work/${key}`, '-f', 'markdown', '-t', 'json', '-o', '/out/tree.json']);
  if (read) return { ok: false, message: `The document could not be rendered: ${read}`, log: await log() };
  const tree = JSON.parse(await readFile(join(out, 'tree.json'), 'utf8')) as unknown;

  // Links the host resolved (0182: documents by their ids): where each goes, or its words alone.
  resolveLinks(tree, req.links);

  // Blocks drawn by block renderers (0196, step 12), the host's in scratch: copied in beside the document, each in
  // place of its block.
  const drawn = new Map<string, string>();
  for (const d of req.drawings ?? []) {
    const from = resolve(ctx.scratch, d.file);
    if (!inside(resolve(ctx.scratch), from)) continue;
    const name = `drawings/${basename(from)}`;
    const bytes = await readFile(from).catch(() => null);
    if (!bytes) continue;
    await mkdir(join(work, 'drawings'), { recursive: true });
    await writeFile(join(work, name), bytes);
    drawn.set(d.file, `/work/${name}`);
  }
  placeDrawings(tree, (req.drawings ?? []).filter((d) => drawn.has(d.file)), (d) => drawn.get(d.file)!);

  // A document's comments, as Word's own (0216, 0242), each on its words in the tree.
  let commented: CommentsPut | undefined;
  if (req.comments && ext === 'docx') commented = putComments(tree as { blocks: [] }, req.comments);

  // 2. What it refers to, copied in; the tree pointing at the copies.
  const images: Node[] = [];
  const raws: Node[] = [];
  each(tree, (n) => {
    if (n.t === 'Image') images.push(n);
    else if ((n.t === 'RawBlock' || n.t === 'RawInline') && Array.isArray(n.c) && n.c[0] === 'html') raws.push(n);
  });
  const missing = new Set<string>();
  for (const n of images) {
    const c = n.c as [unknown, unknown, [string, string]];
    const target = c[2]?.[0] ?? '';
    // Data, or a block's drawing copied in above.
    if (target.startsWith('data:') || [...drawn.values()].includes(target)) continue;
    const at = await provide(target);
    if (at) c[2][0] = at;
    else {
      // Its description in its place: pandoc here fetches nothing else.
      missing.add(target);
      n.t = 'Span';
      n.c = [c[0], c[1]];
    }
  }
  for (const n of raws) {
    const c = n.c as [string, string];
    const refs = [...c[1].matchAll(/\b(src|href)\s*=\s*(["'])([^"']+)\2/gi)].map((m) => m[3]!);
    for (const ref of new Set(refs)) {
      const at = await provide(ref);
      if (at) c[1] = c[1].split(ref).join(at);
    }
  }
  // Files the header names are given as flags, pointing at the copies: pandoc is not to look for them itself.
  const meta = (tree as { meta?: Record<string, unknown> }).meta;
  if (meta) for (const k of ['bibliography', 'csl', 'css', 'reference-doc', 'cover-image']) delete meta[k];
  // Images placed and columns side by side, as the format can have them (0130).
  layOut(tree as { blocks?: [] }, ext);
  // Text colours, backgrounds and alignment, as the format can have them (0439).
  applyLooks(tree as { blocks?: [] }, ext);
  // Images cropped (0448) and turned (0449), the picture kept as it is, as the format can have it.
  const uncropped = await cropImages(tree, ext, async (src) => {
    const bytes = src.startsWith('/work/') ? await readFile(join(work, src.slice('/work/'.length))).catch(() => null)
      : /^data:[^,]*;base64,/i.test(src) ? Buffer.from(src.slice(src.indexOf(',') + 1), 'base64') : null;
    return bytes ? pixelSize(bytes) : null;
  });
  if (uncropped) notes.push(`${uncropped === 1 ? 'An image' : `${uncropped} images`} could not be cropped or turned, as ${uncropped === 1 ? 'its size' : 'their sizes'} could not be read, and ${uncropped === 1 ? 'is shown as it is' : 'are shown as they are'}.`);
  if (missing.size) notes.push(`${missing.size === 1 ? 'An image' : `${missing.size} images`} could not be found in the workspace, and ${missing.size === 1 ? 'its description is' : 'their descriptions are'} shown instead: ${[...missing].slice(0, 5).join(', ')}${missing.size > 5 ? ', …' : ''}.`);
  await writeFile(join(out, 'tree.json'), JSON.stringify(tree));

  const header = headerOf(text);
  const o = headerOptions(header, req.format);
  const files = async (flag: string, refs: string[]) => {
    const got: string[] = [];
    for (const ref of refs) {
      const at = await provide(ref);
      if (at) got.push(`${flag}=${at}`);
      else notes.push(`${ref}, which the header names, could not be found in the workspace, and was left out.`);
    }
    return got;
  };
  const stem = basename(input).replace(/\.[^.]*$/, '');
  const args = ['/out/tree.json', '-f', 'json', '--standalone', '--citeproc', `--resource-path=/work/${posix.dirname(key)}`];
  // The workspace's own bibliography first (0195), then the header's: a key both hold is the header's file's.
  for (const b of req.bibliography ?? []) {
    const at = await provideOwn(b);
    if (at) args.push(`--bibliography=${at}`);
  }
  args.push(...await files('--bibliography', o.bibliography));
  if (o.csl) args.push(...await files('--csl', [o.csl]));
  if (o.toc) args.push('--toc');
  if (o.numbered) args.push('--number-sections');
  if (ext === 'html') {
    args.push('--embed-resources', '--math-method=mathml', ...await files('--css', o.css));
    if (!o.titled) args.push(`--metadata=pagetitle:${stem}`);
  }
  if (ext === 'docx' && o.referenceDoc) args.push(...await files('--reference-doc', [o.referenceDoc]));
  if (ext === 'epub') {
    args.push('--math-method=mathml');
    if (!o.titled) args.push(`--metadata=title:${stem}`);
    if (o.cover) args.push(...await files('--epub-cover-image', [o.cover]));
  }
  args.push(...(ext === 'pdf' ? ['-t', 'typst', '-o', '/out/document.typ'] : ['-o', `/out/document.${ext}`]));

  // 3. Written to the format.
  ctx.status(ext === 'pdf' ? 'Writing it for Typst…' : `Writing ${NAMES[ext]}…`);
  const wrote = await pandoc(args);
  if (wrote) return { ok: false, message: `The document could not be rendered: ${wrote}`, log: await log() };

  // Word: the placement styles pandoc made, aligned; the looks' styles given their colours and alignment, and headings
  // theirs (0439).
  if (ext === 'docx') await alignWordFile(join(out, 'document.docx'));

  // 4. A PDF: Typst, on what pandoc wrote.
  if (ext === 'pdf') {
    if (!programs.typst) return { ok: false, message: 'Making a PDF needs Typst, which is not on this computer. Render to HTML, Word or EPUB instead.', log: await log() };
    if (o.latex) notes.push(`The header asks for ${o.latex}; PDFs are made with LaTeX only where code runs (Podman), which is not here, so this one was made with Typst: settings only LaTeX understands were left out.`);
    // Tables across pages: pandoc puts each table in a figure, which Typst keeps whole, so a table longer than what is
    // left of a page went to the next, leaving its heading alone, and one longer than a page ran off its bottom.
    const typ = join(out, 'document.typ');
    await writeFile(typ, `#show figure.where(kind: table): set block(breakable: true)\n\n${await readFile(typ, 'utf8')}`);
    ctx.status('Making the PDF…');
    const typst = await programs.typst({ scratch: ctx.scratch, timeLimitMs: left(), signal: ctx.signal });
    await writeFile(logFile, `${await readFile(logFile, 'utf8')}\n${typst.said}`);
    if (!typst.ok) return { ok: false, message: `The document could not be rendered: ${typst.message}`, log: await log() };
  }
  return { ok: true, output: `out/document.${ext}`, message: [`Rendered to ${NAMES[ext]}.`, ...notes].join(' '), log: await log(), ...(commented ? { comments: commented } : {}) };
}

/**
 * A Word file with its placement styles aligned (layout.ts), its looks' styles given their look and its headings
 * their alignment (looks.ts), if pandoc made any, and its images cropped by Word's own crop (crop.ts).
 */
async function alignWordFile(file: string): Promise<void> {
  const files = unzipSync(new Uint8Array(await readFile(file)));
  let changed = false;
  for (const [name, bytes] of Object.entries(files)) {
    if (!/^word\/[^/]+\.xml$/.test(name)) continue;
    const before = strFromU8(bytes);
    const after = name === 'word/styles.xml' ? lookWordStyles(alignWordStyles(before)) : lookWordHeadings(cropWordImages(before));
    if (after === before) continue;
    files[name] = strToU8(after);
    changed = true;
  }
  if (changed) await writeFile(file, zipSync(files, { level: 6 }));
}

/** A picture's size in pixels as it is shown (a JPEG turned on its side by its orientation, the other way), or null. */
function pixelSize(bytes: Uint8Array): PixelSize | null {
  try {
    const got = imageSize(bytes);
    if (!got.width || !got.height) return null;
    return (got.orientation ?? 1) >= 5 ? { width: got.height, height: got.width } : { width: got.width, height: got.height };
  } catch {
    return null;
  }
}

/** The LaTeX engine a document's header asks for, if any, for a PDF. */
export async function latexAsked(input: string): Promise<string | null> {
  const text = await readFile(input, 'utf8').catch(() => '');
  return headerOptions(headerOf(text), 'pdf').latex;
}
