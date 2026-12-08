// The base's point on the host, `annotations.kinds` (docs/decisions/0299-comments-and-coding-on-one-base.md): what a
// type of annotation says there, and what it reads of the base's files. The page's half of the point is ./kinds.
import { contributionPoint } from '@kuraa-writer/feature-kit';
import type { WorkspaceContext } from '@kuraa-writer/host-kit';
import { EXTENSION, SUFFIX, readPage, type Item } from './format.js';

/** A type of annotation, on the host. */
export interface HostKind {
  /**
   * An annotation put on a file shown as it is (0202: a PDF): undefined where it is not of this type; null where it
   * takes it; else why not, in words.
   */
  takes?(item: Item): string | null | undefined;
}

/** `annotations.kinds` 1.x, a contribution point: the base's point, on the host. */
export const HOST_KINDS = contributionPoint<HostKind>('annotations.kinds', 1);

/** The document a file of the base's is beside (one person's annotations), or null: for a type reading them on the host. */
export function annotationsDocOf(ctx: Pick<WorkspaceContext, 'belongsTo'>, path: string): string | null {
  const dir = path.slice(0, path.lastIndexOf('/'));
  return dir.endsWith(SUFFIX) && path.endsWith(EXTENSION) ? ctx.belongsTo(path) : null;
}

/**
 * The text a file's passages are found in (0509): a document's, its file's text; a file shown as it is (0202: a PDF), the
 * text its format reads of it (`shownText`, 0213), in which the view counts its places, so that a passage found there
 * opens at it. Null where it has none. Read the first time asked for a file shown as it is, which may take a while.
 */
export async function textForFinding(ctx: Pick<WorkspaceContext, 'read' | 'shownText'>, path: string): Promise<string | null> {
  const text = await ctx.read(path);
  if (text !== null) return text;
  return (await ctx.shownText(path).catch(() => null))?.text ?? null;
}

/** Everyone's annotations on the documents asked for, this device holds: each person's file's items, by document. */
export async function annotationsOf(ctx: Pick<WorkspaceContext, 'belongsTo' | 'list' | 'read'>, paths: Iterable<string>): Promise<Map<string, Item[][]>> {
  const wanted = new Set(paths);
  const out = new Map<string, Item[][]>();
  for (const p of await ctx.list()) {
    const doc = annotationsDocOf(ctx, p);
    if (!doc || !wanted.has(doc)) continue;
    out.set(doc, [...(out.get(doc) ?? []), readPage(await ctx.read(p))]);
  }
  return out;
}
