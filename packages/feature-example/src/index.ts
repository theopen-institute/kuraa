// An example feature (docs/decisions/0082-annotations.md): marks, passages
// someone marked in a document, kept beside it. Not in the standard list: it is
// what the tests use to drive every hook a feature has, and a model for writing
// one. Its host half is here; its client half is ./client.
//
//   its file type      `<document>.marks/@<id>.json`, merged by id (marks.ts)
//   its companions     each person's marks file, in a folder beside each document
//   its room state     each person's marks, by id: anchors at their ends, live as people type
//   its routes         GET all (everyone's marks on every document), POST clear (yours on one): ./routes.ts
//   what it listens to renames and settings, to say so in the host's log
//   its settings       label: the mark's label, three letters at most, checked as saved (MarksSettings, 0417 §8)
//   its extension point marks.notes (0146, ./contract): notes other components add to each mark GET all lists
//
// markLengthsFeature, below, is a second example: a component that builds on
// this one, contributing a note to each mark (its length), and nothing else.
import { z } from 'zod';
import { COMMIT_LINE, contribute, defineHost, route, type Json } from '@kuraa-writer/feature-kit/host';
import { createTextType } from '@kuraa-writer/text-type';
import { MARK_NOTES } from './contract.js';
import { ALL, CLEAR } from './routes.js';
import { OWN_NAME } from '@kuraa-writer/feature-kit/host';
import { EXTENSION, SUFFIX, describeMarks, findQuote, mergeMarks, readMarks, writeMarks, type Mark } from './marks.js';

export { EXTENSION, SUFFIX, readMarks, writeMarks, mergeMarks, findQuote, type Mark } from './marks.js';

/** What a mark is in a room: its ends as anchors, or (lost) where it last was. */
export type RoomMark =
  | { from: Json; to: Json; quote: string; by: string; color: string }
  | { lost: true; start: number | null; end: number | null; quote: string; by: string; color: string };

/** Marks files: shown as JSON, merged by id (a person's two devices may both write theirs). Above the text type, which would take any .json. */
const textOfMarks = createTextType({ id: 'marks', label: 'Marks', description: 'What the marks example keeps beside a document', files: [{ extensions: [EXTENSION], language: 'json' }], priority: 5 });
const marksType = {
  ...textOfMarks,
  match: (path: string) => OWN_NAME.test(path.slice(path.lastIndexOf('/') + 1)) && path.slice(0, path.lastIndexOf('/')).endsWith(SUFFIX) && path.endsWith(EXTENSION),
  merge: (base: string, a: string, b: string) => ({ text: mergeMarks(base, a, b), conflicts: 0 }),
  conflicts: () => 0,
};

/** The workspace's settings for marks (0417 §8): a save that does not match is refused, saying why. */
export const MarksSettings = z.object({
  label: z.string().max(3, 'a label is three letters at most').optional(),
});

export const marksFeature = defineHost({
  id: 'marks',
  settings: MarksSettings,
  types: [marksType],
  companions: [SUFFIX],
  room: {
    companion: SUFFIX,
    extension: EXTENSION,
    seed({ companion, text, sourceMap, anchorAt }) {
      const out: { [id: string]: Json } = {};
      for (const m of readMarks(companion)) {
        const at = findQuote(text, m.quote, m.start);
        const base = { quote: m.quote, by: m.by, color: m.color };
        if (at === null) {
          out[m.id] = { lost: true, start: m.start, end: m.end, ...base };
          continue;
        }
        out[m.id] = { from: anchorAt(sourceMap.toDoc(at), 1), to: anchorAt(sourceMap.toDoc(at + m.quote.length, -1), -1), ...base };
      }
      return out;
    },
    // The file as it is, with what its person changed here: their other marks stay as the file says.
    write({ entries, removed, companion, text, sourceMap, positionOf }) {
      const marks = new Map(readMarks(companion).map((m) => [m.id, m]));
      for (const id of removed) marks.delete(id);
      for (const [id, v] of Object.entries(entries)) {
        const m = v as RoomMark;
        if (!m || typeof m !== 'object' || typeof m.quote !== 'string') continue;
        const base = { id, quote: m.quote, by: m.by ?? '', color: m.color ?? '' };
        if ('lost' in m) {
          marks.set(id, { ...base, start: m.start, end: m.end });
          continue;
        }
        const from = positionOf(m.from);
        const to = positionOf(m.to);
        if (from === null || to === null || to <= from) {
          // Its text is gone: kept, with no place, never dropped.
          marks.set(id, { ...base, start: null, end: null });
          continue;
        }
        const start = sourceMap.toText(from);
        const end = sourceMap.toText(to, -1);
        marks.set(id, { ...base, start, end, quote: text.slice(start, end) });
      }
      return writeMarks([...marks.values()]);
    },
  },
  contributes: [contribute(COMMIT_LINE, { line: ({ before, after }) => describeMarks(before, after) })],
  workspace(ctx) {
    ctx.on('rename', ({ from, to }) => ctx.log(`${from} is now ${to}; its marks went with it`));
    ctx.onSettings((settings) => ctx.log(`settings are now ${JSON.stringify(settings)}`));
    return {
      routes: [
        route(ALL, async () => {
          const out: { path: string; person: string; marks: (Mark & { notes?: string[] })[] }[] = [];
          // What the components on add to each mark (0146): their notes, where any has one.
          const noters = ctx.contributions(MARK_NOTES);
          for (const p of await ctx.list()) {
            const doc = ctx.documentOf(p);
            if (!doc) continue;
            const person = p.slice(p.lastIndexOf('/@') + 2, p.lastIndexOf('/@') + 66);
            const marks: (Mark & { notes?: string[] })[] = [];
            for (const m of readMarks(await ctx.read(p))) {
              const notes: string[] = [];
              for (const c of noters) {
                const note = await c.value.note({ path: doc, quote: m.quote, by: m.by });
                if (typeof note === 'string' && note) notes.push(note);
              }
              marks.push({ ...m, ...(notes.length ? { notes } : {}) });
            }
            out.push({ path: doc, person, marks });
          }
          return out;
        }),
        // Its body checked by its definition: a request without a path is refused before this runs.
        route(CLEAR, async ({ body, person }) => {
          await ctx.write(ctx.companionOf(body.path), null, { by: person });
          return { cleared: body.path };
        }),
      ],
    };
  },
});

/**
 * A component built on the marks example (0146): it adds a note to each mark,
 * how many characters it holds, through `marks.notes`. It requires nothing:
 * with marks off, its contribution is simply not asked for.
 */
export const markLengthsFeature = defineHost({
  id: 'mark-lengths',
  contributes: [contribute(MARK_NOTES, { note: (m) => `${[...m.quote].length} characters` })],
});

export default marksFeature;
