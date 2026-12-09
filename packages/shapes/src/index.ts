// Shapes (docs/decisions/0586-shapes.md), the host half: the shapes the components in use define (`shapes.definitions`,
// ./contract.ts), and which documents of the workspace each applies to, from the workspace's index (no document is
// parsed here for it). Its page half checks the open document against its shapes and shows what it finds under the
// title (./client.ts).
//
//   its routes   GET shapes; POST id: ./routes.ts
//   it writes    a document's id (`kuraa-document-id`, 0182), where a link to it is chosen and it has none
import { routeError } from '@kuraa-writer/feature-kit';
import { defineHost, route, WORKSPACE_INDEX_SERVICE, type IndexedDocument, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { documentIdFields, documentIdIn, newDocumentId } from '@kuraa-writer/feature-kit/workspace';
import type { Shape } from '@kuraa-writer/format-kit/shapes';
import { readShapes, SHAPE_DEFINITIONS, shapesOf, type ShapeGiven } from './contract.js';
import { DOCUMENT_ID, SHAPES } from './routes.js';

export { readShapes, SHAPE_DEFINITIONS, shapesOf, type ShapeDefinitions, type ShapeGiven, type ShapeProblem } from './contract.js';

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/**
 * The documents a link may name or a shape applies to, by the index's fields and the document's type: each that
 * carries an id or has a shape, its path, id, title and shapes' ids. One with an id and no shape is still listed, so
 * that a link to it is a link to a document found (of no shape), not to one missing.
 */
export function documentsOf(shapes: ReadonlyMap<string, Shape>, documents: readonly IndexedDocument[], typeOf: (path: string) => string | undefined) {
  const out: { path: string; id: string | null; title: string | null; shapes: string[] }[] = [];
  if (!shapes.size) return out;
  for (const d of documents) {
    const of = shapesOf(shapes, { path: d.path, fields: d.fields, type: typeOf(d.path) }).map((s) => s.id);
    if (of.length || d.id) out.push({ path: d.path, id: d.id, title: d.title, shapes: of });
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export const shapesFeature = defineHost({
  id: 'shapes',
  workspace(ctx: WorkspaceContext) {
    const given = (): ShapeGiven[] => ctx.contributions(SHAPE_DEFINITIONS).flatMap((c) => (c.value?.shapes ?? []).map((value) => ({ from: c.from, value })));
    // Pages told a moment after anything their lists depend on changes: a document saved (its fields), files moved, a
    // component turned on or off (its shapes).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => ctx.tell({ changed: true }), 400);
    };
    const stops = [...(['save', 'rename', 'delete', 'merge', 'disk'] as const).map((e) => ctx.on(e, changed)), ctx.onContributions(changed)];
    return {
      routes: [
        route(SHAPES, async () => {
          const list = given();
          const { shapes, problems } = readShapes(list);
          const index = ctx.service(WORKSPACE_INDEX_SERVICE);
          const documents = index && shapes.size ? documentsOf(shapes, await index.documents(), (p) => ctx.typeOf(p)?.id) : [];
          return { shapes: list, problems, documents };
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
