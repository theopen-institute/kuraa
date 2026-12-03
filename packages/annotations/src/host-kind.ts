// What a type of annotation is to the base's host half (docs/decisions/0290-comments-and-coding-on-one-base.md): its
// file types and files, its routes, its search properties, and which annotations it takes on a file shown as it is.
// The shape the base's point `annotations.kinds` is to have on the host once the types are components of their own
// (0290, step 2); with what the base gives them to do it.
import type { DocumentType } from '@kuraa/kernel';
import type { FeatureContext, FeatureRoute, FeatureSettings } from '@kuraa/feature-kit/host';
import type { PropertySource } from '@kuraa/search/contract';
import { EXTENSION, readPage, type Item } from './format.js';

export interface HostKind {
  id: string;
  /** Its files' types (coding: the codebook's). */
  types?: DocumentType[];
  /** Files of its own besides the companions (coding: the codebook), by the workspace's settings: the only others written. */
  files?(settings: FeatureSettings): string[];
  /** What a search can be narrowed by (0218), of a document's annotations of its type. */
  properties?(ctx: FeatureContext): PropertySource;
  /**
   * An annotation put on a file shown as it is (0202: a PDF), which has no room: undefined where it is not of this type;
   * null where it takes it; else why not.
   */
  takes?(item: Item): string | null | undefined;
  /**
   * For each workspace it is open for: its routes. `inTurn` runs changes one at a time, the base's and every type's,
   * each reading what the last wrote.
   */
  open?(ctx: FeatureContext, inTurn: <T>(fn: () => Promise<T>) => Promise<T>): { routes?: FeatureRoute[] };
}

/** Everyone's annotations on the documents asked for, this device holds: each person's file's items, by document. */
export async function annotationsOf(ctx: FeatureContext, paths: Iterable<string>): Promise<Map<string, Item[][]>> {
  const wanted = new Set(paths);
  const out = new Map<string, Item[][]>();
  for (const p of await ctx.list()) {
    const doc = ctx.documentOf(p);
    if (!doc || !wanted.has(doc) || !p.endsWith(EXTENSION)) continue;
    out.set(doc, [...(out.get(doc) ?? []), readPage(await ctx.read(p))]);
  }
  return out;
}
