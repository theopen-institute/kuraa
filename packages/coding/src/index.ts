// Coding (docs/decisions/0082-annotations.md, 0133), a type of annotation on the annotations base
// (docs/decisions/0299-comments-and-coding-on-one-base.md): passages, points and documents coded with a workspace's
// codebook, each person's codings kept in their own file beside the document (the base's). Off unless a workspace turns
// it on (comments are for any workspace, coding a method a project chooses). Its host half is here: the codebook (its
// file type, where a workspace keeps it, its changes one at a time), how many passages each code has, every passage
// coded with a code, what a search can be narrowed by of a document's codes, and which annotations the base keeps for it
// on a file shown as it is (0511: a PDF coded). Its client half is ./client.
import { createTextType } from '@kuraa-writer/text-type';
import { mergeLines } from '@kuraa-writer/feature-kit/workspace';
import { routeError } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import { contribute, contributeOpened, defineHost, route, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { PROPERTIES, type PropertySource, type PropertyValues } from '@kuraa-writer/search/contract';
import { EXTENSION, HOST_KINDS, SUFFIX, aboutOf, annotationsDocOf, annotationsOf, codeOf, creatorOf, findPassage, isPage, kindOf, readPage, textForFinding, writePage, type Item } from '@kuraa-writer/annotations/contract';
import type { Json } from '@kuraa-writer/feature-kit';
import { CHANGE_CODEBOOK, CODEBOOK_NOW, CODED, COUNTS, RECODE, RETRIEVE } from './routes.js';
import { CODEBOOK, TOP_CODEBOOK, codeAndBelow, mergeCodebooks, parseCodebook, randomId, readCodebook, resolveCode, randomColour, writeCodebook } from './codebook.js';

export * from './codebook.js';
/** A codebook's place a workspace may name: .kuraa/codebook.jsonld, codebook.jsonld at the top, or a name ending .codebook.jsonld. */
const mayKeep = (path: string) => (path === CODEBOOK || path === TOP_CODEBOOK || /^(?:[^/.\0][^\0]*\/)?[^/\0]+\.codebook\.jsonld$/.test(path)) && !path.split('/').includes('..');
/**
 * The workspace's settings for coding (0417 §8: checked as saved, a save that does not match refused): where it keeps its
 * codebook, if not in .kuraa.
 */
export const CodingSettings = z.object({
  codebook: z.string().refine(mayKeep, 'a codebook is kept as .kuraa/codebook.jsonld, codebook.jsonld, or a name ending .codebook.jsonld').optional(),
});
export type CodingSettings = z.infer<typeof CodingSettings>;
/** The codebook a workspace's setting names, if it names one; null for none. */
const chosenCodebook = (settings: CodingSettings): string | null => settings.codebook ?? null;
/**
 * Where a workspace keeps its codebook: its setting (.kuraa/codebook.jsonld, codebook.jsonld at the top, or a name ending
 * .codebook.jsonld, so that the codebook type knows it by its name and merges it as one), else .kuraa/codebook.jsonld,
 * with the workspace's other settings and records.
 */
export const codebookPath = (settings: CodingSettings) => chosenCodebook(settings) ?? CODEBOOK;

/**
 * The codebook: shown as JSON-LD text, merged by code (everyone's, changed at once on several devices). Known by its name
 * (.kuraa/codebook.jsonld, codebook.jsonld at the top, or a name ending .codebook.jsonld, as codebookPath allows): never a file elsewhere that
 * happens to be called codebook.jsonld. Where a side is not a codebook (a hand edit gone wrong), merged line by line instead,
 * a conflict kept for people to settle, never its codes taken for removed.
 */
const codebookType = {
  ...createTextType({ id: 'codebook', label: 'Codebook', description: 'A workspace’s codes, for coding passages', files: [{ extensions: ['.jsonld'], language: 'json' }], priority: 4, version: 2 }),
  match: (path: string) => path === CODEBOOK || path === TOP_CODEBOOK || path.endsWith('.codebook.jsonld'),
  merge: (base: string, a: string, b: string, sides: Parameters<typeof mergeLines>[3]) => {
    const merged = mergeCodebooks(base, a, b);
    return merged === null ? mergeLines(base, a, b, sides) : { text: merged, conflicts: 0 };
  },
};

/**
 * On a file shown as it is (0511: a PDF): codings of a passage of it, or of it as a whole, each naming its code. Whether
 * the code is in the codebook is not asked: a coding of a code not yet seen here (made on another device) is kept, as in
 * a document.
 */
export function takes(item: Item): string | null | undefined {
  if (kindOf(item) !== 'coding') return undefined;
  const about = aboutOf(item);
  if (about?.kind !== 'passage' && about?.kind !== 'document') return 'A coding is of a passage, or of the file as a whole';
  if (!codeOf(item)) return 'A coding names its code';
  return null;
}

/**
 * A coding given another code (0607): its classifying body's code, all else it says kept, modified now. Unchanged (the
 * same object) where it is no coding, or names that code already.
 */
export function recoded(item: Item, into: string, now: string): Item {
  if (kindOf(item) !== 'coding' || codeOf(item) === into) return item;
  const swap = (b: Json): Json => (b && typeof b === 'object' && !Array.isArray(b) && typeof b.source === 'string' && (b.purpose === undefined || b.purpose === 'classifying') ? { ...b, source: into } : b);
  const body = Array.isArray(item.body) ? (() => {
    let done = false;
    return item.body.map((b) => {
      if (done) return b;
      const s = swap(b);
      done = s !== b;
      return s;
    });
  })() : swap(item.body ?? null);
  return { ...item, body, modified: now };
}

/**
 * Everyone's codings this device holds: in each person's file beside each document, with the text their passages are
 * found in (a PDF's, as its format reads it: 0511).
 */
async function everyonesCodings(ctx: WorkspaceContext): Promise<{ path: string; person: string; item: Item; docText: string | null }[]> {
  const out: { path: string; person: string; item: Item; docText: string | null }[] = [];
  const texts = new Map<string, string | null>();
  for (const p of await ctx.list()) {
    const doc = annotationsDocOf(ctx, p);
    if (!doc) continue;
    const items = readPage(await ctx.read(p)).filter((i) => kindOf(i) === 'coding');
    if (!items.length) continue;
    if (!texts.has(doc)) texts.set(doc, await textForFinding(ctx, doc));
    const person = p.slice(p.lastIndexOf('/@') + 2, p.lastIndexOf('/@') + 66);
    for (const item of items) out.push({ path: doc, person, item, docText: texts.get(doc) ?? null });
  }
  return out;
}

/**
 * Where a workspace's codebook is now: where codebookPath says, except that one still at the top (not yet moved: this
 * device may not change .kuraa, say, or it came from a device on 0.6.0) is used until it is.
 */
async function codebookAt(ctx: WorkspaceContext<CodingSettings>): Promise<string> {
  const path = codebookPath(ctx.settings());
  if (chosenCodebook(ctx.settings()) || (await ctx.read(path)) !== null) return path;
  return (await ctx.read(TOP_CODEBOOK)) !== null ? TOP_CODEBOOK : path;
}

/**
 * What a search can be narrowed by of a document's codes (Search's point, 0218): `code`, the codes on it, each with the
 * codes it is under (`code:Place` finds a passage coded Harbour, under Place, as Retrieve does), by their names.
 * Everyone's this device holds, read when asked; a file with none has none.
 */
function properties(ctx: WorkspaceContext): PropertySource {
  return {
    properties: [{ key: 'code', kind: 'tags', about: 'a code on it, or under one' }],
    async values(paths) {
      const book = readCodebook(await ctx.read(await codebookAt(ctx)));
      const byId = new Map(book.codes.map((c) => [c.id, c]));
      /** A code's name, and those of the codes it is under. */
      const names = (id: string): string[] => {
        const out: string[] = [];
        const seen = new Set<string>();
        for (let c = resolveCode(book, id); c && !seen.has(c.id); c = c.broader ? (byId.get(c.broader) ?? null) : null) {
          seen.add(c.id);
          out.push(c.label);
        }
        return out;
      };
      const out: PropertyValues = {};
      for (const [doc, pages] of await annotationsOf(ctx, paths)) {
        const codes = new Set<string>();
        for (const item of pages.flat()) {
          const id = kindOf(item) === 'coding' ? codeOf(item) : null;
          if (id) for (const n of names(id)) codes.add(n);
        }
        if (codes.size) out[doc] = { code: [...codes].sort((a, b) => a.localeCompare(b)) };
      }
      return out;
    },
  };
}

export const codingFeature = defineHost({
  id: 'coding',
  settings: CodingSettings,
  types: [codebookType],
  // Where the workspace names none, the one at the top too: to move it into .kuraa.
  files: (settings) => (chosenCodebook(settings) ? [codebookPath(settings)] : [CODEBOOK, TOP_CODEBOOK]),
  contributes: [contribute(HOST_KINDS, { takes }), contributeOpened(PROPERTIES, properties)],
  workspace(ctx) {
    // The codebook's changes, one at a time: each reads what the last wrote.
    const inTurn = ctx.serial();
    const where = () => codebookAt(ctx);
    const codebook = async () => readCodebook(await ctx.read(await where()));
    /** The codebook to change: null (refused, never overwritten) where its file is not a codebook as it stands. */
    const codebookToChange = async () => parseCodebook(await ctx.read(await where()));
    /**
     * A codebook at the workspace's top, where the workspace names none, moved into .kuraa: in one commit, its history
     * following it. Where both are there (a device on 0.6.0 made one at the top since), the top one's codes merged in and
     * it removed. Left as it is where this device may not (it is used from there meanwhile), or where either is not a
     * codebook as it stands (a hand edit gone wrong: people put it right first).
     */
    const moveIn = () => inTurn(async () => {
      if (chosenCodebook(ctx.settings())) return;
      const top = await ctx.read(TOP_CODEBOOK);
      if (top === null) return;
      try {
        const kept = await ctx.read(CODEBOOK);
        if (kept === null) await ctx.move(TOP_CODEBOOK, CODEBOOK);
        else {
          const merged = parseCodebook(top) && parseCodebook(kept) ? mergeCodebooks('', kept, top) : null;
          if (merged === null) return ctx.log(`${TOP_CODEBOOK} and ${CODEBOOK} are both here, and one is not a codebook as it stands: neither changed`);
          await ctx.write(CODEBOOK, merged);
          await ctx.write(TOP_CODEBOOK, null);
        }
        ctx.tell({ codebook: true });
      } catch (e) {
        ctx.log(`${TOP_CODEBOOK} not moved into .kuraa: ${(e as Error).message}`);
      }
    });
    void moveIn();
    // Again where one comes in from a device on 0.6.0, or the workspace stops naming its own.
    ctx.on('merge', ({ paths }) => {
      if (paths.includes(TOP_CODEBOOK)) void moveIn();
    });
    ctx.onSettings(() => void moveIn());
    return {
      routes: [
        // The codebook, and where it is.
        route(CODEBOOK_NOW, async () => ({ path: await where(), book: await codebook() })),
        // Change the codebook: add, change (name, definition, colour, parent), merge one code into another, delete one.
        route(CHANGE_CODEBOOK, ({ body: b, person }) => inTurn(async () => {
          const book = await codebookToChange();
          if (!book) throw routeError('conflict', `${await where()} is not a codebook as it stands (perhaps an edit by hand went wrong): put it right first, and nothing of it is lost`);
          const now = new Date().toISOString();
          const byId = new Map(book.codes.map((c) => [c.id, c]));
          const label = b.label?.replace(/\s+/g, ' ').trim().slice(0, 200);
          const colour = b.color && /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color.toLowerCase() : undefined;
          const parentOk = (parent: string | null | undefined, self?: string) => parent === null || parent === undefined || (byId.has(parent) && (!self || !codeAndBelow(book, self).has(parent)));
          let id = b.id;
          if (b.op === 'add') {
            if (!label) throw routeError('bad-request', 'A code needs a name');
            if (!parentOk(b.broader)) throw routeError('bad-request', 'No such code to put it under');
            id = `urn:uuid:${randomId()}`;
            book.codes.push({ id, label, ...(b.broader ? { broader: b.broader } : {}), color: colour ?? randomColour(), ...(b.definition?.trim() ? { definition: b.definition.trim() } : {}), modified: now });
          } else {
            const code = id ? byId.get(id) : undefined;
            if (!code) throw routeError('not-found', 'No such code');
            if (b.op === 'change') {
              if (label !== undefined && !label) throw routeError('bad-request', 'A code needs a name');
              if (!parentOk(b.broader, code.id)) throw routeError('bad-request', 'A code cannot be put under itself, or one under it');
              if (label) code.label = label;
              if (b.definition !== undefined) {
                if (b.definition && b.definition.trim()) code.definition = b.definition.trim();
                else delete code.definition;
              }
              if (colour) code.color = colour;
              if (b.broader !== undefined) {
                if (b.broader) code.broader = b.broader;
                else delete code.broader;
              }
            } else if (b.op === 'merge') {
              const into = b.into ? resolveCode(book, b.into) : null;
              if (!into || into.id === code.id || codeAndBelow(book, code.id).has(into.id)) throw routeError('bad-request', 'Merge it into another code, not itself or one under it');
              // Kept, saying what replaces it: codings of it, everyone's own, count as the other's. Its children move up to it.
              code.replacedBy = into.id;
              for (const c of book.codes) if (c.broader === code.id) {
                c.broader = into.id;
                c.modified = now;
              }
            } else {
              for (const c of book.codes) if (c.broader === code.id) {
                if (code.broader) c.broader = code.broader;
                else delete c.broader;
                c.modified = now;
              }
              // Kept, marked deleted, never taken away: codings may name it that no device here can see (not yet saved, on
              // another device, of a code merged into it), and they are their makers' own, not to be rewritten.
              code.deleted = true;
            }
            code.modified = now;
          }
          await ctx.write(await where(), writeCodebook(book), { by: person });
          ctx.tell({ codebook: true });
          return { id: id ?? null, book };
        })),
        // How many passages each code has (merged codes' counting as what replaces them), everyone's, this device holds.
        route(COUNTS, async () => {
          const book = await codebook();
          const counts: { [id: string]: number } = {};
          for (const c of await everyonesCodings(ctx)) {
            const id = codeOf(c.item);
            const code = id ? resolveCode(book, id) : null;
            if (code) counts[code.id] = (counts[code.id] ?? 0) + 1;
          }
          return counts;
        }),
        // Every document coded, with its codings' codes and where their passages are (0572: the code graph).
        route(CODED, async () => {
          const book = await codebook();
          const byPath = new Map<string, { code: string; at: { from: number; to: number } | null; whole: boolean }[]>();
          for (const c of await everyonesCodings(ctx)) {
            const id = codeOf(c.item);
            const code = id ? resolveCode(book, id) : null;
            if (!code || code.deleted) continue;
            const about = aboutOf(c.item);
            const at = about?.kind === 'passage' && c.docText !== null ? findPassage(c.docText, about) : null;
            const list = byPath.get(c.path) ?? [];
            list.push({ code: code.id, at, whole: about?.kind === 'document' });
            byPath.set(c.path, list);
          }
          return [...byPath].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, codings]) => ({ path, codings }));
        }),
        // Every passage coded with a code (and the codes under it, if asked), across the documents this device holds; and
        // every document coded with it as a whole (`whole`, first in its document).
        route(RETRIEVE, async ({ query: { code: wanted, below } }) => {
          const book = await codebook();
          const me = ctx.me();
          if (!book.codes.some((c) => c.id === wanted)) throw routeError('not-found', 'No such code');
          const codes = below === '1' ? codeAndBelow(book, wanted) : new Set(book.codes.filter((c) => resolveCode(book, c.id)?.id === wanted || c.id === wanted).map((c) => c.id));
          const rows: { path: string; person: string; id: string; code: string; by: string; created: string; quote: string | null; at: { from: number; to: number } | null; whole: boolean; mine: boolean }[] = [];
          for (const c of await everyonesCodings(ctx)) {
            const id = codeOf(c.item);
            if (!id || !codes.has(id)) continue;
            const about = aboutOf(c.item);
            const at = about?.kind === 'passage' && c.docText !== null ? findPassage(c.docText, about) : null;
            rows.push({ path: c.path, person: c.person, id: String(c.item.id), code: resolveCode(book, id)?.id ?? id, by: creatorOf(c.item), created: String(c.item.created ?? ''), quote: about?.kind === 'passage' ? about.exact : null, at, whole: about?.kind === 'document', mine: !!me && c.person === me });
          }
          rows.sort((x, y) => x.path.localeCompare(y.path) || Number(y.whole) - Number(x.whole) || (x.at?.from ?? 0) - (y.at?.from ?? 0));
          return rows;
        }),
        // Codings of yours given another code (0607: a code split), in your own file beside each document, one commit
        // each. A document open here keeps its codings in its room as it is edited: left, and said, to be recoded there.
        route(RECODE, ({ body: { into, items }, person }) => inTurn(async () => {
          const me = ctx.me();
          if (!me) throw routeError('conflict', 'You have no identity here yet, so nothing of yours can be changed');
          const book = await codebook();
          const target = resolveCode(book, into);
          if (!target || target.deleted) throw routeError('not-found', 'No such code to give them');
          const byDoc = new Map<string, Set<string>>();
          for (const i of items) byDoc.set(i.path, (byDoc.get(i.path) ?? new Set()).add(i.id));
          let recodedCount = 0;
          const open: string[] = [];
          const now = new Date().toISOString();
          for (const [doc, ids] of byDoc) {
            if (ctx.typeOf(doc) && (await ctx.live(doc)) !== null) {
              open.push(doc);
              continue;
            }
            const file = ctx.companionOf(doc, { suffix: SUFFIX, extension: EXTENSION });
            let n = 0;
            await ctx.edit(file, (text) => {
              n = 0;
              if (text === null || !isPage(text)) return text;
              const out = readPage(text).map((item) => {
                if (!ids.has(String(item.id))) return item;
                const r = recoded(item, target.id, now);
                if (r !== item) n++;
                return r;
              });
              return n ? (writePage(out, me) ?? text) : text;
            }, { message: `${doc.slice(doc.lastIndexOf('/') + 1)}: coded “${target.label}” instead`, by: person });
            recodedCount += n;
          }
          return { recoded: recodedCount, open };
        })),
      ],
    };
  },
});

export default codingFeature;
