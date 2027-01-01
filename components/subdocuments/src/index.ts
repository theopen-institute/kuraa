// Documents in documents (docs/decisions/0147-documents-in-documents.md): a
// document can have documents in it, and a folder a text of its own. Both are a
// folder with its text in it, as `index.md` (./contract); the core gives every
// view that text (`folderText`), so the file tree shows the folder as its text,
// headed by its title, Compile puts its text under its heading, the corkboard
// shows its synopsis. Its host half says which file is a folder's text, and
// does for its client half what only a host can: list the workspace, read a
// document as it is now, make new documents.
//
//   its routes   (./routes.ts)
//                GET texts                  the folders with text of their own
//                GET neighbours?path=       what is after a document in its folder, with its documents, and the folder's names in order
//                POST bring {path,into}     a document's text as it is now, to be put in another, its own files with it
//                POST split {path,title,text}  the new document a split makes, after the one split
//                POST text {folder}         a folder given a text of its own, titled by its name
import { routeError } from '@kuraa-writer/feature-kit';
import { broughtText, contribute, defineHost, FOLDER_TEXT, orderFileOf, parseOrder, route, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { arranged, byShownName, draftNames } from '@kuraa-writer/feature-kit/workspace';
import { inAppFolder, isAppPath, KEEP_FILE, pathForTitle } from '@kuraa-writer/feature-kit/workspace';
import { folderTextName, isFolderText, placeAfter } from './contract.js';
import { BRING, GIVE_TEXT, NEIGHBOURS, SPLIT, TEXTS } from './routes.js';
import { S } from './strings.js';

export { folderTextName, isFolderText, nestedPlace, orderAfterNesting, placeAfter, TEXT_NAMES } from './contract.js';

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const bad = (p: string) => !p || p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.');

/** A document as it is now: its open room's text, else its file's. */
const textNow = async (ctx: WorkspaceContext, path: string): Promise<string | null> => (await ctx.live(path)) ?? (await ctx.read(path));

/** Whether a file is a document with a title (a Markdown or R Markdown document, say). */
const isDocument = (ctx: WorkspaceContext, path: string) => !!ctx.typeOf(path)?.header?.title;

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
export async function shownNames(ctx: WorkspaceContext, folder: string, paths: readonly string[]): Promise<string[]> {
  const prefix = folder ? `${folder}/` : '';
  const folders = new Set<string>();
  const files: { path: string; title: string | null }[] = [];
  for (const p of paths) {
    if (!p.startsWith(prefix) || ctx.belongsTo(p) !== null) continue;
    const rest = p.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash >= 0) {
      // Not the workspace's own folder, nor the app's own files and git's placeholder: never in a folder's order.
      if (!inAppFolder(prefix + rest.slice(0, slash))) folders.add(rest.slice(0, slash));
      continue;
    }
    if (isAppPath(p) || rest === KEEP_FILE) continue;
    const type = ctx.typeOf(p);
    const titled = type?.header?.title;
    files.push({ path: p, title: titled ? titled.read((await textNow(ctx, p)) ?? '') : null });
  }
  const own = folder ? folderTextName([...files.map((f) => nameOf(f.path))]) : null;
  files.sort(byShownName);
  const order = await ctx.read(orderFileOf(folder));
  const named = (names: string[]) => names.map((name) => ({ name }));
  return arranged(named([...folders].sort((a, b) => a.localeCompare(b))), named(files.map((f) => nameOf(f.path)).filter((n) => n !== own)), draftNames(files), order === null ? null : parseOrder(order)).map((c) => c.name);
}

/** What a document is called: its title, else its file's name. */
const titleOf = async (ctx: WorkspaceContext, path: string): Promise<string> => ctx.typeOf(path)?.header?.title?.read((await textNow(ctx, path)) ?? '') ?? nameOf(path);

/** The documents of a type in a folder, all through it, as the file tree shows them: a folder's own text before what is in it. */
async function documentsIn(ctx: WorkspaceContext, folder: string, type: string, paths: readonly string[]): Promise<string[]> {
  const inside = paths.filter((p) => p.startsWith(`${folder}/`));
  const own = folderTextName(inside.filter((p) => folderOf(p) === folder).map(nameOf));
  const out = own ? [`${folder}/${own}`] : [];
  for (const name of await shownNames(ctx, folder, paths)) {
    const path = `${folder}/${name}`;
    out.push(...(inside.includes(path) ? [path] : await documentsIn(ctx, path, type, paths)));
  }
  return out.filter((p) => isDocument(ctx, p) && ctx.typeOf(p)?.id === type);
}

export const subdocumentsFeature = defineHost({
  id: 'subdocuments',
  // Off by default (0371): turned on, a folder's index.md is shown as the folder.
  // A folder's own text (0147): its index.md, for every view through the core.
  contributes: [contribute(FOLDER_TEXT, { of: (_folder, names) => folderTextName(names) })],
  workspace(ctx) {
    // Its client halves know which folders have text: told again when files change.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['rename', 'delete', 'merge', 'commit'] as const).map((e) => ctx.on(e, changed));
    return {
      routes: [
        route(TEXTS, async () => ({ folders: foldersWithText(await ctx.list()) })),
        route(NEIGHBOURS, async ({ query }) => {
          const path = query.path;
          if (bad(path)) throw routeError('bad-request', 'path: a document of the workspace');
          const paths = await ctx.list();
          const names = await shownNames(ctx, folderOf(path), paths);
          const nextName = names[names.indexOf(nameOf(path)) + 1];
          const nextPath = nextName === undefined || names.indexOf(nameOf(path)) < 0 ? null : (folderOf(path) ? `${folderOf(path)}/` : '') + nextName;
          if (nextPath === null) return { next: null, names };
          const inNext = paths.includes(nextPath) ? (isDocument(ctx, nextPath) ? [nextPath] : []) : await documentsIn(ctx, nextPath, ctx.typeOf(path)?.id ?? '', paths);
          const documents = await Promise.all(inNext.map(async (p) => ({ path: p, title: await titleOf(ctx, p) })));
          // A folder is called by its own text's title, where it has one, as the tree calls it.
          const first = documents[0];
          const title = first && (first.path === nextPath || (isFolderText(first.path) && folderOf(first.path) === nextPath)) ? first.title : nameOf(nextPath);
          return { next: first ? { path: nextPath, title, documents } : null, names };
        }),
        route(BRING, async ({ body: { path, into }, person }) => {
          if (bad(path) || !isDocument(ctx, path)) throw routeError('bad-request', 'path: a document of the workspace');
          if (bad(into) || !isDocument(ctx, into)) throw routeError('bad-request', 'into: the document it is merged into');
          const now = await textNow(ctx, path);
          if (now === null) throw routeError('not-found', `No ${path} here`);
          const { text, files } = await broughtText(ctx, now, path, into);
          if (files.length) await ctx.create(files, { message: `Copy files of ${path} to ${into}`, by: person });
          return { text };
        }),
        route(SPLIT, async ({ body, person }) => {
          const path = body.path;
          const title = body.title.replace(/\s+/g, ' ').trim();
          if (bad(path) || !isDocument(ctx, path)) throw routeError('bad-request', 'path: the document split');
          if (!title) throw routeError('bad-request', 'A split needs the new document’s title and text');
          const folder = folderOf(path);
          const paths = await ctx.list();
          const ext = nameOf(path).includes('.') ? nameOf(path).slice(nameOf(path).lastIndexOf('.')) : '.md';
          const made = pathForTitle(title, ext, folder ? `${folder}/` : '', paths);
          // The split is said in its commit, for every device (0146: what follows a split).
          const message = `Split ${made} from ${path}\n\nKuraa-Split: ${path} -> ${made}`;
          // A copy of part of the one split: read by whoever reads that, and none of it new writing.
          const { text, files } = await broughtText(ctx, body.text, path, made);
          const { created } = await ctx.create([{ path: made, text, copiedFrom: path }, ...files], { message, by: person });
          if (!created.includes(made)) throw routeError('conflict', `${made} was not made`);
          const names = placeAfter(await shownNames(ctx, folder, await ctx.list()), nameOf(made), nameOf(path));
          return { path: made, names };
        }),
        route(GIVE_TEXT, async ({ body, person }) => {
          const folder = body.folder.replace(/^\/+|\/+$/g, '');
          if (bad(folder)) throw routeError('bad-request', 'folder: a folder of the workspace');
          const paths = await ctx.list();
          if (folderTextName(paths.filter((p) => folderOf(p) === folder).map(nameOf)) !== null) throw routeError('conflict', S.folderHasText(folder));
          const path = `${folder}/index.md`;
          const type = ctx.typeOf(path);
          const title = nameOf(folder);
          const titled = type?.header?.title;
          const text = titled ? titled.write('\n', title) : `---\ntitle: ${JSON.stringify(title)}\n---\n`;
          await ctx.create([{ path, text }], { message: `Give ${folder} a text of its own`, by: person });
          return { path };
        }),
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default subdocumentsFeature;
