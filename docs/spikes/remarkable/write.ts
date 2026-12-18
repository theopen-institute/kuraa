// Decision 0252's spike: does a reMarkable take what Kuraa writes into its pages? Strokes added and deleted,
// highlights added and deleted, typed text added, each as an edit of the page's CRDT by an author of Kuraa's own,
// never a page rewritten. Not part of the app. Run from the repository's top:
//
//   node_modules/.bin/tsx docs/spikes/remarkable/write.ts prepare   copies of the two recorded documents into Kuraa/Spike
//   node_modules/.bin/tsx docs/spikes/remarkable/write.ts show      what their pages hold now (each page kept in out/write/)
//   node_modules/.bin/tsx docs/spikes/remarkable/write.ts write     the edits below, one commit per document
//   node_modules/.bin/tsx docs/spikes/remarkable/write.ts round2    the second round, after what the first showed (below)
//   node_modules/.bin/tsx docs/spikes/remarkable/write.ts round3    the third: Kuraa's edits while the tablet makes its own offline
//   node_modules/.bin/tsx docs/spikes/remarkable/write.ts restore   each page put back as it was first kept
//   node_modules/.bin/tsx docs/spikes/remarkable/write.ts dry       the edits on the recorded files, nothing sent (out/write/dry/)
//
// It writes only to the two copies it makes in Kuraa/Spike ("Write test notebook", "Write test PDF"), made from the
// recorded test files (the owner's, with their leave: 0181). The pairing is spike.ts's (~/.config/kuraa-spike).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { remarkable, type Entry, type ItemRef, type Remarkable } from 'rmapi-js';
import { parseRm } from './node_modules/rmapi-js/dist/raw.js';
import { END_MARKER, RmScene, crdtKey, serializeRmScene, type CrdtId, type RmBlock, type RmV6Point, type SceneItem } from './node_modules/rmapi-js/dist/rm6.js';
import { describe } from './dump.ts';
import { pageRuns, rects, type Run } from './calibrate.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out', 'write');
const TOKEN = join(homedir(), '.config', 'kuraa-spike', 'remarkable-token');
const FIX = join(HERE, '..', '..', 'components', 'device-remarkable', 'test', 'fixtures');
const NOTEBOOK = { name: 'Write test notebook', dir: join(FIX, 'notebook'), id: 'b2d78592-a1cd-4a80-91f7-380e54c5f48e' };
const PDF = { name: 'Write test PDF', dir: join(FIX, 'field-note'), id: '554d7afd-2e5d-47a5-a558-8f78acaba934' };
/** Kuraa's author, as `.content` names it; the page files hold the same 16 bytes with the first three fields swapped. */
const KURAA_UUID = '4b757261-6100-4a5e-9c0d-3a7f1e2b5c61';
const KURAA_AUTHOR = 2;
const log = (...a: unknown[]) => console.log(...a);

const swapGuid = (u: string) => {
  const h = u.replace(/-/g, '');
  const rev = (s: string) => s.match(/../g)!.reverse().join('');
  const x = rev(h.slice(0, 8)) + rev(h.slice(8, 12)) + rev(h.slice(12, 16)) + h.slice(16);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
};

async function api(): Promise<Remarkable> {
  if (!existsSync(TOKEN)) throw new Error('Not paired: run spike.ts pair <code> first.');
  return remarkable(readFileSync(TOKEN, 'utf8').trim());
}

async function list(rm: Remarkable, refresh = true): Promise<Entry[]> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), 45_000)));
    const items = await Promise.race([rm.listItems(refresh || attempt > 1), limit]);
    clearTimeout(timer);
    if (items) return items;
    log(`listItems did not finish (try ${attempt}); trying again`);
  }
  throw new Error('listItems never finished in four tries');
}

async function spikeFolder(rm: Remarkable, items: Entry[]): Promise<string> {
  const kuraa = items.find((i) => i.type === 'CollectionType' && i.visibleName === 'Kuraa' && !i.parent);
  const spike = kuraa && items.find((i) => i.type === 'CollectionType' && i.visibleName === 'Spike' && i.parent === kuraa.id);
  if (!spike) throw new Error('No Kuraa/Spike folder (spike.ts send makes it).');
  return spike.id;
}

async function testDocs(rm: Remarkable) {
  const items = await list(rm);
  const folder = await spikeFolder(rm, items);
  const find = (name: string) => items.find((i) => i.type === 'DocumentType' && i.visibleName === name && i.parent === folder);
  return { folder, notebook: find(NOTEBOOK.name), pdf: find(PDF.name) };
}

// --- prepare ----------------------------------------------------------------------------------------

async function prepare() {
  const rm = await api();
  const JSZip = createRequire(import.meta.resolve('rmapi-js'))('jszip');
  const docs = await testDocs(rm);
  for (const [doc, have] of [[NOTEBOOK, docs.notebook], [PDF, docs.pdf]] as const) {
    if (have) {
      log(`"${doc.name}" is there already (${have.id}).`);
      continue;
    }
    const zip = new JSZip();
    const add = (dir: string, prefix: string) => {
      for (const f of readdirSync(dir, { withFileTypes: true })) {
        if (f.isDirectory()) add(join(dir, f.name), `${prefix}${f.name}/`);
        else if (f.name.startsWith(doc.id)) zip.file(`${prefix}${f.name}`, readFileSync(join(dir, f.name)));
        else if (prefix) zip.file(`${prefix}${f.name}`, readFileSync(join(dir, f.name)));
      }
    };
    add(doc.dir, '');
    const buffer = await zip.generateAsync({ type: 'uint8array' });
    const ref = await rm.putDocumentArchive(buffer, { parent: docs.folder, visibleName: doc.name, refresh: true });
    log(`Copied "${doc.name}" into Kuraa/Spike (${ref.id}).`);
  }
  log('Now sync the tablet and open both, so the tablet has them as its own; then run `show`.');
}

// --- show -------------------------------------------------------------------------------------------

async function pagesOf(rm: Remarkable, ref: ItemRef) {
  const content = (await rm.getContent(ref)) as { cPages?: { pages: { id: string; redir?: { value: number } }[]; uuids?: { first: string; second: number }[] } };
  const pages = content.cPages?.pages ?? [];
  const out: { id: string; redir?: number; bytes?: Uint8Array }[] = [];
  for (const p of pages) {
    const page = await rm.getRmPage(ref, p.id);
    out.push({ id: p.id, redir: p.redir?.value, bytes: page && page.version === 6 ? serializeRmScene(page) : undefined });
  }
  return { content, pages: out };
}

async function show() {
  const rm = await api();
  const docs = await testDocs(rm);
  for (const [doc, entry] of [[NOTEBOOK, docs.notebook], [PDF, docs.pdf]] as const) {
    if (!entry) {
      log(`"${doc.name}" is not there: run prepare.`);
      continue;
    }
    const { content, pages } = await pagesOf(rm, entry);
    log(`\n=== ${doc.name} (${entry.id}) authors in .content: ${JSON.stringify(content.cPages?.uuids)}`);
    const dir = join(OUT, doc.name.replace(/ /g, '-'));
    mkdirSync(dir, { recursive: true });
    for (const p of pages) {
      log(`\n--- page ${p.id.slice(0, 8)} ${p.redir === undefined ? '(not of the PDF)' : `PDF page ${p.redir + 1}`}`);
      if (!p.bytes) {
        log('(no .rm file)');
        continue;
      }
      const first = join(dir, `${p.id}.first.rm`);
      if (!existsSync(first)) writeFileSync(first, p.bytes);
      writeFileSync(join(dir, `${p.id}.${Date.now()}.rm`), p.bytes);
      const scene = parseRm(p.bytes);
      if (scene.version === 6) for (const b of scene.blocks) log(describe(b).slice(0, 220));
    }
  }
}

// --- write ------------------------------------------------------------------------------------------

/**
 * Ids for what Kuraa adds to one page: its author, counters above any on the page, whoever's (a Lamport clock). The
 * first round counted from Kuraa's own alone, and the tablet dropped every stroke or highlight whose counter was below
 * its left neighbour's (typed text it kept).
 */
function minter(blocks: readonly RmBlock[]) {
  let max = 0;
  const see = (id: CrdtId | undefined) => {
    if (id && id.counter < 2 ** 40) max = Math.max(max, id.counter);
  };
  for (const b of blocks) {
    if ('item' in b) see(b.item.itemId);
    if (b.type === 'rootText') for (const i of b.text.items) see({ authorId: i.itemId.authorId, counter: i.itemId.counter + (typeof i.value === 'string' ? i.value.length - 1 : 0) });
    if (b.type === 'treeNode') see(b.nodeId);
    if (b.type === 'sceneTree') see(b.treeId);
    if (b.type === 'rootText') for (const st of b.text.styles.values()) see(st.timestamp);
  }
  return (n = 1): CrdtId => {
    const id = { authorId: KURAA_AUTHOR, counter: max + 1 };
    max += n;
    return id;
  };
}

const common = (minVersion: number, currentVersion: number) => ({ reserved: 0, minVersion, currentVersion, extraData: new Uint8Array() });

/** The last item's id in a group's sequence, to add after it. */
function lastIn(blocks: readonly RmBlock[], parent: CrdtId): CrdtId {
  let last = END_MARKER;
  for (const b of blocks) if ('parentId' in b && 'item' in b && crdtKey(b.parentId) === crdtKey(parent)) last = b.item.itemId;
  return last;
}

function points(path: [number, number][], pressure = 110): RmV6Point[] {
  const out: RmV6Point[] = [];
  for (let s = 0; s + 1 < path.length; s++) {
    const [x0, y0] = path[s]!, [x1, y1] = path[s + 1]!;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
    const dir = Math.round(((Math.atan2(y1 - y0, x1 - x0) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * 255);
    for (let i = 0; i < n; i++) out.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n, speed: 4, width: 8, direction: dir, pressure });
  }
  const [x, y] = path[path.length - 1]!;
  out.push({ x, y, speed: 0, width: 8, direction: out[out.length - 1]?.direction ?? 0, pressure });
  return out;
}

const circle = (cx: number, cy: number, rx: number, ry: number): [number, number][] =>
  Array.from({ length: 49 }, (_, i) => [cx + rx * Math.cos((i / 48) * 2 * Math.PI), cy + ry * Math.sin((i / 48) * 2 * Math.PI)]);

class PageEdit {
  blocks: RmBlock[];
  mint: (n?: number) => CrdtId;
  done: string[] = [];
  constructor(blocks: readonly RmBlock[]) {
    this.blocks = structuredClone([...blocks]) as RmBlock[];
    this.mint = minter(this.blocks);
    const authors = this.blocks.find((b) => b.type === 'authorIds');
    if (authors?.type === 'authorIds') authors.authors.set(KURAA_AUTHOR, swapGuid(KURAA_UUID));
    else this.blocks.unshift({ type: 'authorIds', ...common(1, 1), authors: new Map([[KURAA_AUTHOR, swapGuid(KURAA_UUID)]]) });
  }

  stroke(parent: CrdtId, path: [number, number][], what: string, tool = 15, color = 0) {
    const item: SceneItem<never> = { itemId: this.mint(), leftId: lastIn(this.blocks, parent), rightId: END_MARKER, deletedLength: 0, value: undefined as never };
    this.blocks.push({
      type: 'sceneLineItem', ...common(2, 2), parentId: parent,
      item: { ...item, value: { tool: tool as never, color: color as never, thicknessScale: 1, startingLength: 0, points: points(path), timestampId: { authorId: 0, counter: 1 } } },
    });
    this.done.push(`added a stroke (${what}) as ${crdtKey(item.itemId)} in ${crdtKey(parent)} after ${crdtKey(item.leftId)}`);
  }

  highlight(parent: CrdtId, text: string, start: number | undefined, rectangles: { x: number; y: number; w: number; h: number }[], color = 3) {
    const itemId = this.mint();
    this.blocks.push({
      type: 'sceneGlyphItem', ...common(1, 1), parentId: parent,
      item: { itemId, leftId: lastIn(this.blocks, parent), rightId: END_MARKER, deletedLength: 0, value: { start, length: text.length, color: color as never, text, rectangles } },
    });
    this.done.push(`added a highlight "${text}" as ${crdtKey(itemId)} after ${crdtKey(lastIn(this.blocks.slice(0, -1), parent))}, start ${start ?? 'left out'} (${rectangles.length} rectangle(s))`);
  }

  /** Deleted as the tablet deletes: the item kept in its place in the sequence, with no value and a deleted length of one. */
  remove(id: string) {
    const b = this.blocks.find((x) => 'item' in x && crdtKey(x.item.itemId) === id);
    if (!b || !('item' in b) || b.item.value === undefined) throw new Error(`no live item ${id}`);
    (b.item as SceneItem<unknown>).value = undefined;
    b.item.deletedLength = 1;
    this.done.push(`deleted ${b.type === 'sceneGlyphItem' ? 'the highlight' : 'the stroke'} ${id}`);
  }

  appendText(text: string) {
    const root = this.blocks.find((b) => b.type === 'rootText');
    if (root?.type !== 'rootText') throw new Error('no typed text on this page');
    const items = root.text.items;
    // The last live character: the end of the last item that has text.
    let left = END_MARKER;
    for (const i of items) if (typeof i.value === 'string' && i.value.length) left = { authorId: i.itemId.authorId, counter: i.itemId.counter + i.value.length - 1 };
    const itemId = this.mint(text.length);
    items.push({ itemId, leftId: left, rightId: END_MARKER, deletedLength: 0, value: text });
    const info = this.blocks.find((b) => b.type === 'pageInfo');
    if (info?.type === 'pageInfo') info.textCharsCount += text.length;
    this.done.push(`added typed text ${JSON.stringify(text)} as ${crdtKey(itemId)} after ${crdtKey(left)}`);
  }

  scene(): RmScene {
    const scene = new RmScene(this.blocks);
    const back = parseRm(serializeRmScene(scene));
    if (back.version !== 6) throw new Error('did not come back as version 6');
    return scene;
  }
}

/** A page of its own for a PDF page the tablet has no file for: the skeleton the tablet writes, with Kuraa's author. */
function freshPage(skeletonFrom: readonly RmBlock[]): RmBlock[] {
  const keep = new Set(['authorIds', 'migrationInfo', 'pageInfo', 'sceneInfo']);
  const out = structuredClone(skeletonFrom.filter((b) => keep.has(b.type))) as RmBlock[];
  for (const b of out) if (b.type === 'pageInfo') Object.assign(b, { loadsCount: 0, mergesCount: 0, textCharsCount: 0, textLinesCount: 0 });
  const id = (authorId: number, counter: number) => ({ authorId, counter });
  const lww = <T>(value: T, ts = id(0, 0)) => ({ timestamp: ts, value });
  out.push(
    { type: 'sceneTree', ...common(1, 1), treeId: id(0, 11), nodeId: id(0, 0), isUpdate: true, parentId: id(0, 1) },
    { type: 'treeNode', ...common(1, 2), nodeId: id(0, 1), label: lww(''), visible: lww(true) },
    { type: 'treeNode', ...common(1, 2), nodeId: id(0, 11), label: lww('Layer 1', id(0, 12)), visible: lww(true) },
    { type: 'sceneGroupItem', ...common(1, 1), parentId: id(0, 1), item: { itemId: id(0, 13), leftId: END_MARKER, rightId: END_MARKER, deletedLength: 0, value: id(0, 11) } },
  );
  return out;
}

/** A phrase of a PDF page: its offset as near as pdf.js gives the tablet's (lines ended by two characters) and its rectangles, one per line. */
function phrase(runs: Run[], text: string, width: number, words: string) {
  const at = text.indexOf(words);
  if (at < 0) throw new Error(`"${words}" not on the page`);
  const lineBreaksBefore = (text.slice(0, at).match(/\n/g) ?? []).length;
  const byLine = new Map<number, { x: number; y: number; w: number; h: number }>();
  for (const r of rects(runs, at, words.length, width)) {
    const key = Math.round(r.y);
    const had = byLine.get(key);
    if (!had) byLine.set(key, { ...r });
    else {
      const x1 = Math.max(had.x + had.w, r.x + r.w);
      had.x = Math.min(had.x, r.x);
      had.w = x1 - had.x;
    }
  }
  return { start: at + lineBreaksBefore, rectangles: [...byLine.values()] };
}

type Pages = Awaited<ReturnType<typeof pagesOf>>['pages'];
const LAYER = { authorId: 0, counter: 11 };

/** The notebook: typed text, a stroke of its own, one in a group anchored to its text, one deleted. */
function editNotebook(pages: Pages): Map<string, PageEdit> {
  const p = pages[0]!;
  const before = parseRm(p.bytes!);
  if (before.version !== 6) throw new Error('not v6');
  const e = new PageEdit(before.blocks);
  e.appendText('Added from Kuraa.\n');
  e.stroke(LAYER, [[-450, 1350], [-150, 1350], [-150, 1500], [-450, 1500], [-450, 1350]], 'a box under the text, in Layer 1, anchored to nothing');
  const groups = e.blocks.filter((b) => b.type === 'treeNode' && b.anchor);
  const lastGroup = groups[groups.length - 1];
  if (lastGroup?.type === 'treeNode') {
    const tablets = e.blocks.filter((b) => b.type === 'sceneLineItem' && b.item.value && crdtKey(b.parentId) === crdtKey(lastGroup.nodeId));
    e.remove(crdtKey(tablets[tablets.length - 1]!.item.itemId)); // the last stroke the tablet drew there
    e.stroke(lastGroup.nodeId, [[680, 195], [800, 195]], `an underline in the anchored group ${crdtKey(lastGroup.nodeId)}`);
  }
  return new Map([[p.id, e]]);
}

/**
 * The PDF: on page 1 a highlight and a stroke added, a stroke and a highlight deleted; on page 2, which has no page
 * file yet, a highlight and a stroke in one made for it.
 */
async function editPdf(pages: Pages, pdf: Uint8Array): Promise<Map<string, PageEdit>> {
  const edits = new Map<string, PageEdit>();
  const p1 = pages.find((p) => p.redir === 0)!;
  const s1 = parseRm(p1.bytes!);
  if (s1.version !== 6) throw new Error('not v6');
  const e1 = new PageEdit(s1.blocks);
  {
    const { runs, text, width } = await pageRuns(pdf, 0);
    const lines = e1.blocks.filter((b) => b.type === 'sceneLineItem' && b.item.value);
    const shortest = lines.reduce((a, b) => ((b.item.value as { points: unknown[] }).points.length < (a.item.value as { points: unknown[] }).points.length ? b : a));
    e1.remove(crdtKey(shortest.item.itemId));
    const glyph = e1.blocks.find((b) => b.type === 'sceneGlyphItem' && b.item.value?.text.startsWith('reached the affluent'));
    if (glyph) e1.remove(crdtKey(glyph.item.itemId));
    const h = phrase(runs, text, width, 'Nobody came for three days.');
    e1.highlight(LAYER, 'Nobody came for three days.', h.start, h.rectangles);
    e1.stroke(LAYER, circle(-900, 450, 40, 120), 'an oval in the left margin');
  }
  edits.set(p1.id, e1);
  const p2 = pages.find((p) => p.redir === 1);
  if (p2 && !p2.bytes) {
    const e2 = new PageEdit(freshPage(s1.blocks));
    const { runs, text, width } = await pageRuns(pdf, 1);
    const words = text.split('\n').map((l) => l.replace(/^[^\p{L}]+/u, '').trim()).find((l) => l.split(/\s+/).length >= 6)?.split(/\s+/).slice(0, 6).join(' ');
    if (words) {
      const h = phrase(runs, text, width, words);
      e2.highlight(LAYER, words, h.start, h.rectangles, 4);
    }
    e2.stroke(LAYER, [[-900, 300], [-900, 600]], 'a line in the left margin');
    edits.set(p2.id, e2);
  } else log('PDF page 2 has a page file already: its fresh-page case not tried.');
  return edits;
}

async function write() {
  const rm = await api();
  const docs = await testDocs(rm);
  if (!docs.notebook || !docs.pdf) throw new Error('Run prepare first.');
  {
    const { content, pages } = await pagesOf(rm, docs.notebook);
    await commit(rm, docs.notebook, content, editNotebook(pages), NOTEBOOK.name);
  }
  {
    const { content, pages } = await pagesOf(rm, docs.pdf);
    await commit(rm, docs.pdf, content, await editPdf(pages, await rm.getPdf(docs.pdf)), PDF.name);
  }
  log('\nNow sync the tablet and look (see what to check in the chat); then run `show` to see what the tablet made of it.');
}

/**
 * The second round, on the pages as the tablet saved them after the first, with counters above the page's (the
 * minter): the notebook's two strokes again; and on the PDF's first page three highlights, to tell whether the tablet
 * checks a highlight's offset: one with the offset estimated as the first round did (its first-round twin was dropped),
 * one on the page's third line where the estimate is exact (lines counted as two characters each), one with none.
 */
async function round2() {
  const rm = await api();
  const docs = await testDocs(rm);
  if (!docs.notebook || !docs.pdf) throw new Error('Run prepare first.');
  {
    const { content, pages } = await pagesOf(rm, docs.notebook);
    const p = pages[0]!;
    const before = parseRm(p.bytes!);
    if (before.version !== 6) throw new Error('not v6');
    const e = new PageEdit(before.blocks);
    e.stroke(LAYER, [[-450, 1350], [-150, 1350], [-150, 1500], [-450, 1500], [-450, 1350]], 'the box again, in Layer 1');
    const groups = e.blocks.filter((b) => b.type === 'treeNode' && b.anchor);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup?.type === 'treeNode') e.stroke(lastGroup.nodeId, [[680, 195], [800, 195]], `the underline again, in ${crdtKey(lastGroup.nodeId)}`);
    await commit(rm, docs.notebook, content, new Map([[p.id, e]]), NOTEBOOK.name);
  }
  {
    const { content, pages } = await pagesOf(rm, docs.pdf);
    const pdf = await rm.getPdf(docs.pdf);
    const p1 = pages.find((p) => p.redir === 0)!;
    const s1 = parseRm(p1.bytes!);
    if (s1.version !== 6) throw new Error('not v6');
    const e1 = new PageEdit(s1.blocks);
    const { runs, text, width } = await pageRuns(pdf, 0);
    for (const [words, keepStart] of [['Nobody came for three days.', true], ['What people said', true], ['Three themes run through every interview:', false]] as const) {
      const h = phrase(runs, text, width, words);
      e1.highlight(LAYER, words, keepStart ? h.start : undefined, h.rectangles);
    }
    await commit(rm, docs.pdf, content, new Map([[p1.id, e1]]), PDF.name);
  }
  log('\nNow sync the tablet and look; then run `show`.');
}

/**
 * The third round, while the tablet is offline with edits of its own to the notebook (a word written, a word typed):
 * Kuraa adds a line of text and a stroke to the page as the cloud has it; the tablet, back online, has both to merge.
 */
async function round3() {
  const rm = await api();
  const docs = await testDocs(rm);
  if (!docs.notebook) throw new Error('Run prepare first.');
  const { content, pages } = await pagesOf(rm, docs.notebook);
  const p = pages[0]!;
  const before = parseRm(p.bytes!);
  if (before.version !== 6) throw new Error('not v6');
  const e = new PageEdit(before.blocks);
  e.appendText('Kuraa, while the tablet was offline.\n');
  e.stroke(LAYER, [[150, 1350], [450, 1500], [450, 1350], [150, 1500]], 'a bow tie at the lower right, in Layer 1');
  await commit(rm, docs.notebook, content, new Map([[p.id, e]]), NOTEBOOK.name);
  log('\nNow bring the tablet back online and sync; then run `show`.');
}

/** The same edits on the recorded files, nothing sent: each page as it would be written, and read back. */
async function dry() {
  for (const doc of [NOTEBOOK, PDF]) {
    const content = JSON.parse(readFileSync(join(doc.dir, `${doc.id}.content`), 'utf8'));
    const pages: Pages = content.cPages.pages.map((p: { id: string; redir?: { value: number } }) => {
      const f = join(doc.dir, doc.id, `${p.id}.rm`);
      return { id: p.id, redir: p.redir?.value, bytes: existsSync(f) ? new Uint8Array(readFileSync(f)) : undefined };
    });
    const edits = doc === NOTEBOOK ? editNotebook(pages) : await editPdf(pages, new Uint8Array(readFileSync(join(doc.dir, `${doc.id}.pdf`))));
    const dir = join(OUT, 'dry', doc.name.replace(/ /g, '-'));
    mkdirSync(dir, { recursive: true });
    for (const [id, e] of edits) {
      log(`\n=== ${doc.name} page ${id.slice(0, 8)}`);
      for (const d of e.done) log(`  ${d}`);
      const bytes = serializeRmScene(e.scene());
      writeFileSync(join(dir, `${id}.rm`), bytes);
      const back = parseRm(bytes);
      if (back.version !== 6) continue;
      for (const b of back.blocks) {
        const line = describe(b);
        if (/^(authorIds|pageInfo|rootText)|2:|del [1-9]/.test(line)) log(`  ${line.slice(0, 260)}`);
      }
      log(`  read back: ${back.strokes().length} live strokes, text ${JSON.stringify(back.text()?.items.map((i) => i.value).filter((v) => typeof v === 'string').join(''))}`);
    }
  }
}

async function commit(rm: Remarkable, entry: ItemRef, content: Awaited<ReturnType<typeof pagesOf>>['content'], edits: Map<string, PageEdit>, name: string) {
  log(`\n=== ${name}`);
  for (const [id, e] of edits) for (const d of e.done) log(`  page ${id.slice(0, 8)}: ${d}`);
  let ref: ItemRef = entry;
  const uuids = content.cPages?.uuids ?? [];
  if (!uuids.some((u) => u.second === KURAA_AUTHOR)) {
    const cPages = { ...content.cPages!, uuids: [...uuids, { first: KURAA_UUID, second: KURAA_AUTHOR }] };
    ref = await rm.updateDocument(ref, { cPages } as never, true);
    log(`  Kuraa's author added to the document's authors (.content)`);
  }
  ref = await rm.putRmPages(ref, new Map([...edits].map(([id, e]) => [id, e.scene()])), true);
  log(`  written (${ref.hash.slice(0, 12)}…)`);
}

// --- restore ----------------------------------------------------------------------------------------

async function restore() {
  const rm = await api();
  const docs = await testDocs(rm);
  for (const [doc, entry] of [[NOTEBOOK, docs.notebook], [PDF, docs.pdf]] as const) {
    if (!entry) continue;
    const dir = join(OUT, doc.name.replace(/ /g, '-'));
    if (!existsSync(dir)) continue;
    const pages = new Map<string, RmScene>();
    for (const f of readdirSync(dir)) {
      const m = f.match(/^(.+)\.first\.rm$/);
      if (!m) continue;
      const page = parseRm(new Uint8Array(readFileSync(join(dir, f))));
      if (page.version === 6) pages.set(m[1]!, page);
    }
    if (pages.size) {
      await rm.putRmPages(entry, pages, true);
      log(`"${doc.name}": ${pages.size} page(s) put back as first kept.`);
    }
  }
}

const cmd = process.argv[2];
const run = { prepare, show, write, round2, round3, restore, dry }[cmd as 'show'];
if (!run) {
  log('prepare | show | write | round2 | round3 | restore | dry');
  process.exit(1);
}
await run();
