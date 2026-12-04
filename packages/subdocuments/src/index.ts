// Documents in documents (docs/decisions/0147-documents-in-documents.md): a
// document can have documents in it, and a folder a text of its own. Both are a
// folder with its text in it, as `index.md` (./contract); the core gives every
// view that text (`folderText`), so the file tree shows the folder as its text,
// headed by its title, Compile puts its text under its heading, the corkboard
// shows its synopsis. Its host half says which file is a folder's text, and
// does for its client half what only a host can: list the workspace, read a
// document as it is now, make new documents.
//
//   its routes   GET texts                  the folders with text of their own
//                GET neighbours?path=       the document after one in its folder, and the folder's names in order
//                GET text?path=             a document as it is now (its room's, else its file's)
//                POST split {path,title,text}  the new document a split makes, after the one split
//                POST text {folder}         a folder given a text of its own, titled by its name
import { defineFeature, orderFileOf, parseOrder, type FeatureContext, type FeatureResponse, type Json } from '@kuraa/feature-kit/host';
import { arranged, byShownName, draftNames } from '@kuraa/files/contract';
import { pathForTitle } from '@kuraa/kernel';
import { folderTextName, placeAfter } from './contract.js';
import { S } from './strings.js';

export { folderTextName, isFolderText, nestedPlace, orderAfterNesting, placeAfter, TEXT_NAMES } from './contract.js';

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const bad = (p: string) => !p || p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.');
/** The app's own files, and git's placeholder: never in a folder's order. */
const hidden = (name: string) => name.startsWith('.kuraa') || name === '.gitkeep';

/** A document as it is now: its open room's text, else its file's. */
const textNow = async (ctx: FeatureContext, path: string): Promise<string | null> => (await ctx.live(path)) ?? (await ctx.read(path));

/** Whether a file is a document with a title (a Markdown or R Markdown document, say). */
const isDocument = (ctx: FeatureContext, path: string) => !!ctx.typeOf(path)?.title;

/** The folders with text of their own, among the workspace's files. */
export function foldersWithText(paths: readonly string[]): string[] {
  const names = new Map<string, string[]>();
  for (const p of paths) {
    if (!p.includes('/')) continue;
    const folder = folderOf(p);
    names.set(folder, [...(names.get(folder) ?? []), nameOf(p)]);
  }
  return [...names].filter(([, n]) => folderTextName(n) !== null).map(([f]) => f).sort();
}

/**
 * What is directly in a folder, by name, in the order the file tree shows it
 * (its order, then folders by name and documents by title): not its own text,
 * not what is kept beside a document, nor the app's own files.
 */
export async function shownNames(ctx: FeatureContext, folder: string, paths: readonly string[]): Promise<string[]> {
  const prefix = folder ? `${folder}/` : '';
  const folders = new Set<string>();
  const files: { path: string; title: string | null }[] = [];
  for (const p of paths) {
    if (!p.startsWith(prefix) || ctx.belongsTo(p) !== null) continue;
    const rest = p.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash >= 0) {
      if (!hidden(rest.slice(0, slash))) folders.add(rest.slice(0, slash));
      continue;
    }
    if (hidden(rest)) continue;
    const type = ctx.typeOf(p);
    files.push({ path: p, title: type?.title ? type.title.read((await textNow(ctx, p)) ?? '') : null });
  }
  const own = folder ? folderTextName([...files.map((f) => nameOf(f.path))]) : null;
  files.sort(byShownName);
  const order = await ctx.read(orderFileOf(folder));
  const named = (names: string[]) => names.map((name) => ({ name }));
  return arranged(named([...folders].sort((a, b) => a.localeCompare(b))), named(files.map((f) => nameOf(f.path)).filter((n) => n !== own)), draftNames(files), order === null ? null : parseOrder(order)).map((c) => c.name);
}

const str = (body: Json | undefined, key: string): string | null => {
  const v = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, Json>)[key] : undefined;
  return typeof v === 'string' ? v : null;
};

export const subdocumentsFeature = defineFeature({
  id: 'subdocuments',
  label: S.label,
  description: S.description,
  // Off by default (0371): turned on, a folder's index.md is shown as the folder.
  onByDefault: false,
  // A folder's own text (0147): its index.md, for every view through the core.
  folderText: (_folder, names) => folderTextName(names),
  open(ctx) {
    // Its client halves know which folders have text: told again when files change.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['rename', 'delete', 'merge', 'commit'] as const).map((e) => ctx.on(e, changed));
    return {
      routes: [
        {
          method: 'GET',
          path: 'texts',
          handle: async (): Promise<FeatureResponse> => ({ body: { folders: foldersWithText(await ctx.list()) } }),
        },
        {
          method: 'GET',
          path: 'neighbours',
          handle: async ({ query }): Promise<FeatureResponse> => {
            const path = query.get('path') ?? '';
            if (bad(path)) return { status: 400, body: { message: 'path: a document of the workspace' } };
            const paths = await ctx.list();
            const names = await shownNames(ctx, folderOf(path), paths);
            const nextName = names[names.indexOf(nameOf(path)) + 1];
            const nextPath = nextName === undefined || names.indexOf(nameOf(path)) < 0 ? null : (folderOf(path) ? `${folderOf(path)}/` : '') + nextName;
            const next = nextPath && paths.includes(nextPath) && isDocument(ctx, nextPath)
              ? { path: nextPath, title: ctx.typeOf(nextPath)!.title!.read((await textNow(ctx, nextPath)) ?? '') ?? nameOf(nextPath) }
              : null;
            return { body: { next, names } };
          },
        },
        {
          method: 'GET',
          path: 'text',
          handle: async ({ query }): Promise<FeatureResponse> => {
            const path = query.get('path') ?? '';
            if (bad(path) || !isDocument(ctx, path)) return { status: 400, body: { message: 'path: a document of the workspace' } };
            const text = await textNow(ctx, path);
            return text === null ? { status: 404, body: { message: `No ${path} here` } } : { body: { text } };
          },
        },
        {
          method: 'POST',
          path: 'split',
          handle: async ({ body, person }): Promise<FeatureResponse> => {
            const path = str(body, 'path') ?? '';
            const title = (str(body, 'title') ?? '').replace(/\s+/g, ' ').trim();
            const text = str(body, 'text');
            if (bad(path) || !isDocument(ctx, path)) return { status: 400, body: { message: 'path: the document split' } };
            if (!title || text === null) return { status: 400, body: { message: 'A split needs the new document’s title and text' } };
            const folder = folderOf(path);
            const paths = await ctx.list();
            const ext = nameOf(path).includes('.') ? nameOf(path).slice(nameOf(path).lastIndexOf('.')) : '.md';
            const made = pathForTitle(title, ext, folder ? `${folder}/` : '', paths);
            // The split is said in its commit, for every device (0146: what follows a split).
            const message = `Split ${made} from ${path}\n\nKuraa-Split: ${path} -> ${made}`;
            const { created } = await ctx.create([{ path: made, text }], { message, by: person });
            if (!created.includes(made)) return { status: 409, body: { message: `${made} was not made` } };
            const names = placeAfter(await shownNames(ctx, folder, await ctx.list()), nameOf(made), nameOf(path));
            return { body: { path: made, names } };
          },
        },
        {
          method: 'POST',
          path: 'text',
          handle: async ({ body, person }): Promise<FeatureResponse> => {
            const folder = (str(body, 'folder') ?? '').replace(/^\/+|\/+$/g, '');
            if (bad(folder)) return { status: 400, body: { message: 'folder: a folder of the workspace' } };
            const paths = await ctx.list();
            if (folderTextName(paths.filter((p) => folderOf(p) === folder).map(nameOf)) !== null) return { status: 409, body: { message: S.folderHasText(folder) } };
            const path = `${folder}/index.md`;
            const type = ctx.typeOf(path);
            const title = nameOf(folder);
            const text = type?.title ? type.title.write('\n', title) : `---\ntitle: ${JSON.stringify(title)}\n---\n`;
            await ctx.create([{ path, text }], { message: `Give ${folder} a text of its own`, by: person });
            return { body: { path } };
          },
        },
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default subdocumentsFeature;
