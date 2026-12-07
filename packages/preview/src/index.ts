// Preview (docs/decisions/0089-preview-search-and-outline-are-components.md): the
// open document rendered beside it, and saved as HTML, Word or PDF. Rendering
// is the host's (0041), asked through the core. Its host half serves the export
// styles the panel chooses and edits (0471, step 3): a document's style written
// in its header, the workspace's default in .kuraa/styles.yml, a style's
// settings in its .kuraa/styles/<id>/style.yml, and Kuraa's starting styles,
// each copied into the workspace when it is first used or changed.
//
//   its routes   GET styles; POST choose, default, save: ./routes.ts
//   it changes   documents' headers (`style:`), .kuraa/styles.yml, .kuraa/styles/*/style.yml
import { routeError } from '@kuraa-writer/feature-kit';
import { defineHost, route, type PartRoute, type Person, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { CHOOSE, DEFAULT, SAVE, STYLES } from './routes.js';
import { freeId, headerStyle, NO_STYLE, readDefault, readStyleFile, STARTERS, starterFile, STYLES_FILE, styleFile, styleIdOf, writeDefault, writeStyleFile, type StyleSummary } from './styles.js';

/** The workspace's styles, by id, in their names' order. */
async function workspaceStyles(ctx: WorkspaceContext): Promise<StyleSummary[]> {
  const out: StyleSummary[] = [];
  for (const p of await ctx.list()) {
    const id = styleIdOf(p);
    if (id === null) continue;
    const text = await ctx.read(p);
    if (text !== null) out.push(readStyleFile(id, text));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** A style the workspace has, by id, copied in from Kuraa's starting styles where it is one of them and not yet there. */
async function have(ctx: WorkspaceContext, id: string, by: Person | null | undefined): Promise<void> {
  if ((await ctx.list()).includes(styleFile(id))) return;
  const starter = STARTERS.find((s) => s.id === id);
  if (!starter) throw routeError('not-found', `The workspace has no style ${id}`);
  await ctx.edit(styleFile(id), (text) => text ?? starterFile(starter), { message: `Add Kuraa’s ${starter.name} style`, by });
}

export const previewFeature = defineHost({
  id: 'preview',
  workspace(ctx) {
    // One change at a time: a style copied in and chosen, or saved twice at once, would lose one.
    const one = ctx.serial();
    const routes: PartRoute[] = [
      route(STYLES, async ({ query }) => {
        const styles = await workspaceStyles(ctx);
        const named = query.path ? headerStyle(await ctx.live(query.path) ?? await ctx.read(query.path)) : null;
        return {
          styles,
          starters: STARTERS.filter((s) => !styles.some((w) => w.id === s.id)),
          default: readDefault(await ctx.read(STYLES_FILE)),
          named,
        };
      }),
      // The document's header names the style (so its commit says how it was rendered); null: the workspace's default.
      route(CHOOSE, ({ body, person }) => one(async () => {
        const id = body.style;
        if (!(await ctx.list()).includes(body.path)) throw routeError('not-found', `No ${body.path}`);
        if (id && id !== NO_STYLE) await have(ctx, id, person);
        const what = id === null ? 'the workspace’s default style' : id === NO_STYLE ? 'no style' : `the style ${id}`;
        await ctx.setHeader(body.path, { style: id }, { message: `Export ${body.path} in ${what}`, by: person });
        return { style: id };
      })),
      route(DEFAULT, ({ body, person }) => one(async () => {
        const id = body.style;
        if (id === NO_STYLE) throw routeError('bad-request', 'The default is a style, or none named');
        if (id) await have(ctx, id, person);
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
    ];
    return { routes };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default previewFeature;
