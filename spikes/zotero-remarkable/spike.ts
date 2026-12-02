// A spike for linking a Zotero attachment to its PDF on a reMarkable, one way: marks made on the tablet written to
// Zotero as its own annotations. Not part of the app. Run from the repository's top, in this order:
//
//   node_modules/.bin/tsx spikes/zotero-remarkable/spike.ts read         reads the tablet only: finds the field note, its marks, places them
//   node_modules/.bin/tsx spikes/zotero-remarkable/spike.ts zotero-add   adds a test item with that PDF to My Library (tagged kuraa-spike)
//   node_modules/.bin/tsx spikes/zotero-remarkable/spike.ts tablet-send  sends Zotero's copy of the PDF to Kuraa/Zotero, reads it back, compares
//   node_modules/.bin/tsx spikes/zotero-remarkable/spike.ts annotate     the marks as annotations on the test item; again; an update; a stale one
//   node_modules/.bin/tsx spikes/zotero-remarkable/spike.ts check        the test item's annotations as Zotero has them, and what it says was deleted
//   node_modules/.bin/tsx spikes/zotero-remarkable/spike.ts cleanup      deletes the test item, its attachment and annotations from Zotero
//
// Credentials: Kuraa's own on this computer (~/.kuraa/references/zotero.json, ~/.kuraa/devices/remarkable.json), never
// printed or written anywhere. On the tablet it only adds, inside the Kuraa folder. In Zotero it writes only the test
// item and what is under it. What it reads goes to spikes/zotero-remarkable/out/, which git ignores (the owner's marks).
/* eslint-disable @typescript-eslint/no-explicit-any -- a spike: pdf.js's fonts and pages, and Zotero's answers, as they come */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crdtKey, remarkable, rmBrushes, rmColors } from '../../packages/device-remarkable/node_modules/rmapi-js/dist/index.js';
import { DPI, KuraaFolder, strokesOf, type Stroke } from '../../packages/device-remarkable/src/index.ts';
import { getDocument, OPS } from '../../packages/format-pdf/node_modules/pdfjs-dist/legacy/build/pdf.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
mkdirSync(join(OUT, 'folder'), { recursive: true, mode: 0o700 });
const log = (...a: unknown[]) => console.log(...a);
const TITLE = 'A Field Note on Flooded Councils';
const K = DPI / 72; // tablet units to a PDF point
const md5 = (b: Uint8Array) => createHash('md5').update(b).digest('hex');
const credential = (file: string) => (JSON.parse(readFileSync(join(homedir(), '.kuraa', file), 'utf8')) as { credential: string }).credential;
const save = (name: string, v: unknown) => writeFileSync(join(OUT, name), typeof v === 'string' ? v : JSON.stringify(v, null, 2), { mode: 0o600 });
const load = <T>(name: string): T => JSON.parse(readFileSync(join(OUT, name), 'utf8')) as T;

// --- reMarkable --------------------------------------------------------------------------------------------------

type Remarkable = Awaited<ReturnType<typeof remarkable>>;
let made: Promise<Remarkable> | null = null;
const rm = () => (made ??= remarkable(credential('devices/remarkable.json'), {
  maxCachedBytes: 256 * 1024,
  ...(existsSync(join(OUT, 'cloud.json')) ? { cache: readFileSync(join(OUT, 'cloud.json'), 'utf8') } : {}),
}));
const keepCache = async () => save('cloud.json', (await rm()).dumpCache());
const folder = async () => new KuraaFolder(await rm() as never, join(OUT, 'folder'));

interface TabletRect { x: number; y: number; w: number; h: number }
interface Highlight { id: string; pageIndex: number; text: string; colour: string; start?: number; length: number; rects: TabletRect[] }
interface Ink { id: string; pageIndex: number; strokes: Stroke[] }

/** The page's marks as the tablet keeps them: highlights with their rectangles, ink grouped as Kuraa groups it. */
async function marksOf(ref: { id: string; hash: string }) {
  const a = await rm();
  const content = await a.getContent(ref) as { cPages?: { pages?: { id: string; redir?: { value: number }; deleted?: { value: number } }[] } };
  const pages = await a.getRmPages(ref);
  const highlights: Highlight[] = [];
  const inks: Ink[] = [];
  const notSent: string[] = [];
  for (const p of content.cPages?.pages ?? []) {
    if (p.deleted?.value) continue;
    const page = pages.get(p.id) as { version: number; blocks: { type: string; item?: { itemId: never; deletedLength: number; value?: { text: string; color: number; start?: number; length: number; rectangles: TabletRect[] } } }[] } | undefined;
    if (!page || page.version !== 6) continue;
    const fragments: Highlight[] = [];
    for (const b of page.blocks) {
      if (b.type !== 'sceneGlyphItem' || !b.item?.value || b.item.deletedLength) continue;
      const g = b.item.value;
      if (!g.text.trim()) continue;
      fragments.push({ id: `${p.id}:${crdtKey(b.item.itemId)}`, pageIndex: p.redir?.value ?? -1, text: g.text, colour: rmColors[g.color as keyof typeof rmColors] ?? 'yellow', ...(g.start !== undefined ? { start: g.start } : {}), length: g.length, rects: g.rectangles });
    }
    const strokes = strokesOf(page.blocks as never).filter((s) => !s.anchored && s.points.length && !/eraser|eraseArea/i.test(String(rmBrushes[s.tool as keyof typeof rmBrushes] ?? '')));
    if (typeof p.redir?.value !== 'number') {
      if (fragments.length || strokes.length) notSent.push(`page ${p.id}: added on the tablet, no page of the PDF (${fragments.length} highlights, ${strokes.length} strokes)`);
      continue;
    }
    highlights.push(...joined(fragments));
    inks.push(...grouped(strokes).map((set) => ({ id: `${p.id}:${set[0]!.id}`, pageIndex: p.redir!.value, strokes: set })));
  }
  return { highlights, inks, notSent };
}

/** As the component's `joined`, but a passage keeps every line's rectangles. */
function joined(fragments: Highlight[]): Highlight[] {
  const placed = fragments.every((f) => f.start !== undefined) ? [...fragments].sort((a, b) => a.start! - b.start!) : fragments;
  const out: Highlight[] = [];
  for (const f of placed) {
    const last = out[out.length - 1];
    if (last && last.colour === f.colour && last.start !== undefined && f.start !== undefined && f.start >= last.start + last.length - 1 && f.start <= last.start + last.length + 3) {
      out[out.length - 1] = { ...last, text: `${last.text.trimEnd()} ${f.text.trimStart()}`, length: f.start + f.length - last.start, rects: [...last.rects, ...f.rects] };
    } else out.push({ ...f, rects: [...f.rects] });
  }
  return out;
}

/** As ink.ts's `inkMarks` groups strokes: those within about 4 mm of one another, chained, are one mark. */
function grouped(strokes: Stroke[]): Stroke[][] {
  const NEAR = 36;
  const box = (s: Stroke) => ({ x0: Math.min(...s.points.map((p) => p.x)), y0: Math.min(...s.points.map((p) => p.y)), x1: Math.max(...s.points.map((p) => p.x)), y1: Math.max(...s.points.map((p) => p.y)) });
  const boxes = strokes.map(box);
  const group = strokes.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i]!)));
  for (let i = 0; i < strokes.length; i++) {
    for (let j = i + 1; j < strokes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      if (a.x0 - NEAR <= b.x1 && b.x0 - NEAR <= a.x1 && a.y0 - NEAR <= b.y1 && b.y0 - NEAR <= a.y1) group[find(i)] = find(j);
    }
  }
  const sets = new Map<number, Stroke[]>();
  strokes.forEach((s, i) => sets.set(find(i), [...(sets.get(find(i)) ?? []), s]));
  return [...sets.values()];
}

// --- The PDF -----------------------------------------------------------------------------------------------------

interface Char { c: string; x: number; y: number; offset: number }
interface PdfPage { view: number[]; label: string; chars: Char[]; text: string }

/** Each page's box, label and characters (each where pdf.js says its item is, split evenly across the item). */
async function pdfPages(bytes: Uint8Array): Promise<PdfPage[]> {
  const doc = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: true }).promise;
  const labels = await doc.getPageLabels().catch(() => null);
  const out: PdfPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const chars: Char[] = [];
    let text = '';
    for (const it of tc.items as { str?: string; transform: number[]; width: number; height: number; hasEOL?: boolean }[]) {
      if (typeof it.str !== 'string') continue;
      for (let j = 0; j < it.str.length; j++) {
        chars.push({ c: it.str[j]!, x: it.transform[4]! + (it.width * (j + 0.5)) / it.str.length, y: it.transform[5]! + it.height * 0.35, offset: text.length + j });
      }
      text += it.str + (it.hasEOL ? '\n' : '');
    }
    out.push({ view: [...page.view], label: labels?.[i - 1] ?? String(i), chars, text });
  }
  return out;
}

/** A point in tablet units (from the page's top centre) to PDF user space (from its bottom left, y up). */
const toPdf = (page: PdfPage, x: number, y: number): [number, number] => {
  const [x0, , x1, y1] = page.view as [number, number, number, number];
  return [x0 + (x1 - x0) / 2 + x / K, y1 - y / K];
};
const rectToPdf = (page: PdfPage, r: TabletRect): [number, number, number, number] => {
  const [l, t] = toPdf(page, r.x, r.y);
  const [rr, b] = toPdf(page, r.x + r.w, r.y + r.h);
  return [l, b, rr, t].map((n) => Math.round(n * 1000) / 1000) as [number, number, number, number];
};
const inside = (ch: Char, [l, b, r, t]: number[], pad = 0) => ch.x >= l! - pad && ch.x <= r! + pad && ch.y >= b! - pad && ch.y <= t! + pad;
const squash = (s: string) => s.replace(/[\s­-]+/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").toLowerCase();

const ZOTERO_COLOURS: Record<string, string> = {
  yellow: '#ffd400', highlight: '#ffd400', yellow2: '#ffd400', green: '#5fb236', green2: '#5fb236', pink: '#e56eee', magenta: '#e56eee',
  blue: '#2ea8e5', cyan: '#2ea8e5', red: '#ff6666', gray: '#aaaaaa', grayOverlap: '#aaaaaa', black: '#000000', white: '#aaaaaa',
};
const pad = (n: number, w: number) => String(Math.max(0, Math.floor(n))).padStart(w, '0');

/** A mark's Zotero key, made from its id on the tablet: eight of Zotero's own characters. */
function keyOf(markId: string): string {
  const A = '23456789ABCDEFGHIJKLMNPQRSTUVWXYZ';
  const h = createHash('sha256').update(`kuraa:remarkable:${markId}`).digest();
  let k = '';
  for (let i = 0; i < 8; i++) k += A[h[i]! % A.length];
  return k;
}

// --- Zotero ------------------------------------------------------------------------------------------------------

const ZOTERO = 'https://api.zotero.org';
const zoteroKey = () => credential('references/zotero.json');
const LIB = (() => {
  const v = JSON.parse(readFileSync(join(homedir(), '.kuraa', 'references', 'zotero.json'), 'utf8')) as { account: { libraries: { id: string; name: string; write: boolean }[] } };
  const mine = v.account.libraries.find((l) => l.id.startsWith('users/') && l.write);
  if (!mine) throw new Error('No library of your own this key may write to.');
  return `/${mine.id}`;
})();

async function z(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const json = body !== undefined && typeof body !== 'string';
  const r = await fetch(ZOTERO + path, {
    method,
    redirect: 'manual',
    headers: { 'Zotero-API-Key': zoteroKey(), 'Zotero-API-Version': '3', ...(json ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body !== undefined ? { body: json ? JSON.stringify(body) : (body as string) } : {}),
  });
  const text = await r.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch { /* text */ }
  return { status: r.status, version: Number(r.headers.get('last-modified-version') ?? NaN), location: r.headers.get('location'), json: parsed as any };
}

/** An attachment's file from Zotero: its redirect followed without the key, which goes to Zotero alone. */
async function zoteroFile(att: string): Promise<Uint8Array> {
  const r = await z('GET', `${LIB}/items/${att}/file`);
  if (r.status !== 302 || !r.location) throw new Error(`Zotero answered ${r.status} for the file: ${JSON.stringify(r.json)}`);
  const f = await fetch(r.location);
  if (!f.ok) throw new Error(`The file's address answered ${f.status}`);
  return new Uint8Array(await f.arrayBuffer());
}

interface State { item?: string; att?: string; md5?: string; sent?: { id: string; version: string }; annotated?: { version: number; keys: string[] } }
const state = (): State => (existsSync(join(OUT, 'state.json')) ? load<State>('state.json') : {});

// --- Steps -------------------------------------------------------------------------------------------------------

async function read() {
  const f = await folder();
  const docs = (await f.documents()).filter((d) => d.format === 'pdf' && d.name.includes('Field Note'));
  await keepCache();
  if (!docs.length) throw new Error('No PDF named like the field note in the Kuraa folder.');
  log(`Field notes in the Kuraa folder: ${docs.length}`);
  let best: { doc: (typeof docs)[number]; marks: Awaited<ReturnType<typeof marksOf>> } | null = null;
  for (const doc of docs) {
    const marks = await marksOf({ id: doc.id, hash: doc.version });
    log(`  ${[...doc.folder, doc.name].join(' / ')} (${doc.id.slice(0, 8)}): ${marks.highlights.length} highlights, ${marks.inks.length} ink marks${marks.notSent.length ? `, ${marks.notSent.length} pages added` : ''}`);
    const n = marks.highlights.length + marks.inks.length;
    if (!best || n > best.marks.highlights.length + best.marks.inks.length) best = { doc, marks };
  }
  const { doc, marks } = best!;
  log(`\nUsing ${doc.name} (${doc.id.slice(0, 8)}).`);
  const bytes = await f.fileOf(doc);
  writeFileSync(join(OUT, 'tablet.pdf'), bytes, { mode: 0o600 });
  log(`Its PDF: ${bytes.length} bytes, MD5 ${md5(bytes)}`);
  const pages = await pdfPages(bytes);
  log(`Pages: ${pages.length}; first page's box ${pages[0]!.view.join(' ')} (points), label ${pages[0]!.label}`);

  const annotations: any[] = [];
  log('\nHighlights: does the PDF have, under the rectangles placed in it, the words the tablet says were highlighted?');
  for (const h of marks.highlights) {
    const page = pages[h.pageIndex];
    if (!page) { log(`  ✗ ${h.id}: page ${h.pageIndex} is not in the PDF`); continue; }
    const rects = h.rects.map((r) => rectToPdf(page, r));
    const under = page.chars.filter((ch) => rects.some((r) => inside(ch, r)));
    const found = under.map((c) => c.c).join('');
    const ok = squash(found) === squash(h.text);
    const near = !ok && (squash(found).includes(squash(h.text)) || squash(h.text).includes(squash(found)));
    log(`  ${ok ? '✓' : near ? '~' : '✗'} p.${page.label} “${h.text.trim().slice(0, 60)}”${ok ? '' : `\n      under its rectangles: “${found.slice(0, 80)}”`}`);
    const top = Math.max(...rects.map((r) => r[3]));
    annotations.push({
      mark: h.id, key: keyOf(h.id), check: ok ? 'exact' : near ? 'partial' : 'missed',
      data: {
        itemType: 'annotation', annotationType: 'highlight', annotationText: h.text.trim(), annotationComment: '',
        annotationColor: ZOTERO_COLOURS[h.colour] ?? '#ffd400', annotationPageLabel: page.label,
        annotationSortIndex: `${pad(h.pageIndex, 5)}|${pad(under[0]?.offset ?? 0, 6)}|${pad(page.view[3]! - top, 5)}`,
        annotationPosition: JSON.stringify({ pageIndex: h.pageIndex, rects }), tags: [],
      },
    });
  }
  log('\nInk: what words each mark lies over or beside (within 4 points).');
  for (const ink of marks.inks) {
    const page = pages[ink.pageIndex]!;
    const paths = ink.strokes.map((s) => s.points.flatMap((p) => toPdf(page, p.x, p.y).map((n) => Math.round(n * 100) / 100)));
    const xs = paths.flatMap((p) => p.filter((_, i) => i % 2 === 0));
    const ys = paths.flatMap((p) => p.filter((_, i) => i % 2 === 1));
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const words = page.chars.filter((ch) => inside(ch, box, 4)).map((c) => c.c).join('');
    const pen = ink.strokes.map((s) => rmBrushes[s.tool as keyof typeof rmBrushes]).filter((v, i, a) => a.indexOf(v) === i).join(', ');
    log(`  p.${page.label}: ${ink.strokes.length} strokes (${pen}), ${Math.round(box[2]! - box[0]!)}×${Math.round(box[3]! - box[1]!)} pt, over “${words.slice(0, 70)}”`);
    const widths = ink.strokes.flatMap((s) => s.points.map((p) => (p.width / 4) * (s.thicknessScale || 1)));
    const width = Math.max(0.5, Math.round((widths.reduce((a, b) => a + b, 0) / widths.length / K) * 10) / 10);
    const colour = rmColors[ink.strokes[0]!.color as keyof typeof rmColors] ?? 'black';
    annotations.push({
      mark: ink.id, key: keyOf(ink.id), check: 'by eye',
      data: {
        itemType: 'annotation', annotationType: 'ink', annotationComment: '', annotationColor: ZOTERO_COLOURS[colour] ?? '#000000',
        annotationPageLabel: page.label, annotationSortIndex: `${pad(ink.pageIndex, 5)}|000000|${pad(page.view[3]! - box[3]!, 5)}`,
        annotationPosition: JSON.stringify({ pageIndex: ink.pageIndex, width, paths }), tags: [],
      },
    });
  }
  for (const n of marks.notSent) log(`  not sent: ${n}`);
  save('marks.json', { doc: { id: doc.id, version: doc.version, name: doc.name }, annotations });
  log(`\n${annotations.length} annotations ready in out/marks.json. Nothing was written anywhere.`);
}

async function zoteroAdd() {
  const s = state();
  if (s.item) throw new Error(`There is a test item already (${s.item}): run cleanup first.`);
  const bytes = new Uint8Array(readFileSync(join(OUT, 'tablet.pdf')));
  const sum = md5(bytes);
  log(`Adding to ${LIB}: an item “${TITLE}” tagged kuraa-spike, with the PDF (${bytes.length} bytes, MD5 ${sum}).`);
  const a = await z('POST', `${LIB}/items`, [{ itemType: 'report', title: TITLE, creators: [{ creatorType: 'author', name: 'Kuraa spike' }], tags: [{ tag: 'kuraa-spike' }], extra: 'Made by Kuraa’s Zotero–reMarkable spike; its cleanup deletes it.' }]);
  const item = a.json?.successful?.['0']?.key as string | undefined;
  if (!item) throw new Error(`The item was not made: ${a.status} ${JSON.stringify(a.json)}`);
  save('state.json', { item });
  const b = await z('POST', `${LIB}/items`, [{ itemType: 'attachment', parentItem: item, linkMode: 'imported_file', title: 'PDF', contentType: 'application/pdf', filename: 'field-note.pdf', tags: [] }]);
  const att = b.json?.successful?.['0']?.key as string | undefined;
  if (!att) throw new Error(`The attachment was not made: ${b.status} ${JSON.stringify(b.json)}`);
  save('state.json', { item, att });
  const form = { 'Content-Type': 'application/x-www-form-urlencoded', 'If-None-Match': '*' };
  const auth = await z('POST', `${LIB}/items/${att}/file`, new URLSearchParams({ md5: sum, filename: 'field-note.pdf', filesize: String(bytes.length), mtime: String(Date.now()) }).toString(), form);
  if (auth.status !== 200) throw new Error(`Zotero did not authorise the upload: ${auth.status} ${JSON.stringify(auth.json)}`);
  if (!auth.json.exists) {
    const body = new Uint8Array([...Buffer.from(auth.json.prefix), ...bytes, ...Buffer.from(auth.json.suffix)]);
    const up = await fetch(auth.json.url, { method: 'POST', headers: { 'Content-Type': auth.json.contentType }, body });
    if (up.status !== 201) throw new Error(`The upload was refused: ${up.status}`);
    const reg = await z('POST', `${LIB}/items/${att}/file`, `upload=${auth.json.uploadKey}`, form);
    if (reg.status !== 204) throw new Error(`The upload was not registered: ${reg.status} ${JSON.stringify(reg.json)}`);
  }
  const got = await z('GET', `${LIB}/items/${att}`);
  log(`Made: item ${item}, attachment ${att}. Zotero's MD5 for it: ${got.json?.data?.md5} (${got.json?.data?.md5 === sum ? 'the same' : 'DIFFERENT'})`);
  save('state.json', { item, att, md5: got.json?.data?.md5 });
}

async function tabletSend() {
  const s = state();
  if (!s.att) throw new Error('Run zotero-add first.');
  const bytes = await zoteroFile(s.att);
  log(`Zotero's file: ${bytes.length} bytes, MD5 ${md5(bytes)} (Zotero says ${s.md5})`);
  const f = await folder();
  log(`Sending it to Kuraa/Zotero on the tablet as “${TITLE}”.`);
  const sent = await f.add(bytes, 'pdf', TITLE, ['Zotero']);
  save('state.json', { ...s, sent: { id: sent.id, version: sent.version } });
  const back = await f.fileOf({ ...sent, format: 'pdf' });
  await keepCache();
  log(`Read back from the cloud: ${back.length} bytes, MD5 ${md5(back)}: ${md5(back) === md5(bytes) ? 'byte for byte the same' : 'NOT the same'}`);
  const old = load<{ doc: { id: string } }>('marks.json').doc;
  const listed = (await f.documents()).find((d) => d.id === old.id);
  if (listed) {
    const oldBytes = await f.fileOf(listed);
    log(`The earlier field note's PDF on the tablet: MD5 ${md5(oldBytes)} (${md5(oldBytes) === md5(bytes) ? 'the same file' : 'another file'})`);
  }
}

async function annotate() {
  const s = state();
  if (!s.att) throw new Error('Run zotero-add first.');
  const { annotations } = load<{ annotations: { mark: string; key: string; check: string; data: Record<string, unknown> }[] }>('marks.json');
  const items = annotations.map((a) => ({ key: a.key, version: 0, parentItem: s.att, ...a.data }));
  log(`Writing ${items.length} annotations to attachment ${s.att}, each with its own key and version 0.`);
  const r = await z('POST', `${LIB}/items`, items);
  const ok: string[] = [];
  annotations.forEach((a, i) => {
    const won = r.json?.successful?.[String(i)];
    const lost = r.json?.failed?.[String(i)];
    if (won) ok.push(a.key);
    log(`  ${won ? '✓' : '✗'} ${a.data.annotationType} ${a.key}${lost ? `: ${lost.code} ${lost.message}` : ''}`);
  });
  if (r.status !== 200) log(`  Zotero answered ${r.status}: ${JSON.stringify(r.json).slice(0, 300)}`);
  save('state.json', { ...s, annotated: { version: r.version, keys: ok } });
  if (!ok.length) return;

  log('\nThe same again (a second computer, or a check run twice): each should be refused, not made twice.');
  const again = await z('POST', `${LIB}/items`, items.filter((i) => ok.includes(i.key)));
  const made = Object.keys(again.json?.successful ?? {}).length;
  const failed = Object.values(again.json?.failed ?? {}) as { code: number; message: string }[];
  log(`  made ${made}, refused ${failed.length}${failed[0] ? ` (${failed[0].code} ${failed[0].message})` : ''}, unchanged ${Object.keys(again.json?.unchanged ?? {}).length}`);

  const first = ok[0]!;
  const now = await z('GET', `${LIB}/items/${first}`);
  const v = now.json.version as number;
  log(`\nAn update of ${first} at its version ${v} (as when the mark changes on the tablet):`);
  const up = await z('PATCH', `${LIB}/items/${first}`, { annotationComment: 'Updated by the spike.' }, { 'If-Unmodified-Since-Version': String(v) });
  log(`  ${up.status === 204 ? '✓ done' : `✗ ${up.status} ${JSON.stringify(up.json)}`}, now version ${up.version}`);
  const stale = await z('PATCH', `${LIB}/items/${first}`, { annotationComment: 'A stale update.' }, { 'If-Unmodified-Since-Version': String(v) });
  log(`  the same at the old version ${v} (as after someone changed it in Zotero): ${stale.status === 412 ? '✓ refused (412)' : `✗ ${stale.status}`}`);
  log('\nNow open the test item in Zotero (tag kuraa-spike) and look at where each annotation is. Then run check.');
}

async function check() {
  const s = state();
  if (!s.att) throw new Error('Nothing to check: run zotero-add first.');
  const r = await z('GET', `${LIB}/items/${s.att}/children`, undefined, {});
  const list = (r.json as { key: string; version: number; data: Record<string, string> }[]) ?? [];
  log(`The attachment's annotations in Zotero: ${list.length}`);
  for (const a of list) log(`  ${a.key} v${a.version} ${a.data.annotationType} ${a.data.annotationColor} p.${a.data.annotationPageLabel} ${(a.data.annotationText ?? '').slice(0, 50)}${a.data.annotationComment ? ` (comment: ${a.data.annotationComment.slice(0, 40)})` : ''}`);
  if (s.annotated) {
    const d = await z('GET', `${LIB}/deleted?since=${s.annotated.version - 20}`, undefined, {});
    if (d.status !== 200) log(`Zotero's deleted list answered ${d.status}: ${JSON.stringify(d.json).slice(0, 200)}`);
    const deleted = ((d.json?.items as string[]) ?? []).filter((k) => s.annotated!.keys.includes(k));
    log(`Of the keys the spike made, deleted in Zotero: ${deleted.length ? deleted.join(', ') : 'none'}`);
    const listed = new Set(list.map((a) => a.key));
    for (const k of s.annotated.keys.filter((k) => !listed.has(k))) {
      const one = await z('GET', `${LIB}/items/${k}`);
      log(`  ${k}, not among the attachment's annotations: ${one.status === 404 ? 'gone (404)' : `${one.status}${one.json?.data?.deleted ? ', in the trash' : ''}`}`);
    }
  }
}

async function cleanup() {
  const s = state();
  if (!s.item) { log('Nothing to delete.'); return; }
  const children = s.att ? ((await z('GET', `${LIB}/items/${s.att}/children`)).json as { key: string }[] ?? []).map((c) => c.key) : [];
  const keys = [...children, ...(s.att ? [s.att] : []), s.item];
  log(`Deleting from Zotero: ${children.length} annotations, the attachment and the item (${keys.length} in all).`);
  let failed = false;
  for (let i = 0; i < keys.length; i += 50) {
    // Deleting several at once is checked against the library's version (a list's Last-Modified-Version), not an item's.
    const lib = await z('GET', `${LIB}/items?limit=1&format=keys`);
    const r = await z('DELETE', `${LIB}/items?itemKey=${keys.slice(i, i + 50).join(',')}`, undefined, { 'If-Unmodified-Since-Version': String(lib.version) });
    log(`  ${r.status === 204 ? '✓ deleted' : `✗ ${r.status} ${JSON.stringify(r.json)}`}`);
    failed ||= r.status !== 204;
  }
  if (failed) return;
  save('state.json', {});
  if (s.sent) log(`The copy sent to the tablet (Kuraa/Zotero/${TITLE}) is left there: Kuraa deletes nothing on it. Delete it on the tablet when you like.`);
}

// --- Highlights drawn as Zotero draws its own: each line of the text highlighted, from its characters ------------

interface Glyph { c: string; x0: number; x1: number; y0: number; y1: number; base: number; n?: number }
type M = number[];
const mul = (a: M, b: M): M => [a[0]! * b[0]! + a[1]! * b[2]!, a[0]! * b[1]! + a[1]! * b[3]!, a[2]! * b[0]! + a[3]! * b[2]!, a[2]! * b[1]! + a[3]! * b[3]!, a[4]! * b[0]! + a[5]! * b[2]! + b[4]!, a[4]! * b[1]! + a[5]! * b[3]! + b[5]!];
const apply = (m: M, x: number, y: number): [number, number] => [x * m[0]! + y * m[2]! + m[4]!, x * m[1]! + y * m[3]! + m[5]!];
const I: M = [1, 0, 0, 1, 0, 0];

/**
 * Every character a page draws, where it is: its box from the font's descent to its ascent, its advance across, in
 * PDF user space. Read from the page's drawing instructions, tracking the text state as the PDF's text operators set
 * it, as a renderer does, since pdf.js's text content gives a whole run (here a whole line) as one item.
 */
async function glyphsOf(page: any, caps: Map<string, number> = new Map()): Promise<Glyph[]> {
  const { fnArray, argsArray } = await page.getOperatorList();
  const out: Glyph[] = [];
  let count = 0;
  const stack: { ctm: M; s: typeof ts }[] = [];
  let ctm: M = [...I];
  let ts = { tm: [...I], tlm: [...I], font: null as any, size: 0, cs: 0, ws: 0, hs: 1, rise: 0, leading: 0 };
  const show = (glyphs: (number | { unicode: string; width: number; isSpace?: boolean })[]) => {
    const font = ts.font;
    const fm0 = font?.fontMatrix?.[0] ?? 0.001;
    // A line's top as Zotero draws it: the font's cap height (its descriptor's CapHeight), else its ascent.
    const asc = caps.get(font?.name) ?? font?.ascent ?? 0.8, desc = font?.descent ?? -0.2;
    const trm = mul(ts.tm, ctm);
    let x = 0;
    for (const g of glyphs) {
      if (typeof g === 'number') { x -= (g * ts.size) / 1000; continue; }
      const w = g.width * ts.size * fm0;
      const glyphNo = count++;
      const chars = [...(g.unicode ?? '')];
      chars.forEach((c, i) => {
        const a = x + (w * i) / chars.length, b = x + (w * (i + 1)) / chars.length;
        const [x0, y0] = apply(trm, a * ts.hs, ts.rise + desc * ts.size);
        const [x1, y1] = apply(trm, b * ts.hs, ts.rise + asc * ts.size);
        const [, base] = apply(trm, a * ts.hs, ts.rise);
        out.push({ c, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), base, n: glyphNo });
      });
      x += w + ts.cs + (g.isSpace ? ts.ws : 0);
    }
    ts.tm = mul([1, 0, 0, 1, x * ts.hs, 0], ts.tm);
  };
  const move = (tx: number, ty: number) => { ts.tlm = mul([1, 0, 0, 1, tx, ty], ts.tlm); ts.tm = [...ts.tlm]; };
  const matrix = (args: any[]): M => (args.length === 1 ? [...args[0]] : [...args]);
  for (let i = 0; i < fnArray.length; i++) {
    const op = fnArray[i], args = argsArray[i] ?? [];
    switch (op) {
      case OPS.save: stack.push({ ctm: [...ctm], s: { ...ts, tm: [...ts.tm], tlm: [...ts.tlm] } }); break;
      case OPS.restore: { const s = stack.pop(); if (s) { ctm = s.ctm; ts = s.s; } break; }
      case OPS.transform: ctm = mul(matrix(args), ctm); break;
      case OPS.paintFormXObjectBegin: stack.push({ ctm: [...ctm], s: { ...ts } }); if (args[0]) ctm = mul([...args[0]], ctm); break;
      case OPS.paintFormXObjectEnd: { const s = stack.pop(); if (s) { ctm = s.ctm; ts = s.s; } break; }
      case OPS.beginText: ts.tm = [...I]; ts.tlm = [...I]; break;
      case OPS.setFont: ts.font = page.commonObjs.has(args[0]) ? page.commonObjs.get(args[0]) : null; ts.size = args[1]; break;
      case OPS.setTextMatrix: ts.tm = matrix(args); ts.tlm = [...ts.tm]; break;
      case OPS.moveText: move(args[0], args[1]); break;
      case OPS.setLeadingMoveText: ts.leading = -args[1]; move(args[0], args[1]); break;
      case OPS.nextLine: move(0, -ts.leading); break;
      case OPS.setLeading: ts.leading = args[0]; break;
      case OPS.setCharSpacing: ts.cs = args[0]; break;
      case OPS.setWordSpacing: ts.ws = args[0]; break;
      case OPS.setHScale: ts.hs = args[0] / 100; break;
      case OPS.setTextRise: ts.rise = args[0]; break;
      case OPS.showText: case OPS.showSpacedText: show(args[0]); break;
      case OPS.nextLineShowText: move(0, -ts.leading); show(args[0]); break;
      case OPS.nextLineSetSpacingShowText: ts.ws = args[0]; ts.cs = args[1]; move(0, -ts.leading); show(args[2]); break;
    }
  }
  return out;
}

/**
 * A highlight's rectangles as Zotero would draw them: the tablet's boxes say where to look, its text says what; the
 * characters of that text there, line by line, each line from its first character's left to its last's right, from
 * the font's descent to its ascent. Null where the text is not found there.
 */
function snapped(glyphs: Glyph[], tabletRects: number[][], text: string): { rects: number[][]; first: number } | null {
  const near = glyphs.map((g, i) => ({ g, i })).filter(({ g }) => tabletRects.some(([l, b, r, t]) => (g.x0 + g.x1) / 2 >= l! && (g.x0 + g.x1) / 2 <= r! && g.base >= b! - 4 && g.base <= t! + 4));
  if (!near.length) return null;
  const idx = glyphs.map((g, i) => ({ c: squash(g.c), i })).filter((x) => x.c);
  const hay = idx.map((x) => x.c).join('');
  const want = squash(text);
  let best: { start: number; score: number } | null = null;
  for (let at = hay.indexOf(want); at >= 0; at = hay.indexOf(want, at + 1)) {
    const span = new Set(idx.slice(at, at + want.length).map((x) => x.i));
    const score = near.filter(({ i }) => span.has(i)).length;
    if (!best || score > best.score) best = { start: at, score };
  }
  if (!best || best.score === 0) return null;
  const chosen = idx.slice(best.start, best.start + want.length).map((x) => glyphs[x.i]!);
  const lines = new Map<number, Glyph[]>();
  for (const g of chosen) {
    const key = [...lines.keys()].find((b) => Math.abs(b - g.base) < 1) ?? g.base;
    lines.set(key, [...(lines.get(key) ?? []), g]);
  }
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const rects = [...lines.values()].map((l) => [r3(Math.min(...l.map((g) => g.x0))), r3(Math.min(...l.map((g) => g.y0))), r3(Math.max(...l.map((g) => g.x1))), r3(Math.max(...l.map((g) => g.y1)))]);
  // Where it starts as Zotero counts: the glyphs before it that are not spaces, a ligature one glyph.
  const first = new Set(glyphs.slice(0, idx[best.start]!.i).filter((g) => g.c.trim()).map((g) => g.n)).size;
  return { rects: rects.sort((a, b) => b[3]! - a[3]!), first };
}

/** Each highlight redrawn from the PDF's characters, compared with the tablet's boxes, and updated in Zotero. */
async function snap() {
  const s = state();
  const bytes = new Uint8Array(readFileSync(join(OUT, 'tablet.pdf')));
  const doc = await getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, fontExtraProperties: true }).promise;
  const marks = load<{ doc: unknown; annotations: { key: string; check: string; tabletRects?: number[][]; data: Record<string, any> }[] }>('marks.json');
  const glyphs = new Map<number, Glyph[]>();
  const caps = await capHeights(new Uint8Array(readFileSync(join(OUT, 'tablet.pdf'))));
  for (const a of marks.annotations.filter((x) => x.data.annotationType === 'highlight')) {
    const pos = JSON.parse(a.data.annotationPosition) as { pageIndex: number; rects: number[][] };
    if (!glyphs.has(pos.pageIndex)) glyphs.set(pos.pageIndex, await glyphsOf(await doc.getPage(pos.pageIndex + 1), caps));
    const tablet = a.tabletRects ?? pos.rects;
    const got = snapped(glyphs.get(pos.pageIndex)!, tablet, a.data.annotationText);
    log(`\n${a.key} “${String(a.data.annotationText).slice(0, 60)}”`);
    tablet.forEach((r) => log(`  tablet's box:  x ${r[0]!.toFixed(1)}–${r[2]!.toFixed(1)}, y ${r[1]!.toFixed(1)}–${r[3]!.toFixed(1)}`));
    if (!got) { log('  ✗ its text was not found there: left as the tablet has it'); continue; }
    got.rects.forEach((r) => log(`  its text's line: x ${r[0]!.toFixed(1)}–${r[2]!.toFixed(1)}, y ${r[1]!.toFixed(1)}–${r[3]!.toFixed(1)}`));
    a.tabletRects = tablet;
    a.check = 'snapped';
    a.data.annotationPosition = JSON.stringify({ pageIndex: pos.pageIndex, rects: got.rects });
    const top = Math.max(...got.rects.map((r) => r[3]!));
    const height = (await doc.getPage(pos.pageIndex + 1)).view[3];
    a.data.annotationSortIndex = `${pad(pos.pageIndex, 5)}|${pad(got.first, 6)}|${pad(height - top, 5)}`;
    if (process.env.DRY || !s.annotated?.keys.includes(a.key)) continue;
    const now = await z('GET', `${LIB}/items/${a.key}`);
    if (now.status === 404) { log('  deleted in Zotero: not made again'); continue; }
    const up = await z('PATCH', `${LIB}/items/${a.key}`, { annotationPosition: a.data.annotationPosition, annotationSortIndex: a.data.annotationSortIndex }, { 'If-Unmodified-Since-Version': String(now.json.version) });
    log(`  ${up.status === 204 ? '✓ updated in Zotero' : `✗ ${up.status} ${JSON.stringify(up.json)}`}`);
  }
  if (!process.env.DRY) save('marks.json', marks);
}

/** The tablet's rectangles for each highlight beside the lines of text under them, as pdf.js gives them. */
async function rects() {
  const bytes = new Uint8Array(readFileSync(join(OUT, 'tablet.pdf')));
  const doc = await getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true }).promise;
  const { annotations } = load<{ annotations: { key: string; data: { annotationType: string; annotationText?: string; annotationPosition: string } }[] }>('marks.json');
  for (const a of annotations.filter((x) => x.data.annotationType === 'highlight')) {
    const pos = JSON.parse(a.data.annotationPosition) as { pageIndex: number; rects: number[][] };
    const page = await doc.getPage(pos.pageIndex + 1);
    const tc = await page.getTextContent();
    log(`\n${a.key} “${a.data.annotationText?.slice(0, 50)}”`);
    for (const r of pos.rects) {
      log(`  tablet: x ${r[0]!.toFixed(1)}–${r[2]!.toFixed(1)}, y ${r[1]!.toFixed(1)}–${r[3]!.toFixed(1)} (height ${(r[3]! - r[1]!).toFixed(1)})`);
      const items = (tc.items as { str: string; transform: number[]; width: number; height: number; fontName: string }[])
        .filter((it) => it.str?.trim() && it.transform[5]! >= r[1]! - 4 && it.transform[5]! <= r[3]! + 4 && it.transform[4]! <= r[2]! && it.transform[4]! + it.width >= r[0]!);
      for (const it of items) {
        const st = (tc.styles as Record<string, { ascent: number; descent: number }>)[it.fontName]!;
        const size = Math.hypot(it.transform[2]!, it.transform[3]!);
        log(`    text: x ${it.transform[4]!.toFixed(1)}–${(it.transform[4]! + it.width).toFixed(1)}, baseline ${it.transform[5]!.toFixed(1)}, size ${size.toFixed(1)}, ascent ${st.ascent.toFixed(2)} descent ${st.descent.toFixed(2)} → y ${(it.transform[5]! + st.descent * size).toFixed(1)}–${(it.transform[5]! + st.ascent * size).toFixed(1)} “${it.str.slice(0, 40)}”`);
      }
    }
  }
}

/** Every highlight on the test attachment with its exact shape and fields: Kuraa's beside one made in Zotero. */
async function compare() {
  const s = state();
  const r = await z('GET', `${LIB}/items/${s.att}/children`);
  for (const a of (r.json as { key: string; data: Record<string, string> }[]).filter((x) => x.data.annotationType === 'highlight')) {
    const pos = JSON.parse(a.data.annotationPosition) as { pageIndex: number; rects: number[][] };
    const mine = s.annotated?.keys.includes(a.key);
    log(`\n${a.key} (${mine ? 'Kuraa' : 'made in Zotero'}) ${a.data.annotationColor} “${a.data.annotationText}”`);
    log(`  sortIndex ${a.data.annotationSortIndex}, page label ${a.data.annotationPageLabel}`);
    pos.rects.forEach((q) => log(`  x ${q[0]!.toFixed(3)}–${q[2]!.toFixed(3)}, y ${q[1]!.toFixed(3)}–${q[3]!.toFixed(3)}`));
    const extra = Object.keys(a.data).filter((k) => !['key', 'version', 'itemType', 'parentItem', 'annotationType', 'annotationText', 'annotationComment', 'annotationColor', 'annotationPageLabel', 'annotationSortIndex', 'annotationPosition', 'tags', 'relations', 'dateAdded', 'dateModified'].includes(k));
    if (extra.length) log(`  other fields: ${extra.map((k) => `${k}=${JSON.stringify(a.data[k])}`).join(', ')}`);
    if (Object.keys(a.data.relations ?? {}).length) log(`  relations: ${JSON.stringify(a.data.relations)}`);
  }
}

/** Where texts start on the page, counted three ways, beside where Zotero's own highlights say (their sort index). */
async function offsets() {
  const s = state();
  const bytes = new Uint8Array(readFileSync(join(OUT, 'tablet.pdf')));
  const doc = await getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, fontExtraProperties: true }).promise;
  const page = await doc.getPage(1);
  const glyphs = await glyphsOf(page);
  const tc = await page.getTextContent();
  const text = (tc.items as { str?: string; hasEOL?: boolean }[]).map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join('');
  const r = await z('GET', `${LIB}/items/${s.att}/children`);
  for (const a of (r.json as { key: string; data: Record<string, string> }[]).filter((x) => x.data.annotationType === 'highlight')) {
    const want = a.data.annotationText!.slice(0, 12);
    const all = glyphs.map((g) => g.c).join('');
    const noSpace = glyphs.filter((g) => g.c.trim()).map((g) => g.c).join('');
    const at = noSpace.indexOf(want.replace(/\s/g, ''));
    const inked = glyphs.filter((g) => g.c.trim());
    const asGlyphs = new Set(inked.slice(0, at).map((g) => g.n)).size;
    log(`${a.key} ${a.data.annotationSortIndex.split('|')[1]} (its sort index) “${want}”: in every glyph ${all.indexOf(want)}, characters without spaces ${at}, glyphs without spaces (a ligature one) ${asGlyphs}, pdf.js text ${text.indexOf(want)}`);
  }
  log(`glyphs ${glyphs.length}, of them spaces ${glyphs.filter((g) => !g.c.trim()).length}; pdf.js text ${text.length} characters`);
}

/** What the page's fonts say of their height, to find the measure Zotero's highlights take (9.944 on 11 points). */
async function fonts() {
  const bytes = new Uint8Array(readFileSync(join(OUT, 'tablet.pdf')));
  const doc = await getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, fontExtraProperties: true }).promise;
  const page = await doc.getPage(1);
  const { fnArray, argsArray } = await page.getOperatorList();
  const seen = new Set<string>();
  fnArray.forEach((op: number, i: number) => {
    if (op !== OPS.setFont || seen.has(argsArray[i][0])) return;
    seen.add(argsArray[i][0]);
    const f = page.commonObjs.get(argsArray[i][0]) as Record<string, any>;
    const size = argsArray[i][1];
    log(`${f.name} at ${size}: ascent ${f.ascent} descent ${f.descent} bbox ${JSON.stringify(f.bbox)} fontMatrix ${JSON.stringify(f.fontMatrix)} capHeight ${f.capHeight} xHeight ${f.xHeight} → ascent−descent ${((f.ascent - f.descent) * size).toFixed(3)}, bbox height ${f.bbox ? (((f.bbox[3] - f.bbox[1]) * (f.fontMatrix?.[0] ?? 0.001)) * size).toFixed(3) : '?'}`);
  });
}

/** Each font's cap height, from its descriptor, by the font's name (as pdf.js names it), in its size's units. */
async function capHeights(bytes: Uint8Array): Promise<Map<string, number>> {
  const { PDFDocument, PDFDict, PDFName, PDFNumber } = await import('../../packages/device-remarkable/node_modules/pdf-lib/cjs/index.js');
  const pdf = await PDFDocument.load(bytes);
  const out = new Map<string, number>();
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || obj.get(PDFName.of('Type'))?.toString() !== '/FontDescriptor') continue;
    const cap = obj.get(PDFName.of('CapHeight'));
    const name = obj.get(PDFName.of('FontName'))?.toString().slice(1);
    if (name && cap instanceof PDFNumber && cap.asNumber() > 0) out.set(name, cap.asNumber() / 1000);
  }
  return out;
}

/** Where each ink mark is on its page, and the line of text nearest it. */
async function inks() {
  const bytes = new Uint8Array(readFileSync(join(OUT, 'tablet.pdf')));
  const pages = await pdfPages(bytes);
  const { annotations } = load<{ annotations: { key: string; data: Record<string, string> }[] }>('marks.json');
  for (const a of annotations.filter((x) => x.data.annotationType === 'ink')) {
    const pos = JSON.parse(a.data.annotationPosition!) as { pageIndex: number; paths: number[][]; width: number };
    const page = pages[pos.pageIndex]!;
    const xs = pos.paths.flatMap((p) => p.filter((_, i) => i % 2 === 0)), ys = pos.paths.flatMap((p) => p.filter((_, i) => i % 2 === 1));
    const [l, b, r, t] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const W = page.view[2]!, H = page.view[3]!;
    const mid = (b + t) / 2;
    const lineY = page.chars.reduce((best, c) => (Math.abs(c.y - mid) < Math.abs(best - mid) ? c.y : best), Infinity);
    const line = page.chars.filter((c) => Math.abs(c.y - lineY) < 2).map((c) => c.c).join('');
    const across = r < 90 ? 'in the left margin' : l > 522 ? 'in the right margin' : 'over the text';
    log(`${a.key}: page ${page.label}, ${pos.paths.length} strokes, ${Math.round(r - l)}×${Math.round(t - b)} pt, ${across}, ${Math.round(H - t)} pt from the top (x ${Math.round(l)}–${Math.round(r)} of ${W}), pen ${pos.width} pt; nearest line: “${line.trim().slice(0, 70)}”`);
  }
}

/** The font descriptors as the PDF writes them (Ascent, Descent, CapHeight, XHeight, FontBBox). */
async function descriptors() {
  const { PDFDocument, PDFDict, PDFName } = await import('../../packages/device-remarkable/node_modules/pdf-lib/cjs/index.js');
  const pdf = await PDFDocument.load(readFileSync(join(OUT, 'tablet.pdf')));
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || obj.get(PDFName.of('Type'))?.toString() !== '/FontDescriptor') continue;
    const get = (k: string) => obj.get(PDFName.of(k))?.toString() ?? '-';
    log(`${get('FontName')}: Ascent ${get('Ascent')} Descent ${get('Descent')} CapHeight ${get('CapHeight')} XHeight ${get('XHeight')} FontBBox ${get('FontBBox')}`);
  }
}

/** What is tagged kuraa-spike in the library: after an error, to see whether a write happened anyway. */
async function tagged() {
  const all = await z('GET', `${LIB}/items?tag=kuraa-spike`);
  const list = (all.json as { key: string; data: { itemType: string; title?: string } }[]) ?? [];
  log(`${all.status}: ${list.length} tagged kuraa-spike${list.map((i) => `\n  ${i.key} ${i.data.itemType} ${i.data.title ?? ''}`).join('')}`);
}

const steps: Record<string, () => Promise<void>> = { tagged, rects, snap, compare, offsets, fonts, descriptors, inks, read, 'zotero-add': zoteroAdd, 'tablet-send': tabletSend, annotate, check, cleanup };
const step = steps[process.argv[2] ?? ''];
if (!step) {
  log(`Steps: ${Object.keys(steps).join(', ')}`);
  process.exit(1);
}
step().then(() => process.exit(0), (e: Error) => {
  console.error(`Failed: ${e.message}`);
  process.exit(1);
});
