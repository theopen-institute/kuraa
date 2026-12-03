// Coding (docs/decisions/0082-annotations.md, 0133), a type of annotation on the annotations base
// (docs/decisions/0290-comments-and-coding-on-one-base.md): passages, points and documents coded with a workspace's
// codebook, each person's codings kept in their own file beside the document (the base's). Off unless a workspace turns
// it on (comments are for any workspace, coding a method a project chooses). Its host half is here: the codebook (its
// file type, where a workspace keeps it, its changes one at a time), how many passages each code has, every passage
// coded with a code, and what a search can be narrowed by of a document's codes. Its client half is ./client.
import { createTextType } from '@kuraa/text-type';
import { mergeLines } from '@kuraa/kernel';
import { contributeOpened, defineFeature, type FeatureContext, type FeatureResponse, type FeatureSettings, type Json } from '@kuraa/feature-kit/host';
import { PROPERTIES, type PropertySource, type PropertyValues } from '@kuraa/search/contract';
import { aboutOf, annotationsDocOf, annotationsOf, codeOf, creatorOf, findPassage, kindOf, readPage, type Item } from '@kuraa/annotations/contract';
import { CODEBOOK, TOP_CODEBOOK, codeAndBelow, mergeCodebooks, parseCodebook, randomId, readCodebook, resolveCode, randomColour, writeCodebook } from './codebook.js';

export * from './codebook.js';
/** The codebook a workspace's setting names, if it names one it may (see codebookPath); null for none. */
const chosenCodebook = (settings: FeatureSettings): string | null =>
  typeof settings.codebook === 'string' && (settings.codebook === CODEBOOK || settings.codebook === TOP_CODEBOOK || /^(?:[^/.\0][^\0]*\/)?[^/\0]+\.codebook\.jsonld$/.test(settings.codebook)) && !settings.codebook.split('/').includes('..') ? settings.codebook : null;
/**
 * Where a workspace keeps its codebook: its setting (.kuraa/codebook.jsonld, codebook.jsonld at the top, or a name ending
 * .codebook.jsonld, so that the codebook type knows it by its name and merges it as one), else .kuraa/codebook.jsonld,
 * with the workspace's other settings and records.
 */
export const codebookPath = (settings: FeatureSettings) => chosenCodebook(settings) ?? CODEBOOK;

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

/** Everyone's codings this device holds: in each person's file beside each document. */
async function everyonesCodings(ctx: FeatureContext): Promise<{ path: string; person: string; item: Item; docText: string | null }[]> {
  const out: { path: string; person: string; item: Item; docText: string | null }[] = [];
  const texts = new Map<string, string | null>();
  for (const p of await ctx.list()) {
    const doc = annotationsDocOf(ctx, p);
    if (!doc) continue;
    const items = readPage(await ctx.read(p)).filter((i) => kindOf(i) === 'coding');
    if (!items.length) continue;
    if (!texts.has(doc)) texts.set(doc, await ctx.read(doc));
    const person = p.slice(p.lastIndexOf('/@') + 2, p.lastIndexOf('/@') + 66);
    for (const item of items) out.push({ path: doc, person, item, docText: texts.get(doc) ?? null });
  }
  return out;
}

/**
 * Where a workspace's codebook is now: where codebookPath says, except that one still at the top (not yet moved: this
 * device may not change .kuraa, say, or it came from a device on 0.6.0) is used until it is.
 */
async function codebookAt(ctx: FeatureContext): Promise<string> {
  const path = codebookPath(ctx.settings());
  if (chosenCodebook(ctx.settings()) || (await ctx.read(path)) !== null) return path;
  return (await ctx.read(TOP_CODEBOOK)) !== null ? TOP_CODEBOOK : path;
}

/**
 * What a search can be narrowed by of a document's codes (Search's point, 0218): `code`, the codes on it, each with the
 * codes it is under (`code:Place` finds a passage coded Harbour, under Place, as Retrieve does), by their names.
 * Everyone's this device holds, read when asked; a file with none has none.
 */
function properties(ctx: FeatureContext): PropertySource {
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

export const codingFeature = defineFeature({
  id: 'coding',
  label: 'Coding',
  description: 'Code passages, points and documents with the workspace’s codebook: select text, or put the caret anywhere, and type #. Each person’s codings are their own, kept beside the document.',
  requires: ['annotations'],
  types: [codebookType],
  // Where the workspace names none, the one at the top too: to move it into .kuraa.
  files: (settings) => (chosenCodebook(settings) ? [codebookPath(settings)] : [CODEBOOK, TOP_CODEBOOK]),
  contributes: [contributeOpened(PROPERTIES, properties)],
  open(ctx) {
    // The codebook's changes, one at a time: each reads what the last wrote.
    let queue: Promise<unknown> = Promise.resolve();
    const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = queue.then(fn, fn);
      queue = next.catch(() => undefined);
      return next;
    };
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
    ctx.on('settings', () => void moveIn());
    return {
      routes: [
        {
          // The codebook, and where it is.
          method: 'GET',
          path: 'codebook',
          async handle(): Promise<FeatureResponse> {
            return { body: { path: await where(), book: (await codebook()) as unknown as Json } };
          },
        },
        {
          // Change the codebook: add, change (name, definition, colour, parent), merge one code into another, delete one.
          method: 'POST',
          path: 'codebook',
          handle: ({ body, person }) => inTurn(async (): Promise<FeatureResponse> => {
            const b = (body ?? {}) as { op?: string; id?: string; into?: string; label?: string; definition?: string | null; color?: string; broader?: string | null };
            const book = await codebookToChange();
            if (!book) return { status: 409, body: { error: `${await where()} is not a codebook as it stands (perhaps an edit by hand went wrong): put it right first, and nothing of it is lost` } };
            const now = new Date().toISOString();
            const byId = new Map(book.codes.map((c) => [c.id, c]));
            const label = typeof b.label === 'string' ? b.label.replace(/\s+/g, ' ').trim().slice(0, 200) : undefined;
            const colour = typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color.toLowerCase() : undefined;
            const parentOk = (parent: string | null | undefined, self?: string) => parent === null || parent === undefined || (byId.has(parent) && (!self || !codeAndBelow(book, self).has(parent)));
            let id = b.id;
            if (b.op === 'add') {
              if (!label) return { status: 400, body: { error: 'A code needs a name' } };
              if (!parentOk(b.broader)) return { status: 400, body: { error: 'No such code to put it under' } };
              id = `urn:uuid:${randomId()}`;
              book.codes.push({ id, label, ...(b.broader ? { broader: b.broader } : {}), color: colour ?? randomColour(), ...(typeof b.definition === 'string' && b.definition.trim() ? { definition: b.definition.trim() } : {}), modified: now });
            } else {
              const code = id ? byId.get(id) : undefined;
              if (!code) return { status: 404, body: { error: 'No such code' } };
              if (b.op === 'change') {
                if (label !== undefined && !label) return { status: 400, body: { error: 'A code needs a name' } };
                if (!parentOk(b.broader, code.id)) return { status: 400, body: { error: 'A code cannot be put under itself, or one under it' } };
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
                if (!into || into.id === code.id || codeAndBelow(book, code.id).has(into.id)) return { status: 400, body: { error: 'Merge it into another code, not itself or one under it' } };
                // Kept, saying what replaces it: codings of it, everyone's own, count as the other's. Its children move up to it.
                code.replacedBy = into.id;
                for (const c of book.codes) if (c.broader === code.id) {
                  c.broader = into.id;
                  c.modified = now;
                }
              } else if (b.op === 'delete') {
                for (const c of book.codes) if (c.broader === code.id) {
                  if (code.broader) c.broader = code.broader;
                  else delete c.broader;
                  c.modified = now;
                }
                // Kept, marked deleted, never taken away: codings may name it that no device here can see (not yet saved, on
                // another device, of a code merged into it), and they are their makers' own, not to be rewritten.
                code.deleted = true;
              } else return { status: 400, body: { error: 'Not a change to the codebook' } };
              code.modified = now;
            }
            await ctx.write(await where(), writeCodebook(book), { by: person });
            ctx.tell({ codebook: true });
            return { body: { id: id ?? null, book: book as unknown as Json } };
          }),
        },
        {
          // How many passages each code has (merged codes' counting as what replaces them), everyone's, this device holds.
          method: 'GET',
          path: 'counts',
          async handle(): Promise<FeatureResponse> {
            const book = await codebook();
            const counts: { [id: string]: number } = {};
            for (const c of await everyonesCodings(ctx)) {
              const id = codeOf(c.item);
              const code = id ? resolveCode(book, id) : null;
              if (code) counts[code.id] = (counts[code.id] ?? 0) + 1;
            }
            return { body: counts };
          },
        },
        {
          // Every passage coded with a code (and the codes under it, if asked), across the documents this device holds; and
          // every document coded with it as a whole (`whole`, first in its document).
          method: 'GET',
          path: 'retrieve',
          async handle({ query }): Promise<FeatureResponse> {
            const book = await codebook();
            const wanted = query.get('code') ?? '';
            if (!book.codes.some((c) => c.id === wanted)) return { status: 404, body: { error: 'No such code' } };
            const codes = query.get('below') === '1' ? codeAndBelow(book, wanted) : new Set(book.codes.filter((c) => resolveCode(book, c.id)?.id === wanted || c.id === wanted).map((c) => c.id));
            const rows: Json[] = [];
            for (const c of await everyonesCodings(ctx)) {
              const id = codeOf(c.item);
              if (!id || !codes.has(id)) continue;
              const about = aboutOf(c.item);
              const at = about?.kind === 'passage' && c.docText !== null ? findPassage(c.docText, about) : null;
              rows.push({ path: c.path, person: c.person, id: String(c.item.id), code: resolveCode(book, id)?.id ?? id, by: creatorOf(c.item), created: String(c.item.created ?? ''), quote: about?.kind === 'passage' ? about.exact : null, at, whole: about?.kind === 'document' });
            }
            rows.sort((a, b) => {
              const x = a as { path: string; at: { from: number } | null; whole: boolean };
              const y = b as { path: string; at: { from: number } | null; whole: boolean };
              return x.path.localeCompare(y.path) || Number(y.whole) - Number(x.whole) || (x.at?.from ?? 0) - (y.at?.from ?? 0);
            });
            return { body: rows };
          },
        },
      ],
    };
  },
});

export default codingFeature;
