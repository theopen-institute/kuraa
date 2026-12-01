// Templates (docs/decisions/0200-templates.md): documents to start new ones
// from. A templates folder is a folder with `.kuraa-templates.yml` in it
// (./contract); its documents, and those in folders inside it, are templates.
// Its host half lists them, makes a folder a templates folder or an ordinary
// one again, and makes the documents: a new one from a template (its text as it
// is now, with the title given), and a template from a document.
//
//   its routes   GET templates                          the templates folders, and their templates in order
//                POST new {template, folder, title}     a new document from a template, in a folder
//                POST folder {folder}                   a folder made a templates folder
//                DELETE folder?folder=                  an ordinary folder again (its documents stay)
//                POST save {path}                       a document copied into a templates folder (one made if none)
//   it writes    files named .kuraa-templates.yml (`names`), in their folders; new documents (`create`)
import { defineFeature, orderFileOf, parseOrder, type FeatureContext, type FeatureRequest, type FeatureResponse, type Json } from '@kuraa/feature-kit/host';
import { inOrder } from '@kuraa/files/contract';
import { pathForTitle } from '@kuraa/kernel';
import { fromTemplate, inTemplates, readTemplatesFile, TEMPLATES_FILE, templatesFileOf, templatesFolderOf, writeTemplatesFile } from './contract.js';
import { S } from './strings.js';

export { TEMPLATES_FILE, fromTemplate, inTemplates, readTemplatesFile, templatesFileOf, templatesFolderOf, writeTemplatesFile } from './contract.js';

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
const textNow = async (ctx: FeatureContext, path: string): Promise<string | null> => (await ctx.live(path)) ?? (await ctx.read(path));

/** The templates folders, by their files (one saying `templates: false` makes none). */
export async function templatesFolders(ctx: FeatureContext, paths?: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  for (const p of paths ?? (await ctx.list())) {
    const folder = templatesFolderOf(p);
    if (folder !== null && readTemplatesFile((await ctx.read(p)) ?? '').templates) out.push(folder);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/**
 * The templates, in the order the file tree shows them: each templates folder
 * in turn, and in it each folder's documents in its order (then by title),
 * those of the folders inside it after; not what is kept beside a document,
 * nor the app's own files.
 */
export async function templatesIn(ctx: FeatureContext, folders: readonly string[], paths: readonly string[]): Promise<Template[]> {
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

export const templatesFeature = defineFeature({
  id: 'templates',
  label: S.label,
  description: S.description,
  onByDefault: true,
  names: [TEMPLATES_FILE],
  open(ctx) {
    // Its client halves know which folders are templates folders: told again when files change.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['rename', 'delete', 'merge', 'commit', 'disk'] as const).map((e) => ctx.on(e, changed));

    /** A new document from a template, in a folder, with a title: its path. */
    async function fromOne(req: FeatureRequest): Promise<Json> {
      const template = str(req.body, 'template') ?? '';
      const folder = folderParam(str(req.body, 'folder') ?? '', true);
      const title = (str(req.body, 'title') ?? '').replace(/\s+/g, ' ').trim();
      if (!title) throw new Refused(400, S.needsTitle);
      const paths = await ctx.list();
      const type = ctx.typeOf(template);
      if (bad(template) || !paths.includes(template) || !type?.title || inTemplates(template, await templatesFolders(ctx, paths)) === null) {
        throw new Refused(400, S.notTemplate(template));
      }
      const text = await textNow(ctx, template);
      if (text === null) throw new Refused(404, S.notTemplate(template));
      const path = pathForTitle(title, extensionOf(template), folder ? `${folder}/` : '', paths);
      const { created } = await ctx.create([{ path, text: fromTemplate(type.title, text, title) }], { message: `New ${path} from template ${template}`, by: req.person });
      if (!created.includes(path)) throw new Refused(409, `${path} was not made`);
      return { path };
    }

    /** A document copied into a templates folder (the first; one named Templates made where there is none): its path and folder. */
    async function save(req: FeatureRequest): Promise<Json> {
      const from = str(req.body, 'path') ?? '';
      const paths = await ctx.list();
      const type = ctx.typeOf(from);
      if (bad(from) || !paths.includes(from) || !type?.title) throw new Refused(400, 'path: a document of the workspace');
      const folders = await templatesFolders(ctx, paths);
      if (inTemplates(from, folders) !== null) throw new Refused(409, S.notTemplate(from));
      const text = await textNow(ctx, from);
      if (text === null) throw new Refused(404, `No ${from} here`);
      const folder = folders[0] ?? S.defaultFolder;
      const title = type.title.read(text) ?? nameOf(from);
      const path = pathForTitle(title, extensionOf(from), `${folder}/`, paths);
      const marker = folders.length ? [] : [{ path: templatesFileOf(folder), text: writeTemplatesFile() }];
      const { created } = await ctx.create([...marker, { path, text }], { message: `Save ${from} as a template, ${path}`, by: req.person });
      if (!created.includes(path)) throw new Refused(409, `${path} was not made`);
      return { path, folder, title };
    }

    return {
      routes: [
        {
          method: 'GET',
          path: 'templates',
          handle: () => answer(async () => {
            const paths = await ctx.list();
            const folders = await templatesFolders(ctx, paths);
            return { folders, templates: (await templatesIn(ctx, folders, paths)) as unknown as Json };
          }),
        },
        { method: 'POST', path: 'new', handle: (req) => answer(() => fromOne(req)) },
        { method: 'POST', path: 'save', handle: (req) => answer(() => save(req)) },
        {
          method: 'POST',
          path: 'folder',
          handle: (req) => answer(async () => {
            const folder = folderParam(str(req.body, 'folder'), false);
            const file = templatesFileOf(folder);
            const paths = await ctx.list();
            if ((await templatesFolders(ctx, paths)).includes(folder)) throw new Refused(409, S.alreadyFolder(folder));
            // One saying `templates: false` is written again; else the file is new.
            if (paths.includes(file)) await ctx.write(file, writeTemplatesFile(), { by: req.person });
            else await ctx.create([{ path: file, text: writeTemplatesFile() }], { message: `Use ${folder} as a templates folder`, by: req.person });
            return { folder };
          }),
        },
        {
          method: 'DELETE',
          path: 'folder',
          handle: (req) => answer(async () => {
            const folder = folderParam(req.query.get('folder'), false);
            if (!(await ctx.list()).includes(templatesFileOf(folder))) throw new Refused(404, S.notFolder(folder));
            await ctx.write(templatesFileOf(folder), null, { by: req.person });
            return { folder };
          }),
        },
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});
