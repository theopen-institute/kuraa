// A document chosen for a link a shape asks for (0586 §6, §7): from those known of the shapes it names, not the
// document itself nor one it links to already; given an id as it is chosen where it has none, so the link outlives a
// rename. Under the title for a field (./ShapeLine.vue), and in the text for an item that starts with a link
// (./editor.ts).
import type { PageContext, WindowAnchor } from '@kuraa-writer/page-kit';
import { documentHref } from '@kuraa-writer/feature-kit/workspace';
import { DOCUMENT_ID } from './routes.js';
import { known, type ShapedDocument } from './store.js';
import { S } from './strings.js';

/** The names of shapes, for people. */
export const shapeNames = (ids: readonly string[]) => ids.map((s) => known.value.shapes.get(s)?.name ?? s);

/** The document chosen and its link (`doc:k7f3q2`), or null where none was (or there was none to choose). */
export async function chooseDocument(ctx: PageContext, o: { wanted: readonly string[]; except: ReadonlySet<string>; at: WindowAnchor }): Promise<{ doc: ShapedDocument; href: string } | null> {
  const candidates = known.value.documents.filter((d) => !o.except.has(d.path) && (o.wanted.length ? d.shapes.some((s) => o.wanted.includes(s)) : true));
  if (!candidates.length) {
    ctx.notify(S.noneToLink(shapeNames(o.wanted)));
    return null;
  }
  const chosen = await ctx.window.choose(candidates.map((d) => ({ label: d.title ?? d.path, value: d, title: d.path })), { at: o.at });
  if (!chosen) return null;
  try {
    const id = chosen.id ?? (await ctx.route(DOCUMENT_ID, { body: { path: chosen.path } })).id;
    return { doc: chosen, href: documentHref(id) };
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
    return null;
  }
}
