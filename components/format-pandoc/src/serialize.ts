import type { Mark, Node as PMNode } from 'prosemirror-model';
import { matches, type ParsedDocument } from '@kuraa-writer/format-kit';
import { writeGrid } from './grid.js';
import { includeIn } from './includes.js';
import { escapeListMarker, orderedMarker } from './listMarkers.js';

/** In a table, or not: a pipe table's cell is one line (`true`); a grid table's may have several. */
type InTable = boolean | 'grid';

/**
 * How many blocks may be within each other in a document read from a file (quotes, lists, divs,
 * notes, definitions); the parser keeps what is deeper as it is written (0136). More than people nest.
 */
export const NESTING_MOST = 100;

export interface SerializeContext {
  /** Canonical markdown for a block, without a trailing newline. */
  block(node: PMNode): string;
  /** Canonical markdown for a list of blocks, separated by blank lines. */
  blocks(nodes: PMNode[]): string;
  inlines(node: PMNode, opts?: { table?: boolean }): string;
}

export interface SerializeHooks {
  block?(node: PMNode, ctx: SerializeContext): string | undefined;
  /** Inline code with its mark, e.g. R Markdown's `r expr`. */
  code?(text: string, mark: Mark): string | undefined;
}

export function createSerializer(hooks: SerializeHooks[] = []) {
  const ctx: SerializeContext = {
    block: (node) => blockToMd(node),
    blocks: (nodes) => nodes.map((b) => blockToMd(b)).filter((t, i, all) => t !== '' || all.length === 1).join('\n\n'),
    inlines: (node, opts) => inlinesToMd(node, opts?.table ?? false),
  };

  // How many blocks the one being written is within.
  let depth = 0;

  /**
   * A block as markdown. One deeper than any read from a file (which has at most NESTING_MOST within each other, and
   * a list's items) is written as its text, a blank line between its blocks (0136): two thousand blocks each in the
   * last, as another device may send them, could not be written at all (the stack ran out), nor so the document saved.
   */
  function blockToMd(node: PMNode): string {
    if (depth > 2 * NESTING_MOST) return node.textBetween(0, node.content.size, '\n\n');
    depth++;
    try {
      return written(node);
    } finally {
      depth--;
    }
  }

  function written(node: PMNode): string {
    for (const h of hooks) {
      const r = h.block?.(node, ctx);
      if (r !== undefined) return r;
    }
    const a = node.attrs;
    switch (node.type.name) {
      case 'paragraph': {
        // A document included (1157), as it is: a backslash in it, and Quarto would not know it. Not where its name has what would be read as markup.
        const include = includeIn(node);
        if (include && !/[\\`*[\]$^~&@|]|(?:^|\W)_.*_(?:\W|$)/.test(include.file)) return node.textContent;
        // Spaces before its first word have no markdown form: four of them, or a tab, made it a block of code (0136).
        return escapeLineStarts(inlinesToMd(node, false).replace(/^[ \t]+/, ''));
      }
      case 'heading': {
        // Headings are one line: hard breaks become spaces.
        const content = inlinesToMd(node, false, true)
          .replace(/\n/g, ' ')
          .replace(/#(\s*)$/, '\\#$1')
          .replace(/\{([^{}]*\}\s*)$/, '\\{$1');
        return ['#'.repeat(a.level as number), content.trim(), String(a.attrs ?? '')].filter((part) => part !== '').join(' ');
      }
      case 'horizontal_rule':
        return '* * *';
      case 'blockquote':
        return prefixLines(ctx.blocks(children(node)), '> ', '> ', '>');
      case 'code_block': {
        const fence = fenceFor(node.textContent, String(a.fence || '```'));
        // A fence of backticks names no language with a backtick in it (0136): the line was no fence then, and the code a paragraph.
        const info = String(a.info ?? '').replace(fence[0] === '`' ? /[`\n]/g : /\n/g, '');
        return `${fence}${info}\n${withNewline(node.textContent)}${fence}`;
      }
      case 'front_matter':
        return `---\n${withNewline(node.textContent)}${a.close === '...' ? '...' : '---'}`;
      case 'raw_block':
        return node.textContent;
      case 'math_display':
        return `$$\n${withNewline(node.textContent)}$$${a.attrs ? ` ${String(a.attrs)}` : ''}`;
      case 'bullet_list':
      case 'ordered_list':
        return list(node);
      case 'footnote_def': {
        const body = ctx.blocks(children(node));
        return prefixLines(body, `[^${a.label}]: `, '    ', '');
      }
      case 'fenced_div': {
        const fence = ':'.repeat(Math.max(3, Number(a.fence) || 3));
        const attrs = String(a.attrs || '{}');
        return `${fence} ${attrs}\n${ctx.blocks(children(node))}\n${fence}`;
      }
      case 'definition_list': {
        const parts: string[] = [];
        let current = '';
        node.forEach((child) => {
          if (child.type.name === 'dl_term') {
            if (current) parts.push(current);
            // A term is one line: a line break in it is a space (as in a heading; `\` and a space is a space that does not break).
            current = escapeLineStarts(inlinesToMd(child, false, true).replace(/\n/g, ' ').replace(/^[ \t]+/, ''));
          } else {
            current += (child.attrs.loose ? '\n\n' : '\n') + prefixLines(ctx.blocks(children(child)), ':   ', '    ', '');
          }
        });
        if (current) parts.push(current);
        return parts.join('\n\n');
      }
      case 'table':
        return table(node);
      default:
        // An unknown block from an extension that supplied no serializer.
        return node.textContent;
    }
  }

  function list(node: PMNode): string {
    const ordered = node.type.name === 'ordered_list';
    const tight = Boolean(node.attrs.tight);
    const items: string[] = [];
    let n = Number(node.attrs.order ?? 1);
    node.forEach((item) => {
      const marker = ordered ? orderedMarker(String(node.attrs.style ?? 'decimal'), String(node.attrs.delim || '.'), n++) : `${node.attrs.bullet || '-'} `;
      const task = item.attrs.checked === null ? '' : item.attrs.checked ? '[x] ' : '[ ] ';
      // Empty paragraphs have no markdown form; a blank first line would end the item.
      let kids = children(item);
      const nonEmpty = kids.filter((b) => !(b.type.name === 'paragraph' && b.childCount === 0));
      if (nonEmpty.length) kids = nonEmpty;
      const body = kids
        .map((b, i) => (i === 0 ? '' : tight && followsClosely(kids[i - 1]!, b) ? '\n' : '\n\n') + blockToMd(b))
        .join('');
      items.push(prefixLines(task + body, marker, ' '.repeat(marker.length), ''));
    });
    return items.join(tight ? '\n' : '\n\n');
  }

  /**
   * A table: a grid table where a cell has lines (a line break, or text over
   * several lines) or it was read from one (its columns' widths kept: 0102);
   * else a pipe table, each cell a line.
   */
  function table(node: PMNode): string {
    const widths = String(node.attrs.widths ?? '').split(' ').filter(Boolean).map(Number);
    let lines = false;
    node.descendants((d) => {
      if (d.type.name === 'hard_break' || (d.isText && d.text!.includes('\n'))) lines = true;
      return !lines;
    });
    const grid = lines || widths.length > 0 ? gridTable(node, widths) : null;
    const caption = String(node.attrs.caption ?? '').replace(/\n+/g, ' ');
    if (grid) return !caption ? grid : node.attrs.captionBefore ? `${caption}\n\n${grid}` : `${grid}\n\n${caption}`;
    const rows: string[][] = [];
    node.forEach((row) => {
      const cells: string[] = [];
      row.forEach((cell) => cells.push(escapeBars(inlinesToMd(cell, true).replace(/\n/g, ' ').trim())));
      rows.push(cells);
    });
    const cols = Math.max(...rows.map((r) => r.length), 1);
    const align = String(node.attrs.align ?? '');
    const sep = Array.from({ length: cols }, (_, i) => {
      const c = align[i];
      return c === 'l' ? ':---' : c === 'c' ? ':---:' : c === 'r' ? '---:' : '---';
    });
    const line = (cells: string[]) => `| ${Array.from({ length: cols }, (_, i) => cells[i] ?? '').join(' | ')} |`;
    const [head = [], ...body] = rows;
    const pipe = [line(head), `|${sep.join('|')}|`, ...body.map(line)].join('\n');
    if (!caption) return pipe;
    return node.attrs.captionBefore ? `${caption}\n\n${pipe}` : `${pipe}\n\n${caption}`;
  }

  /** A grid table: each cell its lines, a line break ending a line with `\`; the widths it was read with, where its columns are as many. */
  function gridTable(node: PMNode, widths: number[]): string {
    const rows: string[][] = [];
    node.forEach((row) => {
      const cells: string[] = [];
      row.forEach((cell) => {
        // A break at the end has no markdown form (a backslash there is a backslash); nor has an empty line, in one paragraph.
        const md = inlinesToMd(cell, 'grid').replace(/(?:\\\n\s*)+$/, '');
        cells.push(escapeLineStarts(md.split('\n').map((l) => l.trim()).filter((l) => l !== '').join('\n')));
      });
      rows.push(cells);
    });
    const cols = Math.max(...rows.map((r) => r.length), 1);
    return writeGrid(rows, String(node.attrs.align ?? ''), widths.length === cols ? widths : []);
  }

  // -------------------------------------------------------------------------
  // Inline content

  function inlinesToMd(parent: PMNode, inTable: InTable, oneLine = false): string {
    // Pieces of the output, joined at the end: only the tail is ever looked at
    // again, so a long paragraph is not rescanned at every closing mark.
    const out: string[] = [];
    let active: Mark[] = [];
    const nodes: PMNode[] = [];
    parent.forEach((c) => nodes.push(c));
    // A line break at the end has no markdown form (0136): a backslash there is read as a backslash (by Pandoc, as a
    // break the next paragraph does not have). Nor has the space before it.
    for (let last = nodes[nodes.length - 1]; last; last = nodes[nodes.length - 1]) {
      if (last.type.name === 'hard_break') nodes.pop();
      else if (last.isText && !last.marks.some((m) => m.type.spec.code) && /[ \t\n]$/.test(last.text!) && nodes.length < parent.childCount) {
        const kept = last.text!.replace(/[ \t\n]+$/, '');
        if (kept) nodes[nodes.length - 1] = last.type.schema.text(kept, last.marks);
        else nodes.pop();
      } else break;
    }

    const closeTo = (keep: number) => {
      if (active.length > keep) {
        // Whitespace never sits just inside a closing delimiter.
        let trailing = '';
        while (out.length) {
          const last = out[out.length - 1]!;
          let k = last.length;
          while (k > 0 && (last[k - 1] === ' ' || last[k - 1] === '\t')) k--;
          trailing = last.slice(k) + trailing;
          if (k > 0) {
            out[out.length - 1] = last.slice(0, k);
            break;
          }
          out.pop();
        }
        for (let i = active.length - 1; i >= keep; i--) out.push(markClose(active[i]!, isAuto(active[i]!)));
        out.push(trailing);
      }
      active = active.slice(0, keep);
    };

    // An autolink is written as <href> only while its text still equals the href.
    const autoOk: Mark[] = [];
    nodes.forEach((node, idx) => {
      for (const m of node.marks) {
        if (m.type.name !== 'link' || !m.attrs.auto || (idx > 0 && m.isInSet(nodes[idx - 1]!.marks))) continue;
        let t = '';
        for (let k = idx; k < nodes.length && m.isInSet(nodes[k]!.marks); k++) t += nodes[k]!.isText && nodes[k]!.marks.length === 1 ? nodes[k]!.text : '\u0000';
        const href = String(m.attrs.href);
        // And only while it is one: an address with a scheme, or one of mail, with no space or angle bracket in it
        // (nor, in a table, a bar, which is not escaped in it: 0136).
        if (inTable && t.includes('|')) continue;
        if ((t === href && AUTOLINK.test(t)) || (`mailto:${t}` === href && MAIL.test(t))) autoOk.push(m);
      }
    });
    const isAuto = (m: Mark) => autoOk.some((a) => a.eq(m));

    // Superscript or subscript, which hold no space but one escaped.
    const scriptOf = (node: PMNode | undefined) => node?.marks.find((m) => m.type.name === 'superscript' || m.type.name === 'subscript');

    /** How many nodes from `idx` on have a mark, one after another. */
    const runOf = (idx: number, mark: Mark) => {
      let n = 0;
      while (idx + n < nodes.length && mark.isInSet(nodes[idx + n]!.marks)) n++;
      return n;
    };

    for (const [idx, node] of nodes.entries()) {
      const code = node.marks.find((m) => m.type.spec.code);
      const own = node.marks.filter((m) => !m.type.spec.code);
      // Marks still open that go on stay open, outermost as they were; those opened here are nested by how far they
      // run, the longest outermost, so that bold across a span or a link is not closed and opened again around it
      // (`**a **[**b**]{.x}** c**`, no longer bold to Pandoc: 0439). Of two that run as far, the schema's order.
      let keep = 0;
      while (keep < active.length && own.some((m) => m.eq(active[keep]!))) keep++;
      const kept = active.slice(0, keep);
      const marks = [...kept, ...own.filter((m) => !kept.some((k) => k.eq(m))).sort((a, b) => runOf(idx, b) - runOf(idx, a))];
      closeTo(keep);
      // An autolink's address is written as it is (0136): within `<…>` nothing is escaped, and a backslash is
      // part of the address (`<http://e.org/a*(b)*c>` was written with its asterisks escaped, another address).
      const verbatim = node.isText && !code && marks.length === 1 && isAuto(marks[0]!);
      let content = oneLine && node.type.name === 'hard_break' ? ' ' : verbatim ? node.text! : inlineContent(node, code, inTable);
      // A digit straight after `$…$` makes it no math to Pandoc (`$x$2` is text), and so here: one pasted or put
      // there is written as a character reference, `$x$&#50;`, which both read as the math and the digit (0136).
      const before = nodes[idx - 1];
      if (before?.type.name === 'math_inline' && !before.attrs.display && node.isText && !code && before.marks.length === node.marks.length && before.marks.every((m, i) => m.eq(node.marks[i]!)) && /^\d/.test(content)) {
        content = `&#${content.charCodeAt(0)};${content.slice(1)}`;
      }
      const script = scriptOf(node);
      if (script && node.isText && !code) {
        // A space within one is written escaped (0136): `~a b~` is no subscript, to Pandoc or here. Those at its
        // ends are put outside it, as with any mark.
        const first = !scriptOf(nodes[idx - 1])?.eq(script);
        const last = !scriptOf(nodes[idx + 1])?.eq(script);
        content = content.replace(/[ \t\n]+/g, (space, at: number) => ((first && at === 0) || (last && at + space.length === content.length) ? space : '\\ '));
      }
      if (marks.length > keep) {
        const leading = /^[ \t]+/.exec(content)?.[0] ?? '';
        out.push(leading);
        content = content.slice(leading.length);
        for (let i = keep; i < marks.length; i++) out.push(markOpen(marks[i]!, isAuto(marks[i]!)));
        active = [...marks];
      }
      out.push(content);
    }
    closeTo(0);
    return out.join('');
  }

  function inlineContent(node: PMNode, code: Mark | undefined, inTable: InTable): string {
    const a = node.attrs;
    switch (node.type.name) {
      case 'text': {
        const t = node.text ?? '';
        if (code) {
          for (const h of hooks) {
            const r = h.code?.(t, code);
            if (r !== undefined) return r;
          }
          return codeSpan(t);
        }
        return escapeText(t, inTable);
      }
      case 'hard_break':
        return '\\\n';
      case 'image': {
        const title = a.title ? ` "${String(a.title).replace(/"/g, '\\"')}"` : '';
        // Its description as the file had it, where it was more than text (0136); in a pipe table, on the cell's line.
        const written = String(a.altSource ?? '');
        const alt = !written ? escapeText(String(a.alt), inTable) : inTable === true ? written.replace(/\n/g, ' ') : written;
        return `![${alt}](${destination(String(a.src))}${title})${a.attrs ?? ''}`;
      }
      case 'raw_inline':
      case 'citation':
        return String(a.text);
      case 'math_inline': {
        // In a pipe table a bar is `\vert{}`, the same sign: `\|`, as a bar is escaped there, is another in TeX (0136).
        const tex = inTable === true ? String(a.tex).replace(/\\[\s\S]|\|/g, (x) => (x === '|' ? '\\vert{}' : x)) : String(a.tex);
        return a.display ? `$$${tex}$$` : `$${tex}$`;
      }
      case 'doc_link': {
        const href = `doc:${a.id}${a.anchor ? `#${a.anchor}` : ''}`;
        return a.form === 'auto' ? `<${href}>` : `[${href}](${href})`;
      }
      case 'footnote_ref':
        return `[^${a.label}]`;
      case 'inline_note':
        return `^[${a.text}]`;
      default:
        return node.textContent;
    }
  }

  return function serialize(doc: PMNode, previous?: ParsedDocument): string {
    const nodes = children(doc);
    if (!previous) {
      const parts = nodes.map((b) => blockToMd(b)).filter((t) => t !== '');
      return parts.length ? parts.join('\n\n') + '\n' : '';
    }
    return preserve(nodes, previous, (b) => blockToMd(b));
  };
}

// ---------------------------------------------------------------------------
// Block-level preservation

/**
 * Align the new top-level blocks with the previous ones. Blocks that are
 * structurally equal are written back from the previous source byte for byte.
 * Changed blocks are generated, and keep the trailing blank lines of the block
 * they replace.
 */
export function preserve(nodes: PMNode[], previous: ParsedDocument, generate: (node: PMNode) => string): string {
  const prev = children(previous.doc);
  // New index -> previous index, for blocks equal to a previous one (a longest common subsequence).
  const match = matches(nodes, prev, (x, y) => x.eq(y)).map((j) => (j < 0 ? undefined : j));
  // Pair unmatched blocks positionally inside gaps of equal size: replacements.
  const replaces = new Map<number, number>();
  let i = 0;
  let j = 0;
  while (i <= nodes.length) {
    let i2 = i;
    while (i2 < nodes.length && match[i2] === undefined) i2++;
    const j2 = i2 < nodes.length ? match[i2]! : prev.length;
    if (i2 - i === j2 - j) for (let k = 0; k < i2 - i; k++) replaces.set(i + k, j + k);
    i = i2 + 1;
    j = j2 + 1;
  }

  const sliceOf = (k: number) => {
    const b = previous.blocks[k];
    return b ? previous.text.slice(b.from, b.to) : '';
  };

  // What is written again ends its lines as most of the file's lines end (0136): a block edited in a file
  // from Windows was written with line feeds alone, among lines ending CR LF.
  const count = (ending: string) => previous.text.split(ending).length - 1;
  const eol = previous.text.includes('\r\n') && count('\r\n') * 2 > count('\n') ? '\r\n' : '\n';
  const ended = (text: string) => (eol === '\n' ? text : text.replace(/\n/g, eol));

  let out = '';
  let lastPrev = -2;
  const separate = () => {
    if (!out || /\n\r?\n$/.test(out.slice(-4))) return;
    out += out.endsWith('\n') ? eol : eol + eol;
  };
  nodes.forEach((node, idx) => {
    const m = match[idx];
    if (m !== undefined) {
      if (m !== lastPrev + 1) separate();
      out += sliceOf(m);
      lastPrev = m;
      return;
    }
    const body = generate(node);
    // An empty paragraph has no markdown form; writing nothing keeps output stable.
    if (body === '') return;
    const r = replaces.get(idx);
    if (r === undefined || r !== lastPrev + 1) separate();
    if (r !== undefined) {
      const old = sliceOf(r).replace(/\r\n/g, '\n');
      const isLast = r === prev.length - 1;
      const trailing = /\n\s*$/.exec(old)?.[0];
      if (isLast && !old.endsWith('\n')) {
        out += ended(body);
        lastPrev = r;
        return;
      }
      if (trailing && (isLast || (trailing.match(/\n/g)?.length ?? 0) >= 2)) {
        out += ended(body + trailing.replace(/[ \t]+(?=\n)/g, ''));
        lastPrev = r;
        return;
      }
    }
    out += ended(body + '\n');
    lastPrev = -2;
  });
  if (lastPrev !== prev.length - 1) out = out.replace(/(\r?\n)(?:\r?\n)+$/, '$1');
  // A byte order mark the file began with stays, though its first block was written again (0136).
  if (previous.text.startsWith('\uFEFF') && !out.startsWith('\uFEFF')) out = `\uFEFF${out}`;
  return out;
}

// ---------------------------------------------------------------------------
// Helpers

function children(node: PMNode): PMNode[] {
  const out: PMNode[] = [];
  node.forEach((c) => out.push(c));
  return out;
}

/**
 * Whether a block of a list item may be written on the line after the one before it, as a tight
 * list has them: a nested list (one that starts at 1, if numbered) or fenced code after a
 * paragraph. Anything else needs a blank line between (0136): written without, a paragraph or a
 * table after a nested list was the last line of that list's last item, and a table after a
 * paragraph more of the paragraph. The parser counts a list loose by the same rule.
 */
export function followsClosely(before: PMNode, block: PMNode): boolean {
  if (before.type.name !== 'paragraph') return false;
  const name = block.type.name;
  return name === 'bullet_list' || (name === 'ordered_list' && Number(block.attrs.order ?? 1) === 1) || (Boolean(block.type.spec.code) && 'fence' in block.attrs);
}

/**
 * The lines of code, math or a header, each ended. Always: what ends with a newline ends with an
 * empty line, which is a line of the block (0136: written without, blank lines at the end of code
 * went one at each time the block was written again).
 */
function withNewline(s: string): string {
  return s === '' ? s : s + '\n';
}

function fenceFor(content: string, preferred: string): string {
  const ch = preferred[0] === '~' ? '~' : '`';
  let len = Math.max(3, preferred.length);
  const re = new RegExp(`^ {0,3}(\\${ch}{3,})`, 'gm');
  for (let m = re.exec(content); m; m = re.exec(content)) len = Math.max(len, (m[1]?.length ?? 0) + 1);
  return ch.repeat(len);
}

/** Prefix the first line with `first`, later lines with `rest`, blank lines with `blank`. */
export function prefixLines(text: string, first: string, rest: string, blank: string): string {
  return text
    .split('\n')
    .map((line, i) => (i === 0 ? first + line : line === '' ? blank : rest + line))
    .join('\n');
}

function codeSpan(text: string): string {
  let longest = 0;
  for (const m of text.matchAll(/`+/g)) longest = Math.max(longest, m[0].length);
  const fence = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') || /^ .* $/.test(text) ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

/** What an autolink holds, as CommonMark and Pandoc read one: a scheme, then no space, control or angle bracket. */
const AUTOLINK = /^[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>\p{Cc}]*$/u;
const MAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;

function destination(url: string): string {
  return /[\s()<>]/.test(url) ? `<${url.replace(/>/g, '%3E')}>` : url;
}

function markOpen(mark: Mark, auto: boolean): string {
  switch (mark.type.name) {
    case 'em': return '*';
    case 'strong': return '**';
    case 'strike': return '~~';
    case 'superscript': return '^';
    case 'subscript': return '~';
    case 'link': return auto ? '<' : '[';
    case 'span': return '[';
    default: return '';
  }
}

function markClose(mark: Mark, auto: boolean): string {
  switch (mark.type.name) {
    case 'em': return '*';
    case 'strong': return '**';
    case 'strike': return '~~';
    case 'superscript': return '^';
    case 'subscript': return '~';
    case 'link': {
      if (auto) return '>';
      const title = mark.attrs.title ? ` "${String(mark.attrs.title).replace(/"/g, '\\"')}"` : '';
      return `](${destination(String(mark.attrs.href))}${title})`;
    }
    case 'span': return `]${mark.attrs.attrs}`;
    default: return '';
  }
}

/** Escape characters that would otherwise be read as markup. */
export function escapeText(text: string, inTable: InTable): string {
  let s = text
    .replace(/[\\`*[\]<$^~]/g, '\\$&')
    .replace(/(^|[^\w])_|_(?=[^\w]|$)/g, (m) => m.replace('_', '\\_'))
    // What Pandoc would read as a citation: @ after anything but a letter or digit, before a key.
    .replace(/(^|[^\p{L}\p{N}_])@(?=[\p{L}\p{N}_{])/gu, '$1\\@')
    .replace(/&(?=#?\w+;)/g, '\\&')
    // One of Quarto's shortcodes in the text (`{{< pagebreak >}}`) is one still (1157), where nothing in it is markup.
    .replace(/\{\{\\<( [^\\`*[\]<$^~_@&|\n]* >\}\})/g, '{{<$1')
    // Two trailing spaces before a newline would become a hard break.
    .replace(/ +\n/g, '\n');
  if (inTable) s = s.replace(/\|/g, '\\|');
  if (inTable === true) s = s.replace(/\n/g, ' ');
  return s;
}

/**
 * A pipe table's cell with every bar escaped (0136): text's are already, but one in code, an
 * address, a citation, a note or raw text was written as it is, and divided the row when the file
 * was next read. A bar after a backslash that escapes it is left.
 */
function escapeBars(cell: string): string {
  return cell.replace(/(\\*)\|/g, (all, slashes: string) => (slashes.length % 2 ? all : `${slashes}\\|`));
}

/** Escape what would start a different block at the beginning of a line. */
export function escapeLineStarts(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const ws = /^\s*/.exec(line)?.[0] ?? '';
      const rest = line.slice(ws.length);
      // A hash starts a heading only before a space: `#. a` is an item of a list Pandoc numbers, and was `\#. a` (0136).
      if (/^(?:>|#{1,6}(?:[ \t]|$))/.test(rest) || /^\|( |$)/.test(rest)) return `${ws}\\${rest}`;
      if (/^[-+:][ \t]/.test(rest) || /^[-+]$/.test(rest)) return `${ws}\\${rest}`;
      if (/^[=-]+[ \t]*$/.test(rest) || /^:{3,}/.test(rest)) return `${ws}\\${rest}`;
      // Dashes with spaces among them are a rule too (`--- ---`: 0136).
      if (/^(?:-[ \t]*){3,}$/.test(rest)) return `${ws}\\${rest}`;
      const num = /^(\d+)([.)])(?=[ \t]|$)/.exec(rest);
      if (num) return `${ws}${num[1]}\\${rest.slice(num[1]!.length)}`;
      // Pandoc's other markers (`a)`, `(ii)`, `#.`, `B.  `: 0522), which start a list to it as to the editor.
      const fancy = escapeListMarker(rest);
      if (fancy !== null) return `${ws}${fancy}`;
      return line;
    })
    .join('\n');
}
