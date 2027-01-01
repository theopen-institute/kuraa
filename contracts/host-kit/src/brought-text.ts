// A document's text put in another's place (0147): a split's new document, a document merged into another, one begun from
// a template (1143). What it names is named from there, and the pictures and files kept with the one it was in (0109) are
// copied beside the one it goes to: the first may lose the text, or be deleted.
import { filesFolderOf, rewriteReferences, workspacePath } from '@kuraa-writer/feature-kit/workspace';
import type { NewFile, WorkspaceContext } from './host.js';

/**
 * A document's text (`from`'s) as another document (`to`) has it, and the files to make beside that one: those of the
 * first one's own that the text names, each under a name not taken there (one with the same bytes already there is used
 * as it is). Nothing is written: the files are given to `ctx.create`.
 * @since kuraa.host 6.13
 */
export async function broughtText(ctx: Pick<WorkspaceContext, 'list' | 'readBytes' | 'typeOf'>, text: string, from: string, to: string): Promise<{ text: string; files: NewFile[] }> {
  const references = ctx.typeOf(from)?.references?.(text) ?? [];
  const own = `${filesFolderOf(from)}/`;
  const there = new Set((await ctx.list()).map((p) => p.toLowerCase()));
  const goes = new Map<string, string>();
  const files: NewFile[] = [];
  for (const { target } of references) {
    const path = workspacePath(from, target);
    if (!path?.startsWith(own) || goes.has(path)) continue;
    const bytes = await ctx.readBytes(path);
    if (!bytes) continue;
    const place = await placeFor(ctx, there, `${filesFolderOf(to)}/${path.slice(own.length)}`, bytes);
    goes.set(path, place.path);
    if (place.made) files.push({ path: place.path, bytes, copiedFrom: path });
  }
  return { text: rewriteReferences(text, references, from, to, (p) => goes.get(p) ?? null) ?? text, files };
}

/** Where a file goes: there already with the same bytes, or a name not taken, numbered where it is. */
async function placeFor(ctx: Pick<WorkspaceContext, 'readBytes'>, there: Set<string>, path: string, bytes: Uint8Array): Promise<{ path: string; made: boolean }> {
  const dot = path.lastIndexOf('.') > path.lastIndexOf('/') + 1 ? path.lastIndexOf('.') : path.length;
  for (let n = 1, as = path; ; as = `${path.slice(0, dot)}-${++n}${path.slice(dot)}`) {
    if (!there.has(as.toLowerCase())) {
      there.add(as.toLowerCase());
      return { path: as, made: true };
    }
    const has = await ctx.readBytes(as);
    if (has && has.length === bytes.length && has.every((b, i) => b === bytes[i])) return { path: as, made: false };
  }
}
