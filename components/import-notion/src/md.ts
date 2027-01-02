// A page of Notion's Markdown & CSV export (0200), and a database's CSV.
//
// A page is `# Its title`, then (a database's row) its properties a line each
// (`Status: Done`), then its text, which is Markdown pandoc reads but for:
//
//   [words](Other%20page%201a2b…7f.md)     a link to a page: Kuraa's (doc:…), as the HTML export's are
//   [words](Tasks%201a2b…7f.csv)           a link to a database: its words, the database being a folder
//   ![name](Page%201a2b…7f/image.png)      an image among the document's own files (0109); a file linked, too
//   <aside>💡 Words</aside>                 a callout: a quote, beginning with its icon
//
// Nothing in fenced code, code spans or math is changed. A database's CSV says
// its rows' properties as words, not their kinds: a column's kind is guessed
// from what all its values are (guessType).
import Papa from 'papaparse';
import { day, toldOrder, type DateOrder } from './dates.js';
import { target, type Target } from './page.js';
import type { ColumnType } from './plan.js';

/** A page: its title (its first `# ` line), its properties' lines (only those of `keys` where given), and the text after them. */
export function splitPage(text: string, keys?: ReadonlySet<string> | 'any'): { title: string | null; props: [string, string][]; body: string } {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length && !lines[i]!.trim()) i++;
  const h = /^#[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(lines[i] ?? '');
  const title = h ? h[1]!.trim() : null;
  if (h) i++;
  const props: [string, string][] = [];
  if (keys) {
    let j = i;
    while (j < lines.length && !lines[j]!.trim()) j++;
    for (; j < lines.length; j++) {
      const m = /^([^:\n]{1,100}?):[ \t](.*)$/.exec(lines[j]!);
      if (!m || (keys !== 'any' && !keys.has(m[1]!.trim()))) break;
      props.push([m[1]!.trim(), m[2]!.trim()]);
    }
    if (props.length) i = j;
  }
  return { title, props, body: lines.slice(i).join('\n').replace(/^\s+|\s+$/g, '') };
}

/** What a page's links and files become, as the import has decided for every page. */
export interface MdResolver {
  /** A link's new address (a page's `doc:` one, an address elsewhere), or null: its words alone. */
  link(t: Target): string | null;
  /** A file's name among the document's files (a file of the export), or null where it is not one. */
  file(t: Target): string | null;
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
/** A Markdown link or image: its `!`, its words, its address (`<…>` or without spaces), its title. */
const LINK = /(!?)\[((?:[^[\]\n]|\[[^[\]\n]*\])*)\]\((<[^>\n]+>|[^()\s]+(?:\([^()\s]*\)[^()\s]*)*)((?:[ \t]+"[^"\n]*")?)\)/g;

/** Every address a page's text links to, in order (its subpages and databases among them). */
export function linksIn(text: string, at: string): Target[] {
  return [...text.matchAll(LINK)].map((m) => target(m[3]!.replace(/^<|>$/g, ''), at));
}

/** Notion's callouts (`<aside>` … `</aside>`) as quotes. */
function asides(text: string): string {
  return text.replace(/^<aside>[ \t]*\n?([\s\S]*?)\n?<\/aside>[ \t]*$/gm, (_, inside: string) => {
    const lines = inside.replace(/^\s+|\s+$/g, '').split('\n');
    return lines.map((l) => (l.trim() ? `> ${l}` : '>')).join('\n');
  });
}

/** A page's text made Kuraa's (see the top of this file). */
export function pageText(body: string, at: string, r: MdResolver): string {
  const prose = (s: string): string => {
    const kept: string[] = [];
    const keep = (m: string) => `\u0001${kept.push(m) - 1}\u0001`;
    let t = s.replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, keep).replace(/\$\$[\s\S]+?\$\$|\$(?=\S)[^$\n]*?\S\$(?!\d)/g, keep);
    t = asides(t);
    t = t.replace(LINK, (m, bang: string, words: string, to: string, title: string) => {
      const t0 = target(to.replace(/^<|>$/g, ''), at);
      const file = r.file(t0);
      if (file) return keep(`${bang}[${words}](${file}${title})`);
      // An image of the export not sent: its words, if it has any.
      if (bang) return 'url' in t0 ? m : words;
      const now = r.link(t0);
      return now ? keep(`[${words}](${now}${title})`) : words;
    });
    for (let n = 0; n < 3 && t.includes('\u0001'); n++) t = t.replace(/\u0001(\d+)\u0001/g, (_, i: string) => kept[Number(i)]!);
    return t;
  };
  // Each run of lines outside fenced code, made Kuraa's; code as it is.
  const out: string[] = [];
  let run: string[] = [];
  let fence: string | null = null;
  for (const line of body.split('\n')) {
    const f = FENCE.exec(line)?.[1];
    if (fence) {
      out.push(line);
      if (f && f[0] === fence[0] && f.length >= fence.length && !line.trim().slice(f.length)) fence = null;
    } else if (f) {
      if (run.length) out.push(prose(run.join('\n')));
      run = [];
      fence = f;
      out.push(line);
    } else run.push(line);
  }
  if (run.length) out.push(prose(run.join('\n')));
  return out.join('\n');
}

/** A database's CSV: its columns' names (the first its rows' titles) and its rows, each a cell for each column. */
export function readCsv(text: string): { names: string[]; rows: string[][] } {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' });
  const [names = [], ...rows] = parsed.data;
  return { names: names.map((n) => n.trim()), rows: rows.map((r) => names.map((_, i) => (r[i] ?? '').trim())) };
}

/** A link a value names a page by, as Notion writes it after the page's title: ` (Page%201a2b….md)` or ` (https://www.notion.so/…)`. */
const LINKED = /\s*\((?:[^()]*\.md|https?:\/\/[^()\s]*)\)/g;
const HAS_LINK = new RegExp(LINKED.source);
/** Where the links a value names pages by go: a relation's pages (1160). */
export const valueLinks = (v: string, at: string): Target[] => [...v.matchAll(LINKED)].map((m) => target(m[0].trim().slice(1, -1), at));
/** A value without the links it names pages by: a relation's titles. */
export const valueWords = (v: string) => v.replace(LINKED, '').trim();

const isNumber = (v: string) => /\d/.test(v) && Number.isFinite(Number(v.replace(/,/g, '')));
/** A tag or a choice: short, and not a sentence. */
const isLabel = (v: string) => v.length <= 40 && !/[.!?]$/.test(v);

/**
 * A column's kind, from what all its values are, as no CSV says: a checkbox where each is Yes or No; a number,
 * a date where each is one (those written with slashes in `order`, else the one they say, else month first); tags where they are lists of short words that recur (`a, b`); a select where they are
 * single short words that recur; else text. A relation's values (pages by their titles) are text.
 */
export function guessType(name: string, raw: string[], order?: DateOrder): { type: ColumnType; options: string[] } {
  const values = raw.map((v) => v.trim()).filter(Boolean);
  const dates = order ?? toldOrder(values) ?? 'mdy';
  if (!values.length) return { type: 'text', options: [] };
  if (values.some((v) => HAS_LINK.test(v))) return { type: 'text', options: [] };
  if (values.every((v) => /^(yes|no)$/i.test(v))) return { type: 'checkbox', options: [] };
  if (values.every(isNumber)) return { type: 'number', options: [] };
  if (values.every((v) => !v.includes('→') && day(v, dates) !== null)) return { type: 'date', options: [] };
  const items = values.flatMap((v) => v.split(/\s*,\s*/)).filter(Boolean);
  const recur = new Set(items).size < items.length;
  if (items.every(isLabel) && (values.some((v) => v.includes(',')) || /^tags?$/i.test(name)) && (recur || /^tags?$/i.test(name))) return { type: 'tags', options: [] };
  if (values.every(isLabel) && !values.some((v) => v.includes(',')) && recur && new Set(values).size <= 30) return { type: 'select', options: [...new Set(values)] };
  return { type: 'text', options: [] };
}

/** A cell as its column's kind writes it in a header (a date written with slashes in `order`); null for none (a checkbox unchecked is its default). */
export function cellValue(type: ColumnType, raw: string, order?: DateOrder): boolean | number | string | string[] | null {
  const v = valueWords(raw);
  if (!v) return null;
  switch (type) {
    case 'checkbox':
      return /^yes$/i.test(v) ? true : null;
    case 'number':
      return Number(v.replace(/,/g, ''));
    case 'date':
      return day(v, order) ?? v;
    case 'tags':
      return v.split(/\s*,\s*/).filter(Boolean);
    default:
      return v;
  }
}
