// An Office document's words, for the host to search (0213, 1113): a Word or OpenDocument text's paragraphs and notes, a
// presentation's slides and what is said with them, a spreadsheet's words, a row a line (its numbers are not searched,
// as a CSV file's are not). Read from the file's own parts, not by LibreOffice, which takes seconds to open one. A
// comment, and what a tracked change took away, is not its text. A file is anybody's: what is unpacked is bounded
// (./zip.ts), and it is read a piece at a time, the host's other work let in between, until the host stops it or there
// is as much text as it keeps. Loaded only once a file's text is asked for (index.ts), which the client never does.
import { Parser } from 'htmlparser2';
import type { ShownText } from '@kuraa-writer/format-kit';
import { officeParts, OFFICE_ZIP_MOST } from './zip.js';

/** The most the parts that hold its words may unpack to, all together. */
const MOST_BYTES = 64 * 1024 * 1024;
/** As much text as the host keeps of a file: no more is read past it. */
const MOST_TEXT = 4 * 1024 * 1024;
/** How much markup is read before the host's other work is let in. */
const PIECE = 256 * 1024;

const SHARED = 'xl/sharedStrings.xml';
/** The parts that hold words, as each is named: a Word file's text and notes, a presentation's slides and notes, a workbook's, an OpenDocument's. */
const WORDS = /^(?:word\/(?:document|footnotes|endnotes)\.xml|ppt\/(?:slides\/slide|notesSlides\/notesSlide)\d+\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml|content\.xml)$/;

/** The parts in the order they are read: numbered ones by their number, the notes said with slides after the slides. */
const RANK = ['word/document', 'word/footnotes', 'word/endnotes', 'ppt/slides', 'ppt/notesSlides', 'xl/worksheets', 'content'];
const rank = (name: string) => RANK.findIndex((r) => name.startsWith(r));
const inOrder = (a: string, b: string) => rank(a) - rank(b) || a.localeCompare(b, 'en', { numeric: true });

/** Whose words are not the document's: what is drawn again for older programs, deleted, a comment, a field's code. */
const LEFT_OUT = new Set(['mc:Fallback', 'office:annotation', 'text:tracked-changes', 'w:instrText', 'w:delText', 'rPh']);
/** An element that ends a line, and one that is a line's end or a tab. */
const ENDS_LINE = new Set(['w:p', 'a:p', 'text:p', 'text:h', 'row', 'table:table-row']);
const IS: Record<string, string> = { 'w:br': '\n', 'w:cr': '\n', 'a:br': '\n', 'text:line-break': '\n', 'w:tab': '\t', 'text:tab': '\t' };
/** The elements whose text is words; an OpenDocument's are whatever is in a paragraph or heading. */
const HAS_WORDS = new Set(['w:t', 'a:t', 'text:p', 'text:h', 't']);

/** One part's words told to `say`: `shared` are a workbook's strings, which its cells name by number; `ended` hears each element's end. */
function reader(say: (text: string) => void, shared: readonly string[] = [], ended?: (name: string) => void) {
  let out = 0;
  let words = 0;
  let cell: 'shared' | 'text' | null = null;
  let value: string | null = null;
  /** In an OpenDocument's cell that holds a number, a date, …: not words. */
  let counted = false;
  /** Within how many of an OpenDocument's cells: a paragraph's end there is not the row's. */
  let cells = 0;
  return new Parser(
    {
      onopentag: (name, a) => {
        if (LEFT_OUT.has(name)) out++;
        if (out) return;
        if (HAS_WORDS.has(name)) words++;
        else if (name in IS) say(IS[name]!);
        else if (name === 'text:s') say(' '.repeat(Math.min(Number(a['text:c']) || 1, 100)));
        else if (name === 'c') cell = a.t === 's' ? 'shared' : a.t === 'str' ? 'text' : null;
        else if (name === 'v' && cell) value = '';
        else if (name === 'table:table-cell') {
          cells++;
          counted = !['string', undefined].includes(a['office:value-type']);
        }
      },
      ontext: (text) => {
        if (out) return;
        if (value !== null) value += text;
        else if (words && !counted) say(text);
      },
      onclosetag: (name) => {
        if (LEFT_OUT.has(name)) out--;
        if (out) return;
        if (HAS_WORDS.has(name)) words--;
        if (name === 'v' && value !== null) {
          say(cell === 'shared' ? (shared[Number(value)] ?? '') : value);
          value = null;
        }
        if (name === 'table:table-cell') cells--;
        if (name === 'c' || name === 'table:table-cell') say('\t');
        if (ENDS_LINE.has(name)) say(cells && name.startsWith('text:') ? ' ' : '\n');
        ended?.(name);
      },
    },
    { xmlMode: true },
  );
}

/** Markup given to a parser a piece at a time, until there is enough, or the host stops it. */
async function read(parser: Parser, bytes: Uint8Array, enough: () => boolean, signal?: AbortSignal): Promise<void> {
  const utf8 = new TextDecoder();
  for (let at = 0; at < bytes.length && !enough(); at += PIECE) {
    await new Promise<void>((resolve) => setImmediate(resolve));
    signal?.throwIfAborted();
    parser.write(utf8.decode(bytes.subarray(at, at + PIECE), { stream: true }));
  }
  parser.end();
}

/** A workbook's strings, by number: each `si`, of one stretch or several. */
async function sharedStrings(bytes: Uint8Array | undefined, signal?: AbortSignal): Promise<string[]> {
  const strings: string[] = [];
  if (!bytes) return strings;
  let now = '';
  const each = (name: string) => {
    if (name !== 'si') return;
    strings.push(now);
    now = '';
  };
  await read(reader((text) => (now += text), [], each), bytes, () => false, signal);
  return strings;
}

/** An Office document's text. Rejects where it is not one, or is past the bounds, and once `signal` is aborted. */
export async function officeText(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownText> {
  const parts = officeParts(bytes, (name) => WORDS.test(name), { ...OFFICE_ZIP_MOST, bytes: MOST_BYTES });
  const shared = await sharedStrings(parts[SHARED], o?.signal);
  let text = '';
  for (const name of Object.keys(parts).filter((n) => n !== SHARED).sort(inOrder)) {
    if (text.length >= MOST_TEXT) break;
    await read(reader((t) => (text += t), shared), parts[name]!, () => text.length >= MOST_TEXT, o?.signal);
  }
  // Cells with no words, and rows of them: no tabs or lines for them.
  return { text: text.replace(/[ \t]*\t[ \t]*/g, '\t').replace(/\t?\n\t?/g, '\n').replace(/\n{3,}/g, '\n\n').slice(0, MOST_TEXT) };
}
