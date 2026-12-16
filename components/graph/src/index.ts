// The graph (docs/decisions/0572-the-graph.md): the workspace's documents and the links between them, or its codes and
// the documents coded with them, drawn as a graph in the main area. Its host half says what links to what, from the
// workspace's index (0196, step 14: each document read once as it changes, for every component), and tells its view
// when that may have changed. Nothing is kept, in the workspace or on the device.
//
//   its route   GET graph   every document with a title, every link between paths of the workspace, every file (./routes.ts)
import { routeError } from '@kuraa-writer/feature-kit';
import { documentIdOf } from '@kuraa-writer/feature-kit/workspace';
import { defineHost, route, WORKSPACE_INDEX_SERVICE, type IndexedDocument, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { GRAPH } from './routes.js';

/** A header field's values that are words: its text, numbers and yes/no, or a list's (a mapping's left out). */
export function fieldWords(value: unknown): string[] {
  const one = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');
  return (Array.isArray(value) ? value.map(one) : [one(value)]).filter((v) => v !== '');
}

/**
 * The workspace as the graph draws it, from the index's documents: a `doc:` link to the document carrying its id (the
 * first by path, where two do). A header's links are links too, as Obsidian's links in properties are: a field's value,
 * or one of a list's, that is a `doc:` address (Khaani's `from: [doc:k7f3q2]`, 0570) or the path of a file of the
 * workspace. Each document's fields go with it as words, for a search or a group to find it by (`[khaani-type:observation]`).
 */
export function graphOf(documents: readonly IndexedDocument[], files: readonly string[]) {
  const byId = new Map<string, string>();
  for (const d of [...documents].sort((a, b) => (a.path < b.path ? -1 : 1))) if (d.id && !byId.has(d.id)) byId.set(d.id, d.path);
  const paths = new Set([...files, ...documents.map((d) => d.path)]);
  const links: { from: string; to: string }[] = [];
  const out: { path: string; title: string | null; fields: Record<string, string[]> }[] = [];
  for (const d of documents) {
    const seen = new Set<string>();
    const add = (to: string | null) => {
      if (to === null || to === d.path || seen.has(to)) return;
      seen.add(to);
      links.push({ from: d.path, to });
    };
    for (const l of d.links) add(l.id !== null ? (byId.get(l.id) ?? null) : l.path);
    const fields: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(d.fields)) {
      const words = fieldWords(v);
      if (!words.length) continue;
      fields[k] = words;
      for (const w of words) {
        const id = documentIdOf(w.replace(/^<|>$/g, ''));
        add(id !== null ? (byId.get(id) ?? null) : paths.has(w) ? w : null);
      }
    }
    out.push({ path: d.path, title: d.title, fields });
  }
  return { documents: out, links, files: [...files] };
}

export const graphFeature = defineHost({
  id: 'graph',
  workspace(ctx: WorkspaceContext) {
    // Told again, a moment after anything changes: a document saved (its links), files moved, brought in or gone.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => ctx.tell({ changed: true }), 400);
    };
    const stops = (['save', 'rename', 'delete', 'merge', 'commit', 'disk'] as const).map((e) => ctx.on(e, changed));
    return {
      routes: [
        route(GRAPH, async () => {
          const index = ctx.service(WORKSPACE_INDEX_SERVICE);
          if (!index) throw routeError('conflict', 'This Kuraa has no index of the workspace to draw a graph from');
          const files = (await ctx.list()).filter((p) => ctx.belongsTo(p) === null);
          return graphOf(await index.documents(), files);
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
export default graphFeature;
