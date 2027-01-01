// Shapes (docs/decisions/0586-shapes.md), the host half: the shapes the components in use define (`shapes.definitions`,
// ./contract.ts) and those the workspace writes (`.kuraa/shapes/<id>.yml`, step 4), and which documents of the workspace
// each applies to, from the workspace's index (no document is parsed here for it). Its page half checks the open
// document against its shapes and shows what it finds under the title (./client.ts), and lists them in Settings.
//
//   its routes   GET shapes; POST id; POST make; GET templates; POST template: ./routes.ts
//   it offers    shapes.workspace 1.1: the shapes in effect, the folders set aside (`shapes.set-aside`: templates folders,
//                0591), the shapes a document may be begun from by name, and what a new document begins with
//   it writes    a document's id (`kuraa-document-id`, 0182), where a link to it is chosen and it has none; a new shape
//                file of the workspace's, where one is asked for; a template brought up to its shape, asked on the page
//                of shapes (./refresh.ts)
import { offer, routeError } from '@kuraa-writer/feature-kit';
import { defineHost, route, WORKSPACE_INDEX_SERVICE, type IndexedDocument, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { documentIdFields, documentIdIn, newDocumentId } from '@kuraa-writer/feature-kit/workspace';
import { basesOf, inFolders, readShapes, SET_ASIDE, SHAPE_DEFINITIONS, SHAPE_ID, SHAPES_SERVICE, shapesOf, WORKSPACE_SHAPES, type Shape, type ShapeGiven, type ShapeProblem } from './contract.js';
import { parse } from 'yaml';
import { fieldOf, starterFor } from './start.js';
import { DOCUMENT_ID, MAKE_SHAPE, SHAPES, TEMPLATES_BEHIND, UPDATE_TEMPLATE } from './routes.js';
import { upToShape } from './refresh.js';

export { basesOf, extendShape, inFolders, readShapes, SET_ASIDE, SHAPE_DEFINITIONS, SHAPES_SERVICE, shapeInPlaceOf, shapesOf, WORKSPACE_SHAPES, type ShapesService, type ShapesSetAside, type ShapeDefinitions, type ShapeGiven, type ShapeProblem } from './contract.js';
export { fieldOf, starterFor, starterText } from './start.js';

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** Whether a workspace path is a shape file of the workspace's: directly in `.kuraa/shapes/`, ending .yml or .yaml. */
export const isShapeFile = (path: string) => path.startsWith(`${WORKSPACE_SHAPES}/`) && !path.slice(WORKSPACE_SHAPES.length + 1).includes('/') && /\.ya?ml$/.test(path);

/** A workspace's shape files read (YAML), each as given; and what could not be read as YAML, as a problem of its file. */
export function workspaceShapes(files: readonly { path: string; text: string }[]): { given: ShapeGiven[]; problems: ShapeProblem[] } {
  const given: ShapeGiven[] = [];
  const problems: ShapeProblem[] = [];
  for (const { path, text } of files) {
    try {
      given.push({ from: 'workspace', file: path, value: parse(text) as unknown });
    } catch (e) {
      problems.push({ from: 'workspace', file: path, shape: null, says: `It is not YAML Kuraa can read: ${(e as Error).message.split('\n')[0]}` });
    }
  }
  return { given, problems };
}

/**
 * A new shape file's text (step 4): one extending a component's (`base`), saying only what it is, the base's comments
 * telling how to change it; or one of its own, the least a shape says. Comments are for whoever edits it as text.
 */
export function newShapeText(id: string, base: Shape | null): string {
  if (base) {
    return [
      `# A shape of this workspace, changing ${base.name} (${base.id}) for it: what it does not say is ${base.id}’s.`,
      '# A field or part given here takes the place of the one of its name there, one given as null is taken away,',
      '# and a body, guard or applies given here replaces its. It takes its place in the documents it applies to.',
      `id: ${id}`,
      `name: ${JSON.stringify(base.name)}`,
      `extends: ${base.id}`,
      'version: 1',
      '',
    ].join('\n');
  }
  return [
    '# A shape of this workspace: what a kind of document holds. Its documents: those whose header says',
    `# shape: ${id} (or those in a folder: applies: { folder: Visits }).`,
    `id: ${id}`,
    'name: New shape',
    'version: 1',
    `applies: { field: shape, is: ${id} }`,
    'guard: parts',
    'body: any*',
    '',
  ].join('\n');
}

/** An id not taken, from the one wanted: `concept-map`, else `concept-map-2`, …; both an id and a file. */
export function freeId(wanted: string, taken: (id: string) => boolean): string {
  const stem = wanted.replace(/[^a-z0-9.-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 90) || 'shape';
  for (let n = 1; ; n++) {
    const id = n === 1 ? stem : `${stem}-${n}`;
    if (SHAPE_ID.test(id) && !taken(id)) return id;
  }
}

/**
 * The documents a link may name or a shape applies to, by the index's fields and the document's type: each that
 * carries an id or has a shape, its path, id, title and shapes' ids, those its shapes extend among them (a document of
 * a project's concept map is a concept map, for a link wanting one). One with an id and no shape is still listed, so
 * that a link to it is a link to a document found (of no shape), not to one missing. One in a folder set aside (a
 * template, 0591 §3) is not listed: it is no document of its shapes elsewhere.
 */
export function documentsOf(shapes: ReadonlyMap<string, Shape>, documents: readonly IndexedDocument[], typeOf: (path: string) => string | undefined, aside: readonly string[] = []) {
  const out: { path: string; id: string | null; title: string | null; shapes: string[] }[] = [];
  if (!shapes.size) return out;
  for (const d of documents) {
    if (inFolders(d.path, aside)) continue;
    const own = shapesOf(shapes, { path: d.path, fields: d.fields, type: typeOf(d.path) }).map((s) => s.id);
    const of = [...new Set([...own, ...own.flatMap((id) => basesOf(shapes, id))])];
    if (of.length || d.id) out.push({ path: d.path, id: d.id, title: d.title, shapes: of });
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export const shapesFeature = defineHost({
  id: 'shapes',
  // The workspace's shapes, one file each, written where asked (MAKE_SHAPE); edited as text in the editor.
  files: () => [`${WORKSPACE_SHAPES}/*.yml`, `${WORKSPACE_SHAPES}/*.yaml`],
  workspace(ctx: WorkspaceContext) {
    const contributed = (): ShapeGiven[] => ctx.contributions(SHAPE_DEFINITIONS).flatMap((c) => (c.value?.shapes ?? []).map((value) => ({ from: c.from, value })));
    const files = async () => (await ctx.list()).filter(isShapeFile).sort();
    // The components' and the workspace's, and what will not do in the workspace's files as YAML.
    const given = async () => {
      const read = await Promise.all((await files()).map(async (path) => ({ path, text: (await ctx.read(path)) ?? '' })));
      const written = workspaceShapes(read);
      return { given: [...contributed(), ...written.given], problems: written.problems };
    };
    // Pages told a moment after anything their lists depend on changes: a document saved (its fields), a shape file
    // written, files moved, a component turned on or off (its shapes).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => ctx.tell({ changed: true }), 400);
    };
    // A commit too: a folder set aside may have been made (a templates folder's file written).
    const stops = [...(['save', 'rename', 'delete', 'merge', 'disk', 'commit'] as const).map((e) => ctx.on(e, changed)), ctx.onContributions(changed)];
    // The folders the components in use set aside (0591 §3); one that fails sets nothing aside.
    const aside = async (): Promise<string[]> => {
      const out: string[] = [];
      for (const c of ctx.contributions(SET_ASIDE)) {
        try {
          const folders = await c.value?.folders();
          if (Array.isArray(folders)) out.push(...folders.filter((f): f is string => typeof f === 'string' && f !== ''));
        } catch (e) {
          ctx.log(`${c.from}: the folders it sets aside: ${(e as Error).message}`);
        }
      }
      return [...new Set(out)];
    };
    const inEffect = async () => readShapes((await given()).given).shapes;
    /** The documents in the folders set aside: the workspace's templates. */
    const templates = async () => {
      const folders = await aside();
      return folders.length ? (await ctx.list()).filter((p) => inFolders(p, folders) && ctx.typeOf(p)) : [];
    };
    return {
      services: [
        offer(SHAPES_SERVICE, {
          // The shapes in effect, for a component reading its own kinds as the workspace changed them (Khaani).
          shapes: inEffect,
          setAside: aside,
          // The workspace's own shapes that apply by a field's value: begun by name, from New from template… (0591 §2).
          startable: async () => {
            const { given: list } = await given();
            const shapes = readShapes(list).shapes;
            const own = new Set(list.filter((g) => g.file).map((g) => (g.value && typeof g.value === 'object' ? (g.value as { id?: unknown }).id : null)));
            return [...shapes.values()].filter((s) => own.has(s.id) && fieldOf(s)).map((s) => ({ id: s.id, name: s.name }));
          },
          starter: async (path: string, shape?: string) => {
            const type = ctx.typeOf(path);
            return type ? starterFor(await inEffect(), path, type, shape) : null;
          },
        }),
      ],
      routes: [
        route(SHAPES, async () => {
          const { given: list, problems: unread } = await given();
          const { shapes, problems } = readShapes(list);
          const index = ctx.service(WORKSPACE_INDEX_SERVICE);
          const documents = index && shapes.size ? documentsOf(shapes, await index.documents(), (p) => ctx.typeOf(p)?.id, await aside()) : [];
          return { shapes: list, problems: [...unread, ...problems], documents };
        }),
        route(MAKE_SHAPE, async ({ body, person }) => {
          const { given: list } = await given();
          const { shapes } = readShapes(list);
          const base = body.extends === null ? null : (shapes.get(body.extends) ?? null);
          if (body.extends !== null && !base) throw routeError('not-found', `There is no shape ${body.extends} to change`);
          const there = new Set(await files());
          const ids = new Set([...list.map((g) => (g.value && typeof g.value === 'object' ? (g.value as { id?: unknown }).id : null)), ...shapes.keys()]);
          const wanted = base ? base.id.slice(base.id.lastIndexOf('.') + 1) : 'new-shape';
          const id = freeId(wanted, (x) => ids.has(x) || there.has(`${WORKSPACE_SHAPES}/${x}.yml`) || there.has(`${WORKSPACE_SHAPES}/${x}.yaml`));
          const path = `${WORKSPACE_SHAPES}/${id}.yml`;
          await ctx.write(path, newShapeText(id, base), { by: person });
          changed();
          return { path };
        }),
        route(TEMPLATES_BEHIND, async () => {
          const shapes = await inEffect();
          const behind: { path: string; shapes: string[] }[] = [];
          for (const path of shapes.size ? await templates() : []) {
            const type = ctx.typeOf(path)!;
            const text = (await ctx.live(path)) ?? (await ctx.read(path));
            if (text === null || upToShape(type, shapes, path, text) === null) continue;
            behind.push({ path, shapes: shapesOf(shapes, { path, fields: type.header!.read(text) ?? {}, type: type.id }).map((s) => s.id) });
          }
          return { templates: behind };
        }),
        route(UPDATE_TEMPLATE, async ({ body: { path }, person }) => {
          const type = ctx.typeOf(path);
          if (!type || !(await templates()).includes(path)) throw routeError('not-found', `${path} is not a template of the workspace`);
          const shapes = await inEffect();
          return { changed: await ctx.edit(path, (text) => (text === null ? null : upToShape(type, shapes, path, text) ?? text), { message: `Bring ${nameOf(path)} up to its shape`, by: person }) };
        }),
        route(DOCUMENT_ID, async ({ body, person }) => {
          const path = body.path;
          const type = ctx.typeOf(path);
          if (!type?.header || !(await ctx.list()).includes(path)) throw routeError('not-found', `${path} is not a document of the workspace`);
          const text = (await ctx.live(path)) ?? (await ctx.read(path)) ?? '';
          const had = documentIdIn(type.header.read(text));
          if (had) return { id: had };
          const id = newDocumentId();
          await ctx.setHeader(path, documentIdFields(id), { message: `Give ${nameOf(path)} an id, for a link to it`, by: person });
          return { id };
        }),
      ],
      close: () => {
        clearTimeout(timer);
        stops.forEach((s) => s());
      },
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default shapesFeature;
