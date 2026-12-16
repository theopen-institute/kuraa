// Preview (docs/decisions/0089-preview-search-and-outline-are-components.md): the
// open document rendered beside it, and saved as HTML, Word or PDF. Rendering
// is the host's (0041), asked through the core. Its host half serves the export
// styles the panel chooses and edits (0471, step 3): a document's style written
// in its header, the workspace's default in .kuraa/styles.yml, a style's
// settings in its .kuraa/styles/<id>/style.yml, and Kuraa's starting styles,
// each copied into the workspace when it is first used or changed.
//
// A style goes out and comes in as one file (`.kuraa-style`, step 4: ./style-file.ts), added under an id of its own.
//
//   its routes   GET styles, style-file; POST choose, default, save, add-style: ./routes.ts
//   it changes   documents' headers (`style:`), .kuraa/styles.yml, .kuraa/styles/<id>/ (a style's folder, made whole
//                from a style file)
import { routeError } from '@kuraa-writer/feature-kit';
import { defineHost, route, type OtherWorkspaceStyle, type PartRoute, type Person, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { CHOOSE, DEFAULT, REMOVE_YOURS, SAVE, SAVE_TO_YOURS, STYLE_AS_FILE, STYLE_FROM_FILE, STYLES, UPDATE_STYLE } from './routes.js';
import { checkStyleFiles, isTextFile, nameFromFile, packStyle, STYLE_FILE_EXTENSION, unpackStyle, type StyleFileEntry } from './style-file.js';
import { broughtComment, broughtKey, freeId, headerStyle, importedComment, importedFrom, YOUR_STYLES, NO_STYLE, originOf, withFirstLine, workspaceStyleKey, type ImportedFrom, readDefault, readStyleFile, STARTERS, starterFile, STYLES_DIR, STYLES_FILE, styleFile, styleIdOf, writeDefault, writeStyleFile, type StyleSummary } from './styles.js';

/**
 * The workspace's styles, by id, in their names' order (each imported one with where it is from); of those copied from a
 * component's or another workspace's, the key each came from.
 */
async function workspaceStyles(ctx: WorkspaceContext): Promise<{ styles: (StyleSummary & { from?: ImportedFrom })[]; copied: Map<string, string> }> {
  const styles: (StyleSummary & { from?: ImportedFrom })[] = [];
  const copied = new Map<string, string>();
  for (const p of await ctx.list()) {
    const id = styleIdOf(p);
    if (id === null) continue;
    const text = await ctx.read(p);
    if (text === null) continue;
    const from = importedFrom(text);
    styles.push({ ...readStyleFile(id, text), ...(from ? { from } : {}) });
    const key = originOf(text);
    if (key && !copied.has(key)) copied.set(key, id);
  }
  return { styles: styles.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)), copied };
}

/** The person's other workspaces' styles, where it may read them and this host gives them; none otherwise. */
const otherStyles = (ctx: WorkspaceContext): Promise<OtherWorkspaceStyle[]> => ctx.otherWorkspaces.styles().catch(() => []);

/** Another workspace's style or a component's, checked as a style file is, copied into the workspace under an id none has. */
async function copyIn(ctx: WorkspaceContext, s: { id: string; files: StyleFileEntry[]; firstLine: string; what: string }, by: Person | null | undefined): Promise<string> {
  const checked = checkStyleFiles(s.files);
  if ('problem' in checked) throw routeError('bad-request', `${s.what} ${s.id} cannot be used: ${checked.problem}`);
  const yml = new TextDecoder().decode(checked.files[0]!.bytes);
  const name = readStyleFile(s.id, yml).name;
  const taken = [...(await ctx.list()).map(styleIdOf).filter((id): id is string => id !== null), ...STARTERS.map((x) => x.id)];
  const id = taken.includes(s.id) ? freeId(name, taken) : s.id;
  await ctx.create(
    checked.files.map((f, i) => ({ path: `${STYLES_DIR}/${id}/${f.name}`, ...(i === 0 ? { text: withFirstLine(s.firstLine, yml) } : isTextFile(f.name) ? { text: new TextDecoder().decode(f.bytes) } : { bytes: f.bytes }) })),
    { message: `Add ${s.what} ${name}`, by },
  );
  return id;
}

/**
 * A style the workspace has, by id, or by a component's key (acme.house/manuscript), and its id there: copied in from
 * Kuraa's starting styles, or a component's, where it is one and not yet there (a component's under an id from its
 * folder's name, or its name, that no style has; its files checked as a style file's are).
 */
async function have(ctx: WorkspaceContext, key: string, by: Person | null | undefined): Promise<string> {
  const files = await ctx.list();
  if (!key.includes('/')) {
    if (files.includes(styleFile(key))) return key;
    const starter = STARTERS.find((s) => s.id === key);
    if (!starter) throw routeError('not-found', `The workspace has no style ${key}`);
    await ctx.edit(styleFile(key), (text) => text ?? starterFile(starter), { message: `Add Kuraa’s ${starter.name} style`, by });
    return key;
  }
  const copied = (await workspaceStyles(ctx)).copied.get(key);
  if (copied) return copied;
  // Another workspace's (@<its key>/<id>), as it last committed it.
  if (key.startsWith('@')) {
    const [workspace, id] = key.slice(1).split('/') as [string, string];
    const other = (await otherStyles(ctx)).find((s) => s.workspace === workspace && s.id === id);
    const got = other ? await ctx.otherWorkspaces.styleFiles(workspace, id) : null;
    if (!other || !got) throw routeError('not-found', `No workspace on this computer has the style ${key}`);
    return copyIn(ctx, { id, files: got.files, firstLine: importedComment(other.name, workspace, id, got.version, !!other.yours), what: other.yours ? 'your style' : `${other.name}’s style` }, by);
  }
  const brought = (await ctx.exportStyles()).find((s) => broughtKey(s.component, s.id) === key);
  if (!brought) throw routeError('not-found', `No component on this host brings the style ${key}`);
  return copyIn(ctx, { id: brought.id, files: brought.files, firstLine: broughtComment(brought.label, key), what: `${brought.label}’s style` }, by);
}

export const previewFeature = defineHost({
  id: 'preview',
  workspace(ctx) {
    // One change at a time: a style copied in and chosen, or saved twice at once, would lose one.
    const one = ctx.serial();
    const routes: PartRoute[] = [
      route(STYLES, async ({ query }) => {
        const { styles, copied } = await workspaceStyles(ctx);
        const named = query.path ? headerStyle(await ctx.live(query.path) ?? await ctx.read(query.path)) : null;
        const brought = (await ctx.exportStyles())
          .map((s) => {
            const key = broughtKey(s.component, s.id);
            const yml = s.files.find((f) => f.name === 'style.yml');
            return { ...readStyleFile(key, yml ? new TextDecoder().decode(yml.bytes) : ''), from: s.label };
          })
          .filter((s) => !copied.has(s.id));
        const theirs = await otherStyles(ctx);
        const offered = (yours: boolean) => theirs
          .filter((s) => !!s.yours === yours)
          .map((s) => ({ ...readStyleFile(workspaceStyleKey(s.workspace, s.id), s.yml), from: s.name }))
          .filter((s) => !copied.has(s.id));
        return {
          // An imported style says where it is from, and whether it has changed there since (where that workspace is here).
          styles: styles.map(({ from, ...s }) => {
            if (!from) return s;
            const there = theirs.find((t) => t.workspace === from.workspace && t.id === from.id);
            return { ...s, imported: { from: there?.name ?? from.name, yours: from.yours, here: !!there, behind: !!there && there.version !== from.version } };
          }),
          starters: STARTERS.filter((s) => !styles.some((w) => w.id === s.id)),
          brought,
          others: offered(false),
          yours: offered(true),
          keepsYours: await ctx.otherWorkspaces.keepsYours().catch(() => false),
          default: readDefault(await ctx.read(STYLES_FILE)),
          named,
        };
      }),
      // The document's header names the style (so its commit says how it was rendered); null: the workspace's default.
      route(CHOOSE, ({ body, person }) => one(async () => {
        if (!(await ctx.list()).includes(body.path)) throw routeError('not-found', `No ${body.path}`);
        const id = body.style && body.style !== NO_STYLE ? await have(ctx, body.style, person) : body.style;
        const what = id === null ? 'the workspace’s default style' : id === NO_STYLE ? 'no style' : `the style ${id}`;
        await ctx.setHeader(body.path, { style: id }, { message: `Export ${body.path} in ${what}`, by: person });
        return { style: id };
      })),
      route(DEFAULT, ({ body, person }) => one(async () => {
        if (body.style === NO_STYLE) throw routeError('bad-request', 'The default is a style, or none named');
        const id = body.style ? await have(ctx, body.style, person) : null;
        await ctx.edit(STYLES_FILE, (text) => writeDefault(text, id), { message: id ? `Export in the style ${id} by default` : 'No export style by default', by: person });
        return { default: id };
      })),
      // A style's name and settings, into its file as it is (what else it says, and its comments, kept); a new one named from its name.
      route(SAVE, ({ body, person }) => one(async () => {
        const taken = (await ctx.list()).map(styleIdOf).filter((id): id is string => id !== null);
        const id = body.id ?? freeId(body.name, [...taken, ...STARTERS.map((s) => s.id)]);
        if (id === NO_STYLE) throw routeError('bad-request', 'A style may not be named none');
        if (body.id) await have(ctx, id, person);
        const style = { name: body.name, description: body.description, fields: body.fields };
        await ctx.edit(styleFile(id), (text) => writeStyleFile(text, style), { message: body.id ? `Change the style ${body.name}` : `Add the style ${body.name}`, by: person });
        return { id };
      })),
      // A style imported from another workspace brought up to date by hand: its folder replaced by that workspace's, as it
      // last committed it (what was changed here given up, as an import's update is), where it has changed there.
      route(UPDATE_STYLE, ({ body, person }) => one(async () => {
        const text = await ctx.read(styleFile(body.id));
        const from = text === null ? null : importedFrom(text);
        if (!from) throw routeError('bad-request', `The style ${body.id} is not one imported from another workspace`);
        const got = await ctx.otherWorkspaces.styleFiles(from.workspace, from.id).catch(() => null);
        if (!got) throw routeError('not-found', `${from.name} is not on this computer, or no longer has the style ${from.id}`);
        if (got.version === from.version) return { id: body.id, changed: false };
        const checked = checkStyleFiles(got.files);
        if ('problem' in checked) throw routeError('bad-request', `${from.name}’s style ${from.id} cannot be used: ${checked.problem}`);
        const yml = new TextDecoder().decode(checked.files[0]!.bytes);
        const name = readStyleFile(body.id, yml).name;
        const folder = `${STYLES_DIR}/${body.id}`;
        await ctx.replaceFolder(
          folder,
          checked.files.map((f, i) => ({ path: `${folder}/${f.name}`, ...(i === 0 ? { text: withFirstLine(importedComment(from.name, from.workspace, from.id, got.version, from.yours), yml) } : isTextFile(f.name) ? { text: new TextDecoder().decode(f.bytes) } : { bytes: f.bytes }) })),
          { message: `Update the style ${name} from ${from.name}`, by: person },
        );
        return { id: body.id, changed: true };
      })),
      // A style of the workspace kept as one of yours (0471, step 5), offered in every workspace of yours: in place of the
      // one of yours it came from, where it did; its copy here then saying it is one of yours, at the version kept.
      route(SAVE_TO_YOURS, ({ body, person }) => one(async () => {
        const folder = `${STYLES_DIR}/${body.id}/`;
        const paths = (await ctx.list()).filter((p) => p.startsWith(folder)).sort();
        const text = paths.includes(styleFile(body.id)) ? await ctx.read(styleFile(body.id)) : null;
        if (text === null) throw routeError('not-found', `The workspace has no style ${body.id}`);
        const from = importedFrom(text);
        const files = [];
        for (const p of paths) {
          // Its style.yml without the line saying where this copy came from.
          const bytes = p === styleFile(body.id) ? new TextEncoder().encode(withFirstLine('', text)) : await ctx.readBytes(p);
          if (bytes) files.push({ name: p.slice(folder.length), bytes });
        }
        const checked = checkStyleFiles(files);
        if ('problem' in checked) throw routeError('bad-request', `The style ${body.id} cannot be kept: ${checked.problem}`);
        const kept = await ctx.otherWorkspaces.keepYours({ id: from?.yours ? from.id : body.id, files: checked.files, replacing: !!from?.yours });
        const name = readStyleFile(body.id, text).name;
        await ctx.edit(styleFile(body.id), (t) => (t === null ? null : withFirstLine(importedComment(YOUR_STYLES, kept.workspace, kept.id, kept.version, true), t)), { message: `Keep the style ${name} as one of yours`, by: person });
        return { key: workspaceStyleKey(kept.workspace, kept.id) };
      })),
      // The style of yours a workspace's came from taken away from yours (the copies stay as they are).
      route(REMOVE_YOURS, ({ body }) => one(async () => {
        const text = await ctx.read(styleFile(body.id));
        const from = text === null ? null : importedFrom(text);
        if (!from?.yours) throw routeError('bad-request', `The style ${body.id} is not one of yours`);
        await ctx.otherWorkspaces.removeYours(from.id);
        return {};
      })),
      // A style's folder, as one file to save.
      route(STYLE_AS_FILE, async ({ query }) => {
        const folder = `${STYLES_DIR}/${query.id}/`;
        const paths = (await ctx.list()).filter((p) => p.startsWith(folder)).sort();
        if (!paths.includes(styleFile(query.id))) throw routeError('not-found', `The workspace has no style ${query.id}`);
        const files = [];
        for (const p of paths) {
          const bytes = await ctx.readBytes(p);
          if (bytes) files.push({ name: p.slice(folder.length), bytes });
        }
        return { data: packStyle(files), type: 'application/octet-stream', name: `${query.id}${STYLE_FILE_EXTENSION}`, download: true };
      }),
      // A style file made a style of the workspace, whole, in one commit, under an id from its name none has.
      route(STYLE_FROM_FILE, ({ query, body, person }) => one(async () => {
        const read = unpackStyle(body);
        if ('problem' in read) throw routeError('bad-request', read.problem);
        const yml = new TextDecoder().decode(read.files[0]!.bytes);
        const said = readStyleFile('', yml).name;
        const name = said || nameFromFile(query.name) || 'Style';
        const taken = (await ctx.list()).map(styleIdOf).filter((id): id is string => id !== null);
        const id = freeId(name, [...taken, ...STARTERS.map((s) => s.id)]);
        // Named, where it was not, so that it is called what it was added as.
        const files = read.files.map((f) => ({ path: `${STYLES_DIR}/${id}/${f.name}`, ...(isTextFile(f.name) ? { text: f === read.files[0] && !said ? writeStyleFile(yml, { ...readStyleFile(id, yml), name }) : new TextDecoder().decode(f.bytes) } : { bytes: f.bytes }) }));
        await ctx.create(files, { message: `Add the style ${name}`, by: person });
        return { id, name };
      })),
    ];
    return { routes };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default previewFeature;
