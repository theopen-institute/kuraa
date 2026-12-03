// Annotations (docs/decisions/0082-annotations.md): coding and comments on
// documents, kept beside them, never in them. Its host half is here; its client
// half is ./client; the files' format, which both share, ./format. The base
// (here) keeps the files and the room; each type of annotation (./comments/host,
// ./coding/host) its own files, routes and search properties
// (docs/decisions/0290-comments-and-coding-on-one-base.md).
//
// Step 2 of the build: comments and replies, on passages and on documents, on
// the base coding will share. Each person's are their own file, in a folder
// beside the document, a W3C AnnotationPage; in a room, their own map, by
// annotation id: { item } (the annotation as JSON-LD), with anchors at its
// passage's ends ({ from, to }) while it is found, or `lost` once its passage
// is gone (kept, never dropped).
import { createTextType } from '@kuraa/text-type';
import { mergeLines } from '@kuraa/kernel';
import { OWN_NAME, contributeOpened, defineFeature, type FeatureResponse, type Json } from '@kuraa/feature-kit/host';
import { PROPERTIES, type PropertySource, type PropertyValues } from '@kuraa/search/contract';
import { EXTENSION, SUFFIX, aboutOf, describePages, findPassage, isPage, isPoint, mergePages, ownedBy, readPage, selectorsFor, writePage, type Item } from './format.js';
import type { HostKind } from './host-kind.js';
import { codingHost } from './coding/host.js';
import { commentsHost } from './comments/host.js';
import type { FeatureContext } from '@kuraa/feature-kit/host';

export * from './format.js';
export * from './coding/codebook.js';
export { codebookPath, codingOn } from './coding/host.js';

/** An annotation in a room: the annotation, and while its passage is found, anchors at its ends. */
export interface RoomAnnotation {
  item: Item;
  from?: Json;
  to?: Json;
  lost?: boolean;
}

/** People's annotation files: shown as JSON-LD text, merged by id (a person's two devices may both write theirs). */
const pageType = {
  ...createTextType({ id: 'annotations', label: 'Annotations', description: 'A person’s annotations on a document, kept beside it', files: [{ extensions: [EXTENSION], language: 'json' }], priority: 5 }),
  match: (path: string) => OWN_NAME.test(path.slice(path.lastIndexOf('/') + 1)) && path.slice(0, path.lastIndexOf('/')).endsWith(SUFFIX) && path.endsWith(EXTENSION),
  // By id; a side that is no page as it stands (0136) is merged as any text, by line, so nothing of it goes unseen.
  merge: (base: string, a: string, b: string, sides: Parameters<typeof mergeLines>[3]) =>
    isPage(a) && isPage(b) ? { text: mergePages(isPage(base) ? base : '', a, b), conflicts: 0 } : mergeLines(base, a, b, sides),
  conflicts: () => 0,
};

/** The types of annotation, each built on the base: their files, routes and search properties (0290), in this order. */
const kinds: HostKind[] = [codingHost, commentsHost];

/** What a search can be narrowed by of a document's annotations (Search's point, 0218): each type's, each asked only for its own. */
function searchProperties(ctx: FeatureContext): PropertySource {
  const sources = kinds.flatMap((k) => (k.properties ? [k.properties(ctx)] : []));
  return {
    properties: sources.flatMap((s) => s.properties),
    async values(paths, keys) {
      const out: PropertyValues = {};
      for (const s of sources) {
        const mine = keys.filter((k) => s.properties.some((p) => p.key === k));
        if (!mine.length) continue;
        for (const [doc, v] of Object.entries(await s.values(paths, mine))) out[doc] = { ...out[doc], ...v };
      }
      return out;
    },
  };
}

/** The document as an annotation's file names it: beside it, one folder up. */
const sourceOf = (path: string) => `../${path.slice(path.lastIndexOf('/') + 1)}`;

export const annotationsFeature = defineFeature({
  id: 'annotations',
  label: 'Annotations',
  description: 'Comments and replies, and coding with a codebook: each person’s kept beside the document in a file of their own, never in it.',
  types: [pageType, ...kinds.flatMap((k) => k.types ?? [])],
  companions: [SUFFIX],
  contributes: [contributeOpened(PROPERTIES, searchProperties)],
  // Each type's own files (coding: its codebook).
  files: (settings) => kinds.flatMap((k) => k.files?.(settings) ?? []),
  room: {
    companion: SUFFIX,
    extension: EXTENSION,
    seed({ companion, text, sourceMap, anchorAt }) {
      const out: { [id: string]: Json } = {};
      for (const item of readPage(companion)) {
        const about = aboutOf(item);
        if (about?.kind !== 'passage') {
          out[String(item.id)] = { item } as unknown as Json;
          continue;
        }
        const at = findPassage(text, about);
        // A point (a code put at the caret): both ends at it, kept after what is before it as text is typed there.
        const point = at && isPoint(about) ? anchorAt(sourceMap.toDoc(at.from, -1), -1) : null;
        out[String(item.id)] = (at
          ? point ? { item, from: point, to: point } : { item, from: anchorAt(sourceMap.toDoc(at.from), 1), to: anchorAt(sourceMap.toDoc(at.to, -1), -1) }
          : { item, lost: true }) as unknown as Json;
      }
      return out;
    },
    // The file as it is, with what its person changed here; each passage named as the text has it now.
    write({ path, person, entries, removed, companion, text, sourceMap, positionOf }) {
      // A file that is no page as it stands is left as it is (0136), not written over with what was changed here alone.
      if (!isPage(companion)) return companion;
      const items = new Map(readPage(companion).map((i) => [String(i.id), i]));
      for (const id of removed) items.delete(id);
      for (const [id, v] of Object.entries(entries)) {
        const e = v as unknown as RoomAnnotation;
        if (!e || typeof e !== 'object' || !e.item || typeof e.item !== 'object') continue;
        // Its creator the person whose file this is (0136), as every annotation this app writes names its writer.
        let item: Item = ownedBy({ ...e.item, id }, person);
        if (e.from !== undefined && e.to !== undefined && !e.lost) {
          const from = positionOf(e.from);
          const to = positionOf(e.to);
          if (from !== null && to !== null && (to > from || (to === from && isPoint(aboutOf(e.item))))) {
            // A point: one place in the text, after what is before it.
            const start = sourceMap.toText(from, to === from ? -1 : 1);
            const end = to === from ? start : sourceMap.toText(to, -1);
            // What else its target says (an inline comment's styleClass, say) kept: only where it is, renamed.
            const was = item.target && typeof item.target === 'object' && !Array.isArray(item.target) ? item.target : {};
            item = { ...item, target: { ...was, source: sourceOf(path), selector: selectorsFor(text, start, end) } };
          }
          // Its text gone: kept as it was named last, to be found again or placed anew.
        }
        items.set(id, item);
      }
      return writePage([...items.values()], person);
    },
  },
  describe: ({ before, after }) => describePages(before, after),
  open(ctx) {
    // Changes, one at a time, the base's and every type's (the codebook's): each reads what the last wrote.
    let queue: Promise<unknown> = Promise.resolve();
    const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = queue.then(fn, fn);
      queue = next.catch(() => undefined);
      return next;
    };
    const sessions = kinds.map((k) => k.open?.(ctx, inTurn));
    return {
      routes: [
        {
          // Your annotations on a file shown as it is (0202: a PDF), which has no room: one added or changed (`put`, by
          // its id), or taken away (`remove`, an id), in your own file beside it, committed. Highlights, comments and
          // replies; a document's are kept in its room, not here.
          method: 'POST',
          path: 'shown',
          handle: ({ body, person }) => inTurn(async (): Promise<FeatureResponse> => {
            const me = ctx.me();
            if (!me) return { status: 409, body: { error: 'You have no identity here yet, so nothing of yours can be kept' } };
            const b = (body ?? {}) as { path?: unknown; put?: unknown; remove?: unknown };
            const path = typeof b.path === 'string' ? b.path : '';
            if (!path || !(await ctx.list()).includes(path)) return { status: 404, body: { error: `No file ${path} here` } };
            if (ctx.typeOf(path)) return { status: 400, body: { error: `${path} is a document: its annotations are kept as it is edited` } };
            const file = ctx.companionOf(path);
            const was = await ctx.read(file);
            if (was !== null && !isPage(was)) return { status: 409, body: { error: `${file} is not a page of annotations as it stands (perhaps an edit by hand went wrong): put it right first, and nothing of it is lost` } };
            const items = new Map(readPage(was).map((i) => [String(i.id), i]));
            if (typeof b.remove === 'string') items.delete(b.remove);
            else if (b.put && typeof b.put === 'object' && !Array.isArray(b.put)) {
              const item = b.put as Item;
              const id = typeof item.id === 'string' && /^urn:uuid:[0-9a-f-]{36}$/.test(item.id) ? item.id : null;
              // Taken by the type it is of (comments: highlights, comments and replies), where one here takes it there.
              const said = kinds.map((k) => k.takes?.(item)).find((t) => t !== undefined);
              if (!id || said === undefined) return { status: 400, body: { error: 'Not an annotation of a type kept on a file shown as it is' } };
              if (said !== null) return { status: 400, body: { error: said } };
              // Named as the file it is beside, from its own file (JSON-LD resolves it there), wherever the page said.
              const target: Json = aboutOf(item)?.kind === 'annotation' ? (item.target as Json) : { ...(item.target as Item), source: sourceOf(path) };
              // Made now: modified as made (so not shown as edited); changed: modified now, made when it was.
              const made = items.get(id)?.created ?? (typeof item.created === 'string' ? item.created : new Date().toISOString());
              items.set(id, ownedBy({ ...item, target, created: made, modified: items.has(id) ? new Date().toISOString() : made }, me));
            } else return { status: 400, body: { error: 'Say what to put or remove' } };
            await ctx.write(file, items.size ? writePage([...items.values()], me) : null, { by: person });
            return { body: { file, items: [...items.values()] as unknown as Json } };
          }),
        },
        ...sessions.flatMap((s) => s?.routes ?? []),
      ],
    };
  },
});

export default annotationsFeature;
