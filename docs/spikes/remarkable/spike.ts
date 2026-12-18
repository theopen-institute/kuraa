// Decision 0181's spike: what reMarkable's cloud does, tried by hand against a real account.
// Not part of the app. Run from the repository's top:
//
//   node_modules/.bin/tsx docs/spikes/remarkable/spike.ts pair <one-time code>
//   node_modules/.bin/tsx docs/spikes/remarkable/spike.ts send
//   node_modules/.bin/tsx docs/spikes/remarkable/spike.ts read
//   node_modules/.bin/tsx docs/spikes/remarkable/spike.ts listen [minutes]
//
// The pairing (a device token, which never expires) is kept in ~/.config/kuraa-spike/remarkable-token,
// readable only by its owner, and never printed. What is read from the tablet goes to docs/spikes/remarkable/out/,
// which git ignores (it holds the owner's handwriting).
//
// It only ever writes to the cloud: a folder `Kuraa`, a folder `Spike` in it, and PDFs in that. It changes,
// moves and deletes nothing else (one exception, said when it happens: a PDF it has just uploaded to the
// top, moved into `Kuraa/Spike`).
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFName, PDFString, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { crdtKey, register, remarkable, type DocumentEntry, type Entry, type Remarkable, type RmPage } from 'rmapi-js';
import { pandocRenderer, pandocWasm, typstParts } from '../../components/render-pandoc/src/index.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const TOKEN = join(homedir(), '.config', 'kuraa-spike', 'remarkable-token');
const ORIGIN_KEY = 'KuraaOrigin';
const log = (...a: unknown[]) => console.log(...a);
const t0 = Date.now();
const at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;

async function api(): Promise<Remarkable> {
  if (!existsSync(TOKEN)) throw new Error('Not paired: run `pair <code>` first.');
  return remarkable(readFileSync(TOKEN, 'utf8').trim());
}

/**
 * rmapi-js's listItems sometimes never settles on a large library (seen on a library of a few hundred items: two runs in
 * three finished, the third left a promise pending with nothing else to wait on, so Node simply exited).
 * So each listing has a time limit, whose timer also keeps the process alive, and is tried again.
 */
async function list(rm: Remarkable, refresh = false): Promise<Entry[]> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), 45_000)));
    const started = Date.now();
    const items = await Promise.race([rm.listItems(refresh || attempt > 1), limit]);
    clearTimeout(timer);
    if (items) {
      if (attempt > 1) log(`${at()} listItems finished on try ${attempt}`);
      return items;
    }
    log(`${at()} listItems did not finish in ${((Date.now() - started) / 1000).toFixed(0)}s (try ${attempt}); trying again`);
  }
  throw new Error('listItems never finished in four tries');
}

// --- pair -------------------------------------------------------------------------------------------

async function pair(code: string) {
  if (!/^[a-z]{8}$/i.test(code ?? '')) throw new Error('The one-time code is eight letters, from my.remarkable.com/device/desktop/connect.');
  const token = await register(code.toLowerCase(), { deviceDesc: 'desktop-macos' });
  mkdirSync(dirname(TOKEN), { recursive: true, mode: 0o700 });
  writeFileSync(TOKEN, token, { mode: 0o600 });
  chmodSync(TOKEN, 0o600);
  log(`Paired (spike check 1). Token kept in ${TOKEN}, mode 600, not printed.`);
  const rm = await remarkable(token);
  const [, generation, schema] = await rm.raw.getRootHash();
  const items = await list(rm);
  const count = (t: Entry['type']) => items.filter((i) => i.type === t).length;
  log(`Storage schema ${schema}, generation ${generation}.`);
  log(`The library: ${count('CollectionType')} folders, ${count('DocumentType')} documents (names not read).`);
  log(`A Kuraa folder at the top already: ${items.some((i) => i.type === 'CollectionType' && i.visibleName === 'Kuraa' && !i.parent) ? 'yes' : 'no'}.`);
  log(`This device's id, as listen() will name it: ${rm.deviceId}`);
}

// --- send -------------------------------------------------------------------------------------------

/** The sample rendered as Kuraa's Export renders a PDF (pandoc.wasm and Typst, 0107/0113). */
async function renderSample(): Promise<Uint8Array> {
  if (!pandocWasm() || !typstParts()) throw new Error('pandoc and Typst are not fetched here (dev/scripts/fetch-render-tools.mjs).');
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-rm-'));
  try {
    const ws = join(dir, 'workspace');
    const scratch = join(dir, 'scratch');
    mkdirSync(ws);
    mkdirSync(scratch);
    writeFileSync(join(ws, 'sample.md'), readFileSync(join(HERE, 'sample.md')));
    const r = await pandocRenderer.render(
      {
        scratch, workspace: ws, timeLimitMs: 120_000, signal: new AbortController().signal, log: () => {}, status: () => {},
        read: async (p) => (p.split('/')[0] === '.git' ? null : existsSync(join(ws, p)) ? readFileSync(join(ws, p)) : null),
      },
      { input: join(ws, 'sample.md'), format: 'pdf' },
    );
    if (!r.ok || !r.output) throw new Error(`Render failed: ${r.message}\n${r.log}`);
    return new Uint8Array(readFileSync(join(scratch, r.output)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Where the PDF came from, in its document information (spike check 3, by pdf-lib). */
async function withOrigin(pdf: Uint8Array, origin: object): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf);
  doc.getInfoDict().set(PDFName.of(ORIGIN_KEY), PDFString.of(JSON.stringify(origin)));
  doc.setKeywords([`kuraa:${JSON.stringify(origin)}`]);
  return doc.save();
}

async function readOrigin(pdf: Uint8Array): Promise<{ custom: string | null; keywords: string | null }> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const v = doc.getInfoDict().lookup(PDFName.of(ORIGIN_KEY));
  return { custom: v instanceof PDFString ? v.decodeText() : v ? String(v) : null, keywords: doc.getKeywords() ?? null };
}

async function folder(rm: Remarkable, name: string, parent: string): Promise<string> {
  const items = await list(rm, true);
  const found = items.find((i) => i.type === 'CollectionType' && i.visibleName === name && (i.parent ?? '') === parent);
  if (found) return found.id;
  const made = await rm.putFolder(name, { parent });
  log(`${at()} made folder ${name} (putFolder, parent ${parent || 'top'})`);
  return made.id;
}

async function send() {
  const rm = await api();
  const [, , schema] = await rm.raw.getRootHash();
  log(`Storage schema ${schema}.`);
  const rendered = await renderSample();
  const origin = { workspace: 'spike', commit: '0000000', files: ['sample.md'], sent: new Date().toISOString() };
  const pdf = await withOrigin(rendered, origin);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'sent.pdf'), pdf);
  log(`${at()} rendered ${rendered.length} bytes; with its origin ${pdf.length}; kept as out/sent.pdf`);

  const name = `A Field Note · ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
  let kuraa: string, spike: string;
  try {
    kuraa = await folder(rm, 'Kuraa', '');
    spike = await folder(rm, 'Spike', kuraa);
  } catch (e) {
    log(`${at()} spike check 2: making folders by the low-level route FAILED: ${(e as Error).message}`);
    log('Trying the simple route (uploadFolder, which makes a folder at the top only).');
    const f = await rm.uploadFolder('Kuraa');
    log(`${at()} uploadFolder made Kuraa at the top (${f.id}). Stopping here: tell Claude what this printed.`);
    return;
  }
  try {
    const ref = await rm.putPdf(name, pdf, { parent: spike });
    log(`${at()} spike check 2: putPdf into Kuraa/Spike worked: "${name}" (${ref.id}).`);
  } catch (e) {
    log(`${at()} spike check 2: putPdf with a parent FAILED: ${(e as Error).message}`);
    const ref = await rm.uploadPdf(name, pdf);
    log(`${at()} uploadPdf put it at the top (${ref.id}); moving the document just uploaded into Kuraa/Spike.`);
    try {
      await rm.move(ref, spike);
      log(`${at()} move worked.`);
    } catch (e2) {
      log(`${at()} move FAILED too: ${(e2 as Error).message}. It is at the top of the library.`);
    }
  }
  log('Now sync the tablet, open the document, and mark it up: see the instructions Claude gave.');
}

// --- read -------------------------------------------------------------------------------------------

interface TextItem { str: string; x: number; y: number; w: number; h: number }

/** A page's text as pdf.js reads it, positions in points from the page's top left. */
async function pdfText(pdf: Uint8Array): Promise<{ width: number; height: number; items: TextItem[]; text: string }[]> {
  const doc = await getDocument({ data: pdf.slice(), useSystemFonts: false, isEvalSupported: false }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const [, , width, height] = page.view;
    const content = await page.getTextContent();
    const items: TextItem[] = [];
    for (const it of content.items) {
      if (!('str' in it) || !it.str) continue;
      const [, , , d, e, f] = it.transform as number[];
      items.push({ str: it.str, x: e, y: height - f - Math.abs(d), w: it.width, h: Math.abs(d) });
    }
    pages.push({ width, height, items, text: items.map((i) => i.str).join(' ') });
  }
  return pages;
}

const norm = (s: string) =>
  s.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/-\s+/g, '').replace(/\s+/g, ' ').trim();

async function read() {
  const rm = await api();
  const items = await list(rm, true);
  const kuraa = items.find((i) => i.type === 'CollectionType' && i.visibleName === 'Kuraa' && !i.parent);
  const spike = kuraa && items.find((i) => i.type === 'CollectionType' && i.visibleName === 'Spike' && i.parent === kuraa.id);
  if (!spike) throw new Error('No Kuraa/Spike folder: run `send` first.');
  const docs = items.filter((i): i is DocumentEntry => i.type === 'DocumentType' && i.parent === spike.id);
  log(`${docs.length} document(s) in Kuraa/Spike.`);
  mkdirSync(OUT, { recursive: true });
  for (const d of docs) {
    log(`\n=== ${d.visibleName} (${d.id}, ${d.fileType})`);
    const dir = join(OUT, d.id);
    mkdirSync(dir, { recursive: true });
    const pdf = await rm.getPdf(d);
    writeFileSync(join(dir, 'document.pdf'), pdf);
    const sent = existsSync(join(OUT, 'sent.pdf')) ? new Uint8Array(readFileSync(join(OUT, 'sent.pdf'))) : null;
    log(`check 3: PDF back ${pdf.length} bytes; the same bytes as sent: ${sent ? Buffer.from(sent).equals(Buffer.from(pdf)) : 'no copy here'}`);
    log(`check 3: origin read back: ${JSON.stringify(await readOrigin(pdf))}`);

    const content = await rm.getContent(d);
    writeFileSync(join(dir, 'content.json'), JSON.stringify(content, null, 2));
    const cpages = 'cPages' in content ? content.cPages : undefined;
    log(`check 5: page list (cPages): ${cpages ? cpages.pages.length : 'none'} pages`);
    for (const [i, p] of (cpages?.pages ?? []).entries()) {
      log(`  tablet page ${i}: id ${p.id.slice(0, 8)}… redir ${p.redir ? JSON.stringify(p.redir) : '—'}${p.deleted ? ' deleted' : ''}`);
    }

    const text = await pdfText(pdf);
    log(`PDF: ${text.length} pages, ${text[0]?.width.toFixed(1)} × ${text[0]?.height.toFixed(1)} pt`);

    // Highlights (check 4): their text against pdf.js's, and their rectangles against where pdf.js puts it.
    const highlights = await rm.getHighlightPages(d);
    writeFileSync(join(dir, 'highlights.json'), JSON.stringify(Object.fromEntries(highlights), null, 2));
    for (const [pageId, groups] of highlights) {
      const idx = cpages?.pages.findIndex((p) => p.id === pageId) ?? -1;
      const redir = cpages?.pages[idx]?.redir?.value;
      const page = redir !== undefined ? text[redir] : undefined;
      log(`check 4: tablet page ${idx} (PDF page ${redir ?? '?'}): ${groups.flat().length} highlight fragment(s)`);
      for (const h of groups.flat()) {
        const found = page ? norm(page.text).indexOf(norm(h.text)) : -1;
        const r = h.rects[0];
        log(`  "${h.text.slice(0, 60)}" start ${h.start} len ${h.length} colour ${h.color} rect ${r ? `${r.x.toFixed(1)},${r.y.toFixed(1)} ${r.width.toFixed(1)}×${r.height.toFixed(1)}` : '—'}; in pdf.js text: ${found >= 0 ? `at ${found}` : 'NOT FOUND'}`);
        if (page && r) {
          const word = page.items.find((it) => norm(h.text).startsWith(norm(it.str).split(' ')[0] ?? '\0') && norm(it.str).length > 2);
          if (word) log(`    pdf.js puts a line starting "${word.str.slice(0, 30)}" at ${word.x.toFixed(1)},${word.y.toFixed(1)} pt: ratio x ${(r.x / word.x).toFixed(3)}, y ${(r.y / word.y).toFixed(3)}`);
        }
      }
    }

    // Strokes (checks 5 and 8): raw .rm files kept, each page's strokes summarised, ids and bounding boxes.
    const pages: Map<string, RmPage> = await rm.getRmPages(d);
    const strokes: Record<string, unknown[]> = {};
    for (const [pageId, page] of pages) {
      const idx = cpages?.pages.findIndex((p) => p.id === pageId) ?? -1;
      if (page.version !== 6) {
        log(`tablet page ${idx}: .rm version ${page.version}, not 6`);
        continue;
      }
      const lines = page.blocks.filter((b) => b.type === 'sceneLineItem' && b.item.value);
      const glyphs = page.blocks.filter((b) => b.type === 'sceneGlyphItem' && b.item.value);
      strokes[pageId] = lines.map((b) => {
        const line = b.type === 'sceneLineItem' ? b.item.value! : null;
        const xs = line!.points.map((p) => p.x), ys = line!.points.map((p) => p.y);
        return { id: b.type === 'sceneLineItem' ? crdtKey(b.item.itemId) : '', tool: line!.tool, color: line!.color, n: xs.length, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
      });
      log(`check 5: tablet page ${idx}: ${lines.length} stroke(s), ${glyphs.length} glyph highlight(s), paperSize ${JSON.stringify(page.paperSize ?? null)}, text ${page.text() ? 'yes' : 'no'}`);
      for (const s of strokes[pageId] as { box: number[]; n: number }[]) log(`  stroke of ${s.n} points, box x ${s.box[0]!.toFixed(0)}…${s.box[2]!.toFixed(0)}, y ${s.box[1]!.toFixed(0)}…${s.box[3]!.toFixed(0)}`);
    }
    writeFileSync(join(dir, 'strokes.json'), JSON.stringify(strokes, null, 2));
    const archive = await rm.getDocumentArchive(d);
    writeFileSync(join(dir, 'archive.zip'), archive);
    log(`check 8: the whole document kept as out/${d.id}/archive.zip (${archive.length} bytes)`);

    // Strokes drawn onto the PDF under two guesses at the tablet's page width in its units, for checking by eye.
    const overlay = await PDFDocument.load(pdf);
    for (const [pageId, page] of pages) {
      if (page.version !== 6) continue;
      const redir = cpages?.pages.find((p) => p.id === pageId)?.redir?.value;
      if (redir === undefined) continue;
      const target = overlay.getPage(redir);
      const { width, height } = target.getSize();
      for (const [deviceWidth, colour] of [[1404, rgb(0.9, 0.1, 0.1)], [1620, rgb(0.1, 0.4, 0.9)]] as const) {
        const k = width / deviceWidth;
        for (const line of page.strokes()) {
          for (let i = 1; i < line.points.length; i++) {
            const a = line.points[i - 1]!, b = line.points[i]!;
            target.drawLine({ start: { x: (a.x + deviceWidth / 2) * k, y: height - a.y * k }, end: { x: (b.x + deviceWidth / 2) * k, y: height - b.y * k }, thickness: 0.6, color: colour, opacity: 0.7 });
          }
        }
      }
    }
    writeFileSync(join(dir, 'overlay.pdf'), await overlay.save());
    log(`Strokes drawn on out/${d.id}/overlay.pdf: red as if the page were 1404 units wide, blue as if 1620.`);
  }
}

// --- listen -----------------------------------------------------------------------------------------

async function listen(minutes: number) {
  const rm = await api();
  log(`Listening for ${minutes} min (check 6). Make a mark on the tablet and let it sync.`);
  const stop = setTimeout(() => process.exit(0), minutes * 60_000);
  for await (const event of rm.listen()) {
    const mine = event.attributes.sourceDeviceID === rm.deviceId;
    // Only the kind of event and whose: the attributes also name the account and the tablet's serial.
    log(`${new Date().toISOString()} ${at()} ${event.attributes.event} from ${mine ? 'this spike' : 'another device'}`);
  }
  clearTimeout(stop);
  log(`${at()} the notifications ended on their own (dropped?)`);
}

/** Without the cloud: the sample rendered, its origin written and read back, and pdf.js's text of its first page. */
async function local() {
  const pdf = await withOrigin(await renderSample(), { workspace: 'spike', commit: '0000000', files: ['sample.md'] });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'local.pdf'), pdf);
  log(`origin: ${JSON.stringify(await readOrigin(pdf))}`);
  const pages = await pdfText(pdf);
  log(`${pages.length} pages, ${pages[0]!.width} × ${pages[0]!.height} pt`);
  for (const p of pages) log(`--- ${p.items.length} items\n${p.text.slice(0, 700)}`);
}

const [cmd, arg] = process.argv.slice(2);
const run = { pair: () => pair(arg!), send, read, local, listen: () => listen(Number(arg ?? 10)) }[cmd as 'send'];
if (!run) {
  log('pair <code> | send | read | local | listen [minutes]');
  process.exit(1);
}
run().catch((e) => {
  console.error(`FAILED: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
  process.exit(1);
});
