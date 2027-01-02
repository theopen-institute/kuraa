// A page of Notion's HTML export, read (0194). In two passes, as what a link
// becomes depends on every page (a page, a database, a file):
//
//   readPage   its title, its properties with their kinds (each row of
//              `table.properties` is `tr.property-row-<kind>`), and where its
//              links and its databases' rows go
//   pageBody   its body (`div.page-body`) cleaned for pandoc: Notion's own
//              blocks made plain HTML (callouts quotes, to-dos ☒ and ☐, which
//              pandoc writes as task lists, bookmarks links), its links made
//              Kuraa's, its divs and spans unwrapped and its ids and classes
//              taken away, its colours made Kuraa's classes (0439); math and images held as tokens, put back as
//              Markdown after (pandoc reads neither KaTeX nor an image it cannot
//              open)
import { parseHTML } from 'linkedom';
import { baseName, dirName, stripId } from './export.js';

/** Where an address in a page goes: a file of the export (and a place in it), or somewhere else. */
export type Target = { path: string; anchor: string | null } | { url: string };

/** A property's value, as read: a checkbox's, a number, a date's words (made days by the plan), words, or a list. */
export type Value = boolean | number | string | string[];

export interface Property {
  name: string;
  /** Notion's kind of property: checkbox, number, select, status, multi_select, date, created_time, text… */
  type: string;
  value: Value;
  /** A file property's files. */
  files: Target[];
  /** The pages a relation names (1160). */
  pages?: Target[];
}

export interface PageInfo {
  title: string;
  /** Its icon, where it is an emoji; an image's is not brought. */
  icon: string | null;
  /** The picture across its top, and where it is cropped, 0 its top to 100 its foot (1158); null: none. */
  cover: { at: Target; position: number | null } | null;
  description: string;
  properties: Property[];
  /** Where its links go, in the order they come (its subpages are among them). */
  links: Target[];
  /** The rows of the databases in it (or that it is), in each one's order. */
  rows: Target[];
}

type El = Element;

const decodePart = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Where an address in the page at `from` goes. */
export function target(href: string, from: string): Target {
  const h = href.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith('//')) return { url: h };
  const hash = h.indexOf('#');
  const anchor = hash >= 0 ? h.slice(hash + 1) || null : null;
  const rel = (hash >= 0 ? h.slice(0, hash) : h).replace(/\?.*$/, '');
  if (!rel) return { path: from, anchor };
  const parts = dirName(from) ? dirName(from).split('/') : [];
  for (const seg of rel.split('/').map(decodePart)) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return { path: parts.join('/'), anchor };
}

const text = (el: El | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** A date property's value: its words (a day, a range of days: `05/01/2024 → 08/01/2024`), made days by the plan, which knows each property's order (dates.ts). */
function dateValue(cell: El): string {
  const times = [...cell.querySelectorAll('time')];
  const said = times.length ? times.map((t) => t.getAttribute('datetime') || text(t)).join(' → ') : text(cell);
  return said.split(/\s*→\s*/).filter(Boolean).map((p) => p.replace(/^@/, '')).join(' → ');
}

/** One property's value, by its kind; null for none. */
function propertyValue(type: string, cell: El, from: string): { value: Value; files: Target[]; pages?: Target[] } | null {
  const files: Target[] = [];
  let pages: Target[] | undefined;
  let value: Value | null;
  switch (type) {
    case 'checkbox':
      value = cell.innerHTML.includes('checkbox-on');
      break;
    case 'number':
    case 'auto_increment_id': {
      const t = text(cell);
      const n = Number(t.replace(/,/g, ''));
      value = t === '' ? null : Number.isFinite(n) ? n : t;
      break;
    }
    case 'select':
    case 'status':
      value = text(cell.querySelector('[class*="selected-value"]')) || text(cell) || null;
      break;
    case 'multi_select': {
      const chosen = [...cell.querySelectorAll('[class*="selected-value"]')].map(text).filter(Boolean);
      value = chosen.length ? chosen : text(cell) ? text(cell).split(/\s*,\s*/).filter(Boolean) : null;
      break;
    }
    case 'date':
    case 'created_time':
    case 'last_edited_time':
      value = dateValue(cell) || null;
      break;
    case 'relation': {
      const links = [...cell.querySelectorAll('a')];
      const titles = links.map(text).filter(Boolean);
      pages = links.flatMap((a) => (a.getAttribute('href') ? [target(a.getAttribute('href')!, from)] : []));
      value = titles.length ? titles.join(', ') : text(cell) || null;
      break;
    }
    case 'file': {
      const links = [...cell.querySelectorAll('a[href]')];
      for (const a of links) files.push(target(a.getAttribute('href')!, from));
      value = links.map((a) => text(a) || baseName(a.getAttribute('href')!)).join(', ') || null;
      break;
    }
    default:
      value = text(cell) || null;
  }
  return value === null || (typeof value === 'string' && !value) ? null : { value, files, ...(pages?.length ? { pages } : {}) };
}

/** What a page is: its title, properties, and where its links and rows go. */
export function readPage(html: string, at: string): PageInfo {
  const { document } = parseHTML(html);
  const title = text(document.querySelector('title')) || text(document.querySelector('.page-title')) || stripId(at);
  const description = text(document.querySelector('.page-description'));
  const icon = text(document.querySelector('.page-header-icon')) || null;
  const picture = document.querySelector('img.page-cover-image[src]');
  const cropped = /object-position:\s*(?:center|[\d.]+%)\s+([\d.]+)%/.exec(picture?.getAttribute('style') ?? '')?.[1];
  const cover = picture ? { at: target(picture.getAttribute('src')!, at), position: cropped === undefined ? null : Math.round(Number(cropped)) } : null;
  const properties: Property[] = [];
  for (const row of document.querySelectorAll('table.properties tr')) {
    const kind = [...row.classList].find((c) => c.startsWith('property-row-'));
    const name = text(row.querySelector('th'));
    const cell = row.querySelector('td');
    if (!name || !cell) continue;
    const type = kind ? kind.slice('property-row-'.length) : 'text';
    const v = propertyValue(type, cell, at);
    if (v) properties.push({ name, type, ...v });
  }
  const body = document.querySelector('.page-body');
  const links = body ? [...body.querySelectorAll('a[href]')].map((a) => target(a.getAttribute('href')!, at)) : [];
  const rows: Target[] = [];
  for (const table of body?.querySelectorAll('table.collection-content') ?? []) {
    for (const tr of table.querySelectorAll('tbody tr')) {
      const a = tr.querySelector('.cell-title a[href]') ?? tr.querySelector('a[href]');
      if (a) rows.push(target(a.getAttribute('href')!, at));
    }
  }
  return { title, icon, cover, description, properties, links, rows };
}

/** What the body's links and files become, as the import has decided for every page. */
export interface BodyResolver {
  /** A link's new address (a page's `doc:` one, a file's name among its document's files, an address elsewhere), or null: its words alone. */
  link(t: Target): string | null;
  /** An image's or file's name among its document's files (a file of the export), or null where it is not one. */
  file(t: Target): string | null;
}

/** A page's body, as HTML for pandoc, and the Markdown each token in it stands for. */
export interface Body {
  html: string;
  tokens: Map<string, string>;
}

const escapeLabel = (s: string) => s.replace(/([\\[\]])/g, '\\$1');
const destination = (s: string) => (/[\s()<>]/.test(s) ? `<${s.replace(/[<>]/g, encodeURIComponent)}>` : s);
/** What is kept of an element's attributes: a link's address, a code block's language, a list's start, a cell's span. */
const KEEP: Record<string, string[]> = { A: ['href'], CODE: ['class'], SPAN: ['class'], OL: ['start'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'] };

/** What ends a block's own words. */
const BLOCK = new Set(['P', 'UL', 'OL', 'DIV', 'FIGURE', 'BLOCKQUOTE', 'PRE', 'TABLE', 'DETAILS', 'HR']);

/** A page's body, cleaned for pandoc (see the top of this file); empty where it has none. */
export function pageBody(html: string, at: string, r: BodyResolver): Body {
  const { document } = parseHTML(html);
  const tokens = new Map<string, string>();
  const body = document.querySelector('.page-body');
  if (!body) return { html: '', tokens };
  const token = (markdown: string) => {
    const t = `⟦k${tokens.size}⟧`;
    tokens.set(t, markdown);
    return document.createTextNode(t);
  };
  const para = (...nodes: Node[]) => {
    const p = document.createElement('p');
    p.append(...nodes);
    return p;
  };
  const unwrap = (el: El) => el.replaceWith(...[...el.childNodes]);
  const all = (selector: string) => [...body.querySelectorAll(selector)];

  // What is no one's text: styles, a table of contents (the outline is Kuraa's), icons, databases' tables (each database is a folder of its own).
  for (const el of all('style, script, .table_of_contents, .collection-content, img.icon, .page-header-icon')) el.remove();

  // Math, from KaTeX's TeX.
  const tex = (el: El) => (el.querySelector('annotation')?.textContent ?? el.textContent ?? '').trim();
  for (const el of all('figure.equation, .equation-container')) {
    const t = tex(el).replace(/\n\s*\n/g, '\n');
    el.replaceWith(t ? para(token(`$$${t}$$`)) : document.createTextNode(''));
  }
  for (const el of all('.notion-text-equation-token')) {
    const t = tex(el).replace(/\s+/g, ' ');
    el.replaceWith(t ? token(`$${t}$`) : document.createTextNode(''));
  }

  // Bookmarks: a link, by its title.
  for (const el of all('a.bookmark')) {
    const href = el.getAttribute('href') ?? '';
    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.textContent = text(el.querySelector('.bookmark-title')) || href;
    (el.closest('figure') ?? el).replaceWith(para(a));
  }

  // Images, as Markdown: a figure's with its caption, on its own; others where they are.
  const image = (img: El, caption: string) => {
    const src = img.getAttribute('src') ?? '';
    const t = target(src, at);
    const name = 'url' in t ? t.url : r.file(t);
    return name ? token(`![${escapeLabel(caption)}](${destination(name)})`) : document.createTextNode('');
  };
  for (const fig of all('figure')) {
    const img = fig.querySelector('img');
    if (!img) continue;
    fig.replaceWith(para(image(img, text(fig.querySelector('figcaption')))));
  }
  for (const img of all('img')) {
    const a = img.parentElement?.tagName === 'A' ? img.parentElement : null;
    (a && a.childNodes.length === 1 ? a : img).replaceWith(image(img, img.getAttribute('alt') ?? ''));
  }

  // Callouts: a quote, beginning with their icon.
  for (const el of all('figure.callout')) {
    const q = document.createElement('blockquote');
    const icon = text(el.querySelector('.icon'));
    const content = el.lastElementChild;
    if (content) q.append(...[...content.childNodes]);
    const first = q.firstElementChild;
    if (icon && first) first.prepend(document.createTextNode(`${icon} `));
    else if (icon) q.prepend(para(document.createTextNode(icon)));
    el.replaceWith(q);
  }

  // Lists: Notion writes each item as a list of its own; one list of each run of the same kind (a numbered one keeps where it starts).
  for (const list of all('ul, ol')) {
    if (!list.isConnected) continue;
    for (;;) {
      let next = list.nextSibling;
      while (next && next.nodeType === 3 && !next.textContent?.trim()) next = next.nextSibling;
      const el = next as El | null;
      if (!el || el.nodeType !== 1 || el.tagName !== list.tagName || el.getAttribute('class') !== list.getAttribute('class')) break;
      list.append(...[...el.childNodes]);
      el.remove();
    }
  }
  // To-dos: ☒ and ☐, which pandoc writes as a task list's [x] and [ ].
  for (const el of all('.checkbox')) el.replaceWith(document.createTextNode(el.classList.contains('checkbox-on') ? '☒ ' : '☐ '));
  // Dates and mentions of them: their words, without the @.
  for (const el of all('time')) el.replaceWith(document.createTextNode(text(el).replace(/^@/, '')));

  // Links: to a page, Kuraa's (doc:); to a file, among the document's files; elsewhere, as they are; else their words.
  for (const a of all('a[href]')) {
    const t = target(a.getAttribute('href')!, at);
    const to = 'url' in t ? r.link(t) : (r.file(t) ?? r.link(t));
    if (to) a.setAttribute('href', to);
    else unwrap(a);
  }

  // Code blocks: their language, as pandoc reads it (`language-python`).
  for (const code of all('code')) {
    const lang = [...code.classList].find((c) => c.startsWith('language-'))?.toLowerCase();
    code.removeAttribute('class');
    if (lang && lang !== 'language-plain') code.setAttribute('class', lang);
  }
  // A caption left without its image: a paragraph.
  for (const c of all('figcaption')) c.replaceWith(para(...[...c.childNodes]));
  // What only arranges: columns, indents, synced blocks, spans of colour.
  for (const el of all('div, span, figure, header, article, section, nav')) unwrap(el);
  // Text colours and backgrounds (0439): Notion's `highlight-red`, `highlight-red_background` (its teal is green) a span
  // of Kuraa's classes, `[words]{.red}`, `{.red-background}`; one alone in another, one span of both.
  for (const m of all('mark')) {
    const look = [...m.classList].map(notionColour).find(Boolean);
    if (!look) {
      unwrap(m);
      continue;
    }
    const span = document.createElement('span');
    span.setAttribute('class', look);
    span.append(...[...m.childNodes]);
    m.replaceWith(span);
  }
  // A block's (1158), `block-color-red`: its words', up to what is in it (a list under an item).
  for (const el of all('[class*="block-color-"]')) {
    const look = [...el.classList].map((c) => notionColour(c.replace(/^block-color-/, 'highlight-'))).find(Boolean);
    const words: Node[] = [];
    for (const n of el.childNodes) {
      if (BLOCK.has(n.nodeName)) break;
      words.push(n);
    }
    if (!look || !/^(P|H\d|LI|BLOCKQUOTE)$/.test(el.tagName) || !words.some((n) => n.textContent?.trim())) continue;
    const span = document.createElement('span');
    span.setAttribute('class', look);
    el.prepend(span);
    span.append(...words);
  }
  for (const s of all('span[class]').reverse()) {
    const only = s.childNodes.length === 1 ? s.firstChild as El : null;
    if (only?.nodeName === 'SPAN' && only.getAttribute('class')) {
      s.setAttribute('class', `${only.getAttribute('class')} ${s.getAttribute('class')}`);
      unwrap(only);
    }
  }
  // Notion's ids and classes, which pandoc would keep (`{#1a2b… .block-color-gray}`).
  for (const el of all('*')) {
    const keep = KEEP[el.tagName] ?? [];
    for (const name of [...el.getAttributeNames()]) if (!keep.includes(name)) el.removeAttribute(name);
  }
  return { html: body.innerHTML, tokens };
}

/** Kuraa's class for one of Notion's colours (`highlight-red_background` → `red-background`), or null. */
export function notionColour(cls: string): string | null {
  const m = /^highlight-(gray|brown|orange|yellow|teal|green|blue|purple|pink|red)(_background)?$/.exec(cls);
  if (!m) return null;
  const colour = m[1] === 'teal' ? 'green' : m[1]!;
  return m[2] ? `${colour}-background` : colour;
}

/** Markdown from pandoc with its tokens put back. */
export function withTokens(markdown: string, tokens: Map<string, string>): string {
  return tokens.size ? markdown.replace(/⟦k\d+⟧/g, (t) => tokens.get(t) ?? '') : markdown;
}
