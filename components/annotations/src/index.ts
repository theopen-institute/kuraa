// Annotations (docs/decisions/0082-annotations.md): annotations on documents, kept beside them, never in them. The
// base every type of annotation is built on (docs/decisions/0299-comments-and-coding-on-one-base.md): each person's
// are their own file, in a folder beside the document, a W3C AnnotationPage; in a room, their own map, by annotation
// id: { item } (the annotation as JSON-LD), with anchors at its passage's ends ({ from, to }) while it is found, or
// `lost` once its passage is gone (kept, never dropped). Its host half is here; its client half is ./client; the
// files' format, which every type shares, ./format.
//
// The types (comments, coding) are components of their own, contributing to the base's point `annotations.kinds`
// (./kinds): their files, routes and search properties are theirs; the files of annotations, and the room, the base's.
import { createTextType } from '@kuraa-writer/text-type';
import { mergeLines } from '@kuraa-writer/feature-kit/workspace';
import { routeError } from '@kuraa-writer/feature-kit';
import { COMMIT_LINE, contribute, defineHost, OWN_NAME, route, SEND_BACK, type Json } from '@kuraa-writer/host-kit';
import { EXTENSION, SUFFIX, aboutOf, describePages, findPassage, isPage, isPoint, mergePages, ownedBy, readPage, resolvingOf, selectorsFor, sentBack, writePage, type Item } from './format.js';
import { HOST_KINDS } from './host-kinds.js';
import { SHOWN } from './routes.js';

export * from './format.js';
export { HOST_KINDS } from './host-kinds.js';
export type { RoomAnnotation } from './kinds.js';
import type { RoomAnnotation } from './kinds.js';

/** People's annotation files: shown as JSON-LD text, merged by id (a person's two devices may both write theirs). */
const pageType = {
  ...createTextType({ id: 'annotations', label: 'Annotations', description: 'A person’s annotations on a document, kept beside it', files: [{ extensions: [EXTENSION], language: 'json' }], priority: 5 }),
  match: (path: string) => OWN_NAME.test(path.slice(path.lastIndexOf('/') + 1)) && path.slice(0, path.lastIndexOf('/')).endsWith(SUFFIX) && path.endsWith(EXTENSION),
  // By id; a side that is no page as it stands (0136) is merged as any text, by line, so nothing of it goes unseen.
  merge: (base: string, a: string, b: string, sides: Parameters<typeof mergeLines>[3]) =>
    isPage(a) && isPage(b) ? { text: mergePages(isPage(base) ? base : '', a, b), conflicts: 0 } : mergeLines(base, a, b, sides),
  conflicts: () => 0,
};

/** The document as an annotation's file names it: beside it, one folder up. */
const sourceOf = (path: string) => `../${path.slice(path.lastIndexOf('/') + 1)}`;

export const annotationsFeature = defineHost({
  id: 'annotations',
  types: [pageType],
  companions: [SUFFIX],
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
  contributes: [contribute(COMMIT_LINE, { line: ({ before, after }) => describePages(before, after) })],
  workspace(ctx) {
    // Changes, one at a time: each reads what the last wrote.
    const inTurn = ctx.serial();
    return {
      // A person's annotations on an import, sent back to the document it is from (0415, step 3).
      contributes: [contribute(SEND_BACK, { send: (o) => sentBack(o) })],
      routes: [
        // Your annotations on a file shown as it is (0202: a PDF), which has no room: one added or changed (`put`, by
        // its id), or taken away (`remove`, an id), in your own file beside it, committed. Those a type takes there
        // (highlights, comments and replies; codings, 0511); a document's are kept in its room, not here.
        route(SHOWN, ({ body: { path, put, remove }, person }) => inTurn(async () => {
          const me = ctx.me();
          if (!me) throw routeError('conflict', 'Set your name in Settings first');
          if (!path || !(await ctx.list()).includes(path)) throw routeError('not-found', `No file ${path} here`);
          if (ctx.typeOf(path)) throw routeError('bad-request', `${path} is a document: its annotations are kept as it is edited`);
          const file = ctx.companionOf(path);
          const was = await ctx.read(file);
          if (was !== null && !isPage(was)) throw routeError('conflict', `${file} can’t be read as annotations. Mend it first.`);
          const items = new Map(readPage(was).map((i) => [String(i.id), i]));
          // What you said of a comment being resolved goes with the comment, or as you say it again.
          const saidOf = remove ?? (put && resolvingOf(put as Item)?.id);
          if (saidOf) for (const [id, i] of items) if (resolvingOf(i)?.id === saidOf) items.delete(id);
          if (remove !== undefined) items.delete(remove);
          else if (put) {
            const item = put as Item;
            const id = typeof item.id === 'string' && /^urn:uuid:[0-9a-f-]{36}$/.test(item.id) ? item.id : null;
            // Taken by the type it is of (comments: highlights, comments and replies), where one here takes it there.
            const said = ctx.contributions(HOST_KINDS).map((k) => k.value.takes?.(item)).find((t) => t !== undefined);
            if (!id || said === undefined) throw routeError('bad-request', 'This kind of annotation can’t be kept on this file');
            if (said !== null) throw routeError('bad-request', said);
            // Named as the file it is beside, from its own file (JSON-LD resolves it there), wherever the page said.
            // A target that is the file's name alone (the file as a whole: 0511, a coding of the whole PDF) named again as a name.
            const target: Json = aboutOf(item)?.kind === 'annotation' ? (item.target as Json) : typeof item.target === 'string' ? sourceOf(path) : { ...(item.target as Item), source: sourceOf(path) };
            // Made now: modified as made (so not shown as edited); changed: modified now, made when it was.
            const made = items.get(id)?.created ?? (typeof item.created === 'string' ? item.created : new Date().toISOString());
            items.set(id, ownedBy({ ...item, target, created: made, modified: items.has(id) ? new Date().toISOString() : made }, me));
          } else throw routeError('bad-request', 'Say what to put or remove');
          await ctx.write(file, items.size ? writePage([...items.values()], me) : null, { by: person });
          return { file, items: [...items.values()] };
        })),
      ],
    };
  },
});

export default annotationsFeature;
