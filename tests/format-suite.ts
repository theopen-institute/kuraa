// The six required format tests, shared by every markdown-family type, and the
// same through a room (as collaborators and the host see a document: Yjs).
import { describe, expect, it } from 'vitest';
import { Transform } from 'prosemirror-transform';
import type { DocumentType } from '../packages/kernel/src/index.js';
import { decodeDoc, encodeDoc, patchState } from '../packages/session/src/server.js';
import { hasPandoc, normalise, pandocAst, randomEdit, rng, textblocks } from './format-helpers.js';
import { collectChunks } from '../packages/client/src/chunks.js';
import { blockLanguage } from '../packages/format-kit/src/blocks.js';
import type { Node as PMNode } from 'prosemirror-model';

/**
 * The chunks the editor found by a type's hints before it asked `semantics.code` (0428 step 2): each block whose `code`
 * hint can run, its header read as the hint's `parseHeader` reads it, its engine the header's or the node's. Kept here
 * until the hints go (step 3), so `code.run` is held to what was found by them.
 */
function chunksByHints(type: DocumentType, doc: PMNode): { pos: number; engine: string; label: string | null; raw: string }[] {
  const out: { pos: number; engine: string; label: string | null; raw: string }[] = [];
  const hints = type.editor?.nodeViews ?? {};
  doc.descendants((node, pos) => {
    const hint = hints[node.type.name];
    if (hint?.kind === 'code' && hint.run) {
      const header = hint.header ? String(node.attrs[hint.header.attr] ?? '') : '';
      const parsed = hint.run.parseHeader ? hint.run.parseHeader(header) : { engine: (/^[A-Za-z][\w-]*/.exec(header.trim())?.[0] ?? '').toLowerCase(), label: null };
      const engine = parsed.engine || String(node.attrs[hint.run.engineAttr] ?? '').toLowerCase();
      out.push({ pos, engine, label: parsed.label, raw: header || engine });
    }
    return !node.isTextblock;
  });
  return out;
}

export { corpusFiles } from './format-helpers.js';

/** Indices of top-level blocks that contain an editable textblock. */
function editableTopBlocks(doc: Parameters<typeof textblocks>[0]): number[] {
  return [...new Set(textblocks(doc).map((t) => t.top))];
}

export function runFormatSuite(type: DocumentType, files: { name: string; text: string }[], opts: { oracleKnownDiffs?: Record<string, string>; unseen?: string[] } = {}): void {
  runMeaningSuite(type, files, opts.unseen);
  describe(`${type.id}: format tests`, () => {
    it('has a corpus', () => {
      expect(files.length).toBeGreaterThan(0);
    });

    describe('identity', () => {
      for (const f of files) {
        it(f.name, () => {
          const parsed = type.parse(f.text);
          expect(type.serialize(parsed.doc, parsed)).toBe(f.text);
        });
      }
    });

    describe('locality', () => {
      for (const f of files) {
        it(f.name, () => {
          const parsed = type.parse(f.text);
          const r = rng(f.text.length);
          const candidates = editableTopBlocks(parsed.doc);
          const picks = Array.from({ length: Math.min(8, candidates.length) }, () => r.pick(candidates));
          for (const top of new Set(picks)) {
            // Edit inside the chosen top-level block only.
            const tb = textblocks(parsed.doc).find((t) => t.top === top)!;
            const tr = new Transform(parsed.doc).insert(tb.pos + 1, parsed.doc.type.schema.text('EDITED '));
            const out = type.serialize(tr.doc, parsed);
            const range = parsed.blocks[top]!;
            expect(out.slice(0, range.from), `prefix before block ${top}`).toBe(f.text.slice(0, range.from));
            const tail = f.text.slice(range.to);
            expect(out.slice(out.length - tail.length), `suffix after block ${top}`).toBe(tail);
            expect(out).toContain('EDITED');
          }
        });
      }
    });

    // A document goes through a room (Yjs, through y-prosemirror) on its way to everyone: the
    // host's copy, and each collaborator's editor. It must come out as it went in, marks on
    // images, maths, citations and the like too, or the first save rewrites what it lost.
    describe('identity through the room', () => {
      for (const f of files) {
        it(f.name, () => {
          const parsed = type.parse(f.text);
          const viaRoom = decodeDoc(encodeDoc(parsed.doc), type.schema);
          expect(viaRoom.eq(parsed.doc)).toBe(true);
          expect(type.serialize(viaRoom, parsed)).toBe(f.text);
        });
      }
    });

    describe('locality through the room', () => {
      for (const f of files) {
        it(f.name, () => {
          const parsed = type.parse(f.text);
          const state = encodeDoc(parsed.doc);
          const r = rng(f.text.length + 1);
          const candidates = editableTopBlocks(parsed.doc);
          const picks = Array.from({ length: Math.min(8, candidates.length) }, () => r.pick(candidates));
          for (const top of new Set(picks)) {
            // The edit made as an editor makes it into the room (a minimal difference), and read back.
            const tb = textblocks(parsed.doc).find((t) => t.top === top)!;
            const edited = new Transform(parsed.doc).insert(tb.pos + 1, parsed.doc.type.schema.text('EDITED ')).doc;
            const back = decodeDoc(patchState(state, edited), type.schema);
            expect(back.eq(edited), `block ${top} through the room`).toBe(true);
            const out = type.serialize(back, parsed);
            const range = parsed.blocks[top]!;
            expect(out.slice(0, range.from), `prefix before block ${top}`).toBe(f.text.slice(0, range.from));
            const tail = f.text.slice(range.to);
            expect(out.slice(out.length - tail.length), `suffix after block ${top}`).toBe(tail);
          }
        });
      }
    });

    describe('oracle (pandoc)', () => {
      if (!hasPandoc) {
        it.skip('pandoc is not installed: oracle tests skipped', () => {});
        console.warn(`\n⚠  ${type.id}: pandoc not found on PATH; oracle tests skipped.\n`);
        return;
      }
      for (const f of files) {
        const known = opts.oracleKnownDiffs?.[f.name];
        const test = known ? it.fails : it;
        test(known ? `${f.name} (known difference: ${known})` : f.name, () => {
          const canonical = type.serialize(type.parse(f.text).doc);
          expect(pandocAst(canonical)).toEqual(pandocAst(f.text));
        });
      }
    });

    describe('fixed point', () => {
      for (const f of files) {
        it(f.name, () => {
          const canonical = type.serialize(type.parse(f.text).doc);
          expect(type.serialize(type.parse(canonical).doc)).toBe(canonical);
        });
      }
    });

    describe('fuzz', () => {
      for (const f of files) {
        it(f.name, () => {
          const r = rng(f.name.length * 7919 + f.text.length);
          let parsed = type.parse(f.text);
          for (let round = 0; round < 40; round++) {
            const edited = randomEdit(parsed.doc, r);
            if (!edited) continue;
            const text = type.serialize(edited, parsed);
            const reparsed = type.parse(text);
            expect(normalise(reparsed.doc), `round ${round}\n${text}`).toEqual(normalise(edited));
            parsed = reparsed;
          }
        });
      }
    });

    describe('totality', () => {
      it('never throws on truncated, spliced or malformed input', () => {
        const r = rng(4242);
        const samples: string[] = ['', '\n', '```', '::: {.x}\n', '---\n', '[^', '$$', '| a |\n|-', '<div>', '\u0000�', '\\'];
        for (const f of files) {
          for (let i = 0; i < 25; i++) {
            const a = r.int(f.text.length + 1);
            samples.push(f.text.slice(0, a));
            const b = r.int(f.text.length + 1);
            samples.push(f.text.slice(Math.min(a, b), Math.max(a, b)) + f.text.slice(0, r.int(200)));
          }
        }
        for (const s of samples) {
          let parsed: ReturnType<typeof type.parse> | undefined;
          expect(() => { parsed = type.parse(s); }).not.toThrow();
          expect(type.serialize(parsed!.doc, parsed)).toBe(s);
        }
      });
    });
  });
}

type Readers = Exclude<keyof NonNullable<DocumentType['semantics']>, 'make'>;
const READERS: Readers[] = ['heading', 'links', 'docLink', 'image', 'note', 'code', 'lineBreak'];

/**
 * A type's meaning (0428 §3, §4, format 3.4), checked against its corpus: every reader it gives answers for some node
 * of the corpus (but those in `unseen`, of nodes no corpus file has) and throws on none; what its makers make, its
 * serializer writes and its parser reads back as made; its code's runs are the chunks the editor finds by the hints,
 * its code's languages the ones renders read from an info string; and it agrees with the members it is to replace
 * (`outline`, `links`, the type's `title`, `markdown`). `toPandoc` is the identity on the corpus.
 */
export function runMeaningSuite(type: DocumentType, files: { name: string; text: string }[], unseen: string[] = []): void {
  describe(`${type.id}: its meaning (0428)`, () => {
    const docs = files.map((f) => ({ ...f, doc: type.parse(f.text).doc }));
    const nodes = (each: (node: Parameters<NonNullable<DocumentType['links']>>[0], file: string) => void) => {
      for (const d of docs) d.doc.descendants((node) => each(node, d.name));
    };
    const sem = type.semantics;

    it('has semantics', () => {
      expect(sem).toBeTruthy();
    });

    it('answers every reader for some node of the corpus, and throws on none', () => {
      const answered = new Set<string>();
      nodes((node) => {
        for (const r of READERS) {
          const read = sem?.[r] as ((n: typeof node) => unknown) | undefined;
          if (!read) continue;
          const v = read(node);
          if (v !== null && v !== false && !(Array.isArray(v) && !v.length)) answered.add(r);
        }
      });
      const given = READERS.filter((r) => sem?.[r]);
      expect(given.filter((r) => !answered.has(r) && !unseen.includes(r))).toEqual([]);
      // One said to be unseen that the corpus has after all is no longer unseen.
      expect(unseen.filter((r) => answered.has(r))).toEqual([]);
    });

    it('makes nodes its serializer writes and its parser reads back', () => {
      const make = sem?.make;
      const heading = make?.heading?.(2, 'A heading made');
      const paragraph = make?.paragraph?.('A paragraph made');
      const link = make?.docLink?.('k7f3q2ab', 'the-harbour');
      if (!heading || !paragraph) return;
      const blocks = [heading, paragraph];
      if (link) blocks.push(paragraph.type.create(null, [type.schema.text('See '), link]));
      const doc = type.schema.topNodeType.create(null, blocks);
      const back = type.parse(type.serialize(doc)).doc;
      expect(back.eq(doc)).toBe(true);
      expect(sem!.heading?.(back.child(0))).toBe(2);
      if (link) {
        let found: unknown = null;
        back.descendants((n) => {
          found ??= sem!.docLink?.(n) ?? null;
        });
        expect(found).toEqual({ id: 'k7f3q2ab', heading: 'the-harbour' });
      }
    });

    it('runs the chunks the editor finds, in the languages renders read', () => {
      for (const d of docs) {
        const found = chunksByHints(type, d.doc);
        // And what the editor's chunk finder finds now, by `semantics.code`.
        expect(collectChunks(d.doc, sem?.code).map((c) => ({ pos: c.pos, engine: c.engine, label: c.label, raw: c.header })), d.name).toEqual(found);
        const runs: typeof found = [];
        d.doc.descendants((node, pos) => {
          const run = sem?.code?.(node)?.run;
          if (run) runs.push({ pos, engine: run.engine, label: run.label, raw: run.raw });
          return !node.isTextblock;
        });
        expect(runs, d.name).toEqual(found);
      }
      // A block whose language its hint reads from an attribute: the language a block renderer would claim.
      const hints = Object.entries(type.editor?.nodeViews ?? {}).filter(([, h]) => h.kind === 'code' && h.languageAttr) as [string, { languageAttr: string }][];
      const attrOf = new Map(hints.map(([name, h]) => [name, h.languageAttr]));
      nodes((node, file) => {
        const attr = attrOf.get(node.type.name);
        if (attr) expect(sem?.code?.(node)?.language ?? null, file).toBe(blockLanguage(String(node.attrs[attr] ?? ''))?.language ?? null);
      });
    });

    it('agrees with what it is to replace: outline, links, title, markdown', () => {
      nodes((node, file) => {
        expect(sem?.heading?.(node) ?? null, file).toBe(type.outline?.heading(node) ?? null);
        expect(sem?.links?.(node) ?? [], file).toEqual(type.links?.(node) ?? []);
        if (type.outline?.header && type.header?.block) expect(type.header.block.is(node), file).toBe(type.outline.header(node));
      });
      for (const f of files) expect(type.header?.title?.read(f.text) ?? null, f.name).toBe(type.title?.read(f.text) ?? null);
      expect(!!type.toPandoc).toBe(!!type.markdown);
    });

    it('gives its text to Pandoc as it is (toPandoc)', () => {
      if (!type.toPandoc) return;
      for (const f of files) expect(type.toPandoc(f.text), f.name).toBe(f.text);
    });
  });
}
