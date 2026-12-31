// reMarkable as a device (decisions 0181, 0277), against rmapi-js 15's own test cloud
// (cloud.ts), through the library's own code: pairing in words, a document sent into
// Kuraa's own folder, nothing else in the person's library written to, what was sent
// listed and read back, and a request the cloud never answers given up and tried again.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { blocks as rmBlocks, Page } from 'rmapi-js';
import { pdfFile } from '@kuraa-writer/format-pdf';
import type { DeviceConnection, DeviceHighlight, DeviceInk, MarkedPage } from '@kuraa-writer/devices/contract';
import { KURAA_AUTHOR, originOf, pageForm, remarkableDevice, TOP, type RemarkableContext } from '../src/index.js';
import { pdfSummary } from './pdf-summary.js';
import { COMMENTS, ORIGIN } from './sent-fixture.js';
import { TestCloud } from './cloud.js';

/** A PDF's text where it lies, as the host gives it: by the PDF format's layout. */
const pdfText = (pdf: Uint8Array) => pdfFile.layout!(pdf);

const PDF = new TextEncoder().encode('%PDF-1.4\n% a document of the test’s own\n%%EOF\n');

describe('reMarkable, as a device (0181)', () => {
  let cloud: TestCloud;
  let dir: string;
  let ctx: RemarkableContext;
  const device = (c: TestCloud = cloud) => remarkableDevice({ ...c.options(), limits: { requestMs: 300, retries: 2, concurrency: 8, tries: 3 } });
  const opened: DeviceConnection[] = [];
  const open = async (): Promise<DeviceConnection> => {
    const d = device();
    const { credential } = await d.credential.check({ secret: 'abcdefgh' }, ctx);
    const c = d.open(credential, ctx);
    opened.push(c);
    return c;
  };
  /** Each item in the library, as the cloud holds it. */
  const items = () => cloud.cloud.items();
  /** The page files of a document as the cloud holds them now, read. */
  const pageFile = (doc: string, page: string) => rmBlocks.BlocksPage.read(cloud.file(doc, `${doc}/${page}.rm`)!);
  /**
   * The field note in `parent`, its .content in the older layout, as rmapi-js 14 wrote one (and the tablet keeps once
   * it has marked it): its page ids in order, and the PDF's page each shows (−1: added on the tablet).
   */
  const seedOlder = (parent: string): { doc: string; ids: string[] } => {
    const older = mkdtempSync(join(tmpdir(), 'kuraa-rm-older-'));
    try {
      cpSync(fileURLToPath(new URL('./fixtures/field-note', import.meta.url)), older, { recursive: true });
      const name = readdirSync(older).find((f) => f.endsWith('.content'))!;
      const content = JSON.parse(readFileSync(join(older, name), 'utf8')) as { cPages: { pages: { id: string; redir?: { value: number } }[] } } & Record<string, unknown>;
      const ids = content.cPages.pages.map((p) => p.id);
      const map = content.cPages.pages.map((p) => p.redir?.value ?? -1);
      expect(map).toEqual([0, -1, 1]);
      const { cPages: _, ...rest } = content;
      writeFileSync(join(older, name), JSON.stringify({ ...rest, formatVersion: 1, pages: ids, redirectionPageMap: map }));
      return { doc: cloud.seed(older, parent), ids };
    } finally {
      rmSync(older, { recursive: true, force: true });
    }
  };
  const topOf = () => JSON.parse(readFileSync(join(dir, 'folder.json'), 'utf8')).top as string;

  beforeEach(() => {
    cloud = new TestCloud();
    dir = mkdtempSync(join(tmpdir(), 'kuraa-rm-'));
    ctx = { cacheDir: dir, log: () => {}, pdfText };
  });
  afterEach(() => {
    for (const c of opened.splice(0)) c.close();
    // A copy of the library's list may still be being written, in the background.
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });

  it('pairs with a one-time code, saying whose account it is, and refuses a code in words', async () => {
    const d = device();
    await expect(d.credential.check({ secret: 'abc' }, ctx)).rejects.toThrow(/eight letters/);
    await expect(d.credential.check({ secret: 'zzzzzzzz' }, ctx)).rejects.toThrow(/did not accept this code\. Get a new one/);
    const { credential, account } = await d.credential.check({ secret: 'ABCDEFGH' }, ctx);
    expect(credential.split('.')).toHaveLength(3);
    expect(account).toEqual({ name: 'ana@example.org' });
    // A code works once.
    await expect(d.credential.check({ secret: 'abcdefgh' }, ctx)).rejects.toThrow(/did not accept/);
    // An account not on Connect is told what that may mean.
    cloud.account.level = 'free';
    cloud.codes.add('ijklmnop');
    expect((await d.credential.check({ secret: 'ijklmnop' }, ctx)).account.limits).toMatch(/Without Connect/);
  });

  it('accepts a pairing made with rmapi-js 14: a device token is a device token', async () => {
    // As 14 kept it: the token the cloud gave on registering, as text.
    const c = device().open(cloud.cloud.deviceToken, ctx);
    opened.push(c);
    expect(await c.send!.sent()).toEqual([]);
  });

  it('sends a PDF into Kuraa’s folder, making the folders once, and writes nothing else of the library', async () => {
    // What the person already has: a document at the top, and one in a folder of theirs.
    const theirs = cloud.pdf('My own notes', PDF);
    const books = cloud.folder('Books');
    const inBooks = cloud.pdf('A book', PDF, books);
    const before = new Map(items().map((e) => [e.id, e.hash]));
    const written = cloud.requests().length;

    const c = await open();
    const a = await c.send!.send(PDF, 'pdf', 'Chapter 3 · 30 Nov 14:05', ['Field notes']);
    const b = await c.send!.send(PDF, 'pdf', 'Chapter 4 · 30 Nov 14:06', ['Field notes']);
    expect(a.folder).toEqual(['Field notes']);

    const now = items();
    const tops = now.filter((e) => e.kind === 'folder' && e.name === TOP && !e.parent);
    expect(tops).toHaveLength(1);
    const field = now.filter((e) => e.kind === 'folder' && e.name === 'Field notes');
    expect(field).toHaveLength(1);
    expect(field[0]!.parent).toBe(tops[0]!.id);
    for (const sent of [a, b]) expect(now.find((e) => e.id === sent.id)?.parent).toBe(field[0]!.id);
    // The person's own documents and folders are as they were.
    for (const [id, hash] of before) expect(now.find((e) => e.id === id)?.hash).toBe(hash);
    // And nothing of theirs was written: only Kuraa's folders, the two documents, and the library's root.
    const ours = new Set([tops[0]!.id, field[0]!.id, a.id, b.id, 'root']);
    // Each file written names the item it is of (`<id>.pdf`, `<id>.metadata`, `<id>/<page>.rm`, `root.docSchema`).
    const touched = cloud.written(written);
    expect(touched.size).toBeGreaterThan(0);
    for (const id of touched) expect(ours.has(id), `wrote to ${id}`).toBe(true);
    expect(touched.has(theirs) || touched.has(books) || touched.has(inBooks)).toBe(false);
    // Where the folder is, remembered on this computer.
    expect(JSON.parse(readFileSync(join(dir, 'folder.json'), 'utf8'))).toEqual({ top: tops[0]!.id });
  });

  it('lists only what is in Kuraa’s folder, and reads back what was sent', async () => {
    const mine = cloud.pdf('My own notes', PDF);
    const c = await open();
    const sent = await c.send!.send(PDF, 'pdf', 'Chapter 3', []);
    const deeper = await c.send!.send(PDF, 'pdf', 'Chapter 5', ['Book', 'Part two']);
    const listed = await c.send!.sent();
    expect(listed.map((s) => [s.name, s.folder]).sort()).toEqual([['Chapter 3', []], ['Chapter 5', ['Book', 'Part two']]]);
    expect(listed.find((s) => s.id === deeper.id)?.version).toBe(deeper.version);
    expect(Buffer.from(await c.send!.file(sent)).equals(Buffer.from(PDF))).toBe(true);
    // A document of the person's own, outside Kuraa's folder, is not read.
    const hash = items().find((e) => e.id === mine)!.hash;
    await expect(c.send!.file({ id: mine, version: hash, name: 'My own notes', folder: [] })).rejects.toThrow(/no longer in the Kuraa folder/);
  });

  it('reads the root once for the calls of a round (0287), not once or twice for each, and again after a write of its own', async () => {
    const linked = [cloud.pdf('One', PDF), cloud.pdf('Two', PDF), cloud.pdf('Three', PDF)];
    const c = await open();
    await c.send!.send(PDF, 'pdf', 'Sent', []);
    // The send's copy of the library's list kept (and pruned, its first time: then hourly), in the background.
    await new Promise((r) => setTimeout(r, 50));
    // A round: each link looking for its document, the notebooks and what was sent listed.
    const roots = (from: number) => cloud.requests(from).filter((r) => r.method === 'GET' && new URL(r.url).pathname === '/sync/v4/root').length;
    const from = cloud.requests().length;
    for (const id of linked) expect(await c.send!.find!(id)).toMatchObject({ id });
    await c.captures!.list();
    await c.send!.sent();
    // The copy of the library's list kept as it was written, in the background.
    await new Promise((r) => setTimeout(r, 50));
    expect(roots(from)).toBeLessThanOrEqual(1);
    // Something sent is found at once: the write made the listing stale.
    const after = cloud.requests().length;
    const more = await c.send!.send(PDF, 'pdf', 'Sent too', []);
    expect((await c.send!.sent()).map((s) => s.id)).toContain(more.id);
    expect(roots(after)).toBeGreaterThanOrEqual(1);
  });

  // Since 0242 (run contract 2.0) the component writes where a document came from and draws its comments into it, not
  // the host. What it sends is the PDF the host made before, annotation by annotation (field-note-sent-before.json: the
  // host's withOrigin and withComments, summarised by pdfSummary, at the commit before they moved).
  it('writes where it came from and draws its comments into what it sends: the PDF the host made before; and says where each sent came from', async () => {
    const field = new Uint8Array(readFileSync(new URL('./fixtures/field-note.pdf', import.meta.url)));
    const before = JSON.parse(readFileSync(new URL('./fixtures/field-note-sent-before.json', import.meta.url), 'utf8')) as { inMargin: number; atEnd: number; pdf: unknown };
    const c = await open();
    const sent = await c.send!.send(field, 'pdf', 'Field Note (with comments)', ['Fieldwork'], { origin: ORIGIN, comments: COMMENTS });
    expect([sent.inMargin, sent.atEnd]).toEqual([before.inMargin, before.atEnd]);
    const there = await c.send!.file(sent);
    expect(await pdfSummary(there)).toEqual(before.pdf);
    expect(await originOf(there)).toEqual(ORIGIN);
    // Sent with no comments: where it came from alone, the rest as rendered; with neither, as it was.
    const plain = await c.send!.send(field, 'pdf', 'Field Note', ['Fieldwork'], { origin: ORIGIN });
    expect([plain.inMargin, plain.atEnd]).toEqual([undefined, undefined]);
    expect(await originOf(await c.send!.file(plain))).toEqual(ORIGIN);
    const bare = await c.send!.send(field, 'pdf', 'Field Note bare', ['Fieldwork']);
    expect(Buffer.from(await c.send!.file(bare)).equals(Buffer.from(field))).toBe(true);
    // Where each came from, read from what is there (and remembered: once for each), by any computer paired.
    const listed = await c.send!.sent();
    const byName = (l: { name: string; origin?: unknown }[]) => l.map((x) => [x.name, x.origin]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    expect(byName(listed)).toEqual([['Field Note', ORIGIN], ['Field Note (with comments)', ORIGIN], ['Field Note bare', null]]);
    const octx = { ...ctx, cacheDir: mkdtempSync(join(tmpdir(), 'kuraa-rm-other-')) };
    cloud.codes.add('qrstuvwx');
    const other = device().open((await device().credential.check({ secret: 'qrstuvwx' }, octx)).credential, octx);
    opened.push(other);
    expect(byName(await other.send!.sent())).toEqual(byName(listed));
  });

  it('finds its folder again where the one remembered is gone, and makes it where there is none', async () => {
    const c = await open();
    await c.send!.send(PDF, 'pdf', 'One', []);
    const top = topOf();
    // A folder remembered that is no longer there: the one named Kuraa at the top is used.
    writeFileSync(join(dir, 'folder.json'), JSON.stringify({ top: 'gone' }));
    await c.send!.send(PDF, 'pdf', 'Two', []);
    expect(topOf()).toBe(top);
  });

  it('keeps where its folder is with the host, written whole, nothing in the cache (0823)', async () => {
    // Opened where the host keeps the part's files: the folder remembered there, and the same one used again.
    const store = new Map<string, string>();
    const kept = { ...ctx, kept: (name: string) => ({ read: async () => store.get(name) ?? null, write: async (t: string) => void store.set(name, t) }) };
    const c = device().open(cloud.cloud.deviceToken, kept);
    opened.push(c);
    await c.send!.send(PDF, 'pdf', 'One', []);
    const top = (JSON.parse(store.get('folder')!) as { top: string }).top;
    await c.send!.send(PDF, 'pdf', 'Two', []);
    expect(JSON.parse(store.get('folder')!)).toEqual({ top });
    expect(existsSync(join(dir, 'folder.json'))).toBe(false);
    expect(items().filter((e) => e.kind === 'folder' && e.name === TOP && !e.parent)).toHaveLength(1);
  });

  it('keeps its copy of the library’s list on this computer, so after a restart only what changed is read', async () => {
    const seeding = cloud.cloud.seeding();
    for (let i = 0; i < 5; i++) seeding.pdf(cloud.cloud.newItemId(), `Mine ${i}`, PDF);
    seeding.put();
    const d = device();
    const { credential } = await d.credential.check({ secret: 'abcdefgh' }, ctx);
    const first = d.open(credential, ctx);
    opened.push(first);
    await first.send!.send(PDF, 'pdf', 'One', []);
    await expect.poll(() => existsSync(join(dir, 'cloud.json'))).toBe(true);
    // It names the person's documents: theirs alone to read.
    if (process.platform !== 'win32') expect(statSync(join(dir, 'cloud.json')).mode & 0o777).toBe(0o600);
    first.close();
    // As after a restart: a new connection, the same folder of its own.
    const again = d.open(credential, ctx);
    opened.push(again);
    const from = cloud.requests().length;
    expect((await again.send!.sent()).map((x) => x.name)).toEqual(['One']);
    const read = cloud.requests(from).filter((r) => r.method === 'GET' && new URL(r.url).pathname.startsWith('/sync/v3/files/'));
    // Nothing read again but the root's list, which has not changed either: every item's files were kept.
    expect(read.map((r) => r.headers.find(([k]) => k === 'rm-filename')?.[1])).toEqual([]);
  });

  it('lists a library a few reads at once, so one item the cloud never answers is given up and read again, not waited on', async () => {
    const seeding = cloud.cloud.seeding();
    for (let i = 0; i < 40; i++) seeding.pdf(cloud.cloud.newItemId(), `Mine ${i}`, PDF);
    seeding.put();
    const c = await open();
    await c.send!.send(PDF, 'pdf', 'Ours', []);
    // Another computer, with nothing kept: every item's metadata read, one of them never answered the first time.
    const other = mkdtempSync(join(tmpdir(), 'kuraa-rm-other-'));
    try {
      const octx = { cacheDir: other, log: () => {}, pdfText };
      cloud.codes.add('qrstuvwx');
      const fresh = device().open((await device().credential.check({ secret: 'qrstuvwx' }, octx)).credential, octx);
      opened.push(fresh);
      cloud.peak = 0;
      cloud.stallFile = '.metadata';
      expect((await fresh.send!.sent()).map((x) => x.name)).toEqual(['Ours']);
      expect(cloud.stallFile).toBeNull();
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
    expect(cloud.peak).toBeLessThanOrEqual(8);
    expect(cloud.peak).toBeGreaterThan(1);
  }, 20_000);

  it('reads the marks made on a Paper Pro from each page’s own file: highlights, a passage over two lines joined, and ink', async () => {
    const c = await open();
    await c.send!.send(PDF, 'pdf', 'Ours', []);
    // The owner's document, highlighted and written on, as their tablet left it in the cloud.
    const doc = cloud.seed(fileURLToPath(new URL('./fixtures/field-note', import.meta.url)), topOf());
    const item = (await c.send!.sent()).find((x) => x.id === doc)!;
    expect(item.name).toBe('A Field Note · 30 Nov, 13:43');
    const written = cloud.requests().length;
    const pages = await c.marks!.marks(item);
    // The first page of the PDF, and the page added on the tablet (between it and the PDF's second, which has none).
    expect(pages.map((p) => p.page)).toEqual([0, null]);
    const [first, added] = pages as [MarkedPage, MarkedPage];
    // Highlights: five fragments, two of them one passage over two lines.
    const highlights = first.marks.filter((m): m is DeviceHighlight => m.kind === 'highlight');
    expect(highlights.map((m) => [m.text, m.colour])).toEqual([
      ['I never trusted the council', 'yellow'],
      ['reached the affluent streets first', 'green'],
      ['Her neighbour put it differently: the officials were not cruel, only overwhelmed, and the difference mattered to him. He', 'yellow'],
      ['described the same sequence:', 'green'],
    ]);
    // Each where the tablet drew it (0251): a box a line, in the PDF's points from the page's top middle, and its
    // colour as shown. The last: 307.0 to 442.2 across and 371.5 to 383.1 up in the page's own space, as 0251's spike
    // found (the tablet's box, which a PDF reader's highlight then follows the glyphs within).
    expect(highlights.map((m) => m.rects?.length)).toEqual([1, 1, 2, 1]);
    expect(highlights.map((m) => m.hex)).toEqual(['#f2d300', '#3faa4f', '#f2d300', '#3faa4f']);
    const sequence = highlights[3]!.rects![0]!;
    expect(306 + sequence.x).toBeCloseTo(307.0, 0);
    expect(306 + sequence.x + sequence.w).toBeCloseTo(442.2, 0);
    expect(792 - sequence.y).toBeCloseTo(383.1, 0);
    expect(792 - sequence.y - sequence.h).toBeCloseTo(371.5, 0);
    // Ink: the underline, the circle, the note in the margin (ten strokes, past the text), the arrow; where each is, in
    // the PDF's points from the page's top middle (its left half negative).
    const ink = first.marks.filter((m): m is DeviceInk => m.kind === 'ink');
    expect(ink.map((m) => [m.box && Math.round(m.box.x), m.box && Math.round(m.box.y), (m.svg.match(/<path /g) ?? []).length])).toEqual([[-178, 514, 1], [97, 450, 1], [219, 238, 10], [226, 407, 2]]);
    // Its strokes where they lie (0251), as many as its paths, each point within its box, a ballpoint's width.
    expect(ink.map((m) => m.strokes?.length)).toEqual([1, 1, 10, 2]);
    for (const m of ink) {
      for (const s of m.strokes!) {
        expect(s.colour).toMatch(/^#[0-9a-f]{6}$/);
        expect(s.width).toBeGreaterThan(0.5);
        expect(s.width).toBeLessThan(3);
        for (const [x, y] of s.points) {
          expect(x).toBeGreaterThanOrEqual(m.box!.x - 0.01);
          expect(x).toBeLessThanOrEqual(m.box!.x + m.box!.w + 0.01);
          expect(y).toBeGreaterThanOrEqual(m.box!.y - 0.01);
          expect(y).toBeLessThanOrEqual(m.box!.y + m.box!.h + 0.01);
        }
      }
    }
    for (const m of ink) expect(m.svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[\d. ]+" width="[\d.]+" height="[\d.]+">(<path d="[ML\d. -]+" fill="none" stroke="#[0-9a-f]{6}" stroke-width="[\d.]+" stroke-linecap="round" stroke-linejoin="round"( stroke-opacity="0.4")?\/>)+<\/svg>$/);
    // Each placed by the words of the page it is on (0242: the component's, the PDF's text read by the host's PDF
    // format): what the owner said they marked, an underline and a circle, and the note and arrow beside their lines.
    expect(ink.map((m) => m.about?.how)).toEqual(['over', 'over', 'beside', 'beside']);
    expect(ink.slice(0, 2).map((m) => m.about?.text)).toEqual(['who had been helped before spoke', 'and some']);
    expect(ink[3]!.about?.text).toBe('Café owners, fishermen and retired teachers all described the same sequence: the warning that');
    // On the added page, all of it written after the page had typed text: anchored to the text, so drawn, not placed.
    expect(added.marks.every((m) => m.kind === 'ink' && m.box === null && m.about === undefined && m.strokes === undefined)).toBe(true);
    expect(added.marks.length).toBeGreaterThan(0);
    // Each by the page's id and the first fragment's or stroke's own, which never change.
    const marks = [...first.marks, ...added.marks];
    expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
    for (const m of first.marks) expect(m.id.startsWith(`${first.id}:`)).toBe(true);
    // The ids as Kuraa has always said them (kept in workspaces): the page's id, the item's author and counter.
    expect(highlights[0]!.id).toBe(`${first.id}:1:20`);
    // Reading marks writes nothing.
    expect(cloud.requests(written).filter((r) => r.method === 'PUT')).toEqual([]);
  });

  it('lists the notebooks in Kuraa’s folder and takes one as Markdown: its heading and numbered list, its handwriting after them', async () => {
    const c = await open();
    await c.send!.send(PDF, 'pdf', 'Ours', []);
    // The owner's notebook, as their tablet left it: a heading, three numbered items, two lines written by hand.
    cloud.seed(fileURLToPath(new URL('./fixtures/notebook', import.meta.url)), topOf());
    const notebooks = await c.captures!.list();
    expect(notebooks.map((n) => [n.name, n.folder])).toEqual([['Notebook 3', []]]);
    // What was sent is not among them, nor is a notebook among what was sent.
    expect((await c.send!.sent()).map((s) => s.name)).toEqual(['Ours']);
    const taken = await c.captures!.take(notebooks[0]!, 'Notebook 3.md.files');
    // The handwriting one drawing, across the page's text as the text is across the page here, and no figure (no
    // caption): its title says what it is. Its two groups, both anchored to the text's end, drawn where they were
    // (0233): "text", a group of its own written after the rest, on the first line to the right of "handwritten", not
    // under the rest.
    expect(taken.markdown).toMatch(/^# One item\n\n1\. Item\n2\. Another\n3\. Third\n\n!\[\]\(<Notebook 3\.md\.files\/page-1-1\.svg> "Handwriting"\)\{width=100%\}\n$/);
    expect(taken.files.map((f) => [f.name, f.type])).toEqual([['page-1-1.svg', 'image/svg+xml']]);
    const svg = new TextDecoder().decode(taken.files[0]!.bytes);
    const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)!;
    // The text is from -468 to 468 (x from the page's middle); the ink, its anchor's origin added, from -451 (under
    // the text's start) to 476, a little past its right edge, which widens the drawing that much.
    expect(Number(w)).toBeCloseTo(468 + 476 + 12, -1);
    expect(Number(h)).toBeCloseTo(190 - 67 + 24, -1);
    // Where it was across the page: its leftmost point just right of the text's start (the drawing's left edge, -468).
    const xs = [...svg.matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1]));
    expect(Math.min(...xs)).toBeCloseTo(-451 + 468, -1);
    for (const f of taken.files) expect(new TextDecoder().decode(f.bytes)).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*>(<path [^>]+\/>)+<\/svg>$/);
    // Taking a document Kuraa sent as a notebook is refused.
    const ours = (await c.send!.sent())[0]!;
    await expect(c.captures!.take(ours, 'x')).rejects.toThrow(/not a notebook/);
  });

  it('lists the whole library to browse, its trash left out, and opens a document anywhere only when asked, writing nothing', async () => {
    const books = cloud.folder('Books');
    const inBooks = cloud.pdf('A book', PDF, books);
    const binned = cloud.pdf('Thrown away', PDF, 'trash');
    const old = cloud.folder('Old', 'trash');
    const inOld = cloud.pdf('In a folder thrown away', PDF, old);
    const c = await open();
    const sent = await c.send!.send(PDF, 'pdf', 'Chapter 3', ['Field notes']);
    const top = topOf();
    cloud.seed(fileURLToPath(new URL('./fixtures/notebook', import.meta.url)), books);
    const written = cloud.requests().length;

    const { entries, own } = await c.library!.list();
    expect(own).toBe(top);
    const by = (name: string) => entries.find((e) => e.name === name);
    expect(by('Books')).toMatchObject({ folder: true, parent: '' });
    expect(by('A book')).toMatchObject({ id: inBooks, folder: false, parent: books });
    expect(by('Notebook 3')).toMatchObject({ folder: false, parent: books });
    expect(by('Chapter 3')?.parent).toBe(by('Field notes')?.id);
    expect(by('Field notes')?.parent).toBe(top);
    // The trash, and what is in a folder in it, are not listed.
    for (const gone of [binned, old, inOld]) expect(entries.some((e) => e.id === gone)).toBe(false);
    // Listing reads no document's file.
    const files = (from: number) => cloud.requests(from).map((r) => r.headers.find(([k]) => k === 'rm-filename')?.[1] ?? '');
    expect(files(written).filter((f) => /\.(pdf|epub|rm)$/.test(f))).toEqual([]);

    // A PDF anywhere, as it is there; one Kuraa sent too.
    const book = await c.library!.open(inBooks);
    expect(book.format === 'pdf' && Buffer.from(book.bytes).equals(Buffer.from(PDF))).toBe(true);
    expect((await c.library!.open(sent.id)).name).toBe('Chapter 3');
    // A notebook, as blocks: its heading, its numbered items counted, its handwriting as drawings.
    const nb = await c.library!.open(by('Notebook 3')!.id);
    if (nb.format !== 'notebook') throw new Error('not a notebook');
    const blocks = nb.pages[0]!;
    expect(blocks.filter((b) => b.kind === 'text' && b.text).map((b) => (b.kind === 'text' ? [b.style, b.text, b.number ?? null] : null))).toEqual([
      ['heading', 'One item', null], ['numbered', 'Item', 1], ['numbered', 'Another', 2], ['numbered', 'Third', 3],
    ]);
    const drawings = blocks.filter((b) => b.kind === 'drawing');
    expect(drawings).toHaveLength(1);
    for (const d of drawings) if (d.kind === 'drawing') expect(d.svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    // Something in the trash, or gone, is not opened, in words.
    await expect(c.library!.open(binned)).rejects.toThrow(/no longer in your reMarkable’s library/);
    await expect(c.library!.open('nothing')).rejects.toThrow(/no longer in your reMarkable’s library/);
    // A notebook anywhere, found by its id to bring in or link (0233): its folders from the library's top, and taken
    // as one in the Kuraa folder is. A PDF, one in the trash, or one gone: none.
    const found = await c.captures!.find!(by('Notebook 3')!.id);
    expect(found).toMatchObject({ name: 'Notebook 3', folder: ['Books'] });
    expect((await c.captures!.take(found!, 'Notebook 3.md.files')).markdown).toMatch(/^# One item\n\n1\. Item\n/);
    for (const none of [inBooks, binned, inOld, 'nothing']) expect(await c.captures!.find!(none)).toBeNull();
    // Browsing, and finding, write nothing.
    expect(cloud.requests(written).filter((r) => r.method === 'PUT')).toEqual([]);
  });

  it('says each entry’s version and what each document is (0465), reading no document’s file and nothing twice at one version', async () => {
    const books = cloud.folder('Books');
    const pdf = cloud.pdf('A book', PDF, books);
    const binned = cloud.pdf('Thrown away', PDF, 'trash');
    cloud.seed(fileURLToPath(new URL('./fixtures/notebook', import.meta.url)), books);
    const c = await open();
    const { entries } = await c.library!.list();
    const nb = entries.find((e) => e.name === 'Notebook 3')!;
    for (const e of entries) expect(e.version).toMatch(/^[0-9a-f]{64}$/);
    const from = cloud.requests().length;
    expect(await c.library!.formats!([pdf, nb.id, books, binned, 'nothing'])).toEqual({ [pdf]: 'pdf', [nb.id]: 'notebook' });
    const files = (n: number) => cloud.requests(n).map((r) => new URL(r.url).pathname);
    // Their small files, not their own: no PDF, no page.
    expect(cloud.requests(from).map((r) => r.headers.find(([k]) => k === 'rm-filename')?.[1] ?? '').filter((f) => /\.(pdf|epub|rm)$/.test(f))).toEqual([]);
    // Asked again at the same versions: nothing more of the cloud's files read.
    const again = cloud.requests().length;
    expect(await c.library!.formats!([pdf, nb.id])).toEqual({ [pdf]: 'pdf', [nb.id]: 'notebook' });
    expect(files(again).filter((f) => f.startsWith('/sync/v3/files/') && !f.endsWith('/root'))).toEqual([]);
  });

  it('makes a folder anywhere and moves folders and documents to the trash as the person asks (0390): never deleted for good, nothing else written', async () => {
    const books = cloud.folder('Books');
    const inBooks = cloud.pdf('A book', PDF, books);
    const old = cloud.folder('Old', books);
    const inOld = cloud.pdf('An old book', PDF, old);
    const loose = cloud.pdf('Loose', PDF);
    const kept = cloud.pdf('Kept', PDF);
    const c = await open();
    const before = cloud.requests().length;
    const parentOf = (id: string) => cloud.cloud.metadata(id)?.parent ?? '';

    // A folder at the top, and one in a folder of the person's own: as listed.
    const top = await c.library!.makeFolder!('  Reading  ', '');
    expect(top).toEqual({ id: top.id, name: 'Reading', parent: '', folder: true, modified: null });
    const inside = await c.library!.makeFolder!('Later', books);
    expect(parentOf(inside.id)).toBe(books);
    const { entries } = await c.library!.list();
    expect(entries.find((e) => e.id === inside.id)).toMatchObject({ name: 'Later', parent: books, folder: true });
    // No name, or a folder gone: refused in words, nothing made.
    await expect(c.library!.makeFolder!('   ', '')).rejects.toThrow(/needs a name/);
    await expect(c.library!.makeFolder!('Nowhere', 'no-such-folder')).rejects.toThrow(/no longer in your reMarkable’s library/);

    // A folder and a document in it asked for together, and a document at the top: the folder moved with what is in it,
    // the document in it not on its own; one gone let be.
    const r = await c.library!.trash!([old, inOld, loose, 'no-such-thing']);
    expect(r).toEqual({ trashed: 2 });
    expect(parentOf(old)).toBe('trash');
    expect(parentOf(loose)).toBe('trash');
    // What was in the folder is still in it, the folder in the trash: taken out of the trash on the tablet, all of it is back.
    expect(parentOf(inOld)).toBe(old);
    const listed = (await c.library!.list()).entries.map((e) => e.id);
    for (const gone of [old, inOld, loose]) expect(listed).not.toContain(gone);
    for (const still of [books, inBooks, kept, top.id, inside.id]) expect(listed).toContain(still);
    // Nothing deleted for good: every item still in the cloud, with its files.
    for (const id of [old, inOld, loose]) expect(cloud.cloud.item(id)).toBeTruthy();
    expect(cloud.file(loose, `${loose}.pdf`)).toBeTruthy();
    // Moved again: let be.
    expect(await c.library!.trash!([loose])).toEqual({ trashed: 0 });
    // No document's file written: only the folders made, and the metadata of what was moved.
    const written = cloud.written(before);
    for (const id of [inBooks, inOld, kept, books]) expect(written.has(id)).toBe(false);
  });

  it('adds a PDF or an EPUB in any folder as the person drops it there (0720): a new document, never one replaced', async () => {
    const books = cloud.folder('Books');
    const same = cloud.pdf('Paper', PDF, books);
    const epub = new Uint8Array([...new TextEncoder().encode('PK\x03\x04'), ...new Uint8Array(26), ...new TextEncoder().encode('mimetypeapplication/epub+zip')]);
    const c = await open();
    const before = cloud.requests().length;
    const parentOf = (id: string) => cloud.cloud.metadata(id)?.parent ?? '';

    const top = await c.library!.add!('  Loose  ', PDF, 'pdf', '');
    expect(top).toMatchObject({ name: 'Loose', parent: '', folder: false, modified: null });
    expect(top.version).toMatch(/^[0-9a-f]{64}$/);
    const paper = await c.library!.add!('Paper', PDF, 'pdf', books);
    const book = await c.library!.add!('A book', epub, 'epub', books);
    expect(parentOf(top.id)).toBe('');
    expect(parentOf(paper.id)).toBe(books);
    // A name already there: another document beside it, the one there untouched.
    expect(paper.id).not.toBe(same);
    expect(cloud.written(before).has(same)).toBe(false);
    expect(await c.library!.formats!([top.id, paper.id, book.id])).toEqual({ [top.id]: 'pdf', [paper.id]: 'pdf', [book.id]: 'epub' });
    expect(cloud.file(book.id, `${book.id}.epub`)).toEqual(epub);
    const { entries } = await c.library!.list();
    expect(entries.find((e) => e.id === book.id)).toMatchObject({ name: 'A book', parent: books, folder: false });
    // No name, or a folder gone: refused in words, nothing added.
    await expect(c.library!.add!('   ', PDF, 'pdf', '')).rejects.toThrow(/needs a name/);
    await expect(c.library!.add!('Nowhere', PDF, 'pdf', 'no-such-folder')).rejects.toThrow(/no longer in your reMarkable’s library/);
  });

  it('takes what is in the trash out of it, to the top (1134): a folder with all in it, nothing else moved', async () => {
    const books = cloud.folder('Books');
    const inBooks = cloud.pdf('A book', PDF, books);
    const old = cloud.folder('Old', 'trash');
    const inOld = cloud.pdf('An old book', PDF, old);
    const c = await open();
    expect((await c.library!.list()).trashed?.map((e) => e.id)).toEqual([old]);
    // What is not in the trash itself is let be: a book in the library, one in the folder in the trash, one gone.
    expect(await c.library!.restore!([old, inOld, inBooks, 'no-such-thing'])).toEqual({ restored: 1 });
    const { entries, trashed } = await c.library!.list();
    expect(trashed).toEqual([]);
    expect(entries.find((e) => e.id === old)?.parent).toBe('');
    expect(entries.find((e) => e.id === inOld)?.parent).toBe(old);
    expect(entries.find((e) => e.id === inBooks)?.parent).toBe(books);
  });

  it('moves to the trash again where the library changed while it was being written (0390)', async () => {
    const loose = cloud.pdf('Loose', PDF);
    const c = await open();
    await c.library!.list();
    cloud.cloud.stealRaces(1);
    expect(await c.library!.trash!([loose])).toEqual({ trashed: 1 });
    expect(cloud.cloud.metadata(loose)?.parent).toBe('trash');
  });

  it('reads the marks and pages of a document whose .content is in the older layout (pages and redirectionPageMap, as a PDF rmapi-js 14 sent keeps it)', async () => {
    const c = await open();
    await c.send!.send(PDF, 'pdf', 'Ours', []);
    const { doc, ids } = seedOlder(topOf());

    // The marks on the PDF's first page and on the page added on the tablet, as in the tablet's own layout.
    const drawn = await c.pages!.read(doc);
    expect(drawn.pages.map((p) => [p.id, p.pdfPage])).toEqual([[ids[0], 0], [ids[1], null], [ids[2], 1]]);
    // Drawn, a highlight a line (five); as marks, a passage over two lines one (four).
    expect(drawn.pages[0]!.highlights).toHaveLength(5);
    expect(drawn.pages[0]!.strokes.length).toBeGreaterThan(0);
    const marked = await c.marks!.marks((await c.send!.sent()).find((x) => x.id === doc)!);
    expect(marked.map((p) => p.page)).toEqual([0, null]);
    expect(marked[0]!.marks.filter((m) => m.kind === 'highlight')).toHaveLength(4);
  });

  it('writes edits to a document in the older layout as the tablet does: Kuraa named in the pages alone, the .content left as it is', async () => {
    const books = cloud.folder('Books');
    const c = await open();
    const { doc, ids } = seedOlder(books);
    const before = cloud.content(doc);

    // A stroke and a highlight on the PDF's first page (which the tablet has written, as author 1), a stroke on its
    // second (no file yet).
    const done = await c.pages!.edit!(doc, [
      { kind: 'stroke', page: ids[0]!, pen: 'ballpoint', colour: '#000000', width: 2, points: [-300, 1500, -100, 1500] },
      { kind: 'highlight', page: ids[0]!, text: 'Three themes', colour: '#3faa4f', rects: [{ x: -400, y: 900, w: 200, h: 30 }] },
      { kind: 'stroke', page: ids[2]!, pen: 'fineliner', colour: '#d63a2f', width: 4, points: [0, 200, 100, 200] },
    ]);
    expect(done.added.map((id) => Number(id.split(':')[0]))).toEqual([2, 2, 2]);
    // The .content as it was: still the older layout, no authors added.
    expect(cloud.content(doc)).toEqual(before);
    // Kuraa named in each page it wrote, by the number it wrote as.
    for (const id of [ids[0]!, ids[2]!]) {
      const rows = pageFile(doc, id).blocks.flatMap((b) => (b.body.type === 'authorIds' ? b.body.value : []));
      expect(rows.filter((r) => r.author === 2).map((r) => rmBlocks.authorInstall(r))).toEqual([pageForm(KURAA_AUTHOR)]);
    }
    // Read back: each where it was written.
    const after = await c.pages!.read(doc);
    expect(after.pages[0]!.strokes.map((s) => s.id)).toContain(done.added[0]);
    expect(after.pages[0]!.highlights.map((h) => [h.id, h.text])).toContainEqual([done.added[1], 'Three themes']);
    expect(after.pages[2]!.strokes.map((s) => [s.id, s.pen])).toEqual([[done.added[2], 'fineliner']]);

    // Again: Kuraa's number found in the pages, kept.
    const again = await c.pages!.edit!(doc, [{ kind: 'stroke', page: ids[1]!, pen: 'ballpoint', colour: '#000000', width: 2, points: [0, 100, 50, 100] }]);
    expect(Number(again.added[0]!.split(':')[0])).toBe(2);
    expect(cloud.content(doc)).toEqual(before);
  });

  it('reads a document’s pages as the tablet draws them (0252, step 2): each stroke, highlight and line of typed text where it is, writing nothing', async () => {
    const books = cloud.folder('Books');
    const c = await open();
    // The owner's notebook and their field note, as their tablet left them.
    cloud.seed(fileURLToPath(new URL('./fixtures/notebook', import.meta.url)), books);
    cloud.seed(fileURLToPath(new URL('./fixtures/field-note', import.meta.url)), books);
    const written = cloud.requests().length;
    const { entries } = await c.library!.list();
    const idOf = (name: string) => entries.find((e) => e.name === name)!.id;

    // The notebook: one page of its own size, on its template; its typed text where its block is, in its styles; its
    // two lines written by hand, each a group anchored to the text's end, its strokes from the group's origin.
    const nb = await c.pages!.read(idOf('Notebook 3'));
    expect(nb).toMatchObject({ name: 'Notebook 3', format: 'notebook', dpi: 229 });
    expect(nb.pages).toHaveLength(1);
    const page = nb.pages[0]!;
    expect(page).toMatchObject({ pdfPage: null, size: { width: 1404, height: 1872 }, template: 'P Dots S', strokes: [], highlights: [] });
    expect(page.text).toMatchObject({ x: -468, y: 234, width: 936 });
    expect(page.text!.paragraphs).toEqual([
      { style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item', number: 1 },
      { style: 'numbered', text: 'Another', number: 2 }, { style: 'numbered', text: 'Third', number: 3 },
    ]);
    expect(page.groups.map((g) => [g.anchor, g.originX, g.strokes.length])).toEqual([['end', -341, 17], ['end', -341, 6]]);
    const first = page.groups[0]!.strokes[0]!;
    expect(first).toMatchObject({ pen: expect.any(String), colour: '#000000' });
    expect(first.points.slice(0, 2)).toEqual([-102.2, 113.7]);
    expect(first.points.length % 2).toBe(0);

    // The field note, a PDF: its first page with the owner's highlights (each line a rectangle) and their ink, on the
    // page itself; the page they added on the tablet, its typed text and the handwriting anchored to it, one group
    // to the fourth paragraph's end, one to the twelfth's, three to the text's end; its second page, unmarked, blank.
    const note = await c.pages!.read(idOf('A Field Note · 30 Nov, 13:43'));
    expect(note.format).toBe('pdf');
    expect(note.pages.map((p) => [p.pdfPage, p.size])).toEqual([[0, null], [null, { width: 1404, height: 1872 }], [1, null]]);
    const [p1, added, p2] = note.pages as [typeof page, typeof page, typeof page];
    expect(p1.highlights.map((h) => h.text)).toEqual([
      'I never trusted the council', expect.stringMatching(/^Her neighbour put it differently/), 'mattered to him. He',
      'described the same sequence:', 'reached the affluent streets first',
    ]);
    // In their colours (yellow, green), by their codes: the tablet writes each one's packed colour as black.
    expect(p1.highlights.map((h) => h.colour)).toEqual(['#f2d300', '#f2d300', '#f2d300', '#3faa4f', '#3faa4f']);
    expect(p1.highlights[0]!.rects).toEqual([{ x: expect.closeTo(280, 0), y: expect.closeTo(511, 0), w: expect.closeTo(391, 0), h: expect.closeTo(39, 0) }]);
    expect(p1.strokes).toHaveLength(14);
    expect(p1).toMatchObject({ groups: [], text: null, template: null });
    expect(added.text!.paragraphs.map((p) => p.text)).toEqual([...Array(13).fill(''), 'Here']);
    expect(added.groups.map((g) => g.anchor)).toEqual([{ paragraph: 3, offset: 0 }, { paragraph: 11, offset: 0 }, 'end', 'end', 'end']);
    expect(added.strokes).toEqual([]);
    expect(p2).toMatchObject({ strokes: [], groups: [], highlights: [], text: null });

    await expect(c.pages!.read('nothing')).rejects.toThrow(/no longer in your reMarkable’s library/);
    expect(cloud.requests(written).filter((r) => r.method === 'PUT')).toEqual([]);
  });

  it('writes edits made in Kuraa to a document’s pages (0252, step 3): as an author of its own, ids above every id on the page, a deletion as the tablet makes one', async () => {
    const books = cloud.folder('Books');
    const c = await open();
    cloud.seed(fileURLToPath(new URL('./fixtures/notebook', import.meta.url)), books);
    cloud.seed(fileURLToPath(new URL('./fixtures/field-note', import.meta.url)), books);
    const { entries } = await c.library!.list();
    const idOf = (name: string) => entries.find((e) => e.name === name)!.id;

    // The notebook: a stroke drawn under the text, and the last stroke of the second line written by hand deleted.
    const nb = idOf('Notebook 3');
    const before = await c.pages!.read(nb);
    const page = before.pages[0]!;
    const gone = page.groups[1]!.strokes.at(-1)!.id;
    const done = await c.pages!.edit!(nb, [
      { kind: 'stroke', page: page.id, pen: 'ballpoint', colour: '#000000', width: 2, points: [-450, 1350, -150, 1350, -150, 1500] },
      { kind: 'delete', page: page.id, id: gone },
    ]);
    expect(done.version).not.toBe(before.version);
    // Numbered above every id on the page (the tablet's largest is 1:81), as Kuraa (2): the tablet drops a stroke
    // numbered below its neighbour. Not past the text's end (2^48 − 1), which an anchor names but is no id.
    expect(done.added).toHaveLength(1);
    const [author, counter] = done.added[0]!.split(':').map(Number);
    expect(author).toBe(2);
    expect(counter).toBeGreaterThan(81);
    expect(counter).toBeLessThan(1000);
    const after = await c.pages!.read(nb);
    expect(after.version).toBe(done.version);
    const p = after.pages[0]!;
    expect(p.strokes.map((s) => [s.id, s.pen, s.colour, s.points.slice(0, 4)])).toEqual([[done.added[0], 'ballpoint', '#000000', [-450, 1350, -150, 1350]]]);
    expect(p.groups[1]!.strokes.map((s) => s.id)).not.toContain(gone);
    expect(p.groups[1]!.strokes).toHaveLength(page.groups[1]!.strokes.length - 1);
    // The rest as it was: its text, its other line.
    expect(p.text).toEqual(page.text);
    expect(p.groups[0]).toEqual(page.groups[0]);
    // Kuraa named among the document's authors, by the number it wrote as.
    const content = cloud.content(nb) as { cPages: { uuids: { first: string; second: number }[] } };
    expect(content.cPages.uuids).toContainEqual({ first: '4b757261-6100-4a5e-9c0d-3a7f1e2b5c61', second: 2 });
    // The page as it was, kept on this computer first.
    expect(readdirSync(join(dir, 'before', nb)).filter((f) => f.startsWith(`${page.id}.`))).toHaveLength(1);

    // Again: Kuraa's number kept, its ids above its own last; a mark already gone let be.
    const again = await c.pages!.edit!(nb, [
      { kind: 'stroke', page: page.id, pen: 'fineliner', colour: '#d63a2f', width: 4, points: [100, 1400, 300, 1400] },
      { kind: 'delete', page: page.id, id: gone },
    ]);
    expect(Number(again.added[0]!.split(':')[1])).toBeGreaterThan(counter!);
    const twice = (await c.pages!.read(nb)).pages[0]!;
    expect(twice.strokes.map((s) => [s.pen, s.colour])).toEqual([['ballpoint', '#000000'], ['fineliner', '#d63a2f']]);
    expect(twice.strokes[1]!.width).toBeCloseTo(4, 0);

    // The field note's second page, which has no file yet: given one, with the stroke on it.
    const note = idOf('A Field Note · 30 Nov, 13:43');
    const second = (await c.pages!.read(note)).pages.find((x) => x.pdfPage === 1)!;
    const drawn = await c.pages!.edit!(note, [{ kind: 'stroke', page: second.id, pen: 'ballpoint', colour: '#000000', width: 2, points: [-900, 300, -900, 600] }]);
    expect((await c.pages!.read(note)).pages.find((x) => x.pdfPage === 1)!.strokes.map((s) => s.id)).toEqual(drawn.added);

    // A highlight on the field note's first page (step 4): its words, colour and a rectangle a line, as the tablet keeps
    // one; then deleted, as the tablet deletes one.
    const firstPage = (await c.pages!.read(note)).pages.find((x) => x.pdfPage === 0)!;
    const rect = { x: 243, y: 559, w: 386, h: 35 };
    const lit = await c.pages!.edit!(note, [{ kind: 'highlight', page: firstPage.id, colour: '#3faa4f', text: 'Nobody came for three days.', rects: [rect] }]);
    expect(lit.added).toHaveLength(1);
    const shown = (await c.pages!.read(note)).pages.find((x) => x.pdfPage === 0)!.highlights;
    expect(shown).toHaveLength(firstPage.highlights.length + 1);
    expect(shown.at(-1)).toEqual({ id: lit.added[0], text: 'Nobody came for three days.', colour: '#3faa4f', rects: [rect] });
    await c.pages!.edit!(note, [{ kind: 'delete', page: firstPage.id, id: lit.added[0]! }]);
    expect((await c.pages!.read(note)).pages.find((x) => x.pdfPage === 0)!.highlights.map((h) => h.id)).toEqual(firstPage.highlights.map((h) => h.id));

    // A page the document has not got: refused, in words, nothing written.
    await expect(c.pages!.edit!(note, [{ kind: 'delete', page: 'no-such-page', id: '1:1' }])).rejects.toThrow(/no longer in the document/);
  });

  it('writes again where the document changed while it was being written', async () => {
    const books = cloud.folder('Books');
    const c = await open();
    const nb = cloud.seed(fileURLToPath(new URL('./fixtures/notebook', import.meta.url)), books);
    const page = (await c.pages!.read(nb)).pages[0]!;
    // Another device writes first, once.
    cloud.cloud.stealRaces(1);
    const done = await c.pages!.edit!(nb, [{ kind: 'stroke', page: page.id, pen: 'ballpoint', colour: '#000000', width: 2, points: [0, 1500, 100, 1500] }]);
    expect((await c.pages!.read(nb)).pages[0]!.strokes.map((s) => s.id)).toEqual(done.added);
  });

  it('writes typed text edited in Kuraa (0252, step 5): by its characters’ ids, beside what the tablet keeps, its handwriting left hung where it was', async () => {
    const books = cloud.folder('Books');
    const c = await open();
    cloud.seed(fileURLToPath(new URL('./fixtures/notebook', import.meta.url)), books);
    const nb = (await c.library!.list()).entries.find((e) => e.name === 'Notebook 3')!.id;
    const page = (await c.pages!.read(nb)).pages[0]!;
    const t = page.text!;
    // Its characters as the tablet keeps them, each with its id.
    expect(t.chars).toBe('One item\nItem\nAnother\nThird\n');
    expect(t.ids).toHaveLength(t.chars!.length);
    const idAt = (s: string, at = 0) => t.ids![t.chars!.indexOf(s) + at]!;

    // " now" after "Item"; the A of "Another" deleted; a numbered paragraph "Fourth" after "Third" (its words and the
    // newline before them inserted after Third's last letter, so Third keeps its own); the heading made plain.
    await c.pages!.edit!(nb, [{
      kind: 'text', page: page.id,
      inserts: [{ after: idAt('Item\n', 3), text: ' now' }, { after: idAt('Third', 4), text: '\nFourth' }],
      deletes: [idAt('Another')],
      styles: [{ paragraph: 'new:1:0', style: 'numbered' }, { paragraph: '0:0', style: 'plain' }],
    }]);
    const after = (await c.pages!.read(nb)).pages[0]!;
    expect(after.text!.paragraphs).toEqual([
      { style: 'plain', text: 'One item' }, { style: 'numbered', text: 'Item now', number: 1 },
      { style: 'numbered', text: 'nother', number: 2 }, { style: 'numbered', text: 'Third', number: 3 },
      { style: 'numbered', text: 'Fourth', number: 4 },
    ]);
    // Every character Kuraa wrote numbered above every id that was on the page, as Kuraa (2).
    const mine = after.text!.ids!.filter((id) => id.startsWith('2:'));
    expect(mine).toHaveLength(' now\nFourth'.length);
    expect(Math.min(...mine.map((id) => Number(id.split(':')[1])))).toBeGreaterThan(81);
    // As the library reads the text too: Kuraa's order of its characters is the library's.
    expect(after.text!.chars).toBe('One item\nItem now\nnother\nThird\nFourth\n');
    expect(after.text!.chars).toBe(Page.fromBlocks(pageFile(nb, page.id)).text()!.text);
    // The handwriting, hung from the text's end, as it was.
    expect(after.groups.map((g) => [g.anchor, g.strokes.length])).toEqual(page.groups.map((g) => [g.anchor, g.strokes.length]));

    // A character gone meanwhile is let be; a place gone is said, in words.
    await c.pages!.edit!(nb, [{ kind: 'text', page: page.id, inserts: [], deletes: [idAt('Another')], styles: [] }]);
    await expect(c.pages!.edit!(nb, [{ kind: 'text', page: page.id, inserts: [{ after: '9:9999', text: 'x' }], deletes: [], styles: [] }])).rejects.toThrow(/The text changed/);
  });

  it('types on a page with no typed text yet (0392): the text block the tablet makes, where it puts it, read back as the library reads it', async () => {
    const books = cloud.folder('Books');
    const c = await open();
    cloud.seed(fileURLToPath(new URL('./fixtures/field-note', import.meta.url)), books);
    const note = (await c.library!.list()).entries.find((e) => e.name === 'A Field Note · 30 Nov, 13:43')!.id;
    // Its first page has a file and no text block; its second, no file at all.
    for (const n of [0, 1]) {
      const page = (await c.pages!.read(note)).pages.find((x) => x.pdfPage === n)!;
      expect(page.text).toBeNull();
      await c.pages!.edit!(note, [{
        kind: 'text', page: page.id,
        inserts: [{ after: null, text: 'Typed in Kuraa\nA second line\n' }], deletes: [],
        styles: [{ paragraph: '0:0', style: 'heading' }, { paragraph: 'new:0:14', style: 'plain' }],
      }]);
      const t = (await c.pages!.read(note)).pages.find((x) => x.pdfPage === n)!.text!;
      expect([t.x, t.y, t.width]).toEqual([-468, 234, 936]);
      expect(t.paragraphs).toEqual([{ style: 'heading', text: 'Typed in Kuraa' }, { style: 'plain', text: 'A second line' }]);
      expect(t.chars).toBe(Page.fromBlocks(pageFile(note, page.id)).text()!.text);
      expect(t.ids!.every((id) => id.startsWith('2:'))).toBe(true);
    }
  });

  it('moves and renames anything in the library and makes a notebook to type into (0465, step 2): nothing deleted, no other document written', async () => {
    const books = cloud.folder('Books');
    const later = cloud.folder('Later', books);
    const book = cloud.pdf('A book', PDF, books);
    const kept = cloud.pdf('Kept', PDF);
    const c = await open();
    const before = cloud.requests().length;
    const meta = (id: string) => cloud.cloud.metadata(id);

    // Renamed: as listed after, its version another.
    const renamed = await c.library!.rename!(book, '  A better book ');
    expect(renamed).toMatchObject({ id: book, name: 'A better book', parent: books, folder: false });
    expect(meta(book)?.name).toBe('A better book');
    await expect(c.library!.rename!(book, '   ')).rejects.toThrow(/needs a name/);
    await expect(c.library!.rename!('no-such-thing', 'x')).rejects.toThrow(/no longer in your reMarkable’s library/);

    // Moved into a folder, then to the top; one already there let be; a folder never into one in it.
    expect(await c.library!.move!([book], later)).toEqual({ moved: 1 });
    expect(meta(book)?.parent).toBe(later);
    expect(await c.library!.move!([book], later)).toEqual({ moved: 0 });
    expect(await c.library!.move!([later], '')).toEqual({ moved: 1 });
    expect(meta(later)?.parent ?? '').toBe('');
    expect(meta(book)?.parent).toBe(later);
    await expect(c.library!.move!([books], books)).rejects.toThrow(/into itself/);
    await expect(c.library!.move!([book], 'no-such-folder')).rejects.toThrow(/no longer in your reMarkable’s library/);

    // A notebook made in a folder, with blank pages: listed, read as a notebook, its pages typed into.
    const nb = await c.library!.makeNotebook!('Plans', books, 2);
    expect(nb).toMatchObject({ name: 'Plans', parent: books, folder: false });
    expect(nb.version).toBeTruthy();
    expect((await c.library!.list()).entries.find((e) => e.id === nb.id)).toMatchObject({ name: 'Plans', parent: books, version: nb.version });
    expect(await c.library!.formats!([nb.id])).toEqual({ [nb.id]: 'notebook' });
    const pages = (await c.pages!.read(nb.id)).pages;
    expect(pages).toHaveLength(2);
    expect(pages.every((p) => !p.text && !p.strokes.length)).toBe(true);
    await c.pages!.edit!(nb.id, [{ kind: 'text', page: pages[1]!.id, inserts: [{ after: null, text: 'Second page' }], deletes: [], styles: [] }]);
    expect((await c.pages!.read(nb.id)).pages[1]!.text!.paragraphs).toEqual([{ style: 'plain', text: 'Second page' }]);
    const found = await c.captures!.find!(nb.id);
    expect(found).toMatchObject({ id: nb.id, name: 'Plans' });
    expect((await c.captures!.take(found!, 'plans.md.files')).markdown).toContain('Second page');

    // Nothing deleted, and no other document's files written.
    for (const id of [books, later, book, kept]) expect(cloud.cloud.item(id)).toBeTruthy();
    expect(cloud.written(before).has(kept)).toBe(false);
  });

  it('eases off when the cloud asks (0287): a 429 said in words and logged once, and nothing asked of the cloud until the pause ends', async () => {
    const lines: string[] = [];
    ctx = { ...ctx, log: (l) => lines.push(l) };
    const c = await open();
    await c.send!.sent();
    cloud.tooMany = 1000;
    await expect(c.send!.sent()).rejects.toThrow(/asked Kuraa to slow down: it is asked again after \d/);
    expect(lines.filter((l) => /slow down \(429\)/.test(l))).toHaveLength(1);
    // Meanwhile, every call fails at once in the same words, and nothing reaches the cloud.
    const reached = cloud.asked;
    await expect(c.captures!.list()).rejects.toThrow(/asked Kuraa to slow down/);
    await expect(c.send!.find!('nothing')).rejects.toThrow(/asked Kuraa to slow down/);
    expect(cloud.asked).toBe(reached);
    expect(lines.filter((l) => /slow down \(429\)/.test(l))).toHaveLength(1);
  });

  it('tries a request again where the cloud never answers, and says so in words when it never does', async () => {
    const c = await open();
    cloud.stall = 1;
    expect((await c.send!.send(PDF, 'pdf', 'Patient', [])).name).toBe('Patient');
    cloud.stall = 1000;
    await expect(c.send!.sent()).rejects.toThrow(/did not answer \(when listing what was sent\)/);
  }, 20_000);

  it('says in words when the cloud cannot be reached, and when a pairing is no longer accepted', async () => {
    const d = device();
    const { credential } = await d.credential.check({ secret: 'abcdefgh' }, ctx);
    cloud.cloud.setOffline(true);
    const c = d.open(credential, ctx);
    opened.push(c);
    await expect(c.send!.sent()).rejects.toThrow(/could not be reached/);
    cloud.cloud.setOffline(false);
    cloud.cloud.revokeDevice();
    const c2 = d.open(credential, { ...ctx, cacheDir: mkdtempSync(join(tmpdir(), 'kuraa-rm-other-')) });
    opened.push(c2);
    await expect(c2.send!.sent()).rejects.toThrow(/no longer accepts this pairing/);
  });
});
