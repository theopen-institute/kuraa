// Document details (docs/decisions/0094-word-counts-and-document-details.md):
// a synopsis, a label, a status and keywords for each document, kept in its
// header. Its host half reads every document's, for the file tree's marks and
// the panel's suggestions, and tells the client halves when a document's
// change (here, or arriving from elsewhere).
//
//   its routes   GET documents (./routes.ts)
//   it writes    nothing: details are set in the open document, as any edit
//   its settings statuses: the statuses offered (a draft's usual stages, where none);
//                names: what the label and the status are called (1118); its own fields; the labels' and keywords' colours
import { z } from 'zod';
import { contributeOpened, defineHost, route, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { PROPERTIES, type PropertySource } from '@kuraa-writer/search/contract';
import { detailsOfText, hasDetails, isEmpty, type Details } from './details.js';
import { DOCUMENTS } from './routes.js';
import { fieldNames } from './settings.js';

export { detailsOfText, type Details } from './details.js';

const colours = (of: string) => z.record(z.string(), z.string().regex(/^\s*#[0-9a-f]{3,8}\s*$/i, `a ${of}’s colour is written as #rrggbb`)).nullish();
/**
 * The workspace's settings for details (0417 §8: checked as saved, a save that does not match refused, saying why): the
 * statuses offered, keywords' and labels' colours, what the label and the status are called (1118), and its own fields
 * (0210), each null or left out for none. What each holds is read again, leniently, where it is used (settings.ts, store.ts).
 */
export const DetailsSettings = z.object({
  statuses: z.array(z.string()).nullish(),
  keywordColours: colours('keyword'),
  labelColours: colours('label'),
  names: z.object({ label: z.string().nullish(), status: z.string().nullish() }).nullish(),
  fields: z.array(z.looseObject({ key: z.string() })).nullish(),
});

/** Search told what the workspace calls its documents' fields (1118): `label` shown as POV, where that is its name here. */
const searchNames = (ctx: WorkspaceContext): PropertySource => ({ properties: [], values: () => ({}), names: () => fieldNames(ctx.settings()) });

export const detailsFeature = defineHost({
  id: 'details',
  settings: DetailsSettings,
  contributes: [contributeOpened(PROPERTIES, searchNames)],
  workspace(ctx) {
    /** What is known of each document's details, by path: only those with any. */
    let known: Map<string, Details> | null = null;
    const readAll = async () => {
      const out = new Map<string, Details>();
      for (const p of await ctx.list()) {
        const type = ctx.typeOf(p);
        // (Not a file kept beside a document, 0124: belongsTo; documentOf knows only this feature's companions, and it has none, 0136.)
        if (!hasDetails(type) || ctx.belongsTo(p) !== null) continue;
        const text = await ctx.read(p);
        const d = text === null ? null : detailsOfText(type, text);
        if (d && !isEmpty(d)) out.set(p, d);
      }
      return out;
    };
    /** Counts what happened while nothing was known: a reading begun before it is not kept, but made again. */
    let happened = 0;
    const all = async () => {
      while (!known) {
        const at = happened;
        const read = await readAll();
        if (at === happened) known = read;
      }
      return known;
    };
    /** A document's details as its text has them (null: none, or no document), into what is known: whether that changed it. */
    const take = (path: string, text: string | null): boolean => {
      if (!known) return false;
      const type = ctx.typeOf(path);
      const d = text === null || !hasDetails(type) || ctx.belongsTo(path) !== null ? null : detailsOfText(type, text);
      const now = d && !isEmpty(d) ? d : null;
      if (JSON.stringify(known.get(path) ?? null) === JSON.stringify(now)) return false;
      if (now) known.set(path, now);
      else known.delete(path);
      return true;
    };
    /** A document's details again, from its text: said to the client halves if they changed. */
    const again = (path: string, text: string | null) => {
      if (!known) happened++;
      else if (take(path, text)) ctx.tell({ changed: path });
    };
    // What happens to files changes what is known of them alone (0136: every rename, deletion and merge let go of all
    // of it, and the next question read every document in the workspace again). One at a time, in the order they happened.
    let last: Promise<unknown> = Promise.resolve();
    const follow = (fn: () => Promise<boolean> | boolean) => {
      happened++;
      last = last.then(async () => {
        if (known && (await fn())) ctx.tell({ changed: '' });
      }).catch((e) => {
        // Not followed: all of it read again when next asked for.
        known = null;
        happened++;
        ctx.tell({ changed: '' });
        ctx.log(`could not follow a change to documents’ details: ${(e as Error).message}`);
      });
    };
    const under = (path: string, p: string) => p === path || p.startsWith(`${path}/`);
    /** Nothing known any longer of a path, or of anything in it: whether anything was. */
    const drop = (path: string): boolean => {
      let any = false;
      for (const p of [...known!.keys()]) if (under(path, p)) any = known!.delete(p) || any;
      return any;
    };
    /** These files read again (one gone: nothing known of it). */
    const reread = async (paths: string[]): Promise<boolean> => {
      let any = false;
      for (const p of paths) {
        const text = hasDetails(ctx.typeOf(p)) && ctx.belongsTo(p) === null ? await ctx.read(p) : null;
        any = take(p, text) || any;
      }
      return any;
    };
    const stops = [
      ctx.on('save', ({ path, text }) => again(path, text)),
      // Renamed or moved: as its file says where it is now (another type, perhaps; a document's own files moved with it).
      ctx.on('rename', ({ from, to }) => follow(async () => {
        const gone = drop(from);
        return (await reread((await ctx.list()).filter((p) => under(to, p)))) || gone;
      })),
      ctx.on('delete', ({ path }) => follow(() => drop(path))),
      ctx.on('merge', ({ paths }) => follow(() => reread(paths))),
      // Made here with its details, or its header changed without its room (the outline's label, 1118): neither is a save.
      ctx.on('commit', ({ paths }) => follow(() => reread(paths))),
    ];
    return {
      routes: [route(DOCUMENTS, async () => ({ documents: Object.fromEntries(await all()) }))],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default detailsFeature;
