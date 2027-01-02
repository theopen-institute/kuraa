// A Notion export (HTML) planned as a folder (0194):
//
//   a page                  a document: its title, its icon (an emoji's), its cover, its text, the images and files it shows in its own files folder
//   a page with pages in it a folder, its own text its index.md (0147), its pages in it in the order it shows them
//   a database              a document set (0142): a folder of its rows, each a document whose header holds its
//                           properties, the set's columns their kinds (checkbox, number, date, select, tags, text)
//   a link to a page        a link by the page's permanent id (0182: `doc:…`), each page given one
//   a link to a database    its words, the database being a folder
//
// Every page is read first (readPage), so that what each link and folder is
// is known before any text is made. Texts are converted by the host's pandoc
// a batch of pages at a time, each page apart where a batch cannot be.
import { stringify } from 'yaml';
import { DOCUMENT_ID_FIELD, documentHref, fieldNames, KURAA_FIELD_PREFIX, kuraaField, newDocumentId, slugify } from '@kuraa-writer/feature-kit/workspace';
import type { Planned, PlannedDocument, PlannedFolder, PlanInput, PlanResult } from '@kuraa-writer/import/contract';
import { baseName, dirName, extName, idInUrl, isLeftover, isPage, notionId, stripId, withoutExportRoot } from './export.js';
import { answered, asDays, dateOrders, dateQuestion } from './dates.js';
import { pageBody, readPage, withTokens, type PageInfo, type Property, type Target, type Value } from './page.js';
import { S } from './strings.js';

/** At most this much HTML, or this many pages, converted by pandoc at once. */
const BATCH_BYTES = 4 * 1024 * 1024;
const BATCH_PAGES = 250;

/** The kinds of a set's columns (0142). */
export type ColumnType = 'checkbox' | 'number' | 'date' | 'select' | 'tags' | 'text';

/**
 * Header fields a property may not be written as: the document's own, and fields other parts of Kuraa read (its own,
 * 0207, by their names before too; and any beginning `kuraa-`).
 */
const RESERVED = new Set(['title', 'icon', 'cover', 'cover-position', 'body', 'bibliography', 'references', 'lang', 'synopsis', 'label', 'keywords', ...['document-id', 'zotero-note', 'linked-by', 'linked-by-id'].flatMap((f) => fieldNames(kuraaField(f)))]);

/** A header field for a property's name (`Due date` → `due-date`), unique among `used`. */
export function keyFor(name: string, used: Set<string>): string {
  // (slugify calls a name with no letters `untitled`: here, a property.)
  const slug = slugify(name);
  // In the name's own script, as file names are (0946): a set shows the property's name, the header keeps this.
  const kept = (slug === 'untitled' && !/untitled/i.test(name) ? '' : slug).replace(/[^\p{L}\p{M}\p{N}_-]/gu, '').replace(/^-+/, '');
  let base = [...kept].slice(0, 50).join('') || 'property';
  if (RESERVED.has(base) || base.startsWith(KURAA_FIELD_PREFIX)) base = `notion-${base}`;
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
  used.add(key);
  return key;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Notion's kinds of property that are dates. */
const DATE_KINDS = new Set(['date', 'created_time', 'last_edited_time']);
/** An address of a page in Notion itself (a link copied there): one of the export's, by its id. */
export const NOTION_URL = /^https?:\/\/([^/]*\.)?notion\.(so|site|com)\//i;

/** The kind of a column, from Notion's kind of property and the values its rows have. */
export function columnType(notionType: string, values: Value[]): ColumnType {
  switch (notionType) {
    case 'checkbox':
      return 'checkbox';
    case 'number':
    case 'auto_increment_id':
      return values.every((v) => typeof v === 'number') ? 'number' : 'text';
    case 'select':
    case 'status':
      return 'select';
    case 'multi_select':
      return 'tags';
    case 'date':
    case 'created_time':
    case 'last_edited_time':
      return values.every((v) => typeof v === 'string' && DAY.test(v)) ? 'date' : 'text';
    default:
      return 'text';
  }
}

/** A value as its column's kind writes it in a header. */
function fieldValue(type: ColumnType, v: Value): Value | null {
  switch (type) {
    case 'checkbox':
      return v === true ? true : null;
    case 'tags':
      return Array.isArray(v) ? v : String(v).split(/\s*,\s*/).filter(Boolean);
    case 'number':
      return v;
    default:
      return Array.isArray(v) ? v.join(', ') : String(v);
  }
}

const SET_HEADER = '# Kuraa’s document set: this folder’s documents seen as one. Its properties are fields of\n# each document’s header (a default where a document has none); its views, how they are shown.\n';

export interface Column {
  key: string;
  name: string;
  type: ColumnType;
  options: string[];
}

/** A set's file (0142) for its columns. */
export function setFile(columns: Column[]): string {
  const properties = columns.map((c) => ({
    key: c.key,
    name: c.name,
    type: c.type,
    ...(c.type === 'checkbox' ? { default: false } : {}),
    ...(c.type === 'select' && c.options.length ? { options: c.options } : {}),
  }));
  return SET_HEADER + stringify({ properties, views: [{ type: 'list' }] }, { lineWidth: 0 });
}

/** The columns of a database, from its rows' properties: in the order first met, each's kind from all its values. */
function columnsOf(rows: Property[][]): Column[] {
  const by = new Map<string, { type: string; values: Value[] }>();
  for (const props of rows) {
    for (const p of props) {
      const c = by.get(p.name) ?? { type: p.type, values: [] };
      c.values.push(p.value);
      by.set(p.name, c);
    }
  }
  const used = new Set<string>();
  return [...by].map(([name, c]) => {
    const type = columnType(c.type, c.values);
    const options = type === 'select' ? [...new Set(c.values.map(String))] : [];
    return { key: keyFor(name, used), name, type, options };
  });
}

/** A page's properties as header fields, by its database's columns (or, for a page in none, its own). */
function fields(props: Property[], columns: Column[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of props) {
    const c = columns.find((x) => x.name === p.name);
    if (!c) continue;
    const v = fieldValue(c.type, p.value);
    if (v !== null && !(Array.isArray(v) && !v.length)) out[c.key] = v;
  }
  return out;
}

export const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function planNotion(input: PlanInput, newId: () => string = newDocumentId): Promise<PlanResult> {
  // What was sent, without the folder an export may be in and what is no one's.
  const unrooted = withoutExportRoot([...input.files.keys()]);
  const files = new Map<string, Uint8Array>();
  for (const [p, b] of input.files) if (!isLeftover(unrooted(p))) files.set(unrooted(p), b);
  const decoder = new TextDecoder();
  const html = (p: string) => decoder.decode(files.get(p));
  const pagePaths = [...files.keys()].filter(isPage).sort();
  if (!pagePaths.length) return { ok: false, message: S.notOne };
  const left: string[] = [];

  // ── Every page read: what it is, and where its links go.
  const info = new Map<string, PageInfo>(pagePaths.map((p) => [p, readPage(html(p), p)]));
  // Their dates as days (0957): each property's (a database's: its rows', in one folder) in the order its values say,
  // the export's or the person's, who is asked where none says.
  const isDate = (p: Property): p is Property & { value: string } => DATE_KINDS.has(p.type) && typeof p.value === 'string';
  const dateKey = (page: string, p: Property) => `${dirName(page)}\n${p.name}`;
  const dated = new Map<string, string[]>();
  for (const [page, i] of info) {
    for (const p of i.properties.filter(isDate)) {
      const k = dateKey(page, p);
      if (!dated.has(k)) dated.set(k, []);
      dated.get(k)!.push(p.value);
    }
  }
  const { orders, unclear } = dateOrders(dated, answered(input.answers));
  if (unclear) return { ok: false, ask: [dateQuestion(unclear, input.locale)] };
  for (const [page, i] of info) for (const p of i.properties.filter(isDate)) p.value = asDays(p.value, orders.get(dateKey(page, p)));
  const byId = new Map<string, string>();
  for (const p of pagePaths) byId.set(notionId(p)!, p);
  const dirs = new Set<string>();
  for (const p of files.keys()) for (let d = dirName(p); d && !dirs.has(d); d = dirName(d)) dirs.add(d);
  /** The folder of what is in a page: beside it, named as it is (else one in the same place with its id). */
  const folderOf = (page: string): string | null => {
    const same = page.slice(0, -'.html'.length);
    if (dirs.has(same)) return same;
    const id = notionId(page);
    return [...dirs].find((d) => dirName(d) === dirName(page) && notionId(d) === id) ?? null;
  };
  /** The page a folder is of, or null (a database inline in a page has none). */
  const ownerOf = new Map<string, string>();
  for (const p of pagePaths) {
    const f = folderOf(p);
    if (f) ownerOf.set(f, p);
  }
  // Databases: the rows each table lists, in its order; a page whose own folder holds them is a database.
  const rowIndex = new Map<string, number>();
  const rowDirs = new Set<string>();
  for (const i of info.values()) {
    i.rows.forEach((t, n) => {
      if ('path' in t && files.has(t.path)) {
        if (!rowIndex.has(t.path)) rowIndex.set(t.path, n);
        rowDirs.add(dirName(t.path));
      }
    });
  }
  const pagesIn = (dir: string) => pagePaths.filter((p) => dirName(p) === dir);
  /** Whether a folder is a database's: the rows of a table are in it, or (a database's inline, with no page of its own) every page in it has properties. */
  const isDatabaseDir = (dir: string): boolean => {
    if (rowDirs.has(dir)) return true;
    if (ownerOf.has(dir)) return false;
    const ps = pagesIn(dir);
    return ps.length > 0 && ps.every((p) => info.get(p)!.properties.length > 0);
  };
  const isDatabasePage = (page: string) => {
    const f = folderOf(page);
    return f !== null && rowDirs.has(f);
  };
  // Every page that becomes a document, given its permanent id (0182), for links to it.
  const docIds = new Map<string, string>();
  for (const p of pagePaths) if (!isDatabasePage(p)) docIds.set(p, newId());

  // ── Each page's text: its body cleaned, links made Kuraa's, then converted.
  const used = new Set<string>();
  const media = new Map<string, Map<string, string>>();
  /** The name a file of the export has in a page's text: unique in it, made a file name by writePlan. */
  const fileIn = (page: string, path: string): string => {
    const mine = media.get(page) ?? new Map<string, string>();
    media.set(page, mine);
    if (!mine.has(path)) {
      const ext = extName(path);
      const stem = slugify(baseName(path).slice(0, ext ? -ext.length : undefined)) || 'file';
      mine.set(path, `⟦f${mine.size}⟧/${stem}${ext}`);
    }
    used.add(path);
    return mine.get(path)!;
  };
  const pageAt = (t: Target): string | null => {
    if ('url' in t) {
      const id = idInUrl(t.url);
      return id && NOTION_URL.test(t.url) ? byId.get(id) ?? null : null;
    }
    if (info.has(t.path)) return t.path;
    const id = extName(t.path) === '.html' ? notionId(t.path) : null;
    return id ? byId.get(id) ?? null : null;
  };
  const resolverFor = (page: string) => ({
    link: (t: Target) => {
      // A place in the page itself (a block's anchor, which no heading of Kuraa's has): its words.
      if ('path' in t && t.path === page) return null;
      const to = pageAt(t);
      if (to) return docIds.has(to) ? documentHref(docIds.get(to)!) : null;
      return 'url' in t ? t.url : null;
    },
    file: (t: Target) => ('path' in t && files.has(t.path) && !isPage(t.path) ? fileIn(page, t.path) : null),
  });
  const texts = new Map<string, string>();
  const bodies: { page: string; html: string; tokens: Map<string, string> }[] = [];
  for (const page of docIds.keys()) {
    const i = info.get(page)!;
    const r = resolverFor(page);
    const b = pageBody(html(page), page, r);
    const description = i.description ? `<p>${escapeHtml(i.description)}</p>` : '';
    // A file property's files: links at the text's end, so they come with it.
    let attached = '';
    for (const p of i.properties) {
      for (const t of p.files) {
        const name = r.file(t);
        if (name && 'path' in t) attached += `<p><a href="${escapeHtml(name)}">${escapeHtml(baseName(t.path))}</a></p>`;
      }
    }
    // A relation's pages: its name and a link to each, likewise (1160), as its field holds their titles alone.
    for (const p of i.properties) {
      const to = (p.pages ?? []).map(pageAt).filter((at): at is string => at !== null && docIds.has(at));
      if (to.length) attached += `<p>${escapeHtml(p.name)}: ${to.map((at) => `<a href="${documentHref(docIds.get(at)!)}">${escapeHtml(info.get(at)!.title)}</a>`).join(', ')}</p>`;
    }
    bodies.push({ page, html: description + b.html + attached, tokens: b.tokens });
  }
  await convertAll(bodies, input.convert, texts, (page, why) => left.push(S.unconverted(info.get(page)!.title, why)));

  // ── The folder: each page, folder and database in its place.
  const documentOf = (page: string, header: Record<string, unknown> = {}): PlannedDocument => {
    const { title, icon, cover } = info.get(page)!;
    // The picture across its top, as Header art keeps it (0414): among its files, or Unsplash's, the one place it is read from.
    const picture = !cover ? null : 'path' in cover.at ? (/\.(png|jpe?g|gif|webp|avif)$/i.test(cover.at.path) ? resolverFor(page).file(cover.at) : null) : cover.at.url.startsWith('https://images.unsplash.com/') ? cover.at.url : null;
    const art = picture ? { cover: picture, ...(cover!.position !== null && cover!.position !== 50 ? { 'cover-position': cover!.position } : {}) } : {};
    const mine = media.get(page);
    return {
      kind: 'document',
      title,
      header: { [DOCUMENT_ID_FIELD]: docIds.get(page), ...(icon ? { icon } : {}), ...art, ...header },
      body: texts.get(page) ?? '',
      media: mine ? [...mine].map(([path, name]) => ({ name, bytes: files.get(path)! })) : [],
    };
  };
  /** Where something in a page's folder comes: where the page first links to it, else after, by title. */
  const placed = (items: { item: Planned; title: string; at: string }[], owner: string | null): Planned[] => {
    const links = owner ? info.get(owner)!.links : [];
    const first = (at: string) => {
      const n = links.findIndex((t) => 'path' in t && (t.path === at || t.path.startsWith(`${at.replace(/\.html$/, '')}/`)));
      return n < 0 ? Infinity : n;
    };
    return items
      .map((x) => ({ ...x, n: first(x.at) }))
      .sort((a, b) => (a.n !== b.n ? a.n - b.n : byTitle(a, b)))
      .map((x) => x.item);
  };
  const planPage = (page: string, header?: Record<string, unknown>): Planned => {
    const i = info.get(page)!;
    const dir = folderOf(page);
    if (dir && isDatabasePage(page)) return planDatabase(dir, i.title);
    const doc = documentOf(page, header ?? fields(i.properties, columnsOf([i.properties])));
    const items = dir ? planDir(dir, page) : [];
    if (!items.length) return doc;
    // A page with pages in it: a folder with its text (0147), which keeps its title and id even where it says nothing more.
    return { kind: 'folder', title: i.title, items, text: doc };
  };
  const planDatabase = (dir: string, title: string): PlannedFolder => {
    const rows = pagesIn(dir).sort((a, b) => (rowIndex.get(a) ?? Infinity) - (rowIndex.get(b) ?? Infinity) || byTitle(info.get(a)!, info.get(b)!));
    const columns = columnsOf(rows.map((r) => info.get(r)!.properties));
    let nested = 0;
    const items = rows.map((r) => {
      const planned = planPage(r, fields(info.get(r)!.properties, columns));
      if (planned.kind === 'folder') nested++;
      return planned;
    });
    // What else is in its folder (a folder of its own): after its rows.
    for (const sub of subdirsOf(dir)) {
      if (ownerOf.has(sub)) continue;
      const f = planLooseDir(sub);
      if (f) items.push(f);
    }
    if (nested) left.push(S.rowsWithPages(nested, title));
    return { kind: 'folder', title, items, own: columns.length || rows.length ? [{ name: '.kuraa-set.yml', text: setFile(columns) }] : [] };
  };
  const subdirsOf = (dir: string) => [...dirs].filter((d) => dirName(d) === dir).sort();
  /** A folder with no page of its own: a database inline in a page, or a folder of pages. */
  const planLooseDir = (dir: string): PlannedFolder | null => {
    if (isDatabaseDir(dir)) return planDatabase(dir, stripId(dir));
    const items = planDir(dir, null);
    return items.length ? { kind: 'folder', title: stripId(dir), items } : null;
  };
  /** What is directly in a folder of the export, in order: its pages, and folders that are no page's. */
  const planDir = (dir: string, owner: string | null): Planned[] => {
    const out: { item: Planned; title: string; at: string }[] = [];
    for (const p of pagesIn(dir)) out.push({ item: planPage(p), title: info.get(p)!.title, at: p });
    for (const sub of subdirsOf(dir)) {
      if (ownerOf.has(sub) && dirName(ownerOf.get(sub)!) === dir) continue;
      const f = planLooseDir(sub);
      if (f) out.push({ item: f, title: f.title, at: sub });
    }
    return placed(out, owner);
  };

  const top = planDir('', null);
  let root: PlannedFolder;
  if (top.length === 1 && top[0]!.kind === 'folder') root = top[0]!;
  else if (top.length === 1) root = { kind: 'folder', title: (top[0] as PlannedDocument).title ?? input.name, items: top };
  else root = { kind: 'folder', title: input.name, items: top };

  // A path as it reads: its folders without Notion's ids.
  const shown = (p: string) => p.split('/').map((s, n, all) => (n < all.length - 1 ? stripId(s) : s)).join('/');
  for (const p of files.keys()) if (!isPage(p) && !used.has(p) && !p.endsWith('.html')) left.push(S.unlinked(shown(p)));
  return { ok: true, folder: root, left };
}

/** Pages' bodies into Markdown, a batch at a time (each page alone where its batch cannot be; its words alone where it cannot be). */
async function convertAll(
  bodies: { page: string; html: string; tokens: Map<string, string> }[],
  convert: PlanInput['convert'],
  out: Map<string, string>,
  failed: (page: string, why: string) => void,
): Promise<void> {
  const one = async (html: string) => {
    const r = await convert('page.html', new TextEncoder().encode(`<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${html}</body></html>`));
    return r.ok ? r.markdown : Promise.reject(new Error(r.message));
  };
  let batch: typeof bodies = [];
  let size = 0;
  const flush = async () => {
    const now = batch;
    batch = [];
    size = 0;
    if (!now.length) return;
    try {
      const md = await one(now.map((b, n) => `<p>⟦page${n}⟧</p>${b.html}`).join(''));
      const parts = md.split(/^⟦page(\d+)⟧[ \t]*$/m);
      // [before, n, text, n, text…]
      const got = new Map<number, string>();
      for (let k = 1; k + 1 < parts.length; k += 2) got.set(Number(parts[k]), parts[k + 1]!);
      if (got.size !== now.length) throw new Error('a page’s mark was lost');
      now.forEach((b, n) => out.set(b.page, withTokens(got.get(n)!.trim(), b.tokens)));
    } catch {
      for (const b of now) {
        try {
          out.set(b.page, withTokens((await one(b.html)).trim(), b.tokens));
        } catch (e) {
          const words = b.html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim();
          out.set(b.page, withTokens(words, b.tokens));
          failed(b.page, (e as Error).message);
        }
      }
    }
  };
  for (const b of bodies) {
    if (batch.length && (size + b.html.length > BATCH_BYTES || batch.length >= BATCH_PAGES)) await flush();
    batch.push(b);
    size += b.html.length;
  }
  await flush();
}
