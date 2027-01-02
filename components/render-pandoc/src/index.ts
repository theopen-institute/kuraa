// Markdown rendered without Podman (decisions 0107, 0113): pandoc's WebAssembly
// build, which sees only a folder the host fills for each render, and Typst's
// (typst.ts) for PDFs, sealed in a context with nothing of Node's, given only
// copies of what it may read. A renderer, in run-kit's terms: it runs no code of
// the document's, so it needs no environment. A device's feature (0427 §6): its
// host half contributes the renderer to the core's `kuraa.run.renderers`.
// R Markdown, whose chunks are code, is still the R engine's, as is a PDF a
// header asks LaTeX for, where code runs.
//
// Where the host runs no WebAssembly itself (an iPhone's), they run where its
// RendererContext.webAssembly does, handed the render's files as jobs (0300:
// programs.ts, jobs.ts); then nothing is downloaded, and what that place lacks
// is not on the device.
//
// Where the programs are: where.ts (the Electron app's resources, a bundle's
// render/ folder, or the cache). Not there, they are fetched when first needed
// (0135, fetch.ts): a render answers with what it needs downloaded, which people
// are offered, and rendered again once it is here.
//
// Sealed (0426): its host half imports only run-kit, which the host shares, feature-kit's /host (its host half) and
// /workspace (a quoted passage found as the workspace finds it), its own dependencies and Node's own modules; what the
// host's render page runs for it is its renderer's `page` (page-tools.ts, H7), so the host imports it no more.
// dev/tools/component-test/test/sealed.test.ts builds it as a component from elsewhere is built, and checks it.
import type { Download } from '@kuraa-writer/host-kit';
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { RENDERERS, type Renderer, type RenderFormat, type WebAssemblyJobs } from '@kuraa-writer/run-kit';
import { convertToMarkdown, READERS } from './convert.js';
import { FACES_TOOL, facesHere } from './faces.js';
import { fetched, fetchFaces, fetchPandoc, fetchTypst, FOLDERS, removeFetched, sources } from './fetch.js';
import { pandocPage } from './page-tools.js';
import { programsHere, programsThere } from './programs.js';
import { latexAsked, renderMarkdown } from './render.js';
import { pandocWasm, typstParts } from './where.js';

export { PANDOC_VERSION, TYPST_VERSION, cacheDir, pandocWasm, typstParts } from './where.js';
export { fetchPandoc, fetchTypst, fetchTypstCompiler, fetchFonts, untar, sources } from './fetch.js';
export { sealGlue } from './typst.js';
export { pandocJob, typstJob, type TypstGlue } from './jobs.js';
export { renderPagePrograms, renderPageTool } from './page-tools.js';
export { headerOf, headerOptions } from './header.js';

const mb = (n: number) => `${Math.round(n / 1_000_000)} MB`;
const NEEDS_PANDOC = `Rendering needs pandoc, a one-time download (${mb(sources.pandoc.bytes)}).`;
const NEEDS_TYPST = `PDFs need Typst and its fonts, a one-time download (${mb(sources.typst.bytes + sources.fonts.bytes)}).`;
const NO_PANDOC_HERE = 'Rendering needs pandoc, which this device does not have.';
const NO_TYPST_HERE = 'PDFs need Typst, which this device does not have. Render to HTML, Word or EPUB instead.';
const NO_PANDOC_TO_IMPORT = 'Importing this needs pandoc, which this device does not have.';
const IMPORT_NEEDS_PANDOC = `Importing this needs pandoc, a one-time download (${mb(sources.pandoc.bytes)}). Get it in Settings › Components › Tools.`;

/** Size and time of what is here, as the cache has it; or, for a copy something carries (the Electron app, a bundle), its being here. */
async function presence(folders: string[], here: boolean): Promise<{ size: number; at: string } | null> {
  if (!here) return null;
  const parts = await Promise.all(folders.map((f) => fetched(f)));
  if (parts.every((p) => p)) return { size: parts.reduce((n, p) => n + p!.size, 0), at: parts.map((p) => p!.at).sort().at(-1)! };
  return { size: 0, at: '' };
}

/** What it fetches when first needed (0135). */
export const pandocDownloads: Download[] = [
  {
    id: 'pandoc',
    label: 'pandoc',
    description: 'Exports to HTML, Word and EPUB, and imports Word, OpenDocument, RTF, EPUB and HTML.',
    version: sources.pandoc.version,
    downloadBytes: sources.pandoc.bytes,
    present: () => presence([FOLDERS.pandoc], !!pandocWasm()),
    fetch: async ({ progress, signal }) => void (await fetchPandoc(progress, signal)),
    remove: () => removeFetched(FOLDERS.pandoc),
  },
  {
    id: 'typst',
    label: 'Typst',
    description: 'Makes PDFs from Markdown on this computer.',
    version: sources.typst.typst,
    downloadBytes: sources.typst.bytes + sources.fonts.bytes,
    present: () => presence([FOLDERS.typst, FOLDERS.fonts], !!typstParts()),
    fetch: ({ progress, signal }) => fetchTypst(progress, signal),
    remove: async () => {
      await removeFetched(FOLDERS.typst);
      await removeFetched(FOLDERS.fonts);
    },
  },
  {
    id: FACES_TOOL,
    label: 'Kuraa’s fonts',
    description: 'Sets PDFs in the fonts Kuraa has for writing: Literata, Inter, IBM Plex and others.',
    version: sources.faces.version,
    downloadBytes: sources.faces.bytes,
    present: () => presence([FOLDERS.faces], facesHere()),
    fetch: async ({ progress, signal }) => void (await fetchFaces(progress, signal)),
    remove: () => removeFetched(FOLDERS.faces),
  },
];

/** The first of these programs where WebAssembly runs that it does not have, if any. */
const lacking = (jobs: WebAssemblyJobs, programs: string[]) => programs.find((p) => !jobs.programs.includes(p)) ?? null;
const fails = (message: string) => ({ ok: false as const, message, log: '' });

export const pandocRenderer: Renderer = {
  id: 'pandoc',
  label: 'pandoc and Typst',
  // Any document whose type gives Pandoc's Markdown (0428 §4); by its extensions too, as devices offer
  // renders to each other by them.
  reads: ['pandoc'],
  extensions: ['.md', '.markdown', '.qmd'],
  formats: ['html', 'docx', 'pdf', 'epub'],
  // A document's comments, as Word's own (0216, 0242: sent-comments.ts).
  takesComments: ['docx'],
  // The person exporting, in each file's own details (0458, 1000 M5: author.ts).
  takesAuthor: ['html', 'docx', 'pdf', 'epub'],
  // What it lacks is downloaded when first needed (render answers with `needs`): nothing makes it unavailable.
  async unavailable(_format: RenderFormat) {
    return null;
  },
  async prefersEngine(req) {
    if (req.format !== 'pdf') return null;
    const latex = await latexAsked(req.input);
    return latex ? `The header asks for ${latex}, which is used where code runs.` : null;
  },
  async render(ctx, req) {
    if (ctx.webAssembly) {
      const no = lacking(ctx.webAssembly, req.format === 'pdf' ? ['pandoc', 'typst'] : ['pandoc']);
      if (no) return no === 'typst' ? fails(NO_TYPST_HERE) : fails(NO_PANDOC_HERE);
      return renderMarkdown(ctx, req, programsThere(ctx.webAssembly));
    }
    const wasm = pandocWasm();
    if (!wasm) return { ok: false, message: NEEDS_PANDOC, log: '', needs: { tool: 'pandoc' } };
    const typst = typstParts();
    if (req.format === 'pdf' && !typst) return { ok: false, message: NEEDS_TYPST, log: '', needs: { tool: 'typst' } };
    return renderMarkdown(ctx, req, programsHere(wasm, typst));
  },
  // Importing (0116): Word, OpenDocument, RTF, EPUB and HTML into Markdown.
  convertsFrom: Object.keys(READERS),
  async convert(ctx, req) {
    if (ctx.webAssembly) {
      if (lacking(ctx.webAssembly, ['pandoc'])) return fails(NO_PANDOC_TO_IMPORT);
      return convertToMarkdown(ctx, req, programsThere(ctx.webAssembly));
    }
    const wasm = pandocWasm();
    if (!wasm) return { ok: false, message: IMPORT_NEEDS_PANDOC, log: '' };
    return convertToMarkdown(ctx, req, programsHere(wasm, null));
  },
  downloads: pandocDownloads,
  // What a host's render page runs for it, and the files it loads them from (0300, 0426 H7).
  page: pandocPage,
};

export default defineHost({
  id: 'render-pandoc',
  contributes: [contribute(RENDERERS, pandocRenderer)],
  acknowledges: [
    { name: 'Pandoc', licence: 'GPL-2.0-or-later', url: 'https://pandoc.org', about: 'Reading, writing and exporting documents in other formats.', group: 'documents' },
    { name: 'Typst', licence: 'Apache-2.0', url: 'https://github.com/typst/typst', about: 'Typesetting PDFs and their previews, through typst.ts.', group: 'documents' },
  ],
});
