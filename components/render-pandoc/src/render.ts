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
import { mediaKind } from '@kuraa-writer/feature-kit/workspace';
import { writeWordThreads, type RenderFormat, type RenderRequest, type RenderResult, type RendererContext, type WordThread } from '@kuraa-writer/run-kit';
import { headerOf, headerOptions } from './header.js';
import { alignWordStyles, layOut, type LayoutFormat } from './layout.js';
import { applyLooks, lookWordHeadings, lookWordStyles } from './looks.js';
import { fixedThemeColours } from './word-theme.js';
import { cropImages, cropWordImages, type PixelSize } from './crop.js';
import { imageSize } from 'image-size';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Programs } from './programs.js';
import { resolveLinks } from './links.js';
import { chunksAsClasses, placeDrawings } from './drawings.js';
import { numberCrossrefs } from './crossrefs.js';
import { shapeBlocks } from './blocks.js';
import { contentsAfterFrontMatter, epubFrontMatter, placeFrontMatter, unlistFrontMatter } from './front-matter.js';
import { epubParts, numberLines, placeParts, TYPST_NUMBER_LINES, wordParts } from './parts.js';
import { CALLOUT_KINDS, readCallouts } from '@kuraa-writer/format-pandoc/contract';
import { epubAuthor, namesAuthor, typstAuthor, wordAuthor, xml } from './author.js';
import { putComments, type CommentsPut } from './sent-comments.js';
import { defaultStyle, fontFaces, NO_STYLE, readStyle, styleCss, stylePath, styleVariables, STYLE_FILE, STYLES_DIR, STYLES_FILE, type FontFace, type Style, type StyleSettings } from './style.js';
import { copyFaces, FACES_TOOL, facesHere, isFace, NEEDS_FACES, typstName } from './faces.js';
import { fontFace, fontKind } from './fonts.js';
import { FOOTER_PART, styleWordPage, styleWordStyles, withFooterRelationship, withFooterType } from './word-style.js';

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
  const text = req.text ?? (await readFile(input, 'utf8'));
  const key = fromWorkspace ? `ws/${toPosix(relative(workspace, input))}` : `in/${basename(input)}`;
  await mkdir(dirname(join(work, key)), { recursive: true });
  // Blocks written as chunks (```{r}, ```{mermaid}) read as blocks (0196, step 12; 1158).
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

  // A document's comments, as Word's own (0216, 0242), each on its words in the tree; a book's, each in its document's part (0999).
  let commented: Omit<CommentsPut, 'threads'> | undefined;
  let threads: WordThread[] = [];
  if (req.comments && ext === 'docx') ({ threads, ...commented } = putComments(tree as { blocks: [] }, req.comments, req.parts));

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
    // A video or sound plays in a page and an e-book; elsewhere, as a PDF everywhere, its words are in its place (1160).
    const media = mediaKind(target);
    if (media && (media === 'pdf' || (ext !== 'html' && ext !== 'epub'))) {
      n.t = 'Span';
      n.c = [c[0], (c[1] as unknown[]).length ? c[1] : [{ t: 'Str', c: posix.basename(target).replaceAll('%20', ' ') }]];
      continue;
    }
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
  const header = headerOf(text);
  const o = headerOptions(header, req.format);
  // Files the header names are given as flags, pointing at the copies: pandoc is not to look for them itself. Its
  // style is Kuraa's to read (0471), not a variable of pandoc's.
  const meta = ((tree as { meta?: Record<string, unknown> }).meta ??= {});
  // Its lists of figures and tables are Kuraa's too (0501): pandoc gave Word a second of each, empty (1115).
  for (const k of ['bibliography', 'csl', 'css', 'reference-doc', 'cover-image', 'style', 'lof', 'lot']) delete meta[k];
  // The style it takes (0471): its header's, else the workspace's default; its settings where the header has none.
  const style = await styleOf(ctx, header.style, fromWorkspace ? posix.dirname(toPosix(relative(workspace, input))).replace(/^\.$/, '') : '', ext, notes);
  const styled = style ? await styleInto(style, ext, { work, meta, read: ctx.read, copy: (p) => provideOwn(join(workspace, p)), notes }) : null;
  // The fonts a PDF is set in, those of Kuraa's own it names given to Typst (1159).
  if (ext === 'pdf') {
    const brought = (styled?.families ?? []).map((n) => n.toLowerCase());
    const kuraas = (name: string) => isFace(name) && !brought.includes(name.toLowerCase());
    const named = new Set<string>();
    const asTypst = (name: string) => (kuraas(name) ? (named.add(name), typstName(name)) : name);
    // pandoc's Typst calls the font for code `codefont`, where a header may name it as the other formats do.
    if ('monofont' in meta && !('codefont' in meta)) [meta.codefont, header.codefont] = [meta.monofont, header.monofont];
    for (const k of ['mainfont', 'codefont']) if (typeof header[k] === 'string' && k in meta && kuraas(header[k].trim())) meta[k] = { t: 'MetaString', c: asTypst(header[k].trim()) };
    if (styled) styled.variables = styled.variables.map((v) => v.replace(/^(--variable=(?:main|code)font:)(.*)$/, (_, at: string, name: string) => at + asTypst(name)));
    if (named.size) {
      if (facesHere()) await copyFaces([...named], join(work, 'fonts'));
      else if (!ctx.webAssembly) return { ok: false, message: NEEDS_FACES, log: await log(), needs: { tool: FACES_TOOL } };
      else notes.push(`${[...named].join(' and ')} ${named.size === 1 ? 'is' : 'are'} not on this device, so another font is in ${named.size === 1 ? 'its' : 'their'} place.`);
    }
  }
  // A book's front matter (1115) is not among its chapters: no heading in it is numbered.
  unlistFrontMatter(tree as { blocks?: [] });
  // Figures, tables, equations, sections and theorems numbered, and references to them made words (0501), before
  // citeproc, which would take `@fig-harbour` for a key, and before the layout, which lays an equation's number beside it.
  const crossrefs = numberCrossrefs(tree as { blocks?: [] }, { format: ext, lof: o.lof, lot: o.lot, byChapter: o.byChapter, words: o.crossref });
  if (crossrefs.unknown.length) notes.push(`Nothing in the document is labelled ${crossrefs.unknown.slice(0, 5).map((id) => `#${id}`).join(', ')}${crossrefs.unknown.length > 5 ? ', …' : ''}. ${crossrefs.unknown.length === 1 ? 'Its reference shows' : 'Their references show'} as ?@… .`);
  // Callouts, proofs and epigraphs (0498), before the looks, which colour a callout's title; the callout kinds the
  // workspace's components add among them (0906), as the host gives them, each checked as the editor checks it.
  const callouts = readCallouts(ctx.contributions?.(CALLOUT_KINDS) ?? [], typeof header.lang === 'string' ? header.lang : null);
  for (const p of callouts.problems) ctx.log(`${p.from}: its callout kind${p.name ? ` "${p.name}"` : ''} is not used: ${p.says}`);
  shapeBlocks(tree as { blocks?: [] }, ext, callouts);
  // Images placed and columns side by side, as the format can have them (0130).
  layOut(tree as { blocks?: [] }, ext);
  // A book's parts, and its headings' numbers on lines of their own (1116).
  const parts = placeParts(tree as { blocks?: [] }, ext);
  // Text colours, backgrounds and alignment, as the format can have them (0439).
  applyLooks(tree as { blocks?: [] }, ext);
  // Images cropped (0448) and turned (0449), the picture kept as it is, as the format can have it.
  const uncropped = await cropImages(tree, ext, async (src) => {
    const bytes = src.startsWith('/work/') ? await readFile(join(work, src.slice('/work/'.length))).catch(() => null)
      : /^data:[^,]*;base64,/i.test(src) ? Buffer.from(src.slice(src.indexOf(',') + 1), 'base64') : null;
    return bytes ? pixelSize(bytes) : null;
  });
  if (uncropped) notes.push(`${uncropped === 1 ? 'An image' : `${uncropped} images`} could not be cropped or turned.`);
  if (missing.size) notes.push(`${missing.size === 1 ? 'An image' : `${missing.size} images`} ${missing.size === 1 ? 'was' : 'were'} not found: ${[...missing].slice(0, 5).join(', ')}${missing.size > 5 ? ', …' : ''}.`);
  // A book's front matter (1115) between its title and its contents: put first here, the contents moved after it below.
  const front = placeFrontMatter(tree as { blocks?: [] }, ext);
  await writeFile(join(out, 'tree.json'), JSON.stringify(tree));

  const files = async (flag: string, refs: string[]) => {
    const got: string[] = [];
    for (const ref of refs) {
      const at = await provide(ref);
      if (at) got.push(`${flag}=${at}`);
      else notes.push(`${ref}, named in the header, was not found and was left out.`);
    }
    return got;
  };
  /** pandoc's own stylesheet for an EPUB, as this pandoc has it, asked of it (what it prints goes to a file of ours). */
  const epubDefaultCss = async (): Promise<string[]> => {
    const file = join(work, 'style', 'epub-default.css');
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, '');
    const r = await programs.pandoc(['--print-default-data-file', 'epub.css'], { scratch: ctx.scratch, log: file, timeLimitMs: left(), signal: ctx.signal });
    return r.code === 0 && (await readFile(file, 'utf8')).includes('{') ? ['/work/style/epub-default.css'] : [];
  };
  // The person exporting, where the document names no author itself (0458): in the file's details, never printed.
  const author = req.author && !namesAuthor(meta) ? req.author : null;
  const stem = basename(input).replace(/\.[^.]*$/, '');
  const args = ['/out/tree.json', '-f', 'json', '--standalone', '--citeproc', `--resource-path=/work/${posix.dirname(key)}`];
  // The workspace's own bibliography first (0195), then the header's: a key both hold is the header's file's.
  for (const b of req.bibliography ?? []) {
    const at = await provideOwn(b);
    if (at) args.push(`--bibliography=${at}`);
  }
  args.push(...await files('--bibliography', o.bibliography));
  if (o.csl) args.push(...await files('--csl', [o.csl]));
  // The header's say, else the style's (0471).
  if (o.toc ?? style?.settings.toc) args.push('--toc');
  if (o.numbered ?? style?.settings.numbered) args.push('--number-sections');
  if (styled) args.push(...styled.variables);
  if (ext === 'html') {
    // The header's stylesheets, else the style's; pandoc's own look under either.
    args.push('--embed-resources', '--math-method=mathml', ...(o.css.length ? await files('--css', o.css) : (styled?.css ?? []).map((c) => `--css=${c}`)));
    if (!o.titled) args.push(`--metadata=pagetitle:${stem}`);
    // As a variable, which only the page's head says; not where the header puts one in the head itself.
    if (author && !raws.some((n) => /<meta\s[^>]*name\s*=\s*["']?author\b/i.test((n.c as [string, string])[1]))) args.push(`--variable=author-meta:${xml(author)}`);
  }
  if (ext === 'docx') {
    if (o.referenceDoc) args.push(...await files('--reference-doc', [o.referenceDoc]));
    else if (styled?.referenceDoc) args.push(`--reference-doc=${styled.referenceDoc}`);
  }
  if (ext === 'epub') {
    args.push('--math-method=mathml');
    if (!o.titled) args.push(`--metadata=title:${stem}`);
    if (o.cover) args.push(...await files('--epub-cover-image', [o.cover]));
    if (styled) {
      // A stylesheet given takes the place of pandoc's own: the style's then, else pandoc's own asked of it, then the
      // style's settings and fonts; the header's stylesheets after, so they win.
      const base = styled.css.length ? styled.css : await epubDefaultCss();
      args.push(...(o.css.length ? [] : base).map((c) => `--css=${c}`), ...(styled.epubCss ? [`--css=${styled.epubCss}`] : []), ...await files('--css', o.css));
      args.push(...styled.fonts.map((f) => `--epub-embed-font=${f}`));
    } else args.push(...await files('--css', o.css));
  }
  args.push(...(ext === 'pdf' ? ['-t', 'typst', '-o', '/out/document.typ'] : ['-o', `/out/document.${ext}`]));

  // 3. Written to the format.
  ctx.status(ext === 'pdf' ? 'Writing it for Typst…' : `Writing ${NAMES[ext]}…`);
  const wrote = await pandoc(args);
  if (wrote) return { ok: false, message: `The document could not be rendered: ${wrote}`, log: await log() };

  // Word: the placement styles pandoc made, aligned; the looks' styles given their colours and alignment, and headings
  // theirs (0439); the style's settings, where no Word template is named, the template's look being Word's own (0471).
  if (ext === 'docx') {
    const styledWord = style && !o.referenceDoc && !styled?.referenceDoc ? style.settings : null;
    const left = await alignWordFile(join(out, 'document.docx'), styledWord, author, threads);
    if (left.length) notes.push(`Of the style, left out of Word: ${left.join('; ')}.`);
  }

  if (ext === 'epub' && (author || front || parts)) {
    const file = join(out, 'document.epub');
    const made = new Uint8Array(await readFile(file));
    const fronted = front ? epubFrontMatter(made) : made;
    const placed = parts ? epubParts(fronted) : fronted;
    await writeFile(file, (author && epubAuthor(placed, author)) || placed);
  }

  if (ext === 'html' && (front || parts)) {
    const file = join(out, 'document.html');
    await writeFile(file, numberLines(contentsAfterFrontMatter(await readFile(file, 'utf8'), 'html')));
  }

  // 4. A PDF: Typst, on what pandoc wrote.
  if (ext === 'pdf') {
    if (!programs.typst) return { ok: false, message: 'PDFs need Typst, which is not on this computer. Render to HTML, Word or EPUB instead.', log: await log() };
    if (o.latex) notes.push(`The header asks for ${o.latex}, which needs Podman. Made with Typst instead, without LaTeX-only settings.`);
    // Tables across pages: pandoc puts each table in a figure, which Typst keeps whole, so a table longer than what is
    // left of a page went to the next, leaving its heading alone, and one longer than a page ran off its bottom.
    const typ = join(out, 'document.typ');
    // Numbered as the other formats number them (0501), in words: Typst's own numbers for figures left out.
    const numbering = crossrefs.numbered ? '#set figure(numbering: none)\n' : '';
    // Its author first, so that one the style's template sets takes its place.
    await writeFile(typ, `${author ? typstAuthor(author) : ''}#show figure.where(kind: table): set block(breakable: true)\n${numbering}${parts ? TYPST_NUMBER_LINES : ''}\n${contentsAfterFrontMatter(await readFile(typ, 'utf8'), 'pdf')}`);
    ctx.status('Making the PDF…');
    const typst = await programs.typst({ scratch: ctx.scratch, timeLimitMs: left(), signal: ctx.signal });
    await writeFile(logFile, `${await readFile(logFile, 'utf8')}\n${typst.said}`);
    if (!typst.ok) return { ok: false, message: `The document could not be rendered: ${typst.message}`, log: await log() };
  }
  return { ok: true, output: `out/document.${ext}`, message: [`Rendered to ${NAMES[ext]}.`, ...notes].join(' '), log: await log(), ...(commented ? { comments: commented } : {}) };
}

/**
 * The style a document takes (0471): the one its header names (`style`, as written, from its folder `docFolder`), else
 * the workspace's default; null where it takes none, or the one it takes cannot be had or read (saying so in `notes`).
 */
async function styleOf(ctx: RendererContext, named: unknown, docFolder: string, format: RenderFormat, notes: string[]): Promise<Style | null> {
  // `style: none`: pandoc's own look, whatever the workspace's default (0471, step 3).
  if (typeof named === 'string' && named.trim() === NO_STYLE) return null;
  const at = stylePath(named, docFolder);
  if (named !== undefined && named !== null && !at) notes.push(`The header’s style, ${String(named)}, was not found and was left out.`);
  const byDefault = at ? null : defaultStyle((await ctx.read(STYLES_FILE))?.toString('utf8') ?? null);
  const where = at ?? (byDefault ? { id: byDefault, path: `${STYLES_DIR}/${byDefault}/${STYLE_FILE}` } : null);
  if (!where) return null;
  const which = where.id ?? where.path;
  const bytes = await ctx.read(where.path);
  if (!bytes) {
    notes.push(`The style ${which}, which ${at ? 'the header names' : 'the workspace takes by default'}, was not found. Rendered without it.`);
    return null;
  }
  const style = readStyle(bytes.toString('utf8'), format, where);
  if ('problem' in style) {
    notes.push(`The style ${which} could not be read: ${style.problem}. Rendered without it.`);
    return null;
  }
  notes.push(`Styled by ${style.name}.`);
  if (style.left.length) notes.push(`Of the style, left out: ${style.left.join('; ')}.`);
  return style;
}

/** What a style gives a render, its files copied in: pandoc's arguments and the copies' paths, as pandoc sees them. */
interface Styled {
  variables: string[];
  css: string[];
  referenceDoc: string | null;
  /** Fonts for an EPUB to embed. */
  fonts: string[];
  /** The families of the fonts it brings. */
  families: string[];
  /** The style's settings and fonts as an EPUB's stylesheet, if it has any. */
  epubCss: string | null;
}

/**
 * A style put into a render (0471): its files copied in (`copy`: a workspace path, to where pandoc sees the copy), its
 * fonts into work/fonts (which Typst is given with its own: typst.ts, jobs.ts), named in an HTML page's head
 * (`@font-face`, embedded with the rest) and in an EPUB's stylesheet; its settings as pandoc's variables where the
 * header (`meta`) has none of its own.
 */
async function styleInto(style: Style, format: RenderFormat, o: { work: string; meta: Record<string, unknown>; read: (p: string) => Promise<Buffer | null>; copy: (p: string) => Promise<string | null>; notes: string[] }): Promise<Styled> {
  const missing: string[] = [];
  const copied = async (paths: string[]) => {
    const out: string[] = [];
    for (const p of paths) {
      const at = await o.copy(p);
      if (at) out.push(at);
      else missing.push(p);
    }
    return out;
  };
  const variables = styleVariables(o.meta, style.settings, format);
  const css = format === 'html' || format === 'epub' ? await copied(style.css) : [];
  const referenceDoc = format === 'docx' && style.referenceDoc ? (await copied([style.referenceDoc]))[0] ?? null : null;
  if (format === 'pdf' && style.template && !('template' in o.meta)) {
    const at = (await copied([style.template]))[0];
    if (at) variables.push(`--variable=template:${at}`);
  }
  // Its fonts: Typst takes TrueType and OpenType; a page and an EPUB take WOFF2 and WOFF too. Word names them alone.
  const fonts: { at: string; face: FontFace | null }[] = [];
  if (format !== 'docx') {
    const taken = new Set<string>();
    for (const p of style.fonts) {
      const bytes = await o.read(p);
      const kind = bytes ? fontKind(bytes) : null;
      if (!bytes || !kind) {
        if (!bytes) missing.push(p);
        else o.notes.push(`${p}, named in the style, is not a font and was left out.`);
        continue;
      }
      if (format === 'pdf' && (kind === 'woff' || kind === 'woff2')) continue;
      const stem = posix.basename(p).replace(/\.[^.]*$/, '').replace(/[^\w.-]+/g, '-') || 'font';
      let name = `${stem}.${kind}`;
      for (let i = 2; taken.has(name); i++) name = `${stem}-${i}.${kind}`;
      taken.add(name);
      await mkdir(join(o.work, 'fonts'), { recursive: true });
      await writeFile(join(o.work, 'fonts', name), bytes);
      fonts.push({ at: name, face: await fontFace(new Uint8Array(bytes)) });
    }
  }
  if (missing.length) o.notes.push(`Of the files the style names, ${missing.length === 1 ? 'one' : `${missing.length}`} ${missing.length === 1 ? 'was' : 'were'} not found: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', …' : ''}.`);
  const faced = fonts.filter((f): f is { at: string; face: FontFace } => !!f.face);
  if (format === 'html' && faced.length) {
    // In the page's head, after anything the header puts there.
    const had = o.meta['header-includes'];
    const before = !had ? [] : (had as { t?: string }).t === 'MetaList' ? (had as { c: unknown[] }).c : [had];
    o.meta['header-includes'] = { t: 'MetaList', c: [...before, { t: 'MetaBlocks', c: [{ t: 'RawBlock', c: ['html', `<style>\n${fontFaces(faced.map((f) => ({ url: `/work/fonts/${f.at}`, face: f.face })))}\n</style>`] }] }] };
  }
  let epubCss: string | null = null;
  if (format === 'epub') {
    // pandoc puts the fonts it embeds in EPUB/fonts/, and its stylesheets in EPUB/styles/.
    const text = [fontFaces(faced.map((f) => ({ url: `../fonts/${f.at}`, face: f.face }))), styleCss(style.settings)].filter(Boolean).join('\n');
    if (text) {
      await mkdir(join(o.work, 'style'), { recursive: true });
      await writeFile(join(o.work, 'style', 'style.css'), `${text}\n`);
      epubCss = '/work/style/style.css';
    }
  }
  return { variables, css, referenceDoc, families: faced.map((f) => f.face.family), fonts: format === 'epub' ? fonts.map((f) => `/work/fonts/${f.at}`) : [], epubCss };
}

/**
 * A Word file with its placement styles aligned (layout.ts), its looks' styles given their look and its headings
 * their alignment (looks.ts), if pandoc made any, its images cropped by Word's own crop (crop.ts), its contents after
 * a book's front matter (front-matter.ts), its parts on pages of their own (parts.ts), and `author` named in its
 * properties where they name none (0458).
 */
async function alignWordFile(file: string, styled: StyleSettings | null, author: string | null, threads: readonly WordThread[]): Promise<string[]> {
  const files = unzipSync(new Uint8Array(await readFile(file)));
  let changed = false;
  const core = files['docProps/core.xml'];
  const named = author && core ? wordAuthor(strFromU8(core), author) : null;
  if (named) {
    files['docProps/core.xml'] = strToU8(named);
    changed = true;
  }
  let left: string[] = [];
  for (const [name, bytes] of Object.entries(files)) {
    if (!/^word\/(?:theme\/)?[^/]+\.xml$/.test(name)) continue;
    const before = strFromU8(bytes);
    let after = name === 'word/styles.xml' ? lookWordStyles(alignWordStyles(before)) : lookWordHeadings(cropWordImages(before));
    // Its theme's system colours fixed (0683): black text on a white page wherever it is opened, not white text where
    // the system is dark.
    if (/^word\/theme\/[^/]+\.xml$/.test(name)) after = fixedThemeColours(before);
    // An export style's settings, where no Word template is named (0471, step 2).
    if (styled && name === 'word/styles.xml') after = styleWordStyles(after, styled);
    if (name === 'word/document.xml') after = wordParts(contentsAfterFrontMatter(after, 'docx'));
    if (styled && name === 'word/document.xml') {
      const page = styleWordPage(after, styled);
      after = page.document;
      left = page.left;
      if (page.footer) {
        files[FOOTER_PART] = strToU8(page.footer);
        const rels = files['word/_rels/document.xml.rels'];
        const types = files['[Content_Types].xml'];
        if (rels) files['word/_rels/document.xml.rels'] = strToU8(withFooterRelationship(strFromU8(rels)));
        if (types) files['[Content_Types].xml'] = strToU8(withFooterType(strFromU8(types)));
        changed = true;
      }
    }
    if (after === before) continue;
    files[name] = strToU8(after);
    changed = true;
  }
  // Its comments' threads, which pandoc writes none of: replies under what they answer, those resolved marked so.
  if (writeWordThreads(files, threads)) changed = true;
  if (changed) await writeFile(file, zipSync(files, { level: 6 }));
  return left;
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
