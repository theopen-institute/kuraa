import type { Mark, Node as PMNode, Schema } from 'prosemirror-model';
import type { ParsedDocument } from '@kuraa-writer/format-kit';
import { DOC_SCHEME, documentLinkOf } from '@kuraa-writer/format-kit';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTable } from 'micromark-extension-gfm-table';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmStrikethrough } from 'micromark-extension-gfm-strikethrough';
import { gfmStrikethroughFromMarkdown } from 'mdast-util-gfm-strikethrough';
import { gfmTaskListItem } from 'micromark-extension-gfm-task-list-item';
import { gfmTaskListItemFromMarkdown } from 'mdast-util-gfm-task-list-item';
import { gfmFootnote } from 'micromark-extension-gfm-footnote';
import { gfmFootnoteFromMarkdown } from 'mdast-util-gfm-footnote';
import { math } from 'micromark-extension-math';
import { mathFromMarkdown } from 'mdast-util-math';
import { frontmatter } from 'micromark-extension-frontmatter';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { CITATION_KEY } from './citations.js';
import { readGrid } from './grid.js';
import { followsClosely, NESTING_MOST } from './serialize.js';
import { fancyMarkers, listMarker, masked } from './listMarkers.js';

/** A loose view of an mdast node with absolute source offsets. */
export interface MdNode {
  type: string;
  children?: MdNode[];
  value?: string;
  position?: { start: { offset?: number }; end: { offset?: number } };
  [key: string]: unknown;
}

export interface ParseContext {
  schema: Schema;
  /** The whole source text. */
  source: string;
  /** Source text of an mdast node. */
  slice(node: MdNode): string;
  start(node: MdNode): number;
  end(node: MdNode): number;
  blocks(children: MdNode[]): PMNode[];
  inlines(parent: MdNode, marks?: readonly Mark[]): PMNode[];
  raw(node: MdNode): PMNode;
}

export interface ParseHooks {
  /** Return a node to replace the default conversion, or undefined to fall through. */
  block?(node: MdNode, ctx: ParseContext): PMNode | undefined;
  inline?(node: MdNode, ctx: ParseContext, marks: readonly Mark[]): PMNode[] | undefined;
}

/** Bracketed text that holds a citation: a key after the start, a space or a semicolon. */
const CITES = new RegExp(String.raw`(^|[\s;])-?@${CITATION_KEY}`, 'u');
/** An in-text citation and a space, just before a bracket: `@smith2020 [p. 3]` is one citation with a locator. */
const IN_TEXT_BEFORE = new RegExp(String.raw`(?<![\p{L}\p{N}_@\\-])@${CITATION_KEY} $`, 'u');

type Construct = Exclude<NonNullable<ReturnType<typeof math>['flow']>[number], unknown[] | undefined>;
type State = ReturnType<Construct['tokenize']>;
type Code = Parameters<State>[0];
const DOLLAR = 36;
const isSpace = (code: Code) => code === -2 || code === -1 || code === 32;
const isLineEnd = (code: Code) => code !== null && code < -2;

/**
 * Whether a block of math starts here as Pandoc reads one and as the editor writes one: `$$` alone
 * on its line, closed by `$$` alone, within its container (a list item, a quote), with no line
 * between that starts `$$` and goes on.
 *
 * micromark takes any line starting `$$` for the start of a block of math, which ends only at a
 * line of `$$` alone: `$$\begin{aligned}`, closed by `\end{aligned}$$`, or a block closed by
 * `$$ {#eq:one}`, took in the rest of the file, or of its list item (0136). To Pandoc these are math
 * within a paragraph, which a blank line ends; and no block, here, so they are read as Pandoc reads
 * them, in a paragraph, wherever they are. The lines are looked at once, as the block takes them:
 * a line that opens none is not looked past, and one that does stops at the next line of `$$`.
 */
const blockOfMath: Construct = {
  partial: true,
  tokenize(effects, ok, nok) {
    let open = 0;
    let indent = 0;
    let size = 0;
    const opening: State = (code) => {
      if (code === DOLLAR) {
        open++;
        effects.consume(code);
        return opening;
      }
      return openingEnd(code);
    };
    const openingEnd: State = (code) => {
      if (isSpace(code)) {
        effects.consume(code);
        return openingEnd;
      }
      effects.exit('mathFlowFence');
      // Anything after the dollars (`$$\begin{aligned}`), or the file's end: no block.
      return isLineEnd(code) ? lineEnd(code) : nok(code);
    };
    const lineEnd: State = (code) => {
      effects.enter('lineEnding');
      effects.consume(code);
      effects.exit('lineEnding');
      return lineStart;
    };
    const lineStart: State = (code) => {
      // The end of its container (the line is another's, or lazy: not the block's), or of the file.
      if (code === null || this.parser.lazy[this.now().line]) return nok(code);
      if (isLineEnd(code)) return lineEnd(code);
      effects.enter('mathFlowValue');
      indent = 0;
      size = 0;
      return prefix(code);
    };
    const prefix: State = (code) => {
      if (isSpace(code) && indent < 3) {
        indent++;
        effects.consume(code);
        return prefix;
      }
      return sequence(code);
    };
    const sequence: State = (code) => {
      if (code === DOLLAR) {
        size++;
        effects.consume(code);
        return sequence;
      }
      return size < 2 ? rest(code) : closing(code);
    };
    const closing: State = (code) => {
      if (isSpace(code)) {
        effects.consume(code);
        return closing;
      }
      if (code !== null && !isLineEnd(code)) return nok(code); // `$$ {#eq:one}`: Pandoc's math ends here.
      effects.exit('mathFlowValue');
      return size >= open ? ok(code) : nok(code);
    };
    const rest: State = (code) => {
      if (code === null) return nok(code);
      if (isLineEnd(code)) {
        effects.exit('mathFlowValue');
        return lineEnd(code);
      }
      effects.consume(code);
      return rest;
    };
    return (code) => {
      effects.enter('mathFlowFence');
      return opening(code);
    };
  },
};

/** micromark's math, its blocks only those that are blocks to Pandoc (`blockOfMath`). */
function pandocMath() {
  const syntax = math();
  const flow = (syntax.flow as Record<number, Construct>)[DOLLAR]!;
  const block: Construct = {
    ...flow,
    tokenize(effects, ok, nok) {
      const real = flow.tokenize.call(this, effects, ok, nok);
      return (code) => effects.check(blockOfMath, real, nok)(code);
    },
  };
  return { ...syntax, flow: { [DOLLAR]: block } };
}

const micromarkExts = [gfmTable(), gfmStrikethrough({ singleTilde: false }), gfmTaskListItem(), gfmFootnote(), pandocMath()];
const mdastExts = [gfmTableFromMarkdown(), gfmStrikethroughFromMarkdown(), gfmTaskListItemFromMarkdown(), gfmFootnoteFromMarkdown(), mathFromMarkdown()];
const body = { extensions: micromarkExts, mdastExtensions: mdastExts };
const withHeader = { extensions: [...micromarkExts, frontmatter(['yaml'])], mdastExtensions: [...mdastExts, frontmatterFromMarkdown(['yaml'])] };

/**
 * Parse a fragment of the source, shifting every offset by `offset`. Pandoc's ordered lists that CommonMark has no
 * reading of (`a)`, `(ii)`, `#.`: listMarkers.ts, 0519) are read as lists: each such marker given to micromark as a
 * number of its length, every offset kept, and given back where micromark took none of them for an item's (a line
 * of a paragraph, of code), read again until each left is an item's. `fancyLists` false: one line's text alone (a
 * term, a span's inside), which starts no list.
 */
export function parseFragment(text: string, offset: number, withFrontMatter = false, fancyLists = true): MdNode {
  const options = withFrontMatter ? withHeader : body;
  let markers = fancyLists ? fancyMarkers(text) : [];
  let root = fromMarkdown(markers.length ? masked(text, markers) : text, options) as unknown as MdNode;
  while (markers.length) {
    const items = new Set<number>();
    const visit = (node: MdNode) => {
      if (node.type === 'listItem') items.add(node.position?.start.offset ?? -1);
      for (const c of node.children ?? []) visit(c);
    };
    visit(root);
    const kept = markers.filter((m) => items.has(m.at));
    if (kept.length === markers.length) break;
    markers = kept;
    root = fromMarkdown(markers.length ? masked(text, markers) : text, options) as unknown as MdNode;
  }
  if (offset) shift(root, offset);
  return root;
}

function shift(node: MdNode, by: number): void {
  const p = node.position;
  if (p) {
    if (p.start.offset !== undefined) p.start.offset += by;
    if (p.end.offset !== undefined) p.end.offset += by;
  }
  for (const c of node.children ?? []) shift(c, by);
}

// ---------------------------------------------------------------------------
// Fenced divs: Pandoc's `::: {.class}` blocks. micromark has no extension for
// them, so the top level is pre-scanned and each div's body parsed recursively.

const DIV_OPEN = /^ {0,3}(:{3,})[ \t]*(\{[^}\n]*\}|[^\s:{][^\s]*)[ \t]*:*[ \t]*$/;
const DIV_CLOSE = /^ {0,3}(:{3,})[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Grid tables and simple/multiline tables, which remark reads as paragraphs. */
const TABLE_LIKE = /^\+[-=:]+\+|(^|\n)[ \t]*-{3,}[ \t]+-{3,}/;
/** The first line of a grid table. */
const GRID_START = /^\+[-=:]+\+/;
/**
 * Display math with its attributes after its closing fence, `$$` … `$$ {#eq-energy}`, as the editor writes it (0501):
 * the TeX between, without its last line's end, and the attributes. Only the whole paragraph, so written.
 */
const LABELLED_MATH = /^\$\$\n((?:(?!\$\$)[\s\S])*?)\n\$\$ (\{[^{}\n]*\})$/;
/**
 * What a grid table's cell, read alone, could not read as it is read in the
 * document: a footnote's reference, a link to a reference given elsewhere
 * (`[text][ref]`, `[ref]`). Such a table stays raw. Looked for in the cell
 * without what a backslash escapes (0136): brackets so written are text, and are
 * how the editor writes a bracket, so its own table came back raw.
 */
const NEEDS_DOCUMENT = /\[\^|\]\[|\[(?![@-])[^\]]*\](?![(\{])/;

const DEF_MARKER = /^ {0,2}[:~](?:[ \t]+|$)/;

interface Region { kind: 'md' | 'div' | 'dl' | 'raw'; from: number; to: number; open?: RegExpMatchArray; innerFrom?: number; innerTo?: number }

interface Line { from: number; to: number; text: string }

function splitLines(text: string, from: number, to: number): Line[] {
  const lines: Line[] = [];
  let pos = from;
  while (pos < to) {
    const nl = text.indexOf('\n', pos);
    const lineEnd = nl === -1 || nl >= to ? to : nl;
    lines.push({ from: pos, to: lineEnd, text: text.slice(pos, lineEnd) });
    pos = lineEnd + 1;
  }
  return lines;
}

const blank = (l: Line | undefined) => !l || l.text.trim() === '';
const indented = (l: Line) => /^( {4}|\t)/.test(l.text);

/** If a definition list starts at line i, return the index of its last line. */
function definitionListEnd(lines: Line[], i: number): number {
  const isTermAt = (k: number) => {
    const l = lines[k];
    // A term starts its line: one indented may be a list item's, which is not this scan's to take out of its list (0136).
    if (!l || blank(l) || /^[ \t]/.test(l.text) || DEF_MARKER.test(l.text) || /^ {0,3}(:{3,}|`{3,}|~{3,}|[-*+] |\d+[.)] |#|>)/.test(l.text)) return false;
    if (k > 0 && !blank(lines[k - 1])) return false;
    let j = k + 1;
    if (blank(lines[j])) j++;
    return Boolean(lines[j] && DEF_MARKER.test(lines[j]!.text));
  };
  if (!isTermAt(i)) return -1;
  let last = i;
  let k = i + 1;
  let inDef = false;
  while (k < lines.length) {
    const l = lines[k]!;
    if (blank(l)) { k++; continue; }
    if (DEF_MARKER.test(l.text)) { inDef = true; last = k; k++; continue; }
    if (inDef && (indented(l) || !blank(lines[k - 1]))) { last = k; k++; continue; }
    if (isTermAt(k)) { inDef = false; last = k; k++; continue; }
    break;
  }
  return last;
}

const DASHES = /^ {0,3}-{3,}[ \t]*$/;
const DASH_GROUPS = /^[ \t]*-{2,}([ \t]+-{2,})+[ \t]*$/;

/**
 * Pandoc multiline tables: a dashed rule, rows, a dashed rule, an optional caption.
 *
 * `scan.none` is the line before which no such table starts: where the lines after a rule were
 * read and no table ended (at two blank lines, or the file's end), none starts at a later rule
 * before there either, as its end would have ended the first. Without it every rule of a long
 * file had the rest of the file read for it (0136).
 */
function multilineTableEnd(lines: Line[], i: number, scan: { none: number }): number {
  if (i < scan.none || !DASHES.test(lines[i]?.text ?? '') || (i > 0 && !blank(lines[i - 1]))) return -1;
  let sawGroups = false;
  for (let k = i + 1; k < lines.length; k++) {
    const t = lines[k]!.text;
    if (blank(lines[k]) && blank(lines[k + 1])) {
      scan.none = k;
      return -1;
    }
    if (DASH_GROUPS.test(t)) sawGroups = true;
    else if (DASHES.test(t) && sawGroups && blank(lines[k + 1])) {
      // Include a following caption paragraph.
      let end = k;
      if (lines[k + 2] && /^(Table)?:[ \t]+\S/.test(lines[k + 2]!.text)) {
        end = k + 2;
        while (lines[end + 1] && !blank(lines[end + 1])) end++;
      }
      return end;
    }
  }
  scan.none = lines.length;
  return -1;
}

/** Pandoc simple tables: a header line, a rule of dash groups, rows, a blank line. */
function simpleTableEnd(lines: Line[], i: number): number {
  if (blank(lines[i]) || (i > 0 && !blank(lines[i - 1])) || !DASH_GROUPS.test(lines[i + 1]?.text ?? '')) return -1;
  let end = i + 1;
  while (lines[end + 1] && !blank(lines[end + 1])) end++;
  if (lines[end + 2] && /^(Table)?:[ \t]+\S/.test(lines[end + 2]!.text)) {
    end += 2;
    while (lines[end + 1] && !blank(lines[end + 1])) end++;
  }
  return end;
}

/** A fence of display math: `$$` alone on its line. */
const MATH_FENCE = /^ {0,3}\${2,}[ \t]*$/;
/** A line that starts a list item, as Pandoc counts them (`-`, `1.`, `(a)`, `#.`). */
const LIST_ITEM = /^ {0,3}(?:[-*+](?:[ \t]|$)|(?:\(?(?:\d{1,9}|[A-Za-z]|[ivxlcdm]{2,6}|[IVXLCDM]{2,6})[.)]|#\.|\(@[\w-]*\))[ \t])/;

/**
 * Whether the indented line i may be within a list item: the line with text before it is
 * indented too, or starts an item. A fenced div there is the item's (0136): taken for a block of
 * the document, it divided the list in two, and its item lost it.
 */
function withinItem(lines: Line[], i: number): boolean {
  let k = i - 1;
  while (k >= 0 && blank(lines[k])) k--;
  return k >= 0 && (/^[ \t]/.test(lines[k]!.text) || LIST_ITEM.test(lines[k]!.text));
}

function scanRegions(text: string, from: number, to: number): Region[] {
  const regions: Region[] = [];
  const lines = splitLines(text, from, to);
  let mdStart = from;
  let codeFence: string | null = null;
  // The line that closes the block of math a line opens: within one, a line of colons is math (0136).
  // Once no line is left to close one, none is looked for again.
  let mathOpen = true;
  const mathEnd = (i: number): number => {
    if (!mathOpen || !MATH_FENCE.test(lines[i]!.text)) return -1;
    for (let k = i + 1; k < lines.length; k++) if (MATH_FENCE.test(lines[k]!.text)) return k;
    mathOpen = false;
    return -1;
  };
  const tables = { none: 0 };
  // The line that closes each fenced div's opening line, or -1, where a search has told: one for a fence never
  // closed tells of every fence after it, which was each searched for to the end of the file (0136).
  const closes = new Map<number, number>();
  // The file's YAML header (`---` … `---` or `...`), left to the markdown: its
  // opening `---` is not a multiline table's first rule.
  let first = 0;
  if (from === 0 && /^---[ \t]*$/.test(lines[0]?.text ?? '')) {
    const close = lines.findIndex((l, k) => k > 0 && /^(---|\.\.\.)[ \t]*$/.test(l.text));
    if (close > 0) first = close + 1;
  }
  for (let i = first; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = FENCE.exec(line.text);
    if (codeFence) {
      if (fence?.[1] && fence[1][0] === codeFence[0] && fence[1].length >= codeFence.length && line.text.trim() === fence[1].trim()) codeFence = null;
      continue;
    }
    if (fence?.[1]) { codeFence = fence[1]; continue; }
    const math = mathEnd(i);
    if (math >= 0) { i = math; continue; }
    // A div indented within a list item is left to the markdown, with its item.
    const open = line.text[0] === ' ' && withinItem(lines, i) ? null : DIV_OPEN.exec(line.text);
    if (open) {
      let k = closes.get(i) ?? lines.length;
      if (!closes.has(i)) {
        // The fences open, this one first: each is closed by the next closing line that finds it the last open.
        const opened = [i];
        let inner: string | null = null;
        for (k = i + 1; k < lines.length; k++) {
          const t = lines[k]!.text;
          const f = FENCE.exec(t);
          if (inner) {
            if (f?.[1] && f[1][0] === inner[0] && f[1].length >= inner.length && t.trim() === f[1].trim()) inner = null;
            continue;
          }
          if (f?.[1]) { inner = f[1]; continue; }
          const m = mathEnd(k);
          if (m >= 0) { k = m; continue; }
          if (DIV_OPEN.test(t)) opened.push(k);
          else if (DIV_CLOSE.test(t)) {
            closes.set(opened.pop()!, k);
            if (!opened.length) break;
          }
        }
        for (const o of opened) closes.set(o, -1);
      }
      if (k < 0 || k >= lines.length) continue; // Unclosed: Pandoc reads the fence as text.
      if (line.from > mdStart) regions.push({ kind: 'md', from: mdStart, to: line.from });
      const close = lines[k]!;
      regions.push({ kind: 'div', from: line.from, to: close.to, open, innerFrom: Math.min(line.to + 1, close.from), innerTo: close.from });
      mdStart = close.to;
      i = k;
      continue;
    }
    const mtEnd = Math.max(multilineTableEnd(lines, i, tables), simpleTableEnd(lines, i));
    if (mtEnd >= 0) {
      if (line.from > mdStart) regions.push({ kind: 'md', from: mdStart, to: line.from });
      regions.push({ kind: 'raw', from: line.from, to: lines[mtEnd]!.to });
      mdStart = lines[mtEnd]!.to;
      i = mtEnd;
      continue;
    }
    const dlEnd = definitionListEnd(lines, i);
    if (dlEnd >= 0) {
      if (line.from > mdStart) regions.push({ kind: 'md', from: mdStart, to: line.from });
      regions.push({ kind: 'dl', from: line.from, to: lines[dlEnd]!.to });
      mdStart = lines[dlEnd]!.to;
      i = dlEnd;
    }
  }
  if (mdStart < to) regions.push({ kind: 'md', from: mdStart, to });
  return regions;
}

/**
 * Where the simple and multiline tables of a text are (each from its first line to its last, a caption
 * after it included), as the parser finds them: at the top and within fenced divs (0136).
 */
export function positionalTables(text: string, from = 0): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  const visit = (start: number, end: number) => {
    for (const r of scanRegions(text, start, end)) {
      if (r.kind === 'raw') out.push({ from: r.from, to: r.to });
      else if (r.kind === 'div') visit(r.innerFrom!, r.innerTo!);
    }
  };
  visit(from, text.length);
  return out;
}

// ---------------------------------------------------------------------------

/**
 * A text with each line ended by a line feed alone, and where each place in it is in the text as
 * it was. A file from Windows ends its lines CR LF (0136): what here reads lines by `\n` and `$`
 * found no fenced div in one, and code, math and raw blocks held the CRs. It is read without
 * them; the places named in the source (each block's, each reference's) are the file's own.
 */
export function unixLines(text: string): { text: string; at(offset: number): number } {
  if (!text.includes('\r\n')) return { text, at: (o) => o };
  // Where, in the text without them, the line feeds are that had a CR before them.
  const cuts: number[] = [];
  const unix = text.replace(/\r\n/g, (_m, at: number) => {
    cuts.push(at - cuts.length);
    return '\n';
  });
  return {
    text: unix,
    at(offset) {
      // As many CRs lie before a place as there are such line feeds before it.
      let lo = 0;
      let hi = cuts.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cuts[mid]! < offset) lo = mid + 1;
        else hi = mid;
      }
      return offset + lo;
    },
  };
}

export function createParser(schema: Schema, hooks: ParseHooks[] = []) {
  return function parse(text: string): ParsedDocument {
    try {
      const lines = unixLines(text);
      const parsed = parseUnsafe(schema, hooks, lines.text, 0);
      if (lines.text === text) return parsed;
      return { text, doc: parsed.doc, blocks: parsed.blocks.map((b) => ({ from: lines.at(b.from), to: lines.at(b.to) })) };
    } catch (err) {
      // Totality: never throw. The whole file becomes one raw block.
      console.warn('[format-pandoc] parse failed, keeping file as raw text', err);
      const node = text
        ? schema.nodes.raw_block!.create(null, schema.text(text.replace(/\r\n/g, '\n').replace(/\n+$/, '')))
        : schema.nodes.paragraph!.create();
      return { text, doc: schema.topNodeType.create(null, [node]), blocks: [{ from: 0, to: text.length }] };
    }
  };
}

/**
 * `depth`: how many blocks this text is within (a definition's or a cell's, read as a text of its
 * own). Blocks within blocks deeper than NESTING_MOST are kept as they are written (0136): two
 * thousand fenced divs, each in the last, were read as that many blocks, which nothing could
 * then write (the stack ran out), nor could a few more be read at all.
 */
function parseUnsafe(schema: Schema, hooks: ParseHooks[], source: string, depth: number): ParsedDocument {
  const n = schema.nodes;
  const start = (node: MdNode) => node.position?.start.offset ?? 0;
  const end = (node: MdNode) => node.position?.end.offset ?? 0;
  const slice = (node: MdNode) => source.slice(start(node), end(node));
  const text = (s: string, marks?: readonly Mark[]) => (s ? [schema.text(s, marks)] : []);

  /** Source of a node with its container prefixes (`> `, list indentation) removed. */
  const dedented = (node: MdNode): string => {
    const col = ((node.position?.start as { column?: number } | undefined)?.column ?? 1) - 1;
    if (col <= 0) return slice(node);
    const re = new RegExp(`\n[ \t>]{0,${col}}`, 'g');
    return slice(node).replace(re, '\n');
  };
  const raw = (node: MdNode): PMNode => n.raw_block!.create(null, text(dedented(node).replace(/\n+$/, '')));
  const rawInline = (s: string, marks: readonly Mark[] = []): PMNode => n.raw_inline!.create({ text: s }, null, marks);

  const ctx: ParseContext = {
    schema, source, slice, start, end,
    blocks: (children) => convertBlocks(children),
    inlines: (parent, marks = []) => convertInlines(parent, marks),
    raw,
  };

  function convertBlocks(children: MdNode[]): PMNode[] {
    const out: PMNode[] = [];
    for (const c of children) {
      const node = safeBlock(c);
      if (node) out.push(node);
    }
    return out;
  }

  function safeBlock(node: MdNode): PMNode | null {
    try {
      for (const h of hooks) {
        const r = h.block?.(node, ctx);
        if (r) return r;
      }
      const r = convertBlock(node);
      if (r) r.check();
      return r;
    } catch {
      return raw(node);
    }
  }

  function containerContent(children: MdNode[] | undefined): PMNode[] {
    depth++;
    try {
      const blocks = convertBlocks(children ?? []);
      return blocks.length ? blocks : [n.paragraph!.create()];
    } finally {
      depth--;
    }
  }

  function convertBlock(node: MdNode): PMNode | null {
    if (depth >= NESTING_MOST && (node.type === 'blockquote' || node.type === 'list' || node.type === 'footnoteDefinition')) return raw(node);
    switch (node.type) {
      case 'paragraph': {
        const src = slice(node);
        // Tier 3: line blocks, grid and simple tables, LaTeX environments.
        // A grid table the editor can hold is a table (0102); any other, raw.
        if (GRID_START.test(src)) return gridTable(dedented(node)) ?? raw(node);
        if (/^\|( |$)/.test(src) || TABLE_LIKE.test(src) || /^\\begin\{/.test(src)) return raw(node);
        const list = definitionList(node);
        if (list) return list;
        // Within a list item or a quote, a fenced div's fences and a definition's marker are lines of a paragraph
        // here (the scan for them is of whole lines, at the top). Kept as written, they are still what they
        // are to Pandoc once the item is written again; as text, their colons would be escaped (0136).
        const nested = ((node.position?.start as { column?: number } | undefined)?.column ?? 1) > 1;
        if (nested && /(?:^|\n)[ \t>]*(?::{3,}|[:~](?:[ \t]|$))/.test(src)) return raw(node);
        // Display math with its label, `$$` … `$$ {#eq-energy}` (0501): to Pandoc a paragraph of the math and its
        // attributes, which Quarto numbers; here the block of math it is written as, its attributes kept.
        const labelled = nested ? null : LABELLED_MATH.exec(src);
        if (labelled) return n.math_display!.create({ attrs: labelled[2] }, text(labelled[1]!));
        return n.paragraph!.create(null, convertInlines(node, []));
      }
      case 'heading': {
        const { children, attrs } = headingAttrs(node);
        return n.heading!.create({ level: node.depth as number, attrs }, convertInlines({ ...node, children }, []));
      }
      case 'thematicBreak':
        return n.horizontal_rule!.create();
      case 'blockquote':
        return n.blockquote!.create(null, containerContent(node.children));
      case 'list': {
        const contents = (node.children ?? []).map((item) => containerContent(item.children));
        const tight = !isLoose(node, contents);
        const items = (node.children ?? []).map((item, i) =>
          n.list_item!.create({ checked: (item.checked as boolean | null | undefined) ?? null }, contents[i]),
        );
        if (node.ordered) {
          // Its first item's marker, as written: its style, delimiter and number (a `c)` read by micromark as `2)`, 0519).
          const m = listMarker(slice(node).replace(/^[ \t]+/, ''));
          return n.ordered_list!.create({ order: m?.start ?? (node.start as number | null) ?? 1, tight, delim: m?.delim ?? '.', style: m?.style ?? 'decimal' }, items);
        }
        const bullet = slice(node).trimStart()[0] ?? '-';
        return n.bullet_list!.create({ tight, bullet: '-*+'.includes(bullet) ? bullet : '-' }, items);
      }
      case 'code': {
        const src = slice(node);
        const fm = /^ {0,3}(`{3,}|~{3,})([^\n]*)/.exec(src);
        const info = fm ? (fm[2] ?? '').trim() : '';
        const fence = fm?.[1] ?? '```';
        return n.code_block!.create({ info, fence }, text(String(node.value ?? '')));
      }
      case 'math':
        return n.math_display!.create(null, text(String(node.value ?? '')));
      case 'yaml':
        return n.front_matter!.create(null, text(String(node.value ?? '')));
      case 'footnoteDefinition':
        return n.footnote_def!.create(
          { label: String(node.label ?? node.identifier ?? '1') },
          containerContent(node.children),
        );
      case 'table':
        // One Pandoc reads with other columns than micromark does stays as it is written (0136).
        return barWithinSpan(slice(node)) ? raw(node) : table(node);
      default:
        // html, definition (reference links) and anything unknown: tier 3.
        return raw(node);
    }
  }

  /**
   * Pandoc's rule: a list is loose if blank lines separate items or an item's blocks. Not a blank
   * line that had to be there whatever the list is (after a nested list, before a table: 0136),
   * which a tight list is written with too (`followsClosely`); between two paragraphs it counts, as it did.
   */
  function isLoose(list: MdNode, contents: PMNode[][]): boolean {
    const gaps: [number, number][] = [];
    const items = list.children ?? [];
    items.forEach((item, i) => {
      const next = items[i + 1];
      if (next) gaps.push([end(item), start(next)]);
      const kids = item.children ?? [];
      const made = contents[i]?.length === kids.length ? contents[i]! : null;
      kids.forEach((k, j) => {
        const after = kids[j + 1];
        if (!after) return;
        const a = made?.[j];
        const b = made?.[j + 1];
        if (a && b && !followsClosely(a, b) && !(b.type === n.paragraph && a.isTextblock)) return;
        gaps.push([end(k), start(after)]);
      });
    });
    return gaps.some(([a, b]) => /\n[ \t>]*\n/.test(source.slice(a, b)));
  }

  function table(node: MdNode): PMNode {
    const align = ((node.align as (string | null)[] | undefined) ?? []).map((a) => (a ? a[0] : '-')).join('');
    const cells = (node.children ?? []).map((row) => (row.children ?? []).map((cell) => convertInlines(cell, [])));
    // Every row as wide as the widest, as it is written (a short row's cells empty), so the editor's tables are whole (0159).
    const cols = Math.max(1, ...cells.map((r) => r.length));
    const rows = cells.map((row, ri) =>
      n.table_row!.create(null, Array.from({ length: cols }, (_, c) => n.table_cell!.create({ header: ri === 0 }, row[c] ?? []))),
    );
    return n.table!.create({ align: align.padEnd(cols, '-') }, rows);
  }

  /** A grid table as a table, where each cell is a paragraph at most (its lines kept); null for one to keep raw. */
  function gridTable(src: string): PMNode | null {
    const grid = readGrid(src);
    if (!grid) return null;
    const rows: PMNode[] = [];
    for (const [ri, cells] of grid.rows.entries()) {
      const made: PMNode[] = [];
      for (const cell of cells) {
        const content = cellContent(cell);
        if (!content) return null;
        made.push(n.table_cell!.create({ header: ri === 0 }, content));
      }
      rows.push(n.table_row!.create(null, made));
    }
    return n.table!.create({ align: grid.align, widths: grid.widths.join(' ') }, rows);
  }

  /** A grid table's cell, read as a document of its own: its paragraph's content; null if it is more than a paragraph. */
  function cellContent(text: string): PMNode[] | null {
    if (!text.trim()) return [];
    if (NEEDS_DOCUMENT.test(text.replace(/\\[\s\S]/g, ''))) return null;
    const doc = parseUnsafe(schema, hooks, text, depth + 1).doc;
    const para = doc.firstChild;
    if (doc.childCount !== 1 || !para || para.type !== n.paragraph) return null;
    const out: PMNode[] = [];
    para.forEach((c) => out.push(c));
    return out;
  }

  function headingAttrs(node: MdNode): { children: MdNode[]; attrs: string } {
    const children = [...(node.children ?? [])];
    const last = children[children.length - 1];
    if (last?.type === 'text' && typeof last.value === 'string' && slice(last) === last.value) {
      // Attributes (an identifier, a class, a key and its value) may be all a heading has: `## {#id}`, a heading
      // without text to Pandoc. They were its text, and escaped when written again (0136).
      const m = /(?:^|[ \t]+)(\{[^{}\n]*\})[ \t]*$/.exec(last.value);
      if (m?.[1] && (/^[ \t]/.test(m[0]) || (children.length === 1 && /^\{\s*(?:[#.][^\s}]|-\s*\}|[\w:-]+=)/.test(m[1])))) {
        // A closing sequence before the attributes (`## Title ## {#id}`) is not text, as in Pandoc.
        const value = last.value.slice(0, m.index).replace(/(^|[ \t]+)#+$/, '');
        children[children.length - 1] = withRange(last, value, start(last), start(last) + value.length);
        if (!value) children.pop();
        return { children, attrs: m[1] };
      }
    }
    return { children, attrs: '' };
  }

  /** Tight Pandoc definition list: `Term` on one line, then `:   definition` lines. */
  function definitionList(node: MdNode): PMNode | null {
    const src = slice(node);
    const lines = src.split('\n');
    if (lines.length < 2 || /^[:~]/.test(lines[0] ?? '') || !/^ {0,2}[:~][ \t]+\S/.test(lines[1] ?? '')) return null;
    const base = start(node);
    const termText = lines[0] ?? '';
    const term = parseFragment(termText, base, false, false).children?.[0];
    if (term?.type !== 'paragraph') return null;
    const items: PMNode[] = [n.dl_term!.create(null, convertInlines(term, []))];
    let offset = termText.length + 1;
    let current: { from: number; to: number } | null = null;
    const defs: { from: number; to: number }[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i] ?? '';
      const m = /^ {0,2}[:~][ \t]+/.exec(line);
      if (m) {
        current = { from: offset + m[0].length, to: offset + line.length };
        defs.push(current);
      } else if (current) {
        current.to = offset + line.length;
      }
      offset += line.length + 1;
    }
    for (const d of defs) {
      const frag = parseFragment(src.slice(d.from, d.to), base + d.from, false, false);
      const para = frag.children?.[0];
      if (frag.children?.length !== 1 || para?.type !== 'paragraph') return null;
      items.push(n.dl_def!.create(null, [n.paragraph!.create(null, convertInlines(para, []))]));
    }
    return n.definition_list!.create(null, items);
  }

  // -------------------------------------------------------------------------
  // Inline conversion

  interface Special { from: number; to: number; make: (marks: readonly Mark[]) => PMNode[]; done?: boolean }

  function convertInlines(parent: MdNode, marks: readonly Mark[]): PMNode[] {
    const specials = findSpecials(parent);
    const out: PMNode[] = [];
    walk(preprocess(parent.children ?? []), marks, specials, out);
    return out;
  }

  /** Attach `{...}` attribute text that follows an image to the image. */
  function preprocess(children: MdNode[]): MdNode[] {
    const result: MdNode[] = [];
    for (let i = 0; i < children.length; i++) {
      const c = children[i]!;
      const next = children[i + 1];
      if (c.type === 'image' && next?.type === 'text' && typeof next.value === 'string' && slice(next) === next.value) {
        const m = /^\{[^{}\n]*\}/.exec(next.value);
        if (m) {
          result.push({ ...c, attrs: m[0], position: { start: c.position!.start, end: { offset: end(c) + m[0].length } } });
          const rest = next.value.slice(m[0].length);
          if (rest) result.push(withRange(next, rest, start(next) + m[0].length, end(next)));
          i++;
          continue;
        }
      }
      result.push(c);
    }
    return result;
  }

  function walk(children: MdNode[], marks: readonly Mark[], specials: Special[], out: PMNode[]): void {
    for (const c of children) {
      const s = start(c);
      const e = end(c);
      const inside = containing(specials, s, e);
      if (inside && c.type !== 'text') {
        emitSpecial(inside, marks, out);
        continue;
      }
      if (c.type === 'text') {
        textWithSpecials(c, marks, specials, out);
        continue;
      }
      const converted = convertInline(c, marks, specials);
      out.push(...converted);
    }
  }

  function emitSpecial(sp: Special, marks: readonly Mark[], out: PMNode[]): void {
    if (sp.done) return;
    sp.done = true;
    out.push(...sp.make(marks));
  }

  /** Map each character of a text node's value to its source offset, or null. */
  const alignments = new Map<MdNode, number[] | null>();
  function alignText(node: MdNode): number[] | null {
    let map = alignments.get(node);
    if (map === undefined) alignments.set(node, (map = alignUncached(node)));
    return map;
  }

  function alignUncached(node: MdNode): number[] | null {
    const value = String(node.value ?? '');
    const e = end(node);
    const map: number[] = new Array(value.length);
    let p = start(node);
    for (let i = 0; i < value.length; i++) {
      // A backslash escape maps to the escaped character, not the backslash.
      if (source[p] === '\\' && source[p + 1] === value[i] && /[!-/:-@[-`{-~]/.test(value[i]!)) p++;
      // A character by its number (`&#50;`, as a digit after math is written: 0136) maps to the reference.
      const ref = source[p] === '&' ? /^&#(?:(\d{1,7})|[xX]([0-9A-Fa-f]{1,6}));/.exec(source.slice(p, p + 12)) : null;
      const code = ref ? (ref[1] ? Number(ref[1]) : parseInt(ref[2]!, 16)) : -1;
      if (ref && code < 0x10000 && String.fromCharCode(code) === value[i]) {
        map[i] = p;
        p += ref[0].length;
        continue;
      }
      while (p < e && source[p] !== value[i]) p++;
      if (p >= e) return null;
      map[i] = p++;
    }
    return map;
  }

  function textWithSpecials(node: MdNode, marks: readonly Mark[], specials: Special[], out: PMNode[]): void {
    const value = String(node.value ?? '');
    const map = alignText(node);
    if (!map) {
      out.push(...text(value, marks));
      return;
    }
    const escaped = (i: number) => source[(map[i] ?? 0) - 1] === '\\';
    const s = start(node);
    const e = end(node);
    // The first value index at or after a source offset (the map only grows).
    const indexOf = (pos: number) => {
      let lo = 0;
      let hi = map.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (map[mid]! < pos) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    let v = 0;
    for (let h = firstEndingAfter(specials, s); h < specials.length && specials[h]!.from < e; h++) {
      const sp = specials[h]!;
      const v1 = indexOf(sp.from);
      if (v1 > v) out.push(...patterns(value.slice(v, v1), v, escaped, marks));
      emitSpecial(sp, marks, out);
      v = Math.max(v, indexOf(sp.to));
    }
    if (v < value.length) out.push(...patterns(value.slice(v), v, escaped, marks));
  }

  /** Bare citations, superscript and subscript inside plain text. */
  function patterns(value: string, base: number, escaped: (i: number) => boolean, marks: readonly Mark[]): PMNode[] {
    const out: PMNode[] = [];
    // The last: `\ `, Pandoc's space that does not break, kept as written (0136: as text, its backslash was escaped).
    // Superscript and subscript hold no space but one escaped (`H~a\ b~`, as Pandoc has it and as one with a space is written: 0136).
    // Strikeout micromark does not take, beside punctuation (`x~~(a)~~b`), as Pandoc does: its `~~` were read as a
    // subscript's `~` and text (0136).
    const re = new RegExp(String.raw`(?<![\p{L}\p{N}_@])(-?@${CITATION_KEY})|\^((?:\\ |[^\s^])+?)\^|~((?:\\ |[^\s~])+?)~|(\\[A-Za-z]+(?:\{[^{}\n]*\}|\[[^\]\n]*\])*|\\ )|(?<!~)~~(?![\s~])([^~]+?)~~(?!~)`, 'gu');
    let last = 0;
    for (let m = re.exec(value); m; m = re.exec(value)) {
      if (m[5] !== undefined) {
        const end = m.index + m[0].length;
        if ([m.index, m.index + 1, end - 2, end - 1].some((i) => escaped(base + i))) {
          re.lastIndex = m.index + 1;
          continue;
        }
        if (m.index > last) out.push(...text(value.slice(last, m.index), marks));
        out.push(...patterns(m[5], base + m.index + 2, escaped, schema.marks.strike!.create().addToSet(marks)));
        last = end;
        continue;
      }
      const at = m.index + (m[1]?.startsWith('-') ? 1 : 0);
      // A TeX command's backslash must itself be literal source, not an escape.
      if (m[4] && escaped(base + m.index)) continue;
      const closeAt = m.index + m[0].length - 1;
      // A mark's closing sign must not be escaped; a command has none (its last letter follows its backslash
      // where it has one letter, `\S`, which was so taken for escaped and written `\\S`: 0136).
      if (escaped(base + at) || (!m[1] && !m[4] && escaped(base + closeAt))) continue;
      // The backslash of a space within one is a backslash as written, not one escaped itself.
      const script = m[2] ?? m[3];
      if (script && [...script.matchAll(/\\ /g)].some((x) => escaped(base + m.index + 1 + x.index))) continue;
      if (m.index > last) out.push(...text(value.slice(last, m.index), marks));
      if (m[4]) out.push(rawInline(m[4], marks));
      else if (m[1]) out.push(n.citation!.create({ text: m[1] }, null, marks));
      else if (script) {
        const scripted = (m[2] ? schema.marks.superscript! : schema.marks.subscript!).create().addToSet(marks);
        for (const part of script.split(/(\\ )/)) out.push(...(part === '\\ ' ? [rawInline(part, scripted)] : text(part, scripted)));
      }
      last = m.index + m[0].length;
    }
    if (last < value.length) out.push(...text(value.slice(last), marks));
    return out;
  }

  function convertInline(node: MdNode, marks: readonly Mark[], specials: Special[]): PMNode[] {
    for (const h of hooks) {
      const r = h.inline?.(node, ctx, marks);
      if (r) return r;
    }
    const m = schema.marks;
    const sub = (mark: Mark) => {
      const out: PMNode[] = [];
      walk(node.children ?? [], mark.addToSet(marks), specials, out);
      return out;
    };
    switch (node.type) {
      case 'emphasis': return sub(m.em!.create());
      case 'strong': return sub(m.strong!.create());
      case 'delete': return sub(m.strike!.create());
      case 'link': {
        const src = slice(node);
        const link = m.link!.create({ href: node.url, title: node.title ?? null, auto: src.startsWith('<') });
        // A document by its id (0182), `<doc:k7f3q2>`: one piece, drawn as the document's title.
        // A document by its id, its words its address (0182): `[doc:k7f3q2](doc:k7f3q2)`, or `<doc:k7f3q2>` as written
        // before; one piece, drawn as the document's title, written back as it was.
        const url = String(node.url);
        const named = n.doc_link && url.startsWith(DOC_SCHEME) ? documentLinkOf(url) : null;
        const to = named ? { id: named.id, anchor: named.anchor ?? '' } : null;
        if (to && src === `<${url}>`) return [n.doc_link!.create({ ...to, form: 'auto' }, null, marks)];
        if (to && src === `[${url}](${url})`) return [n.doc_link!.create({ ...to, form: 'link' }, null, marks)];
        // An autolink's text is its address as written: nothing in it is a subscript, a citation or a command (0136).
        if (link.attrs.auto) return text((node.children ?? []).map((c) => String(c.value ?? '')).join(''), link.addToSet(marks));
        return sub(link);
      }
      case 'inlineCode':
        return text(String(node.value ?? ''), m.code!.create().addToSet(marks));
      case 'inlineMath': {
        const src = slice(node);
        const display = src.startsWith('$$');
        const d = display ? 2 : 1;
        const after = source[end(node)] ?? '';
        // Pandoc's rules for `$…$` (no space inside its ends, no digit after): `$$ x $$` is math as it stands (0136).
        const valid = src.length > 2 * d && (display || (!/\s/.test(src[d] ?? '') && !/\s/.test(src[src.length - d - 1] ?? '') && !/\d/.test(after)));
        if (!valid) return text(src, marks);
        return [n.math_inline!.create({ tex: String(node.value ?? ''), display }, null, marks)];
      }
      case 'break':
        return [n.hard_break!.create(null, null, marks)];
      case 'image': {
        // Its description as written, between `![` and `](`: a figure's caption, whose citations, math and emphasis
        // the text alone (mdast's `alt`) does not hold, and which was written back without them (0136).
        const src = slice(node);
        const close = src.startsWith('![') ? matchBracket(src, 1) : -1;
        const written = close > 0 && src[close + 1] === '(' ? clean(src.slice(2, close)) : '';
        const alt = String(node.alt ?? '');
        return [n.image!.create({ src: node.url, alt, title: node.title ?? null, attrs: node.attrs ?? '', altSource: written === alt ? '' : written }, null, marks)];
      }
      case 'footnoteReference':
        return [n.footnote_ref!.create({ label: String(node.label ?? node.identifier ?? '') }, null, marks)];
      default:
        // html, linkReference, imageReference and unknown: tier 3.
        return [rawInline(slice(node), marks)];
    }
  }

  /**
   * A span's inside that holds formatting (`[**a** b]{.red}`, 0439), read as one paragraph's text, so the span is a mark
   * over its emphasis, code and citations; null where it is not one line of text alone (a list's or a heading's start, a
   * line break, spaces at its ends) or holds a span itself (one span mark holds all of a stretch's classes): raw source.
   */
  function richSpan(inner: string, at: number): MdNode | null {
    if (!inner || inner !== inner.trim() || inner.includes('\n') || /\]\{/.test(inner)) return null;
    const frag = parseFragment(inner, at, false, false);
    const para = frag.children?.[0];
    if (frag.children?.length !== 1 || para?.type !== 'paragraph' || end(para) - start(para) !== inner.length) return null;
    return para;
  }

  /** Constructs remark cannot see: inline notes, bracketed citations and spans. */
  function findSpecials(parent: MdNode): Special[] {
    const from = start(parent);
    const src = slice(parent);
    const found: Special[] = [];
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch !== '[' || src[i - 1] === '\\') continue;
      const close = matchBracket(src, i);
      if (close < 0) continue;
      const abs = from + i;
      const inner = src.slice(i + 1, close);
      const isNote = src[i - 1] === '^' && src[i - 2] !== '\\';
      const isImage = src[i - 1] === '!' && src[i - 2] !== '\\';
      const after = src[close + 1] ?? '';
      let sp: Special | null = null;
      if (isNote) {
        const s = clean(inner);
        sp = { from: abs - 1, to: from + close + 1, make: (marks) => [n.inline_note!.create({ text: s }, null, marks)] };
      } else if (after === '{' && !isImage) {
        const attrEnd = src.indexOf('}', close + 1);
        if (attrEnd > 0 && !src.slice(close + 1, attrEnd).includes('\n')) {
          const attrs = src.slice(close + 1, attrEnd + 1);
          const s = clean(src.slice(i, attrEnd + 1));
          const plain = /^[^\\`*_[\]<>$^~@&\n]*$/.test(inner);
          const rich = plain ? null : richSpan(inner, abs + 1);
          sp = {
            from: abs, to: from + attrEnd + 1,
            make: (marks) => {
              const span = schema.marks.span!.create({ attrs });
              if (plain && inner) return text(inner, span.addToSet(marks));
              return rich ? convertInlines(rich, span.addToSet(marks)) : [rawInline(s, marks)];
            },
          };
        }
      } else if (!isImage && after !== '(' && after !== '[' && CITES.test(inner)) {
        const s = clean(src.slice(i, close + 1));
        sp = { from: abs, to: from + close + 1, make: (marks) => [n.citation!.create({ text: s }, null, marks)] };
      } else if (!isImage && after !== '(' && after !== '[' && !inner.includes('\n') && IN_TEXT_BEFORE.test(src.slice(Math.max(0, i - 200), i))) {
        // `@key [p. 3]`: one in-text citation with its locator, from the @.
        const at = src.lastIndexOf('@', i);
        const s = src.slice(at, close + 1);
        sp = { from: from + at, to: from + close + 1, make: (marks) => [n.citation!.create({ text: s }, null, marks)] };
      } else {
        // Brackets remark left as text: implicit header references, unresolved
        // reference links, "[sic]". Kept verbatim so Pandoc reads them unchanged.
        let to = close + 1;
        if (after === '[') {
          const c2 = matchBracket(src, close + 1);
          if (c2 > 0) to = c2 + 1;
        } else if (after === '(') {
          const c2 = matchParen(src, close + 1);
          if (c2 > 0) to = c2 + 1;
        }
        const f = isImage ? i - 1 : i;
        const s = clean(src.slice(f, to));
        sp = { from: from + f, to: from + to, make: (marks) => [rawInline(s, marks)] };
      }
      if (!sp) continue;
      const cand = sp;
      // Another construct that only partly overlaps it, or encloses it and is
      // not emphasis, wins; text nodes that overlap must be alignable with the source.
      const ok = everyOverlapping(parent, cand.from, cand.to, (b) => {
        if (b.type === 'text') return alignText(b) !== null;
        const bs = start(b);
        const be = end(b);
        const contained = bs >= cand.from && be <= cand.to;
        const encloses = bs <= cand.from && be >= cand.to;
        // A link's text may hold one too (`[[a]{.x}](u)`, whose span was written back as escaped brackets: 0136);
        // not the link's own brackets, which start where it does.
        return encloses ? b.type === 'emphasis' || b.type === 'strong' || b.type === 'delete' || (b.type === 'link' && bs < cand.from) : contained;
      });
      if (!ok) continue;
      found.push(cand);
      i = cand.to - from - 1;
    }
    return found;
  }

  /**
   * Whether `test` holds for every descendant of `node` whose source overlaps
   * [from, to). Children lie in order and apart, inside their parent, so each
   * level is searched by halves and only overlapping nodes are descended into.
   */
  function everyOverlapping(node: MdNode, from: number, to: number, test: (n: MdNode) => boolean): boolean {
    const kids = node.children ?? [];
    let lo = 0;
    let hi = kids.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (end(kids[mid]!) <= from) lo = mid + 1;
      else hi = mid;
    }
    for (let k = lo; k < kids.length && start(kids[k]!) < to; k++) {
      if (!test(kids[k]!) || !everyOverlapping(kids[k]!, from, to, test)) return false;
    }
    return true;
  }

  /** Source text with container prefixes (`> `, list indentation) removed after line breaks. */
  function clean(s: string): string {
    return s.replace(/\n[ \t>]*/g, '\n');
  }

  /** Parse a separate text (e.g. dedented definition content) into blocks. */
  function standalone(sub: string): PMNode[] {
    const doc = parseUnsafe(schema, hooks, sub, depth + 1).doc;
    const out: PMNode[] = [];
    doc.forEach((c) => out.push(c));
    return out;
  }

  /** A definition list region found by the scanner; tight or loose. */
  function looseDefinitionList(regionText: string): PMNode {
    const lines = regionText.split('\n');
    const items: PMNode[] = [];
    let def: string[] | null = null;
    let loose = false;
    // Continuation lines are dedented to the column where the definition's text starts.
    let width = 4;
    const flush = () => {
      if (!def) return;
      const content = standalone(def.join('\n').replace(/\n+$/, ''));
      items.push(n.dl_def!.create({ loose }, content.length ? content : [n.paragraph!.create()]));
      def = null;
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const marker = /^ {0,2}[:~](?:[ \t]+|$)/.exec(line);
      if (marker) {
        flush();
        loose = i > 0 && lines[i - 1]!.trim() === '';
        width = Math.min(4, marker[0].replace(/\t/g, '    ').length);
        def = [line.slice(marker[0].length)];
        continue;
      }
      const isBlank = line.trim() === '';
      const prevBlank = i === 0 || lines[i - 1]!.trim() === '';
      const startsTerm = !isBlank && prevBlank && !/^( {4}|\t)/.test(line);
      if (startsTerm) {
        flush();
        const termDoc = standalone(line)[0];
        items.push(n.dl_term!.create(null, termDoc && termDoc.type === n.paragraph ? termDoc.content : null));
        continue;
      }
      if (def) (def as string[]).push(line.startsWith('\t') ? line.slice(1) : line.replace(new RegExp(`^ {0,${width}}`), ''));
    }
    flush();
    return n.definition_list!.create(null, items);
  }

  // -------------------------------------------------------------------------
  // Top level: regions, blocks and their source ranges.

  const items: { node: PMNode; start: number }[] = [];
  // A byte order mark (files saved on Windows) is no part of the first line (0136): micromark passes over it and counts
  // from after it, so every place it named in the source was one short. Read from after it; the first block keeps it.
  const bom = source.startsWith('\uFEFF') ? 1 : 0;

  function topLevel(from: number, to: number, out: { node: PMNode; start: number }[], allowFrontMatter: boolean): void {
    for (const region of scanRegions(source, from, to)) {
      if (region.kind === 'md') {
        const root = parseFragment(source.slice(region.from, region.to), region.from, allowFrontMatter && region.from === bom);
        const kids = root.children ?? [];
        const CAPTION = /^(Table)?:[ \t]+\S/;
        for (let k = 0; k < kids.length; k++) {
          const c = kids[k]!;
          const next = kids[k + 1];
          const prev = kids[k - 1];
          // Pandoc table captions: a `Table: ...` or `: ...` paragraph next to a table (a pipe table, or a grid table the editor holds).
          if (c.type === 'table' || (c.type === 'paragraph' && GRID_START.test(slice(c)))) {
            const node = safeBlock(c);
            if (node && node.type === n.table && next?.type === 'paragraph' && CAPTION.test(slice(next))) {
              out.push({ node: n.table!.create({ ...node.attrs, caption: slice(next).trim() }, node.content), start: start(c) });
              k++;
              continue;
            }
          }
          // A raw grid or simple table keeps its caption with it, verbatim.
          if (c.type === 'paragraph' && next?.type === 'paragraph' && CAPTION.test(slice(next)) && TABLE_LIKE.test(slice(c))) {
            const span: MdNode = { type: 'html', position: { start: c.position!.start, end: next.position!.end } };
            out.push({ node: raw(span), start: start(c) });
            k++;
            continue;
          }
          const tableAfter = next?.type === 'table' || (next?.type === 'paragraph' && GRID_START.test(slice(next)));
          const tableBefore = prev?.type === 'table' || (prev?.type === 'paragraph' && GRID_START.test(slice(prev)));
          if (c.type === 'paragraph' && tableAfter && !tableBefore && CAPTION.test(slice(c))) {
            const node = safeBlock(next!);
            if (node && node.type === n.table) {
              out.push({ node: n.table!.create({ ...node.attrs, caption: slice(c).trim(), captionBefore: true }, node.content), start: start(c) });
              k++;
              continue;
            }
          }
          const node = safeBlock(c);
          if (node) out.push({ node, start: start(c) });
        }
      } else if (region.kind === 'raw' || depth >= NESTING_MOST) {
        out.push({ node: n.raw_block!.create(null, text(source.slice(region.from, region.to))), start: region.from });
      } else if (region.kind === 'dl') {
        out.push({ node: looseDefinitionList(source.slice(region.from, region.to)), start: region.from });
      } else {
        const inner: { node: PMNode; start: number }[] = [];
        depth++;
        try {
          topLevel(region.innerFrom!, region.innerTo!, inner, false);
        } finally {
          depth--;
        }
        const content = inner.length ? inner.map((x) => x.node) : [n.paragraph!.create()];
        const attrs = (region.open?.[2] ?? '').trim();
        out.push({ node: n.fenced_div!.create({ attrs, fence: region.open?.[1]?.length ?? 3 }, content), start: region.from });
      }
    }
  }

  // A header closed with `...`, as YAML ends a document and as the title, the header's fields and the count of
  // words already take it (0136): micromark's header ends only with `---`, so this one was a rule and a
  // paragraph, or ran on to the next rule in the document. Cut off here, where it is the first to close.
  const dotted = /^---[ \t]*\n(?:([\s\S]*?)\n)?(---|\.\.\.)[ \t]*(?=\n|$)/.exec(source.slice(bom));
  if (dotted?.[2] === '...') {
    items.push({ node: n.front_matter!.create({ close: '...' }, text(dotted[1] ?? '')), start: bom });
    topLevel(bom + dotted[0].length, source.length, items, false);
  } else topLevel(bom, source.length, items, true);
  const firstBlock = n.paragraph!.create();
  if (!items.length) items.push({ node: firstBlock, start: 0 });

  // Starts must not go backwards, even if the parser reports overlapping nodes.
  for (let i = 1; i < items.length; i++) items[i]!.start = Math.max(items[i]!.start, items[i - 1]!.start);
  // Contiguous partition of the text: each block runs to the next block's start.
  const blocks = items.map((item, i) => ({
    from: i === 0 ? 0 : item.start,
    to: i + 1 < items.length ? items[i + 1]!.start : source.length,
  }));
  const doc = schema.topNodeType.create(null, items.map((x) => x.node));
  return { text: source, doc, blocks };
}

/** The index of the first special that ends after `pos`; specials lie in order and apart. */
function firstEndingAfter(specials: readonly { to: number }[], pos: number): number {
  let lo = 0;
  let hi = specials.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (specials[mid]!.to <= pos) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The first special that contains [from, to), if any. */
function containing<S extends { from: number; to: number }>(specials: readonly S[], from: number, to: number): S | undefined {
  const sp = specials[firstEndingAfter(specials, to - 1)];
  return sp && from >= sp.from && to <= sp.to ? sp : undefined;
}

/**
 * Whether a line of a pipe table has a bar inside code or math. To Pandoc it is part of the code;
 * by GFM's rule, which micromark follows, it ends the cell: the row was read with a column too
 * many, and written so once the table was edited (0136). A bar escaped (`\|`) is no such bar.
 */
function barWithinSpan(src: string): boolean {
  const bar = /(?:^|[^\\])(?:\\\\)*\|/;
  for (const line of src.split('\n')) {
    if (!/[`$]/.test(line)) continue;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '\\') i++;
      else if (ch === '`') {
        let run = 1;
        while (line[i + run] === '`') run++;
        const close = line.indexOf('`'.repeat(run), i + run);
        if (close < 0) i += run - 1;
        else if (bar.test(line.slice(i + run, close))) return true;
        else i = close + run - 1;
      } else if (ch === '$') {
        // Math as Pandoc finds it: no space inside its ends, no digit after.
        const m = /^\$(?!\s)((?:[^$\\]|\\.)+?)(?<!\s)\$(?!\d)/.exec(line.slice(i));
        if (m && bar.test(m[1]!)) return true;
        if (m) i += m[0].length - 1;
      }
    }
  }
  return false;
}

function withRange(node: MdNode, value: string, from: number, to: number): MdNode {
  return { ...node, value, position: { start: { offset: from }, end: { offset: to } } };
}

function matchParen(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') { depth--; if (depth === 0) return i; }
    else if (ch === '\n' && src[i + 1] === '\n') return -1;
  }
  return -1;
}

function matchBracket(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '`') {
      // Skip code spans.
      let run = 1;
      while (src[i + run] === '`') run++;
      const close = src.indexOf('`'.repeat(run), i + run);
      if (close < 0) return -1;
      i = close + run - 1;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return i;
    } else if (ch === '\n' && src[i + 1] === '\n') return -1;
  }
  return -1;
}
