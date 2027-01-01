// Templates (docs/decisions/0211-templates.md): documents to start new ones
// from. A templates folder is a folder whose `.kuraa-templates.yml` says
// `templates: true` (./contract); its documents, and those in folders inside
// it, are templates. Its host half lists them, makes a folder a templates
// folder or an ordinary one again, and makes the documents: a new one from a
// template (its text as it is now, with the title given), and a template from a
// document. The same file names the template a folder's new documents begin
// with (`new`): a draft there begins with it (`draftText`), and the name follows
// the template when it is renamed or moved, and is forgotten when it is deleted. A folder that names none takes the
// nearest folder's above it (1111).
// A new document's text has the template's words filled in, `{{date}}`, `{{name}}` and `{{folder}}` (./fill.ts).
//
// The pictures a template keeps with it (0109) are copied beside a document made from it (1142): at once from the dialog
// or as a template is saved, and for a draft once it is written.
//
// With shapes (0591): where a folder names no template, a draft there begins with what Shapes says a shape begins it
// with (a shape the folder names, `shape:`, or one applying to the draft by where it is); the workspace's shapes that
// apply by a field's value are offered beside the templates; and its templates folders are set aside from the documents
// of their shapes (`shapes.set-aside`). Without Shapes, templates alone.
//
//   its routes   (./routes.ts)
//                GET templates                                the templates folders, their templates in order, each folder's for new documents; the shapes offered
//                POST new {template|shape, folder, title, date}  a new document from a template or a shape, in a folder
//                POST folder {folder}                         a folder made a templates folder
//                DELETE folder?folder=                        an ordinary folder again (its documents stay)
//                POST default {folder, template|shape|null}   what a folder's new documents begin with ('' the top level), or nothing (then as the folder above, or blank)
//                POST save {path}                             a document copied into a templates folder (one made if none)
//   it offers    templates.folders 1.0: the templates folders, for what counts or gathers the workspace's writing (Word
//                counts, Export)
//   it writes    files named .kuraa-templates.yml (`names`), in their folders; new documents (`create`)
import { offer, routeError } from '@kuraa-writer/feature-kit';
import { broughtText, contribute, defineHost, DRAFT_TEXT, orderFileOf, parseOrder, route, type DraftBegun, type DraftBy, type NewFile, type WorkspaceContext, type Person } from '@kuraa-writer/host-kit';
import { inOrder } from '@kuraa-writer/feature-kit/workspace';
import { pathForTitle } from '@kuraa-writer/feature-kit/workspace';
import { SET_ASIDE, SHAPES_SERVICE } from '@kuraa-writer/shapes/contract';
import { inTemplates, TEMPLATES_FOLDERS } from './contract.js';
import { fillIn, type Fills } from './fill.js';
import { DEFAULT, MAKE_FOLDER, NEW, SAVE, TEMPLATES, UNMAKE_FOLDER } from './routes.js';
import { S } from './strings.js';
import { choiceFor, draftFrom, followRename, fromTemplate, goneWith, readTemplatesFile, settingsFolderOf, TEMPLATES_FILE, templatesFileOf, writeTemplatesFile, type TemplatesFile } from './templates.js';

export { inTemplates, TEMPLATES_FOLDERS, type TemplatesFolders } from './contract.js';
export { TEMPLATES_FILE, draftFrom, followRename, fromTemplate, goneWith, readTemplatesFile, settingsFolderOf, templatesFileOf, templatesFolderOf, writeTemplatesFile, type TemplatesFile } from './templates.js';

/** A template, as its list gives it: its path, its title, and the folder it is directly in. */
export interface Template {
  path: string;
  title: string;
  folder: string;
}

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const extensionOf = (p: string) => (nameOf(p).lastIndexOf('.') > 0 ? nameOf(p).slice(nameOf(p).lastIndexOf('.')) : '.md');
const bad = (p: string) => p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.');

/** A folder named by a request: a folder of the workspace, never above it ('' the top level, where `top` allows it). */
function folderParam(v: string, top: boolean): string {
  const folder = v.replace(/^\/+|\/+$/g, '');
  if (bad(folder)) throw routeError('bad-request', 'folder: a folder of the workspace');
  if (!folder && !top) throw routeError('bad-request', S.topLevel);
  return folder;
}

/** A document as it is now: its open room's text, else its file's. */
const textNow = async (ctx: WorkspaceContext, path: string): Promise<string | null> => (await ctx.live(path)) ?? (await ctx.read(path));

/**
 * A document's text as another has it, with the first one's own pictures and files to make beside it (1142): read by
 * whoever reads the new document, so not said to be copies, which are read by those the first one's are.
 */
async function withItsFiles(ctx: WorkspaceContext, text: string, from: string, to: string): Promise<{ text: string; files: NewFile[] }> {
  const { text: there, files } = await broughtText(ctx, text, from, to);
  return { text: there, files: files.map(({ path, bytes }) => ({ path, bytes })) };
}

/** What each folder's file says, by folder ('' the top level). */
export async function templatesFiles(ctx: WorkspaceContext, paths?: readonly string[]): Promise<Map<string, TemplatesFile>> {
  const out = new Map<string, TemplatesFile>();
  for (const p of paths ?? (await ctx.list())) {
    const folder = settingsFolderOf(p);
    if (folder !== null) out.set(folder, readTemplatesFile((await ctx.read(p)) ?? ''));
  }
  return out;
}

/** The templates folders, by their files (never the top level). */
export async function templatesFolders(ctx: WorkspaceContext, paths?: readonly string[]): Promise<string[]> {
  return [...(await templatesFiles(ctx, paths))].filter(([f, t]) => f && t.templates).map(([f]) => f).sort((a, b) => a.localeCompare(b));
}

/**
 * The templates, in the order the file tree shows them: each templates folder
 * in turn, and in it each folder's documents in its order (then by title),
 * those of the folders inside it after; not what is kept beside a document,
 * nor the app's own files.
 */
export async function templatesIn(ctx: WorkspaceContext, folders: readonly string[], paths: readonly string[]): Promise<Template[]> {
  const byFolder = new Map<string, { name: string; path: string; title: string }[]>();
  for (const p of paths) {
    if (inTemplates(p, folders) === null || ctx.belongsTo(p) !== null || nameOf(p).startsWith('.')) continue;
    const titled = ctx.typeOf(p)?.header?.title;
    if (!titled) continue;
    const title = titled.read((await textNow(ctx, p)) ?? '') ?? nameOf(p);
    byFolder.set(folderOf(p), [...(byFolder.get(folderOf(p)) ?? []), { name: nameOf(p), path: p, title }]);
  }
  const out: Template[] = [];
  const dirs = [...byFolder.keys()].sort((a, b) => a.localeCompare(b));
  for (const dir of dirs) {
    const byTitle = byFolder.get(dir)!.sort((a, b) => a.title.localeCompare(b.title));
    const order = await ctx.read(orderFileOf(dir));
    for (const t of inOrder(byTitle, order === null ? null : parseOrder(order))) out.push({ path: t.path, title: t.title, folder: dir });
  }
  return out;
}

export const templatesFeature = defineHost({
  id: 'templates',
  names: [TEMPLATES_FILE],
  workspace(ctx) {
    // Its client halves know which folders are templates folders: told again when files change.
    const changed = () => ctx.tell({ changed: true });

    /** Whether a path is a template here: a document with a title, in a templates folder. */
    async function isTemplate(path: string, paths: readonly string[]): Promise<boolean> {
      return !bad(path) && paths.includes(path) && !!ctx.typeOf(path)?.header?.title && inTemplates(path, await templatesFolders(ctx, paths)) !== null;
    }

    /** A folder's file written as it is to say: made, written again, or taken away where it says nothing. */
    async function saveFile(folder: string, f: TemplatesFile, message: string, by: Person | null): Promise<void> {
      const file = templatesFileOf(folder);
      const text = writeTemplatesFile(f);
      const there = (await ctx.list()).includes(file);
      if (text !== null && !there) await ctx.create([{ path: file, text }], { message, by });
      else if (there) await ctx.write(file, text, { by });
    }

    /**
     * What the words in a template are filled in with for a new document in a folder ('' the top level): the folder by
     * its shown name (its own text's title, 0147), the workspace's at the top level. A new template keeps the words.
     */
    async function fillsFor(folder: string, by: { name?: string; date?: string } | null, paths: readonly string[]): Promise<Fills> {
      if (inTemplates(`${folder}/`, await templatesFolders(ctx, paths)) !== null) return { date: '', name: '', folder: '' };
      const known = { date: by?.date ?? '', name: by?.name ?? '' };
      if (!folder) return { ...known, folder: ctx.workspaceName() };
      const own = ctx.folderText(folder, paths.filter((p) => folderOf(p) === folder).map(nameOf));
      const text = own === null ? null : await textNow(ctx, `${folder}/${own}`);
      const title = text === null ? null : ctx.typeOf(`${folder}/${own}`)?.header?.title?.read(text);
      return { ...known, folder: title || nameOf(folder) };
    }

    /**
     * What a draft begins with (0097; step 2): the template its folder names, or the nearest above it that names one
     * (1111), as it is now, its words filled in for who
     * makes it (`by`), its title taken away; only a template of the draft's own kind (a Markdown template for a Markdown
     * document), with the pictures it keeps. None where no folder names one, or what it names is not a template here now.
     */
    async function draftText(path: string, by: DraftBy | null = null): Promise<string | DraftBegun | null> {
      const file = (await choiceFor(folderOf(path), async (f) => readTemplatesFile((await ctx.read(templatesFileOf(f))) ?? '')))?.file;
      const named = file?.new;
      // No template named: a shape's beginning, the one named or one applying to the draft where it is (0591 §1).
      if (!named) return starter(path, file?.shape ?? undefined);
      const type = ctx.typeOf(path);
      const paths = await ctx.list();
      if (!type || ctx.typeOf(named)?.id !== type.id || !(await isTemplate(named, paths))) return null;
      const text = await textNow(ctx, named);
      if (text === null) return null;
      const begun = await broughtText(ctx, draftFrom(type, text, await fillsFor(folderOf(path), by, paths)), named, path);
      return { text: begun.text, files: begun.files.map((f) => ({ path: f.path, from: f.copiedFrom! })) };
    }

    /** What Shapes says a new document at `path` begins with (of `shape`, or one applying there), where it is in use. */
    async function starter(path: string, shape?: string): Promise<string | null> {
      const shapes = ctx.service(SHAPES_SERVICE);
      if (!shapes?.starter) return null;
      try {
        return await shapes.starter(path, shape);
      } catch (e) {
        ctx.log(`what a shape begins ${path} with: ${(e as Error).message}`);
        return null;
      }
    }

    /** The shapes a document may be begun from by name (0591 §2), where Shapes is in use. */
    async function startable(): Promise<{ id: string; name: string }[]> {
      try {
        return [...((await ctx.service(SHAPES_SERVICE)?.startable?.()) ?? [])];
      } catch {
        return [];
      }
    }

    /**
     * The folders' files follow a template named for new documents when it is renamed or moved here, and forget it
     * when it is deleted here: once, by the device that did it, as Compile follows a book's Word template (0106).
     */
    async function follow(change: (named: string) => string | null): Promise<void> {
      for (const [folder, f] of await templatesFiles(ctx)) {
        if (!f.new) continue;
        const now = change(f.new);
        if (now === f.new) continue;
        await saveFile(folder, { ...f, new: now }, `Follow ${f.new} in ${templatesFileOf(folder)}`, null)
          .catch((e: unknown) => ctx.log(`could not follow ${f.new} in ${templatesFileOf(folder)}: ${(e as Error).message}`));
      }
    }
    let following: Promise<void> = Promise.resolve();
    const then = (fn: () => Promise<void>) => {
      following = following.then(fn, fn);
    };
    const stops = [
      ...(['rename', 'delete', 'merge', 'commit', 'disk'] as const).map((e) => ctx.on(e, changed)),
      ctx.on('rename', ({ from, to }) => then(() => follow((n) => followRename(n, from, to)))),
      ctx.on('delete', ({ path }) => then(() => follow((n) => (goneWith(n, path) ? null : n)))),
    ];

    /** A new document from a shape (0591 §2), in a folder, with a title: what the shape begins it with, and its title. */
    async function fromShape(shape: string, folder: string, title: string, by: Person | null): Promise<{ path: string }> {
      if (!(await startable()).some((s) => s.id === shape)) throw routeError('bad-request', S.notShape(shape));
      const path = pathForTitle(title, '.md', folder ? `${folder}/` : '', await ctx.list());
      const type = ctx.typeOf(path);
      if (!type?.header?.title) throw routeError('bad-request', S.notShape(shape));
      const begun = (await starter(path, shape)) ?? '';
      const { created } = await ctx.create([{ path, text: type.header.title.write(begun, title) }], { message: `New ${path} of shape ${shape}`, by });
      if (!created.includes(path)) throw routeError('conflict', `${path} was not made`);
      return { path };
    }

    /** A new document from a template (or a shape), in a folder, with a title: its path. */
    async function fromOne(body: { template?: string; shape?: string; folder?: string; title: string; date?: string }, by: Person | null): Promise<{ path: string }> {
      const folder = folderParam(body.folder ?? '', true);
      const title = body.title.replace(/\s+/g, ' ').trim();
      if (!title) throw routeError('bad-request', S.needsTitle);
      if (body.shape) return fromShape(body.shape, folder, title, by);
      const template = body.template;
      if (!template) throw routeError('bad-request', S.needsTemplate);
      const paths = await ctx.list();
      const type = ctx.typeOf(template);
      if (!type || !(await isTemplate(template, paths))) throw routeError('bad-request', S.notTemplate(template));
      const text = await textNow(ctx, template);
      if (text === null) throw routeError('not-found', S.notTemplate(template));
      const path = pathForTitle(title, extensionOf(template), folder ? `${folder}/` : '', paths);
      const begun = await withItsFiles(ctx, fromTemplate(type, text, title, await fillsFor(folder, { name: by?.name, date: body.date }, paths)), template, path);
      const { created } = await ctx.create([{ path, text: begun.text }, ...begun.files], { message: `New ${path} from template ${template}`, by });
      if (!created.includes(path)) throw routeError('conflict', `${path} was not made`);
      return { path };
    }

    /** A document copied into a templates folder (the first; one named Templates made where there is none): its path and folder. */
    async function save(from: string, by: Person | null): Promise<{ path: string; folder: string; title: string }> {
      const paths = await ctx.list();
      const titled = ctx.typeOf(from)?.header?.title;
      if (bad(from) || !paths.includes(from) || !titled) throw routeError('bad-request', 'path: a document of the workspace');
      const files = await templatesFiles(ctx, paths);
      const folders = await templatesFolders(ctx, paths);
      if (inTemplates(from, folders) !== null) throw routeError('conflict', S.notTemplate(from));
      const text = await textNow(ctx, from);
      if (text === null) throw routeError('not-found', `No ${from} here`);
      const folder = folders[0] ?? S.defaultFolder;
      const title = titled.read(text) ?? nameOf(from);
      const path = pathForTitle(title, extensionOf(from), `${folder}/`, paths);
      // No templates folder yet: the folder it goes into made one, in the same commit (or, where that folder has a file
      // already, naming a template for its new documents, that file written to say so too).
      const marking: TemplatesFile | null = folders.length ? null : { new: null, ...files.get(folder), templates: true };
      const marker = marking && !files.has(folder) ? [{ path: templatesFileOf(folder), text: writeTemplatesFile(marking)! }] : [];
      const kept = await withItsFiles(ctx, text, from, path);
      const { created } = await ctx.create([...marker, { path, text: kept.text }, ...kept.files], { message: `Save ${from} as a template, ${path}`, by });
      if (!created.includes(path)) throw routeError('conflict', `${path} was not made`);
      if (marking && !marker.length) await saveFile(folder, marking, `Use ${folder} as a templates folder`, by);
      return { path, folder, title };
    }

    return {
      routes: [
        route(TEMPLATES, async ({ query, person }) => {
          const paths = await ctx.list();
          const files = await templatesFiles(ctx, paths);
          const folders = await templatesFolders(ctx, paths);
          const defaults = Object.fromEntries([...files].flatMap(([f, t]) => (t.new ? [[f, t.new]] : [])));
          const shapeDefaults = Object.fromEntries([...files].flatMap(([f, t]) => (t.shape ? [[f, t.shape]] : [])));
          // For a new document in a folder: the title a template begins it with, where the template's has words to fill in.
          const fills = query.folder === undefined ? null : await fillsFor(folderParam(query.folder, true), { name: person?.name, date: query.date }, paths);
          const templates = (await templatesIn(ctx, folders, paths)).map((t) => {
            const begins = fills ? fillIn(t.title, fills) : t.title;
            return begins === t.title ? t : { ...t, begins };
          });
          const shapes = await startable();
          // What the folder's new documents begin with where it says nothing itself: the choice above it (1111).
          let above: { folder: string; title: string } | null = null;
          if (query.folder && !files.get(query.folder)?.templates) {
            const chosen = await choiceFor(folderOf(folderParam(query.folder, true)), (f) => files.get(f));
            const title = chosen && (templates.find((t) => t.path === chosen.file.new)?.title ?? shapes.find((s) => s.id === chosen.file.shape)?.name);
            if (chosen && title) above = { folder: chosen.folder, title };
          }
          const blanks = [...files].filter(([, t]) => t.blank).map(([f]) => f);
          return { folders, templates, defaults, shapes, shapeDefaults, blanks, above };
        }),
        route(NEW, ({ body, person }) => fromOne(body, person)),
        route(SAVE, ({ body, person }) => save(body.path, person)),
        route(MAKE_FOLDER, async ({ body, person }) => {
          const folder = folderParam(body.folder, false);
          const was = (await templatesFiles(ctx)).get(folder) ?? { templates: false, new: null };
          if (was.templates) throw routeError('conflict', S.alreadyFolder(folder));
          await saveFile(folder, { ...was, templates: true }, `Use ${folder} as a templates folder`, person);
          return { folder };
        }),
        route(UNMAKE_FOLDER, async ({ query, person }) => {
          const folder = folderParam(query.folder, false);
          const was = (await templatesFiles(ctx)).get(folder);
          if (!was?.templates) throw routeError('not-found', S.notFolder(folder));
          await saveFile(folder, { ...was, templates: false }, `Stop using ${folder} as a templates folder`, person);
          return { folder };
        }),
        route(DEFAULT, async ({ body, person }) => {
          const folder = folderParam(body.folder, true);
          const template = body.template;
          // A shape in place of a template (0591 §2), one or the other.
          const shape = template === null ? (body.shape ?? null) : null;
          const paths = await ctx.list();
          if (template !== null && !(await isTemplate(template, paths))) throw routeError('bad-request', S.notTemplate(template));
          if (shape !== null && !(await startable()).some((s) => s.id === shape)) throw routeError('bad-request', S.notShape(shape));
          const blank = template === null && shape === null && !!body.blank;
          const { blank: wasBlank, ...was } = (await templatesFiles(ctx, paths)).get(folder) ?? { templates: false, new: null, shape: null };
          if (was.new !== template || (was.shape ?? null) !== shape || !!wasBlank !== blank) {
            const where = folder || 'the top level';
            const message = template ? `New documents in ${where} from template ${template}` : shape ? `New documents in ${where} of shape ${shape}` : blank ? `New documents in ${where} blank` : `New documents in ${where} as in the folder above`;
            await saveFile(folder, { ...was, new: template, shape, ...(blank ? { blank } : {}) }, message, person);
          }
          return { folder, template, shape };
        }),
      ],
      services: [offer(TEMPLATES_FOLDERS, { list: () => templatesFolders(ctx) })],
      contributes: [
        contribute(DRAFT_TEXT, { text: draftText }),
        // Its templates folders set aside from the documents of their shapes (0591 §3): still checked where open.
        contribute(SET_ASIDE, { folders: () => templatesFolders(ctx) }),
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default templatesFeature;
