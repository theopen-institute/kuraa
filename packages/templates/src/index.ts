// Templates (docs/decisions/0211-templates.md): documents to start new ones
// from. A templates folder is a folder whose `.kuraa-templates.yml` says
// `templates: true` (./contract); its documents, and those in folders inside
// it, are templates. Its host half lists them, makes a folder a templates
// folder or an ordinary one again, and makes the documents: a new one from a
// template (its text as it is now, with the title given), and a template from a
// document. The same file names the template a folder's new documents begin
// with (`new`): a draft there begins with it (`draftText`), and the name follows
// the template when it is renamed or moved, and is forgotten when it is deleted.
//
//   its routes   GET templates                          the templates folders, their templates in order, each folder's for new documents
//                POST new {template, folder, title}     a new document from a template, in a folder
//                POST folder {folder}                   a folder made a templates folder
//                DELETE folder?folder=                  an ordinary folder again (its documents stay)
//                POST default {folder, template|null}   the template a folder's new documents begin with ('' the top level), or none
//                POST save {path}                       a document copied into a templates folder (one made if none)
//   it writes    files named .kuraa-templates.yml (`names`), in their folders; new documents (`create`)
import { contribute, defineHost, DRAFT_TEXT, orderFileOf, parseOrder, type WorkspaceContext, type FeatureRequest, type FeatureResponse, type Json, type Person } from '@kuraa/feature-kit/host';
import { inOrder } from '@kuraa/files/contract';
import { pathForTitle } from '@kuraa/kernel';
import { draftFrom, followRename, fromTemplate, goneWith, inTemplates, readTemplatesFile, settingsFolderOf, TEMPLATES_FILE, templatesFileOf, writeTemplatesFile, type TemplatesFile } from './contract.js';
import { S } from './strings.js';

export { TEMPLATES_FILE, draftFrom, followRename, fromTemplate, goneWith, inTemplates, readTemplatesFile, settingsFolderOf, templatesFileOf, templatesFolderOf, writeTemplatesFile, type TemplatesFile } from './contract.js';

/** A template, as its list gives it: its path, its title, and the folder it is directly in. */
export interface Template {
  path: string;
  title: string;
  folder: string;
}

class Refused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const answer = async (fn: () => Promise<Json>): Promise<FeatureResponse> => {
  try {
    return { body: await fn() };
  } catch (e) {
    if (e instanceof Refused) return { status: e.status, body: { message: e.message } };
    throw e;
  }
};

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const extensionOf = (p: string) => (nameOf(p).lastIndexOf('.') > 0 ? nameOf(p).slice(nameOf(p).lastIndexOf('.')) : '.md');
const bad = (p: string) => p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.');

const str = (body: Json | undefined, key: string): string | null => {
  const v = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, Json>)[key] : undefined;
  return typeof v === 'string' ? v : null;
};

/** A folder named by a request: a folder of the workspace, never above it ('' the top level, where `top` allows it). */
function folderParam(v: string | null, top: boolean): string {
  const folder = (v ?? '').replace(/^\/+|\/+$/g, '');
  if (v === null || bad(folder)) throw new Refused(400, 'folder: a folder of the workspace');
  if (!folder && !top) throw new Refused(400, S.topLevel);
  return folder;
}

/** A document as it is now: its open room's text, else its file's. */
const textNow = async (ctx: WorkspaceContext, path: string): Promise<string | null> => (await ctx.live(path)) ?? (await ctx.read(path));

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
    const type = ctx.typeOf(p);
    if (!type?.title) continue;
    const title = type.title.read((await textNow(ctx, p)) ?? '') ?? nameOf(p);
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
      return !bad(path) && paths.includes(path) && !!ctx.typeOf(path)?.title && inTemplates(path, await templatesFolders(ctx, paths)) !== null;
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
     * What a draft begins with (0097; step 2): the template its folder names, as it is now, its title taken away; only
     * a template of the draft's own kind (a Markdown template for a Markdown document). None where the folder names
     * none, or what it names is not a template here now.
     */
    async function draftText(path: string): Promise<string | null> {
      const named = readTemplatesFile((await ctx.read(templatesFileOf(folderOf(path)))) ?? '').new;
      if (!named) return null;
      const type = ctx.typeOf(path);
      if (!type || ctx.typeOf(named)?.id !== type.id || !(await isTemplate(named, await ctx.list()))) return null;
      const text = await textNow(ctx, named);
      return text === null ? null : draftFrom(type, text);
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

    /** A new document from a template, in a folder, with a title: its path. */
    async function fromOne(req: FeatureRequest): Promise<Json> {
      const template = str(req.body, 'template') ?? '';
      const folder = folderParam(str(req.body, 'folder') ?? '', true);
      const title = (str(req.body, 'title') ?? '').replace(/\s+/g, ' ').trim();
      if (!title) throw new Refused(400, S.needsTitle);
      const paths = await ctx.list();
      const type = ctx.typeOf(template);
      if (!type || !(await isTemplate(template, paths))) throw new Refused(400, S.notTemplate(template));
      const text = await textNow(ctx, template);
      if (text === null) throw new Refused(404, S.notTemplate(template));
      const path = pathForTitle(title, extensionOf(template), folder ? `${folder}/` : '', paths);
      const { created } = await ctx.create([{ path, text: fromTemplate(type, text, title) }], { message: `New ${path} from template ${template}`, by: req.person });
      if (!created.includes(path)) throw new Refused(409, `${path} was not made`);
      return { path };
    }

    /** A document copied into a templates folder (the first; one named Templates made where there is none): its path and folder. */
    async function save(req: FeatureRequest): Promise<Json> {
      const from = str(req.body, 'path') ?? '';
      const paths = await ctx.list();
      const type = ctx.typeOf(from);
      if (bad(from) || !paths.includes(from) || !type?.title) throw new Refused(400, 'path: a document of the workspace');
      const files = await templatesFiles(ctx, paths);
      const folders = await templatesFolders(ctx, paths);
      if (inTemplates(from, folders) !== null) throw new Refused(409, S.notTemplate(from));
      const text = await textNow(ctx, from);
      if (text === null) throw new Refused(404, `No ${from} here`);
      const folder = folders[0] ?? S.defaultFolder;
      const title = type.title.read(text) ?? nameOf(from);
      const path = pathForTitle(title, extensionOf(from), `${folder}/`, paths);
      // No templates folder yet: the folder it goes into made one, in the same commit (or, where that folder has a file
      // already, naming a template for its new documents, that file written to say so too).
      const marking: TemplatesFile | null = folders.length ? null : { new: null, ...files.get(folder), templates: true };
      const marker = marking && !files.has(folder) ? [{ path: templatesFileOf(folder), text: writeTemplatesFile(marking)! }] : [];
      const { created } = await ctx.create([...marker, { path, text }], { message: `Save ${from} as a template, ${path}`, by: req.person });
      if (!created.includes(path)) throw new Refused(409, `${path} was not made`);
      if (marking && !marker.length) await saveFile(folder, marking, `Use ${folder} as a templates folder`, req.person);
      return { path, folder, title };
    }

    return {
      routes: [
        {
          method: 'GET',
          path: 'templates',
          handle: () => answer(async () => {
            const paths = await ctx.list();
            const files = await templatesFiles(ctx, paths);
            const folders = await templatesFolders(ctx, paths);
            const defaults: { [folder: string]: Json } = Object.fromEntries([...files].flatMap(([f, t]) => (t.new ? [[f, t.new]] : [])));
            return { folders, templates: (await templatesIn(ctx, folders, paths)) as unknown as Json, defaults };
          }),
        },
        { method: 'POST', path: 'new', handle: (req) => answer(() => fromOne(req)) },
        { method: 'POST', path: 'save', handle: (req) => answer(() => save(req)) },
        {
          method: 'POST',
          path: 'folder',
          handle: (req) => answer(async () => {
            const folder = folderParam(str(req.body, 'folder'), false);
            const was = (await templatesFiles(ctx)).get(folder) ?? { templates: false, new: null };
            if (was.templates) throw new Refused(409, S.alreadyFolder(folder));
            await saveFile(folder, { ...was, templates: true }, `Use ${folder} as a templates folder`, req.person);
            return { folder };
          }),
        },
        {
          method: 'DELETE',
          path: 'folder',
          handle: (req) => answer(async () => {
            const folder = folderParam(req.query.get('folder'), false);
            const was = (await templatesFiles(ctx)).get(folder);
            if (!was?.templates) throw new Refused(404, S.notFolder(folder));
            await saveFile(folder, { ...was, templates: false }, `Stop using ${folder} as a templates folder`, req.person);
            return { folder };
          }),
        },
        {
          method: 'POST',
          path: 'default',
          handle: (req) => answer(async () => {
            const folder = folderParam(str(req.body, 'folder'), true);
            const template = str(req.body, 'template');
            const paths = await ctx.list();
            if (template !== null && !(await isTemplate(template, paths))) throw new Refused(400, S.notTemplate(template));
            const was = (await templatesFiles(ctx, paths)).get(folder) ?? { templates: false, new: null };
            if (was.new !== template) {
              const where = folder || 'the top level';
              await saveFile(folder, { ...was, new: template }, template ? `New documents in ${where} from template ${template}` : `New documents in ${where} blank`, req.person);
            }
            return { folder, template };
          }),
        },
      ],
      contributes: [contribute(DRAFT_TEXT, { text: draftText })],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default templatesFeature;
