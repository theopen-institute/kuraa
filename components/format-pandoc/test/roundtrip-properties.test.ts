// Markdown read and written back, over documents made at random (0818): what the corpus (format.test.ts) checks of the
// files it holds, checked of files nobody wrote down. A file opened and saved with no change must come back byte for
// byte, an edit must change only its own block, and what is written must read back as itself: else a save, or the
// next one, would change what the writer never touched. The seeds are fixed (KURAA_FUZZ_SEED changes them), so a
// failure is found again.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown as md } from '../src/index.js';
import { decodeDoc, encodeDoc } from '../../../core/session-prosemirror/src/server.js';
import { textblocks } from '../../../dev/tests/format-helpers.js';

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 200);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 816);

const word = fc.constantFrom('tide', 'was', 'out', 'at', 'noon', 'Ünïcode', 'naïve', '数', 'émoji🙂', 'x', '1.', '2)', 'a_b', 'snake_case_word', 'http://example.org');
const words = fc.array(word, { minLength: 1, maxLength: 6 }).map((ws) => ws.join(' '));
/** A run of text, with the marks and the characters Markdown makes something of, alone or paired. */
const inline = fc.array(fc.oneof(
  words,
  words.map((w) => `*${w}*`),
  words.map((w) => `**${w}**`),
  words.map((w) => `\`${w}\``),
  words.map((w) => `[${w}](https://example.org/${w.length})`),
  words.map((w) => `[${w}]{.smallcaps}`),
  words.map((w) => `$${w.length}x^2$`),
  fc.constantFrom('[@doe, p. 3]', '@smith2020', '[^1]', '<span>raw</span>', '\\*', '~sub~', '^sup^', '~~gone~~', '"quoted"', '--', '...', '&amp;', '<!-- note -->'),
  fc.constantFrom('*', '_', '`', '[', ']', '(', ')', '#', '>', '|', '$', '\\', '<', '{', '}', '~', '^', '@', '!'),
), { minLength: 1, maxLength: 6 }).map((parts) => parts.join(' '));
/** A block, as a writer might have one, or as another program might have left it. */
const block = fc.oneof(
  { weight: 4, arbitrary: inline },
  { weight: 1, arbitrary: fc.tuple(fc.integer({ min: 1, max: 6 }), inline).map(([n, t]) => `${'#'.repeat(n)} ${t}`) },
  { weight: 1, arbitrary: fc.array(inline, { minLength: 1, maxLength: 3 }).map((xs) => xs.map((x) => `- ${x}`).join('\n')) },
  { weight: 1, arbitrary: fc.array(inline, { minLength: 1, maxLength: 3 }).map((xs) => xs.map((x, i) => `${i + 1}. ${x}`).join('\n')) },
  { weight: 1, arbitrary: inline.map((t) => `> ${t}`) },
  { weight: 1, arbitrary: fc.tuple(fc.constantFrom('', 'r', 'python', '{r}'), words).map(([lang, t]) => `\`\`\`${lang}\n${t}\n\`\`\``) },
  { weight: 1, arbitrary: words.map((t) => `$$\n${t}\n$$`) },
  { weight: 1, arbitrary: inline.map((t) => `::: note\n${t}\n:::`) },
  { weight: 1, arbitrary: fc.tuple(words, words).map(([a, b]) => `| ${a} | ${b} |\n|---|---|\n| ${b} | ${a} |`) },
  { weight: 1, arbitrary: inline.map((t) => `[^1]: ${t}`) },
  { weight: 1, arbitrary: fc.constantFrom('---', '* * *', '<div>\nraw\n</div>', '    indented code', '- [ ] a task\n- [x] done') },
);
const header = fc.option(words.map((t) => `---\ntitle: ${t}\n---\n\n`), { nil: '' });
/** Blocks parted by one blank line or more, with a newline at the end or not, as files come. */
const document = fc.tuple(header, fc.array(fc.tuple(block, fc.constantFrom('\n\n', '\n\n\n')), { minLength: 1, maxLength: 8 }), fc.constantFrom('', '\n'))
  .map(([h, bs, end]) => `${h}${bs.map(([b, gap], i) => (i < bs.length - 1 ? b + gap : b)).join('')}${end}`);

describe('Markdown read and written back, whatever the file', () => {
  it('opened and saved untouched, comes back byte for byte', () => {
    fc.assert(fc.property(document, (text) => {
      const parsed = md.parse(text);
      expect(md.serialize(parsed.doc, parsed)).toBe(text);
    }), { numRuns: RUNS, seed: SEED });
  });

  it('and so through a room, as every editor and the host have it', () => {
    fc.assert(fc.property(document, (text) => {
      const parsed = md.parse(text);
      const viaRoom = decodeDoc(encodeDoc(parsed.doc), md.schema);
      expect(md.serialize(viaRoom, parsed)).toBe(text);
    }), { numRuns: RUNS, seed: SEED + 1 });
  });

  it('an edit to one block changes nothing before it or after it', () => {
    fc.assert(fc.property(document, fc.nat(), (text, pick) => {
      const parsed = md.parse(text);
      const tbs = textblocks(parsed.doc);
      if (!tbs.length) return;
      const tb = tbs[pick % tbs.length]!;
      const tr = new Transform(parsed.doc).insert(tb.pos + 1, md.schema.text('EDITED '));
      const out = md.serialize(tr.doc, parsed);
      const range = parsed.blocks[tb.top]!;
      expect(out.slice(0, range.from)).toBe(text.slice(0, range.from));
      const tail = text.slice(range.to);
      expect(out.slice(out.length - tail.length)).toBe(tail);
      expect(out).toContain('EDITED');
    }), { numRuns: RUNS, seed: SEED + 2 });
  });

  it('written anew, reads back as itself and is written the same again', () => {
    fc.assert(fc.property(document, (text) => {
      const again = md.serialize(md.parse(text).doc);
      const read = md.parse(again);
      expect(md.serialize(read.doc)).toBe(again);
      expect(md.serialize(read.doc, read)).toBe(again);
    }), { numRuns: RUNS, seed: SEED + 3 });
  });
});
