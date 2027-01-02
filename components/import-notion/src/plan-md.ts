// Notion's Markdown & CSV export planned as a folder (0200), as its HTML
// export is (0194, ./plan.ts), from what this one says:
//
//   a page                  `Plans 1a2b…7f.md`: a document, its title its first `# ` line
//   a page with pages in it a folder with its own text (0147), what is in it from `Plans 1a2b…7f/`
//   a database              `Tasks 1a2b…7f.csv` (or `…_all.csv`, every row, where there is one) and its rows'
//                           pages in `Tasks 1a2b…7f/`: a document set (0142), a row for each of the CSV's, in its
//                           order, each a document whose header holds its values; the set's columns the CSV's,
//                           each of the kind its values all are (guessType), as the CSV does not say
//   a row's page            its text, without the lines of its properties, which the CSV holds
//   a row with no page      a document of its values and title alone
//
// Notion's newer exports name the folders without their ids (`Tasks/` beside `Tasks 1a2b…7f.csv`, a page's
// pictures in `Plans/` beside `Plans 1a2b…7f.md`): such a folder is taken as the one named with the id, where no
// other in the same place has its name.
//
// A page's text needs no conversion (it is Markdown): its links and files are
// made Kuraa's (./md.ts).
import { DOCUMENT_ID_FIELD, documentHref, newDocumentId, slugify } from '@kuraa-writer/feature-kit/workspace';
import type { Planned, PlannedDocument, PlannedFolder, PlanInput, PlanResult } from '@kuraa-writer/import/contract';
import { baseName, dirName, extName, idInUrl, isLeftover, notionId, stripId, withoutExportRoot } from './export.js';
import { answered, dateOrders, dateQuestion } from './dates.js';
import { cellValue, guessType, linksIn, pageText, readCsv, splitPage, valueLinks } from './md.js';
import type { Target } from './page.js';
import { NOTION_URL, byTitle, keyFor, setFile, type Column } from './plan.js';
import { S } from './strings.js';

const isMdPage = (p: string) => extName(p) === '.md' && notionId(p) !== null;
/** A database's CSV, and the folder its rows' pages are in: `Tasks 1a2b….csv` or `Tasks 1a2b…_all.csv`, `Tasks 1a2b…`. */
const csvFolder = (p: string) => p.replace(/(_all)?\.csv$/i, '');
const isCsv = (p: string) => extName(p) === '.csv' && notionId(`${csvFolder(p)}.csv`) !== null;
/** A title without the links in it, as the CSV (`Ba’s words (https://…)`) and the page (`@Ba’s words`) say them. */
const plainTitle = (t: string) => t.replace(/\s*\(https?:\/\/[^)\s]*\)/g, '').replace(/(^|\s)@(?=\S)/g, '$1').replace(/\s+/g, ' ').trim();

export async function planMarkdownExport(input: PlanInput, newId: () => string = newDocumentId): Promise<PlanResult> {
  const unrooted = withoutExportRoot([...input.files.keys()]);
  const files = new Map<string, Uint8Array>();
  for (const [p, b] of input.files) if (!isLeftover(unrooted(p))) files.set(unrooted(p), b);
  const decoder = new TextDecoder();
  const read = (p: string) => decoder.decode(files.get(p));
  const paths = [...files.keys()];
  const pages = paths.filter(isMdPage).sort();
  if (!pages.length && !paths.some(isCsv)) return { ok: false, message: S.notOne };
  const left: string[] = [];
  const dirs = new Set<string>();
  for (const p of paths) for (let d = dirName(p); d && !dirs.has(d); d = dirName(d)) dirs.add(d);

  /** Whether one name in a folder, without its id, is no other's there: `Tasks` beside `Tasks 1a2b….md` and no other `Tasks …`. */
  const onlyOne = (dir: string, name: string, from: string[]) => from.filter((p) => dirName(p) === dir && stripId(p) === name).length === 1;
  /** The folder named as `named` is, else (Notion's newer exports) named so without its id, where no other has that name. */
  const idless = (named: string, from: string[]): string | null => {
    if (dirs.has(named)) return named;
    const dir = dirName(named);
    const bare = `${dir ? `${dir}/` : ''}${stripId(named)}`;
    return dirs.has(bare) && notionId(bare) === null && onlyOne(dir, stripId(named), from) ? bare : null;
  };

  // Databases, by the folder their rows are in: every row's CSV where there is one.
  const csvs = paths.filter(isCsv).sort();
  const csvNames = [...new Set(csvs.map(csvFolder))];
  const csvOf = new Map<string, string>();
  for (const p of csvs) {
    const f = idless(csvFolder(p), csvNames) ?? csvFolder(p);
    if (!csvOf.has(f) || /_all\.csv$/i.test(p)) csvOf.set(f, p);
  }
  const tables = new Map([...csvOf].map(([f, p]) => [f, readCsv(read(p))]));
  // The order of each column's dates written with slashes (0957): the one its values say, the export's or the person's,
  // who is asked where none says. Only a column of dates in one order or the other.
  const dated = new Map<string, string[]>();
  for (const [folder, t] of tables) {
    t.names.forEach((name, i) => {
      const values = t.rows.map((r) => r[i]!);
      if (i > 0 && (guessType(name, values, 'dmy').type === 'date' || guessType(name, values, 'mdy').type === 'date')) dated.set(`${folder}\n${i}`, values);
    });
  }
  const { orders, unclear } = dateOrders(dated, answered(input.answers));
  if (unclear) return { ok: false, ask: [dateQuestion(unclear, input.locale)] };

  // Every page: its title, its properties (a row's: the lines its database's columns name), its text.
  const byId = new Map<string, string>();
  for (const p of pages) byId.set(notionId(p)!, p);
  const parsed = new Map(pages.map((p) => {
    const table = tables.get(dirName(p));
    const s = splitPage(read(p), table ? new Set(table.names.slice(1)) : undefined);
    return [p, { ...s, title: s.title ?? stripId(p) }];
  }));
  const docIds = new Map(pages.map((p) => [p, newId()]));

  /** The folder of what is in a page: beside it, named as it is (else one in the same place with its id, else one named so without its id that no database has). */
  const folderOf = (page: string): string | null => {
    const same = page.slice(0, -'.md'.length);
    const id = notionId(page);
    const found = [...dirs].find((d) => dirName(d) === dirName(page) && notionId(d) === id);
    if (dirs.has(same) || found) return dirs.has(same) ? same : found!;
    const bare = idless(same, pages.map((p) => p.slice(0, -'.md'.length)));
    return bare && !csvOf.has(bare) ? bare : null;
  };
  const ownerOf = new Map<string, string>();
  for (const p of pages) {
    const f = folderOf(p);
    if (f) ownerOf.set(f, p);
  }

  // Each page's text, its links and files made Kuraa's.
  const used = new Set<string>();
  const media = new Map<string, Map<string, string>>();
  const fileIn = (page: string, path: string): string => {
    const mine = media.get(page) ?? new Map<string, string>();
    media.set(page, mine);
    if (!mine.has(path)) {
      const ext = extName(path);
      mine.set(path, `⟦f${mine.size}⟧/${slugify(baseName(path).slice(0, ext ? -ext.length : undefined)) || 'file'}${ext}`);
    }
    used.add(path);
    return mine.get(path)!;
  };
  const pageAt = (t: Target): string | null => {
    if ('url' in t) {
      const id = idInUrl(t.url);
      return id && NOTION_URL.test(t.url) ? byId.get(id) ?? null : null;
    }
    if (parsed.has(t.path)) return t.path;
    const id = extName(t.path) === '.md' ? notionId(t.path) : null;
    return id ? byId.get(id) ?? null : null;
  };
  const texts = new Map<string, string>();
  for (const page of pages) {
    texts.set(page, pageText(parsed.get(page)!.body, page, {
      link: (t) => {
        if ('path' in t && t.path === page) return null;
        const to = pageAt(t);
        if (to) return documentHref(docIds.get(to)!);
        return 'url' in t ? t.url : null;
      },
      file: (t) => ('path' in t && files.has(t.path) && !isMdPage(t.path) && !isCsv(t.path) ? fileIn(page, t.path) : null),
    }));
  }

  // ── The folder: each page, folder and database in its place.
  const documentOf = (page: string, header: Record<string, unknown> = {}): PlannedDocument => {
    const mine = media.get(page);
    return {
      kind: 'document',
      title: parsed.get(page)!.title,
      header: { [DOCUMENT_ID_FIELD]: docIds.get(page), ...header },
      body: texts.get(page) ?? '',
      media: mine ? [...mine].map(([path, name]) => ({ name, bytes: files.get(path)! })) : [],
    };
  };
  const pagesIn = (dir: string) => pages.filter((p) => dirName(p) === dir);
  const subdirsOf = (dir: string) => [...dirs].filter((d) => dirName(d) === dir).sort();
  /** Where something in a page's folder comes: where the page first links to it, else after, by title. */
  const placed = (items: { item: Planned; title: string; at: string[] }[], owner: string | null): Planned[] => {
    const links = owner ? linksIn(parsed.get(owner)!.body, owner) : [];
    const first = (at: string[]) => {
      const n = links.findIndex((t) => 'path' in t && at.some((a) => t.path === a || t.path.startsWith(`${a.replace(/\.(md|csv)$/i, '')}/`)));
      return n < 0 ? Infinity : n;
    };
    return items
      .map((x) => ({ ...x, n: first(x.at) }))
      .sort((a, b) => (a.n !== b.n ? a.n - b.n : byTitle(a, b)))
      .map((x) => x.item);
  };
  const planPage = (page: string, header?: Record<string, unknown>, after = ''): Planned => {
    const dir = folderOf(page);
    const doc = documentOf(page, header);
    if (after) doc.body = `${doc.body}${doc.body ? '\n\n' : ''}${after}`;
    const items = dir ? planDir(dir, page) : [];
    return items.length ? { kind: 'folder', title: doc.title!, items, text: doc } : doc;
  };
  /** A database: its CSV's rows, in order, each a document with its values (its page's text where it has one), as a set. */
  const planDatabase = (folder: string): PlannedFolder => {
    const csv = csvOf.get(folder);
    const title = stripId(csv ? csvFolder(csv) : folder);
    const table = tables.get(folder) ?? { names: [], rows: [] };
    const keys = new Set<string>();
    const orderOf = (at: number) => orders.get(`${folder}\n${at}`);
    const columns: (Column & { at: number })[] = table.names.slice(1).map((name, i) => ({ name, at: i + 1, key: keyFor(name, keys), ...guessType(name, table.rows.map((r) => r[i + 1]!), orderOf(i + 1)) }));
    const headerOf = (cells: (string | undefined)[]) => {
      const out: Record<string, unknown> = {};
      for (const c of columns) {
        const v = cellValue(c.type, cells[c.at] ?? '', orderOf(c.at));
        if (v !== null && !(Array.isArray(v) && !v.length)) out[c.key] = v;
      }
      return out;
    };
    /** A row's relations, for its text's end: each one's name and a link to each of its pages (1167), as its field holds their titles alone. */
    const relationsOf = (cells: (string | undefined)[]) =>
      columns.flatMap((c) => {
        const to = [...new Set(valueLinks(cells[c.at] ?? '', csv ?? `${folder}.csv`).map(pageAt))].filter((p): p is string => p !== null);
        return to.length ? [`${c.name}: ${to.map((p) => `[${parsed.get(p)!.title.replace(/([\\[\]])/g, '\\$1')}](${documentHref(docIds.get(p)!)})`).join(', ')}`] : [];
      }).join('\n\n');
    // Each row its page: the first not yet taken titled as it is, else named as it is (Notion shortens long names),
    // else titled so with a link in it said as each says it (`Ba’s words (https://…)` in the CSV, `@Ba’s words` in the page).
    const unmatched = pagesIn(folder);
    const take = (title: string): string | null => {
      const i = [
        unmatched.findIndex((p) => parsed.get(p)!.title === title),
        unmatched.findIndex((p) => stripId(p) === title),
        unmatched.findIndex((p) => title.startsWith(stripId(p))),
        unmatched.findIndex((p) => plainTitle(parsed.get(p)!.title) === plainTitle(title)),
      ].find((n) => n >= 0);
      return i === undefined ? null : unmatched.splice(i, 1)[0]!;
    };
    let nested = 0;
    const items: Planned[] = [];
    for (const row of table.rows) {
      const rowTitle = row[0] || 'Untitled';
      const page = take(rowTitle);
      const planned: Planned = page
        ? planPage(page, headerOf(row), relationsOf(row))
        : { kind: 'document', title: plainTitle(rowTitle) || 'Untitled', header: { [DOCUMENT_ID_FIELD]: newId(), ...headerOf(row) }, body: relationsOf(row), media: [] };
      if (planned.kind === 'folder') nested++;
      items.push(planned);
    }
    // Pages in its folder the CSV has no row for: their own lines of properties, read by the same columns.
    for (const page of unmatched) {
      const own = new Map(parsed.get(page)!.props);
      const cells = [undefined, ...columns.map((c) => own.get(c.name))];
      const planned = planPage(page, headerOf(cells), relationsOf(cells));
      if (planned.kind === 'folder') nested++;
      items.push(planned);
    }
    for (const sub of subdirsOf(folder)) {
      if (ownerOf.has(sub)) continue;
      const f = planLooseDir(sub);
      if (f) items.push(f);
    }
    if (nested) left.push(S.rowsWithPages(nested, title));
    return { kind: 'folder', title, items, own: [{ name: '.kuraa-set.yml', text: setFile(columns.map(({ key, name, type, options }) => ({ key, name, type, options }))) }] };
  };
  /** A folder that is no page's: a database's, or a folder of pages. */
  const planLooseDir = (dir: string): PlannedFolder | null => {
    if (csvOf.has(dir)) return planDatabase(dir);
    const items = planDir(dir, null);
    return items.length ? { kind: 'folder', title: stripId(dir), items } : null;
  };
  /** What is directly in a folder of the export, in order: its pages, its databases, and folders that are no page's. */
  const planDir = (dir: string, owner: string | null): Planned[] => {
    const out: { item: Planned; title: string; at: string[] }[] = [];
    for (const p of pagesIn(dir)) out.push({ item: planPage(p), title: parsed.get(p)!.title, at: [p] });
    for (const sub of subdirsOf(dir)) {
      if (ownerOf.has(sub) && dirName(ownerOf.get(sub)!) === dir) continue;
      const f = planLooseDir(sub);
      if (f) out.push({ item: f, title: f.title, at: [sub, ...(csvOf.has(sub) ? [csvOf.get(sub)!] : [])] });
    }
    // A database whose rows have no pages: its CSV alone.
    for (const [folder, csv] of csvOf) {
      if (dirName(csv) === dir && !dirs.has(folder)) {
        const f = planDatabase(folder);
        out.push({ item: f, title: f.title, at: [csv] });
      }
    }
    return placed(out, owner);
  };

  const top = planDir('', null);
  let root: PlannedFolder;
  if (top.length === 1 && top[0]!.kind === 'folder') root = top[0]!;
  else if (top.length === 1) root = { kind: 'folder', title: (top[0] as PlannedDocument).title ?? input.name, items: top };
  else root = { kind: 'folder', title: input.name, items: top };

  const shown = (p: string) => p.split('/').map((s, n, all) => (n < all.length - 1 ? stripId(s) : s)).join('/');
  for (const p of paths) if (!isMdPage(p) && !isCsv(p) && !used.has(p)) left.push(S.unlinked(shown(p)));
  return { ok: true, folder: root, left };
}
