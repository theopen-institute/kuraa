// Compile (docs/decisions/0093-order-and-compile-over-folders.md, 0106): any
// folder compiled into one book, its documents in the file tree's order, by
// the host's render; any document or folder left out. Its host half keeps what
// Compile knows of each folder (a `.kuraa-compile.yml` in it: the book's title,
// format and settings, and what in it is left out), and follows renames and
// deletions. It joins a folder's documents into one (./compiling.ts, 0126),
// which the core renders as it renders a document (a folder's path ending in
// `/`: renders.ts), keeping its outputs; the panel that asks for it is the
// client half's.
//
//   its routes   GET folders, files, contents; POST include, front-matter, settings, heading, titles, target: ./routes.ts
//   it writes    files named .kuraa-compile.yml (`names`), in their folders
import { routeError } from '@kuraa-writer/feature-kit';
import { COMMIT_LINE, COMPILE_FOLDER, contribute, defineHost, route, type WorkspaceContext, type Json, type PartRoute, type Person } from '@kuraa-writer/host-kit';
import { bookContents, compileFolder as compileFolderBook } from './compiling.js';
import { CONTENTS, FILES, FOLDERS, FRONT, HEADING, INCLUDE, SETTINGS, TARGET, TITLES } from './routes.js';
import { afterDelete, afterRename, COMPILE_FILE, compileFileOf, compileFolder, emptyCompile as empty, isBookDocument, isCoverImage, isTemplate, readCompile, requestOf, statusesOf, STYLE_ID, styleIdOf, styleName, withFrontMatter, withIncluded, writeCompile, type FolderCompile } from './settings.js';

export { COMPILE_FILE, emptyCompile, readCompile, writeCompile, type FolderCompile } from './settings.js';
export type { BookContent, CompileRequest } from './compiling.js';

/** What Compile knows of each folder that says anything, by folder. */
async function folders(ctx: WorkspaceContext): Promise<Map<string, FolderCompile>> {
  const out = new Map<string, FolderCompile>();
  for (const p of (await ctx.list()).sort()) {
    const folder = compileFolder(p);
    if (folder === null) continue;
    const text = await ctx.read(p);
    if (text !== null) out.set(folder, readCompile(folder, text));
  }
  return out;
}

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

export const compileFeature = defineHost({
  id: 'compile',
  names: [COMPILE_FILE],
  contributes: [contribute(COMMIT_LINE, { line: ({ path, before, after }) => {
    const folder = compileFolder(path);
    if (folder === null) return null;
    const where = folder ? `${folder}/` : 'the top level';
    const was = before === null ? empty(folder) : readCompile(folder, before);
    const now = after === null ? empty(folder) : readCompile(folder, after);
    const out = now.exclude.filter((n) => !was.exclude.includes(n));
    const back = was.exclude.filter((n) => !now.exclude.includes(n));
    if (out.length && !back.length) return `Leave ${out.join(', ')} in ${where} out of Export`;
    if (back.length && !out.length) return `Put ${back.join(', ')} in ${where} back in Export`;
    const [front, notFront] = [now.frontMatter.filter((n) => !was.frontMatter.includes(n)), was.frontMatter.filter((n) => !now.frontMatter.includes(n))];
    if (front.length && !notFront.length && !out.length && !back.length) return `Make ${front.join(', ')} in ${where} front matter in Export`;
    if (notFront.length && !front.length && !out.length && !back.length) return `Make ${notFront.join(', ')} in ${where} no longer front matter in Export`;
    if (was.heading !== now.heading && !out.length && !back.length) return now.heading ? `A heading for ${where} in Export` : `No heading for ${where} in Export`;
    if (was.target !== now.target && !out.length && !back.length) return now.target ? `A target of ${now.target.toLocaleString('en')} words for ${where}` : `No target for ${where}`;
    if (was.targetDate !== now.targetDate && !out.length && !back.length) return now.targetDate ? `The target for ${where} by ${now.targetDate}` : `No day for the target for ${where}`;
    if (was.titles !== now.titles && !out.length && !back.length) return now.titles ? `Titles for the documents in ${where} in Export` : `No titles for the documents in ${where} in Export`;
    return `Export settings for ${where}`;
  } })],
  workspace(ctx) {
    // Into the file as it is (0136): what else it says, and its comments, are kept.
    const save = async (c: FolderCompile, by?: Person | null) => {
      const file = compileFileOf(c.folder);
      await ctx.write(file, writeCompile(c, await ctx.read(file)), { by });
    };
    // One change at a time: each reads a folder's settings, changes them and writes them, and two at once would lose one.
    const one = ctx.serial();
    const routes: PartRoute[] = [
      route(FOLDERS, async () => ({ folders: [...(await folders(ctx)).values()] })),
      // A document or folder left out of compiles, or put back in.
      route(INCLUDE, ({ body, person }) => one(async () => {
        const path = body.path.replace(/\/+$/, '');
        const files = await ctx.list();
        const isFolder = files.some((p) => p.startsWith(`${path}/`));
        if (!isFolder && !files.includes(path)) throw routeError('not-found', `No ${path}`);
        if (!isFolder && !isBookDocument(ctx.typeOf(path))) throw routeError('bad-request', `${path} is not a document a book is made of`);
        const all = await folders(ctx);
        const folder = folderOf(path);
        await save(withIncluded(all.get(folder) ?? empty(folder), nameOf(path), body.include), person);
        ctx.tell({ changed: folder });
        return { path };
      })),
      // A document made front matter, or no longer (1115).
      route(FRONT, ({ body, person }) => one(async () => {
        const { path } = body;
        if (!(await ctx.list()).includes(path)) throw routeError('not-found', `No ${path}`);
        if (!isBookDocument(ctx.typeOf(path))) throw routeError('bad-request', `${path} is not a document a book is made of`);
        const folder = folderOf(path);
        await save(withFrontMatter((await folders(ctx)).get(folder) ?? empty(folder), nameOf(path), body.front), person);
        ctx.tell({ changed: folder });
        return { path };
      })),
      // The book's title and format, as it was last compiled, and its settings (0106): what the body names changes.
      route(SETTINGS, ({ body, person }) => one(async () => {
        const folder = body.folder.replace(/^\/+|\/+$/g, '');
        const files = await ctx.list();
        if (folder && !files.some((p) => p.startsWith(`${folder}/`))) throw routeError('not-found', `No folder ${folder}`);
        const text = (v: string | null | undefined, most = 300) => (v?.trim() ? v.trim().slice(0, most) : null);
        const file = (v: string | null | undefined, kind: (p: string) => boolean, what: string) => {
          const p = text(v, 1000)?.replace(/^\/+/, '') ?? null;
          if (p && (!kind(p) || !files.includes(p))) throw routeError('bad-request', `${p} is not ${what} in the workspace`);
          return p;
        };
        const was = (await folders(ctx)).get(folder) ?? empty(folder);
        const now: FolderCompile = { ...was };
        if ('title' in body) now.title = text(body.title);
        if ('format' in body) now.format = body.format ?? null;
        if ('subtitle' in body) now.subtitle = text(body.subtitle);
        if ('author' in body) now.author = text(body.author);
        if ('toc' in body) now.toc = body.toc === true;
        if ('lof' in body) now.lof = body.lof === true;
        if ('lot' in body) now.lot = body.lot === true;
        if ('numbering' in body) now.numbering = body.numbering ?? null;
        if ('chapterWords' in body) now.chapterWords = body.chapterWords === true;
        if ('chapterLine' in body) now.chapterLine = body.chapterLine === true;
        if ('figuresByChapter' in body) now.figuresByChapter = body.figuresByChapter === true;
        if ('parts' in body) now.parts = body.parts === true;
        if ('statuses' in body) now.statuses = statusesOf(body.statuses);
        if ('separator' in body) now.separator = text(body.separator, 100);
        if ('style' in body) {
          const id = body.style?.trim() || null;
          if (id && !STYLE_ID.test(id)) throw routeError('bad-request', `${id} is not the name of a style`);
          now.style = id;
        }
        if ('referenceDoc' in body) now.referenceDoc = file(body.referenceDoc, isTemplate, 'a Word document');
        if ('cover' in body) now.cover = file(body.cover, isCoverImage, 'an image');
        if (writeCompile(now) !== writeCompile(was)) {
          await save(now, person);
          ctx.tell({ changed: folder });
        }
        return { folder };
      })),
      // What a folder's book could have (0093): its folders and documents in the file tree's order, each at its depth, with its words.
      route(CONTENTS, async ({ query }) => {
        const folder = (query.folder ?? '').replace(/^\/+|\/+$/g, '');
        if (folder.split('/').some((s) => s === '..')) throw routeError('bad-request', 'folder: a folder of the workspace');
        if (folder && !(await ctx.list()).some((p) => p.startsWith(`${folder}/`))) throw routeError('not-found', `No folder ${folder}`);
        return { items: await bookContents(ctx, folder) };
      }),
      // What a book may take as its Word template or its cover (0106), or its style (0471): the workspace's Word documents, images and export styles.
      route(FILES, async () => {
        const files = (await ctx.list()).sort();
        const styles: { id: string; name: string }[] = [];
        for (const p of files) {
          const id = styleIdOf(p);
          const text = id ? await ctx.read(p) : null;
          if (id && text !== null) styles.push({ id, name: styleName(id, text) });
        }
        styles.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
        return { templates: files.filter(isTemplate), images: files.filter(isCoverImage), styles };
      }),
      // The book's target in words (0094), and its day (1159); none: null.
      route(TARGET, ({ body, person }) => one(async () => {
        const folder = body.folder.replace(/^\/+|\/+$/g, '');
        if (folder && !(await ctx.list()).some((p) => p.startsWith(`${folder}/`))) throw routeError('not-found', `No folder ${folder}`);
        const target = body.target === null ? null : Math.round(body.target);
        const was = (await folders(ctx)).get(folder) ?? empty(folder);
        if (was.target !== target || was.targetDate !== body.by) {
          await save({ ...was, target, targetDate: body.by }, person);
          ctx.tell({ changed: folder });
        }
        return { folder };
      })),
      // A folder's name a heading where it is compiled inside another, or not.
      route(HEADING, ({ body, person }) => one(async () => {
        const folder = body.folder.replace(/^\/+|\/+$/g, '');
        if (!(await ctx.list()).some((p) => p.startsWith(`${folder}/`))) throw routeError('not-found', `No folder ${folder}`);
        const was = (await folders(ctx)).get(folder) ?? empty(folder);
        if (was.heading !== body.heading) {
          await save({ ...was, heading: body.heading }, person);
          ctx.tell({ changed: folder });
        }
        return { folder };
      })),
      // A folder's documents' titles headings in Compile, or not (0106); the top level ('') a folder too.
      route(TITLES, ({ body, person }) => one(async () => {
        const folder = body.folder.replace(/^\/+|\/+$/g, '');
        if (folder && !(await ctx.list()).some((p) => p.startsWith(`${folder}/`))) throw routeError('not-found', `No folder ${folder}`);
        const was = (await folders(ctx)).get(folder) ?? empty(folder);
        if (was.titles !== body.titles) {
          await save({ ...was, titles: body.titles }, person);
          ctx.tell({ changed: folder });
        }
        return { folder };
      })),
    ];

    // What is left out, or front matter, stays so when it is renamed or moved, and is forgotten when it is deleted; so is a book's template or cover (0106).
    const follow = (change: (all: Map<string, FolderCompile>) => FolderCompile[]) => one(async () => {
      for (const c of change(await folders(ctx))) await save(c).catch((e) => ctx.log(`could not follow a change into Compile’s ${compileFileOf(c.folder)}: ${(e as Error).message}`));
      ctx.tell({ changed: '' });
    });
    const stops = [
      ctx.on('rename', ({ from, to }) => void follow((all) => afterRename(all, from, to))),
      ctx.on('delete', ({ path }) => void follow((all) => afterDelete(all, path))),
      ctx.on('merge', ({ paths }) => {
        if (paths.some((p) => compileFolder(p) !== null)) ctx.tell({ changed: '' });
      }),
    ];
    return {
      routes,
      // A folder's documents joined, for the core to render (0126).
      contributes: [contribute(COMPILE_FOLDER, { 
        // As it was at a version, where asked for (1159): read from there, nothing open in it.
        compile: async (folder, request, format, at) => {
          const from: WorkspaceContext = at ? { ...ctx, list: () => at.list(), read: (p: string) => at.read(p), live: async () => null } : ctx;
          return compileFolderBook(from, folder, request ?? requestOf([...(await folders(from)).values()], folder) as unknown as Json, format);
        },
      })],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default compileFeature;
