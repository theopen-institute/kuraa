// Devices (decision 0181), yours alone: a device paired in its provider's row under
// Settings › Components (0427 §4: what pairing reaches said first; the pairing
// the provider's credential, kept on this computer, never shown), and a document sent to it from the Export
// panel: rendered as a PDF, named by its title and when, saying in the PDF where
// it came from. A device of the test's own stands in for a reMarkable (writing
// where it came from and drawing comments in with the reMarkable's own code, the
// PDF's text read by the host's PDF format: 0242), given by a provider feature of its own (`test-tablet`, as
// device-remarkable gives a reMarkable), and a renderer of its own
// makes the PDF, on a host of the test's own.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RENDERERS, type Renderer } from '../../../contracts/run-kit/src/index.js';
import { DEVICE_KINDS, type DeviceConnection, type PdfPage, type SentDocument, type SentItem } from '../../../components/devices/src/contract.js';
import { contribute, defineHost } from '../../../contracts/host-kit/src/index.js';
import { startHost, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { lineText, originOf, remarkableDevice, withComments, withOrigin, type RemarkableContext } from '../../../components/device-remarkable/src/index.js';
import { TestCloud } from '../../../components/device-remarkable/test/cloud.js';
import { pdfLayout as pdfText } from '../../../components/format-pdf/src/text.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { KEYS } from './env.js';
import { chapterWith, simpleBook } from './epubs.js';
import { openComponents, openSettings, openTopic } from './settings.js';
import { showView } from './sidebar.js';

const CODE = 'abcdefgh';
const TOKEN = 'tablet-pairing-not-for-pages';
const SENT: { item: SentItem; file: Uint8Array }[] = [];
/** Marks made on the tablet later, and who listens for it to sync. */
const LATER: { kind: 'highlight'; id: string; text: string; colour: string }[] = [];
const HEARING = new Set<() => void>();
/** The notebook in the person's own folder as the tablet has it now, and how often it was read to show. */
const THURSDAY = { heading: 'At the bridge', modified: '2026-12-01T10:00:00.000Z', opened: 0 };
/**
 * The owner's notebook and their field note as their tablet left them (0181's recorded files), read by the reMarkable
 * component itself from a cloud of the tests' own: the tablet's library has them as 'drawn-nb' and 'drawn-pdf', their
 * pages as the tablet draws them (0252, step 2).
 */
const FIXTURES = new URL('../../../components/device-remarkable/test/fixtures/', import.meta.url);
const NOTE_PDF = readFileSync(new URL('field-note/554d7afd-2e5d-47a5-a558-8f78acaba934.pdf', FIXTURES));
const DRAWN = new Map<string, string>();
/** Folders made on the tablet from the Devices view, and what was moved to its trash (0390). */
const MADE: { id: string; name: string; parent: string }[] = [];
const BINNED = new Set<string>();
/** What was renamed or moved there from the Devices view (1134), by id. */
const CHANGED = new Map<string, { name?: string; parent?: string }>();
/** Files of the computer dropped on the tablet's folders (0720), with what they were told to be. */
const ADDED: { id: string; name: string; parent: string; format: string; bytes: number }[] = [];
let remarkableCloud: TestCloud;
let remarkableOpened: DeviceConnection;
const INK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20" width="40" height="20"><path d="M2 10L38 10" fill="none" stroke="#000000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The tablet's pairing, the provider's own credential (0427 §4), by its name. */
const PAIRING = 'features.test-tablet/pairing';

/** A provider of Devices of the test's own: a person's feature contributing the tablet, with its own pairing. */
const tabletFeature = defineHost({
  id: 'test-tablet',
  credentials: [{
    name: 'pairing',
    serverDevice: true,
    label: 'One-time code',
    placeholder: 'abcdefgh',
    help: 'Any code the test knows.',
    reach: 'Pairing lets Kuraa read and change everything on your tablet. Kuraa only adds documents to a folder named Kuraa.',
    async check({ secret }) {
      if (secret !== CODE) throw new Error('Tablet did not accept this code.');
      return { credential: TOKEN, account: { name: 'ana@example.org' } };
    },
  }],
  person: (ctx) => ({
    contributes: [contribute(DEVICE_KINDS, {
      id: 'tablet',
      label: 'Tablet',
      description: 'A tablet of the test’s own.',
      account: async () => (await ctx.credential('pairing'))?.account ?? null,
      open: async () => ((await ctx.credential('pairing')) ? openTablet({ pdfText: async (pdf) => ctx.shownType('sent.pdf')!.layout!(pdf) as Promise<PdfPage[]> }) : null),
      onAccount: (fn) => ctx.onCredentialsChange(fn),
    })],
  }),
});
const tabletManifest = { id: 'test-tablet', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['test-tablet'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'devices.kinds': '1.0' } };

function openTablet(ctx: { pdfText(pdf: Uint8Array): Promise<PdfPage[]> }): DeviceConnection {
    return {
      // On the first page of what was sent: two passages of paper.md as rendered (curly quotes, no Markdown).
      marks: {
        async marks(item) {
          if (!SENT.some((s) => s.item.id === item.id)) throw new Error('not sent');
          return [{ id: 'p1', page: 0, marks: [
            { kind: 'highlight' as const, id: 'p1:1', text: 'I never trusted the council', colour: 'yellow' },
            { kind: 'highlight' as const, id: 'p1:2', text: 'Nobody came for us', colour: 'green' },
            // Ink where the PDF (a page with no text) has nothing to place it by: about the page.
            { kind: 'ink' as const, id: 'p1:3', svg: INK, box: { x: 0, y: 100, w: 50, h: 20 } },
            ...LATER,
          ] }];
        },
      },
      // A notebook in the Kuraa folder, to bring in; and one in the person's own folder, found when asked (0233).
      captures: {
        async list() { return [{ id: 'nb-1', version: 'v1', name: 'Field Notebook', folder: [] }]; },
        async find(id: string) {
          // The owner's recorded notebook, as the reMarkable component finds it (0252, step 5: linked, both ways).
          const real = DRAWN.get(id);
          if (real) {
            const found = await remarkableOpened.captures!.find!(real);
            return found ? { ...found, id } : null;
          }
          return id === 'lib-nb' ? { id, version: 'v1', name: 'Thursday', folder: ['Books'] } : null;
        },
        async take(capture, filesDir: string) {
          const real = DRAWN.get(capture.id);
          if (real) return remarkableOpened.captures!.take({ ...capture, id: real }, filesDir);
          const body = capture.id === 'lib-nb' ? '# At the bridge\n\n1. The water came up\n' : '# Thursday\n\n1. The bridge\n2. The school\n';
          return { markdown: `${body}\n![Handwriting](<${filesDir}/page-1-1.svg>)\n`, files: [{ name: 'page-1-1.svg', bytes: new TextEncoder().encode(INK), type: 'image/svg+xml' }] };
        },
      },
      // Its whole library: a folder of the person's with a PDF and a notebook in it, Kuraa's folder with what was sent.
      library: {
        async list() {
          const all = [
            { id: 'kuraa', name: 'Kuraa', parent: '', folder: true, modified: null },
            ...SENT.map((s) => ({ id: s.item.id, name: s.item.name, parent: 'kuraa', folder: false, modified: null })),
            { id: 'books', name: 'Books', parent: '', folder: true, modified: null },
            { id: 'lib-pdf', name: 'A book of my own', parent: 'books', folder: false, modified: null },
            { id: 'lib-nb', name: 'Thursday', parent: 'books', folder: false, modified: THURSDAY.modified },
            { id: 'lib-epub', name: 'Tidal Flats', parent: 'books', folder: false, modified: null },
            { id: 'drawn-nb', name: 'Notebook 3', parent: 'books', folder: false, modified: null },
            { id: 'drawn-pdf', name: 'A field note, marked', parent: 'books', folder: false, modified: null },
            ...MADE.map((f) => ({ ...f, folder: true, modified: null })),
            ...ADDED.map((f) => ({ id: f.id, name: f.name, parent: f.parent, folder: false, modified: null })),
          ].map((e) => ({ ...e, ...CHANGED.get(e.id) }));
          return { own: 'kuraa', entries: all.filter((e) => !BINNED.has(e.id) && !BINNED.has(e.parent)), trashed: all.filter((e) => BINNED.has(e.id)) };
        },
        async makeFolder(name: string, parent: string) {
          const made = { id: `made-${MADE.length}`, name: name.trim(), parent };
          MADE.push(made);
          return { ...made, folder: true, modified: null };
        },
        async trash(ids: string[]) {
          for (const id of ids) BINNED.add(id);
          return { trashed: ids.length };
        },
        async restore(ids: string[]) {
          for (const id of ids) {
            BINNED.delete(id);
            CHANGED.set(id, { ...CHANGED.get(id), parent: '' });
          }
          return { restored: ids.length };
        },
        async move(ids: string[], parent: string) {
          for (const id of ids) CHANGED.set(id, { ...CHANGED.get(id), parent });
          return { moved: ids.length };
        },
        async rename(id: string, name: string) {
          CHANGED.set(id, { ...CHANGED.get(id), name });
          return { id, name, parent: '', folder: false, modified: null };
        },
        async add(name: string, file: Uint8Array, format: 'pdf' | 'epub', parent: string) {
          const added = { id: `added-${ADDED.length}`, name, parent, format, bytes: file.length };
          ADDED.push(added);
          return { id: added.id, name, parent, folder: false, modified: null };
        },
        // What each document is (0465: a folder linked whole).
        async formats(ids: string[]) {
          const of = (id: string) => (id === 'lib-nb' || id === 'drawn-nb' ? 'notebook' as const : id === 'lib-pdf' || id === 'drawn-pdf' || SENT.some((x) => x.item.id === id) ? 'pdf' as const : null);
          return Object.fromEntries(ids.flatMap((id) => (of(id) && !BINNED.has(id) ? [[id, of(id)!]] : [])));
        },
        async open(id: string) {
          if (id === 'lib-pdf') return { name: 'A book of my own', format: 'pdf' as const, bytes: new Uint8Array(onePagePdf()) };
          if (id === 'drawn-pdf') return { name: 'A field note, marked', format: 'pdf' as const, bytes: new Uint8Array(NOTE_PDF) };
          if (id === 'lib-epub') return { name: 'Tidal Flats', format: 'epub' as const, bytes: new Uint8Array(simpleBook('Tidal Flats', [['Winter', '<h1>Winter</h1><p>Grey and wide.</p>']])) };
          if (id === 'lib-nb') THURSDAY.opened++;
          if (id === 'lib-nb') return { name: 'Thursday', format: 'notebook' as const, pages: [[
            { kind: 'text' as const, style: 'heading' as const, text: THURSDAY.heading },
            { kind: 'text' as const, style: 'numbered' as const, text: 'The water came up', number: 1 },
            { kind: 'drawing' as const, svg: INK, share: 30 },
          ]] };
          throw new Error('That document is no longer in your tablet’s library.');
        },
      },
      // Pages as the tablet draws them, for the owner's recorded documents only; the rest are shown as before.
      pages: {
        async read(id: string) {
          const real = DRAWN.get(id);
          if (!real) throw new Error('This tablet draws only its recorded documents.');
          return remarkableOpened.pages!.read(real);
        },
        // Written to the recorded documents as the reMarkable component writes them (0252, step 3).
        async edit(id: string, edits) {
          const real = DRAWN.get(id);
          if (!real) throw new Error('This tablet writes only its recorded documents.');
          return remarkableOpened.pages!.edit!(real, edits);
        },
      },
      changes(fn: () => void) {
        HEARING.add(fn);
        return () => HEARING.delete(fn);
      },
      send: {
        formats: ['pdf'],
        async send(file, _format, name, folder, o): Promise<SentDocument> {
          // As the reMarkable's component does: where it came from written in, its comments drawn in.
          let bytes = o?.origin ? await withOrigin(file, o.origin) : file;
          let drawn: { inMargin: number; atEnd: number } | null = null;
          if (o?.comments?.length) {
            const d = await withComments(bytes, o.comments, (pdf) => ctx.pdfText(pdf));
            bytes = d.pdf;
            drawn = { inMargin: d.inMargin, atEnd: d.atEnd };
          }
          const item = { id: `doc-${SENT.length}`, version: 'v1', name, folder };
          SENT.push({ item, file: bytes });
          return { ...item, ...(drawn ?? {}) };
        },
        async sent() { return Promise.all(SENT.map(async (s) => ({ ...s.item, origin: await originOf(s.file) }))); },
        async file(item) { return SENT.find((s) => s.item.id === item.id)!.file; },
      },
      close() {},
    };
}

/** A one-page PDF, written out by hand (its cross-reference table counted). */
function onePagePdf(): Buffer {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>'];
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objects.forEach((o, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** Any Markdown: a page of HTML, or a one-page PDF. */
const renderer: Renderer = {
  id: 'pages',
  label: 'Pages',
  extensions: ['.md'],
  formats: ['html', 'pdf'],
  async unavailable() { return null; },
  async render(ctx, req) {
    mkdirSync(join(ctx.scratch, 'out'), { recursive: true });
    const file = `out/document.${req.format}`;
    writeFileSync(join(ctx.scratch, file), req.format === 'pdf' ? onePagePdf() : '<!doctype html><p>A field note.</p>');
    return { ok: true, output: file, message: 'Rendered.', log: '' };
  },
};

let host: RunningHost;
let dir: string;

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-devices-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'paper.md'), '---\ntitle: Field Note\n---\n\nAfter the “flood”, I never *trusted* the council.\n\nNobody came for us.\n');
  // A folder, so a notebook's Copy and Link ask where it goes (0569).
  mkdirSync(join(dir, 'notes'));
  writeFileSync(join(dir, 'notes/readme.md'), '# Notes\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  // The reMarkable component, against a cloud of the tests' own holding the owner's recorded documents.
  remarkableCloud = new TestCloud();
  const real = remarkableDevice(remarkableCloud.options());
  const ctx: RemarkableContext = { cacheDir: mkdtempSync(join(tmpdir(), 'kuraa-e2e-remarkable-')), log: () => {}, pdfText: async () => [] };
  remarkableOpened = real.open((await real.credential.check({ secret: CODE }, ctx)).credential, ctx);
  remarkableCloud.seed(fileURLToPath(new URL('notebook', FIXTURES)), '');
  remarkableCloud.seed(fileURLToPath(new URL('field-note', FIXTURES)), '');
  for (const e of (await remarkableOpened.library!.list()).entries) {
    if (e.name === 'Notebook 3') DRAWN.set('drawn-nb', e.id);
    if (e.name.startsWith('A Field Note')) DRAWN.set('drawn-pdf', e.id);
  }
  host = await startHost({
    dir,
    managePerson: true,
    // The renderer a feature's (0427 §6), the tablet a provider's of Devices (§4).
    features: [...standardFeatures, defineHost({ id: 'test-renderer', contributes: [contribute(RENDERERS, renderer)] }), tabletFeature],
    manifests: [...standardManifests, { id: 'test-renderer', scope: 'device', onByDefault: true, host: './host.js', brings: { features: ['test-renderer'] }, requires: { 'kuraa.host': '6.0', 'kuraa.run.renderers': '1.0' } }, tabletManifest],
    run: { engines: [], dataDir: mkdtempSync(join(tmpdir(), 'kuraa-e2e-devices-data-')) },
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
});

test.afterAll(async () => {
  await fetch(`${host.url}/api/credentials?name=${encodeURIComponent(PAIRING)}`, { method: 'DELETE', headers: { authorization: `Bearer ${host.token}` } }).catch(() => undefined);
  await host?.close();
  remarkableOpened?.close();
});

test('a device paired under Components, and a document sent to it from Export', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();

  // Before pairing, Export offers no device.
  await page.getByTestId('file:paper.md').click();
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  const panel = page.getByTestId('preview-panel');
  await expect(panel.getByTestId('save-pdf')).toBeVisible();
  await expect(panel.getByTestId('send-to-tablet')).toHaveCount(0);
  await panel.getByTestId('preview-close').click();

  // In Connections, a device whose provider names no topic says it is not paired, and leads to the provider's page, where
  // its pairing is entered (1009; one whose field is in the same card does neither: preferences.spec).
  await openTopic(page, 'connections');
  await page.getByTestId('devices:tablet').getByTestId('devices-pair').click();
  // Its pairing on its provider's page (0585), what pairing reaches said first.
  const sub = page.getByTestId(`credential:${PAIRING}`);
  await expect(sub.getByTestId('credential-reach')).toContainText('read and change everything on your tablet');
  await sub.getByTestId('credential-secret').fill('zzzzzzzz');
  await sub.getByTestId('credential-keep').click();
  await expect(sub).toContainText('Tablet did not accept this code.');
  await sub.getByTestId('credential-secret').fill(CODE);
  await sub.getByTestId('credential-keep').click();
  await expect(sub.getByTestId('credential-account')).toHaveText('Added: ana@example.org.');
  // Where it is kept: behind its (?) since 0657; Escape closes the tip alone.
  await sub.getByTestId('help-tip').first().click();
  await expect(page.getByTestId('help-tip-text')).toContainText('Only on this computer');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('help-tip-text')).toHaveCount(0);
  await expect(page.getByTestId('settings-window')).not.toContainText(TOKEN);
  await page.getByTestId('subpanel-back').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();

  // Export now offers it beside the formats: rendered as a PDF, then sent.
  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  const send = panel.getByTestId('send-to-tablet');
  await expect(send).toHaveText('Send to Tablet');
  await send.click();
  await expect(panel.getByTestId('render-status')).toContainText(/Sent to your Tablet: Field Note · \d{1,2} [A-Z][a-z]{2} \d\d:\d\d, in Kuraa \/ /);
  expect(SENT).toHaveLength(1);
  const origin = await originOf(SENT[0]!.file);
  expect(origin).toMatchObject({ path: 'paper.md', commit: expect.stringMatching(/^[0-9a-f]{40}$/) });
  // Nothing of it in the workspace.
  expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe('');
});

test('marks made on the device shown as your own layer: a highlight kept as yours, and ink kept as a comment with its drawing', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  expect(SENT.length).toBeGreaterThan(0);
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await page.getByTestId('file:paper.md').click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  // Comments on for the workspace: Annotations, its base, on by default (0780).
  await openComponents(page, 'workspace');
  await expect(page.getByTestId('feature-annotations')).toBeChecked();
  await page.getByTestId('settings-close').click();
  const editor = page.getByTestId('editor');
  // Each mark underlined (a mark over an italic word is drawn in pieces: counted once).
  const underlined = () => editor.locator('.comments-device-mark').evaluateAll((els) => new Set(els.map((e) => e.getAttribute('data-device-mark'))).size);
  await expect.poll(underlined).toBe(2);

  // The Comments panel: from your Tablet, yours alone until kept.
  await editor.locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Alt+k`);
  const panel = page.getByTestId('feature-panel-comments-surface:comments');
  const marks = panel.getByTestId('annotations-device-marks');
  await expect(marks).toContainText('From your Tablet');
  await expect(marks).toContainText('Only you see these');
  await expect(marks.getByTestId('annotations-device-mark')).toHaveCount(3);
  await expect(marks.getByTestId('annotations-device-mark').first()).toContainText('page 1');
  // The ink: its drawing shown, about its page, to keep on the document.
  const ink = marks.locator('[data-kind="ink"]');
  await expect(ink.getByTestId('annotations-device-drawing')).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
  await expect(ink).toContainText('Page 1');

  // Kept: a highlight of yours, a thread like a comment's, no longer among the marks.
  await marks.getByTestId('annotations-device-mark').first().getByTestId('annotations-keep').click();
  const thread = panel.getByTestId('annotations-thread');
  await expect(thread).toHaveCount(1);
  await expect(thread.getByTestId('annotations-quote')).toHaveText('“I never *trusted* the council”');
  await expect(thread).toContainText('Highlighted on Tablet');
  await expect(marks.getByTestId('annotations-device-mark')).toHaveCount(2);
  await expect.poll(underlined).toBe(1);

  // The ink kept: a comment of yours on the document, saying where it was, its drawing with it.
  await ink.getByTestId('annotations-keep').click();
  await expect(thread).toHaveCount(2);
  const onDocument = thread.filter({ hasText: 'On the document' });
  await expect(onDocument).toContainText('Page 1');
  await expect(onDocument.getByTestId('annotations-drawing')).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
  await expect(marks.getByTestId('annotations-device-mark')).toHaveCount(1);

  // In your annotations file beside the document, by the mark's own id; the other mark in no file.
  const folder = join(dir, 'paper.md.annotations');
  const items = () => (existsSync(folder) ? readdirSync(folder).filter((n) => n.endsWith('.jsonld')).flatMap((n) => JSON.parse(readFileSync(join(folder, n), 'utf8')).items as { id: string; motivation: string; generator?: { name: string } }[]) : []);
  await expect.poll(() => items().map((i) => [i.id, i.motivation, i.generator?.name]).sort(), { timeout: 15_000 }).toEqual([['urn:kuraa:tablet:doc-0:p1:1', 'highlighting', 'Tablet'], ['urn:kuraa:tablet:doc-0:p1:3', 'commenting', 'Tablet']]);
  // The drawing is in the annotation itself, as an image: what keeping it put in the workspace.
  const kept = items().find((i) => i.id.endsWith('p1:3')) as unknown as { body: { type: string; id?: string; value?: string }[] };
  expect(kept.body.map((b) => b.type)).toEqual(['TextualBody', 'Image']);
  expect(Buffer.from(kept.body[1]!.id!.replace(/^data:image\/svg\+xml;base64,/, ''), 'base64').toString('utf8')).toBe(INK);
});

test('a sync on the device brings its new marks into the open document, unasked', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await page.getByTestId('file:paper.md').click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  const editor = page.getByTestId('editor');
  await editor.locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Alt+k`);
  const marks = page.getByTestId('feature-panel-comments-surface:comments').getByTestId('annotations-device-marks');
  await expect(marks.getByTestId('annotations-device-mark')).toHaveCount(1);
  // Highlighted on the tablet, and the tablet synced: the host hears it, and the open document asks again.
  LATER.push({ kind: 'highlight', id: 'p1:9', text: 'After the “flood”', colour: 'pink' });
  await expect.poll(() => HEARING.size).toBeGreaterThan(0);
  for (const fn of [...HEARING]) fn();
  await expect(marks.getByTestId('annotations-device-mark')).toHaveCount(2);
  await expect(marks).toContainText('After the “flood”');
});

test('the document sent again with its comments: rendered, the comments drawn in, said where it went', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await page.getByTestId('file:paper.md').click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await page.getByTestId('editor').locator('p', { hasText: 'Nobody' }).click();
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Alt+k`);
  const panel = page.getByTestId('feature-panel-comments-surface:comments');
  const before = SENT.length;
  await panel.getByTestId('annotations-send-to-tablet').click();
  await expect(panel.getByTestId('annotations-send-status')).toContainText(/Sent to your Tablet: Field Note \(with comments\) · .*, with 2 comments \(1 on a page at the end\)\./);
  expect(SENT).toHaveLength(before + 1);
  // This PDF (a page with no text) has no passage to place them by: the comment on the document on a page at the end,
  // the highlight kept with nothing written left out (it has nothing to say there).
  const sent = SENT.at(-1)!;
  expect(sent.item.name).toMatch(/^Field Note \(with comments\) · /);
  const pages = await pdfText(sent.file);
  const end = pages.at(-1)!.lines.map((l) => lineText(l));
  expect(end[0]).toBe('Comments');
  expect(end).toContain('[1] On the document');
  expect(end).toContain('Ana Lima: Page 1');
  expect((await originOf(sent.file))?.path).toBe('paper.md');
});

/** A notebook's Copy or Link pressed, and the folder it goes into chosen from its menu (0569): '' the top level. */
async function into(page: Page, button: Locator, folder: string): Promise<void> {
  await button.click();
  await page.getByTestId(`device-into:${folder}`).click();
}

test('the Devices view in the strip: the library browsed, filtered and opened, the filter first (0233)', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();
  await showView(page, 'devices:devices');
  const view = page.getByTestId('devices-view');
  const tablet = view.getByTestId('device:tablet');
  await expect(tablet.getByTestId('devices-account')).toHaveText('Paired with ana@example.org');

  // Nothing but the library: the filter straight after the device, no parts with headings.
  await expect(tablet.locator('.devices-head + .devices-library > input')).toHaveAttribute('data-testid', 'devices-filter');
  await expect(tablet.locator('summary')).toHaveCount(0);
  await expect(tablet.getByTestId('devices-sent')).toHaveCount(0);
  await expect(tablet.getByTestId('devices-notebook')).toHaveCount(0);

  // The library: Kuraa's folder open, the person's own folders to open; filtered by name.
  const library = tablet.getByTestId('devices-library');
  await expect(library.getByTestId('devices-entry:Kuraa')).toContainText('Kuraa’s folder');
  await expect(library.getByTestId('devices-entry:A book of my own')).toHaveCount(0);
  await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
  await expect(library.getByTestId('devices-entry:A book of my own')).toBeVisible();
  await tablet.getByTestId('devices-filter').fill('thurs');
  await expect(library.getByRole('treeitem')).toHaveCount(1);
  await expect(library.getByTestId('devices-entry:Thursday')).toContainText('Books');

  // Yours (0429): drawn again (another view shown, as a workspace switched does), the filter and the folders open as they were.
  await showView(page, 'files:files');
  await expect(view).toHaveCount(0);
  await showView(page, 'devices:devices');
  await expect(tablet.getByTestId('devices-filter')).toHaveValue('thurs');
  await expect(library.getByRole('treeitem')).toHaveCount(1);
  await tablet.getByTestId('devices-filter').fill('');
  await expect(library.getByTestId('devices-entry:A book of my own')).toBeVisible();
  await tablet.getByTestId('devices-filter').fill('thurs');
  await expect(library.getByRole('treeitem')).toHaveCount(1);

  // A notebook opened in a tab of its own: its text in its styles, its handwriting drawn. Nothing in the workspace.
  const before = execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' });
  await library.getByTestId('devices-entry:Thursday').locator('.devices-tree-row').click();
  const nb = page.getByTestId('device-notebook');
  await expect(nb.locator('h2')).toHaveText('At the bridge');
  await expect(nb.locator('.devices-style-numbered')).toHaveAttribute('data-number', '1');
  await expect(nb.locator('img.devices-notebook-drawing')).toHaveAttribute('alt', 'Handwriting');
  expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe(before);
  // Where a copy or a link goes, named (0429): the open workspace, as Into says above the view.
  const workspace = ((await page.getByTestId('sidebar-into-name').textContent()) ?? '').trim();
  await expect(nb.getByTestId('device-bring-in')).toHaveText(`Copy into ${workspace}…`);
  await expect(nb.getByTestId('device-link')).toHaveText(`Link into ${workspace}…`);
  await expect(nb).toContainText(`not in ${workspace}.`);
  // Copied from there, though it is in a folder of the person's own (0233), into a folder chosen from the menu (0569):
  // the workspace's top level by its name, then its folders. The handwriting beside it.
  await nb.getByTestId('device-bring-in').click();
  await expect(page.getByTestId('device-into:')).toHaveText(workspace);
  await page.getByTestId('device-into:notes').click();
  await expect(nb.getByTestId('device-brought')).toHaveText(/Made notes\/thursday\.md\./);
  expect(readFileSync(join(dir, 'notes/thursday.md'), 'utf8')).toContain('# At the bridge');
  expect(readFileSync(join(dir, 'notes/thursday.md'), 'utf8')).toContain('![Handwriting](<thursday.md.files/page-1-1.svg>)');
  expect(readFileSync(join(dir, 'notes/thursday.md.files/page-1-1.svg'), 'utf8')).toBe(INK);
  expect(execFileSync('git', ['log', '-1', '--format=%s'], { cwd: dir, encoding: 'utf8' }).trim()).toBe('Copy Thursday from Tablet');
  const broughtIn = execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' });
  // A PDF of the person's own, drawn by pdf.js.
  await tablet.getByTestId('devices-filter').fill('');
  await library.getByTestId('devices-entry:A book of my own').locator('.devices-tree-row').click();
  await expect(page.getByTestId('device-document').getByTestId('pdf-pages')).toHaveText('1 page');
  expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe(broughtIn);
});

test('an EPUB of the library read from its page (0460), a copy still to be saved', async ({ page }) => {
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();
  await showView(page, 'devices:devices');
  const tablet = page.getByTestId('devices-view').getByTestId('device:tablet');
  await tablet.getByTestId('devices-filter').fill('tidal');
  await tablet.getByTestId('devices-entry:Tidal Flats').locator('.devices-tree-row').click();
  await expect(page.getByTestId('device-epub-shown').getByTestId('epub-file')).toBeVisible();
  await expect.poll(() => chapterWith(page, 'Grey and wide').then(Boolean), { timeout: 15_000 }).toBe(true);
  await expect(page.getByTestId('device-save-copy')).toBeVisible();
});

test('a notebook linked from its page in the library (0191, 0233): read only, said above it, the workspace’s own once unlinked', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();
  await showView(page, 'devices:devices');
  const library = page.getByTestId('devices-view').getByTestId('device:tablet').getByTestId('devices-library');
  await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
  await library.getByTestId('devices-entry:Thursday').locator('.devices-tree-row').click();
  const nb = page.getByTestId('device-notebook');
  await into(page, nb.getByTestId('device-link'), '');
  await expect(nb.getByTestId('device-brought')).toHaveText(/Made thursday.*\.md\./);
  // The page says it is linked, and Linked opens the document.
  await expect(nb.getByTestId('device-link')).toHaveCount(0);
  await nb.getByTestId('device-linked').click();

  // Opened: the notebook's text, read only, and above it what it is linked to.
  const editor = page.getByTestId('editor');
  await expect(editor).toContainText('The water came up');
  const banner = page.getByTestId('outside-link');
  await expect(banner.getByTestId('outside-link-to')).toHaveText('Linked to your Tablet');
  await expect(banner).toContainText('Thursday');
  await expect(banner.getByTestId('outside-link-read-only')).toHaveText('Read only');
  await expect(banner.getByTestId('outside-link-by')).toHaveCount(0);
  await expect(editor).toHaveAttribute('contenteditable', 'false');

  // Unlinked: the banner gone, and it may be typed in, as the workspace's own.
  await banner.getByTestId('outside-link-unlink').click();
  await banner.getByTestId('outside-link-unlink-yes').click();
  await expect(page.getByTestId('outside-link')).toHaveCount(0);
  await expect(editor).toHaveAttribute('contenteditable', 'true');
});

test('a notebook open from the library shown as it is now: read again once the tablet has synced it, not while it is unchanged', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  // A document open, as most of the time (the host's news of a sync comes to what has one open).
  await page.getByTestId('file:paper.md').click();
  await expect(page.getByTestId('status')).toContainText('Connected');
  await showView(page, 'devices:devices');
  const library = page.getByTestId('devices-view').getByTestId('device:tablet').getByTestId('devices-library');
  await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
  await library.getByTestId('devices-entry:Thursday').locator('.devices-tree-row').click();
  const nb = page.getByTestId('device-notebook');
  await expect(nb.locator('h2')).toHaveText('At the bridge');
  const opened = THURSDAY.opened;
  await expect.poll(() => HEARING.size).toBeGreaterThan(0);

  // The tablet synced, the notebook unchanged: the library looked at, the notebook not read again.
  for (const fn of [...HEARING]) fn();
  await page.waitForTimeout(1500);
  expect(THURSDAY.opened).toBe(opened);
  await expect(nb.locator('h2')).toHaveText('At the bridge');

  // Changed on the tablet, and synced: shown as it is now, unasked.
  Object.assign(THURSDAY, { heading: 'Below the bridge', modified: '2026-12-02T09:00:00.000Z' });
  try {
    for (const fn of [...HEARING]) fn();
    await expect(nb.locator('h2')).toHaveText('Below the bridge');
    expect(THURSDAY.opened).toBe(opened + 1);
  } finally {
    Object.assign(THURSDAY, { heading: 'At the bridge', modified: '2026-12-01T10:00:00.000Z' });
  }
});

test('a notebook and a PDF drawn as the tablet draws them (0252, step 2): each stroke and highlight where it is, the handwriting hung from the typed text', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();
  await showView(page, 'devices:devices');
  const library = page.getByTestId('devices-view').getByTestId('device:tablet').getByTestId('devices-library');
  await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
  const before = execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' });

  // The owner's notebook: one page on its template, its typed text in its styles, and its two lines written by hand
  // (17 and 6 strokes), each hung below the text's end, where they were written.
  await library.getByTestId('devices-entry:Notebook 3').locator('.devices-tree-row').click();
  const nb = page.getByTestId('device-notebook');
  const drawn = nb.getByTestId('device-page');
  await expect(drawn).toHaveCount(1);
  await expect(drawn.locator('[data-paragraph]')).toHaveText(['One item', 'Item', 'Another', 'Third']);
  await expect(drawn.locator('[data-paragraph="1"]')).toHaveAttribute('data-number', '1');
  await expect(drawn.locator('svg path')).toHaveCount(23);
  await expect(drawn.locator('svg g.devices-page-ink-group')).toHaveCount(2);
  for (const g of await drawn.locator('svg g.devices-page-ink-group').all()) await expect(g).toBeVisible();
  const third = (await drawn.locator('[data-paragraph="3"]').boundingBox())!;
  for (const g of await drawn.locator('svg g.devices-page-ink-group').all()) expect((await g.boundingBox())!.y).toBeGreaterThan(third.y + third.height / 2);
  // Nothing of the old view: no drawings as images.
  await expect(nb.locator('img.devices-notebook-drawing')).toHaveCount(0);

  // Their field note, a PDF: on its first page their five highlights over their words and their fourteen strokes; the
  // page they added on the tablet said not to be shown; its second page, unmarked, has nothing over it.
  await library.getByTestId('devices-entry:A field note, marked').locator('.devices-tree-row').click();
  const doc = page.getByTestId('device-document');
  await expect(doc.getByTestId('device-added-pages')).toHaveText('A page added on your Tablet, not shown here yet.');
  const first = doc.getByTestId('pdf-page:1');
  await expect(first.locator('.format-pdf-overlay rect.devices-page-ink-highlight')).toHaveCount(5);
  await expect(first.locator('.format-pdf-overlay path')).toHaveCount(14);
  // A highlight where its words are: the line of the text holding them runs through it.
  const mark = (await first.locator('.format-pdf-overlay rect.devices-page-ink-highlight').filter({ hasText: 'I never trusted the council' }).boundingBox())!;
  const words = (await first.locator('.textLayer span:not(.markedContent)').filter({ hasText: 'I never trusted the c' }).first().boundingBox())!;
  expect(mark.y + mark.height / 2).toBeGreaterThan(words.y);
  expect(mark.y + mark.height / 2).toBeLessThan(words.y + words.height);
  expect(mark.x).toBeGreaterThan(words.x);
  await doc.getByTestId('pdf-page:2').scrollIntoViewIfNeeded();
  await expect(doc.getByTestId('pdf-page:2').locator('canvas')).toBeVisible();
  await expect(doc.getByTestId('pdf-page:2').locator('.format-pdf-overlay *')).toHaveCount(0);
  expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe(before);
});

test('drawing and erasing on the tablet’s pages from the Devices view (0252, step 3): only once switched on, each edit written to the tablet, Undo taking it back', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();
  await showView(page, 'devices:devices');
  const library = page.getByTestId('devices-view').getByTestId('device:tablet').getByTestId('devices-library');
  await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
  const before = execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' });
  const real = (id: string) => remarkableOpened.pages!.read(DRAWN.get(id)!);

  // Off until switched on: no pen, and where to switch it on said.
  await library.getByTestId('devices-entry:Notebook 3').locator('.devices-tree-row').click();
  const nb = page.getByTestId('device-notebook');
  await expect(nb.getByTestId('ink-off')).toContainText('turn on Change it from Kuraa');
  await expect(nb.getByTestId('ink-bar')).toHaveCount(0);

  // Switched on in Settings › Connections, in Devices' own panel: the notebook open is read again, with the pen.
  await openTopic(page, 'connections');
  const sub = page.getByTestId('feature-you-devices');
  await expect(sub.getByTestId('devices-writes')).not.toBeChecked();
  await sub.getByTestId('help-tip').first().click();
  await expect(page.getByTestId('help-tip-text')).toContainText('move things to the trash');
  await sub.getByTestId('help-tip').first().click();
  await sub.getByTestId('devices-writes').check();
  await expect(sub.getByTestId('devices-writes')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-window')).toBeHidden();
  const bar = nb.getByTestId('ink-bar');
  await expect(bar).toBeVisible();

  // Scrolled, the pages pass under the header and the pen's bar, which stay put, one against the other.
  await nb.evaluate((el) => { el.scrollTop = 200; });
  const onTop = await nb.evaluate((el) => {
    const head = el.querySelector('.devices-notebook-head')!.getBoundingClientRect();
    const ink = el.querySelector('[data-testid="ink-bar"]')!.getBoundingClientRect();
    const at = (r: DOMRect) => document.elementFromPoint(r.left + r.width / 2, r.bottom - 2)?.closest('.devices-notebook-head, [data-testid="ink-bar"]') ?? null;
    return { head: at(head)?.className, ink: at(ink)?.getAttribute('data-testid'), gap: Math.round(ink.top - head.bottom), top: Math.round(head.top - el.getBoundingClientRect().top) };
  });
  expect(onTop).toEqual({ head: 'devices-notebook-head', ink: 'ink-bar', gap: 0, top: 0 });
  await nb.evaluate((el) => { el.scrollTop = 0; });

  // A stroke drawn with the pen, under the text: shown at once, and written to the tablet as Kuraa's.
  const sheet = nb.getByTestId('device-page');
  const paths = sheet.locator('svg path');
  await expect(paths).toHaveCount(23);
  await bar.getByTestId('ink-pen').click();
  // The colour a dropdown: chosen there, it closes and shows the colour chosen.
  await bar.getByTestId('ink-colour-menu').getByTestId('bar-menu-button').click();
  await page.getByTestId('context-menu').getByTestId('ink-colour:#d63a2f').click();
  await expect(page.getByTestId('context-menu')).toHaveCount(0);
  await expect(bar.getByTestId('ink-colour-now')).toHaveCSS('background-color', 'rgb(214, 58, 47)');
  const box = (await sheet.boundingBox())!;
  const stroke = async (from: number, to: number, y: number) => {
    await page.mouse.move(box.x + box.width * from, box.y + box.height * y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * to, box.y + box.height * y, { steps: 12 });
    await page.mouse.up();
  };
  await stroke(0.3, 0.6, 0.55);
  await expect(paths).toHaveCount(24);
  await expect.poll(async () => (await real('drawn-nb')).pages[0]!.strokes.map((x) => [x.colour, x.id.split(':')[0]])).toEqual([['#d63a2f', '2']]);
  // Where it was drawn: across the page's middle, a little past half way down (1872 units tall, 1404 wide).
  const written = (await real('drawn-nb')).pages[0]!.strokes[0]!;
  expect(written.points[1]).toBeCloseTo(1872 * 0.55, -1);
  expect(written.points[0]).toBeCloseTo(1404 * (0.3 - 0.5), -1);

  // Erased with the eraser drawn across it: gone here and there.
  await bar.getByTestId('ink-eraser').click();
  await stroke(0.45, 0.46, 0.55);
  await expect(paths).toHaveCount(23);
  await expect.poll(async () => (await real('drawn-nb')).pages[0]!.strokes).toEqual([]);
  // Undo: drawn again where it was, and written again.
  await bar.getByTestId('ink-undo').click();
  await expect(paths).toHaveCount(24);
  await expect.poll(async () => (await real('drawn-nb')).pages[0]!.strokes.length).toBe(1);
  await expect(bar.getByTestId('ink-failed')).toHaveCount(0);

  // On a PDF's page too, over its text: the field note's first page, the owner's fourteen strokes and one more.
  await library.getByTestId('devices-entry:A field note, marked').locator('.devices-tree-row').click();
  const doc = page.getByTestId('device-document');
  const pdfBar = doc.getByTestId('ink-bar');
  await expect(pdfBar).toBeVisible();
  const first = doc.getByTestId('pdf-page:1');
  await expect(first.locator('.format-pdf-overlay path')).toHaveCount(14);
  await pdfBar.getByTestId('ink-pen').click();
  const pbox = (await first.boundingBox())!;
  await page.mouse.move(pbox.x + pbox.width * 0.2, pbox.y + pbox.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(pbox.x + pbox.width * 0.5, pbox.y + pbox.height * 0.3, { steps: 12 });
  await page.mouse.up();
  await expect(first.locator('.format-pdf-overlay path')).toHaveCount(15);
  await expect.poll(async () => (await real('drawn-pdf')).pages.find((x) => x.pdfPage === 0)!.strokes.length).toBe(15);
  // Reading again (no tool in hand): the text is selected over the marks, as before.
  await pdfBar.getByTestId('ink-look').click();
  await expect(first.locator('.format-pdf-overlay [data-testid="device-page"]')).not.toHaveClass(/devices-page-ink-editing/);

  // Switched off: no pen again.
  await openTopic(page, 'connections');
  await page.getByTestId('feature-you-devices').getByTestId('devices-writes').uncheck();
  await page.keyboard.press('Escape');
  await expect(doc.getByTestId('ink-bar')).toHaveCount(0);
  await expect(doc.getByTestId('ink-off')).toBeVisible();
  // Nothing of it in the workspace.
  expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe(before);
});

test('highlighting a PDF’s words from the Devices view (0252, step 4): the words selected highlighted on the tablet, erased again, Undo', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const writes = (on: boolean) => fetch(`${host.url}/api/features/devices/paired/writes`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ device: 'tablet', on }) });
  expect((await writes(true)).ok).toBe(true);
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
    await expect(page.getByTestId('file:paper.md')).toBeVisible();
    await showView(page, 'devices:devices');
    const library = page.getByTestId('devices-view').getByTestId('device:tablet').getByTestId('devices-library');
    await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
    await library.getByTestId('devices-entry:A field note, marked').locator('.devices-tree-row').click();
    const doc = page.getByTestId('device-document');
    const bar = doc.getByTestId('ink-bar');
    const first = doc.getByTestId('pdf-page:1');
    const marks = first.locator('.format-pdf-overlay rect.devices-page-ink-highlight');
    await expect(marks).toHaveCount(5);
    const real = async () => (await remarkableOpened.pages!.read(DRAWN.get('drawn-pdf')!)).pages.find((x) => x.pdfPage === 0)!.highlights;

    // The highlighter in green, the words of a line selected: highlighted here, and on the tablet as a highlight of its own.
    await bar.getByTestId('ink-highlighter').click();
    const markers = bar.getByTestId('ink-marker-menu').getByTestId('bar-menu-button');
    await markers.click();
    await page.getByTestId('context-menu').getByTestId('ink-marker:#3faa4f').click();
    // Chosen, the dropdown shows its colour, and checks it when opened again.
    await expect(bar.getByTestId('ink-marker-now')).toHaveCSS('background-color', 'rgb(63, 170, 79)');
    await markers.click();
    await expect(page.getByTestId('context-menu').getByTestId('ink-marker:#3faa4f')).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    const line = first.locator('.textLayer span:not(.markedContent)').filter({ hasText: 'Three themes run through every interview' }).first();
    const b = (await line.boundingBox())!;
    await page.mouse.move(b.x + 1, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 1, b.y + b.height / 2, { steps: 10 });
    await page.mouse.up();
    await expect(marks).toHaveCount(6);
    await expect.poll(async () => (await real()).map((h) => [h.text, h.colour]).at(-1)).toEqual([expect.stringContaining('Three themes run through every interview'), '#3faa4f']);
    // Over its words: one rectangle, on their line.
    const lit = (await real()).at(-1)!;
    expect(lit.rects).toHaveLength(1);
    const shown = (await marks.last().boundingBox())!;
    expect(shown.y + shown.height / 2).toBeGreaterThan(b.y);
    expect(shown.y + shown.height / 2).toBeLessThan(b.y + b.height);

    // The eraser across it: gone, here and on the tablet; Undo: there again.
    await bar.getByTestId('ink-eraser').click();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 4, b.y + b.height / 2, { steps: 3 });
    await page.mouse.up();
    await expect(marks).toHaveCount(5);
    await expect.poll(async () => (await real()).length).toBe(5);
    await bar.getByTestId('ink-undo').click();
    await expect(marks).toHaveCount(6);
    await expect.poll(async () => (await real()).length).toBe(6);
    await expect(bar.getByTestId('ink-failed')).toHaveCount(0);
  } finally {
    await writes(false);
  }
});

test('a linked notebook both ways (0252, step 5): typed in here once its pages may be written, sent to the tablet, what is typed there coming in beside it', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const writes = (on: boolean) => fetch(`${host.url}/api/features/devices/paired/writes`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ device: 'tablet', on }) });
  expect((await writes(true)).ok).toBe(true);
  const real = DRAWN.get('drawn-nb')!;
  const paragraphs = async () => (await remarkableOpened.pages!.read(real)).pages[0]!.text!.paragraphs.map((p) => p.text);
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
    await expect(page.getByTestId('file:paper.md')).toBeVisible();
    await showView(page, 'devices:devices');
    const library = page.getByTestId('devices-view').getByTestId('device:tablet').getByTestId('devices-library');
    await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
    await library.getByTestId('devices-entry:Notebook 3').locator('.devices-tree-row').click();
    const nb = page.getByTestId('device-notebook');
    await into(page, nb.getByTestId('device-link'), '');
    await expect(nb.getByTestId('device-brought')).toHaveText(/Made notebook-3.*\.md\./);
    await nb.getByTestId('device-linked').click();

    // Its pages may be written: the document is typed in, said to be kept in step both ways.
    const editor = page.getByTestId('editor');
    await expect(editor).toContainText('Third');
    await expect(editor).toHaveAttribute('contenteditable', 'true', { timeout: 20_000 });
    await expect(page.getByTestId('outside-link').getByTestId('outside-link-read-only')).toHaveCount(0);

    // Typed in here, and committed: sent to the notebook, character by character.
    await editor.getByText('Third').click();
    await page.keyboard.press(KEYS.lineEnd);
    await page.keyboard.type(' and more');
    await expect.poll(paragraphs, { timeout: 30_000 }).toContain('Third and more');
    expect(await paragraphs()).toEqual(['One item', 'Item', 'Another', 'Third and more']);

    // Typed on the tablet meanwhile (as its own author would: by the ids it has), and synced: here too, beside what was typed here.
    const t = (await remarkableOpened.pages!.read(real)).pages[0]!;
    const at = t.text!.chars!.indexOf('Another');
    await remarkableOpened.pages!.edit!(real, [{ kind: 'text', page: t.id, inserts: [{ after: t.text!.ids![at - 1]!, text: 'Yet ' }], deletes: [], styles: [] }]);
    for (const fn of [...HEARING]) fn();
    await expect(editor).toContainText('Yet Another', { timeout: 30_000 });
    await expect(editor).toContainText('Third and more');
    expect(await paragraphs()).toEqual(['One item', 'Item', 'Yet Another', 'Third and more']);
  } finally {
    await writes(false);
  }
});

test('folders made and things moved to the trash from the Devices view (0390): only once switched on, asked first, never deleted for good', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const writes = (on: boolean) => fetch(`${host.url}/api/features/devices/paired/writes`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ device: 'tablet', on }) });
  expect((await writes(false)).ok).toBe(true);
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
    await expect(page.getByTestId('file:paper.md')).toBeVisible();
    await showView(page, 'devices:devices');
    const tablet = page.getByTestId('devices-view').getByTestId('device:tablet');
    const library = tablet.getByTestId('devices-library');
    await expect(library.getByTestId('devices-entry:Books')).toBeVisible();

    // Off: nothing to make or move, and where to switch it on said.
    await expect(tablet.getByTestId('devices-changes-off')).toContainText('turn on Change it from Kuraa');
    await expect(tablet.getByTestId('devices-new-folder')).toHaveCount(0);
    await expect(library.getByTestId('devices-trash')).toHaveCount(0);

    // Switched on in Settings › Connections, in Devices' panel, said there; the view takes it at once.
    await openTopic(page, 'connections');
    const sub = page.getByTestId('feature-you-devices');
    await sub.getByTestId('help-tip').first().click();
    await expect(page.getByTestId('help-tip-text')).toContainText('move things to the trash');
    await sub.getByTestId('help-tip').first().click();
    await sub.getByTestId('devices-writes').check();
    await expect(sub.getByTestId('devices-writes')).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-window')).toBeHidden();

    // On: a folder made in Books, its name asked for; Books opened to show it.
    await expect(tablet.getByTestId('devices-new-folder')).toBeVisible();
    await expect(tablet.getByTestId('devices-changes-off')).toHaveCount(0);
    const books = library.getByTestId('devices-entry:Books');
    await books.hover();
    await books.getByTestId('devices-new-folder-in').click();
    const ask = page.getByTestId('ask');
    await expect(ask).toContainText('Name of the new folder in Books');
    await ask.locator('input').fill('Read later');
    await ask.locator('input').press('Enter');
    await expect(library.getByTestId('devices-entry:Read later')).toBeVisible();
    expect(MADE.at(-1)).toMatchObject({ name: 'Read later', parent: 'books' });

    // Books moved to the trash: asked first, saying what is in it and that nothing is deleted for good. Cancelled: still there.
    await books.hover();
    await books.getByTestId('devices-trash').click();
    await expect(ask).toContainText('Move the folder “Books” and the 5 documents and 1 folder in it to your Tablet’s trash?');
    await expect(ask).toContainText('You can take it out again.');
    await page.keyboard.press('Escape');
    await expect(ask).toBeHidden();
    expect(BINNED.has('books')).toBe(false);

    // A document of it moved to the trash: gone from the library, the rest of Books as it was.
    const book = library.getByTestId('devices-entry:A book of my own');
    await book.hover();
    await book.getByTestId('devices-trash').click();
    await expect(ask).toContainText('Move “A book of my own” to your Tablet’s trash?');
    await ask.getByRole('button', { name: 'Move to trash' }).click();
    await expect(book).toHaveCount(0);
    await expect(library.getByTestId('devices-entry:Thursday')).toBeVisible();
    expect([...BINNED]).toEqual(['lib-pdf']);

    // The trash, last (1134): what is in it put back, at the top of the tablet.
    await library.getByTestId('devices-trashed').getByRole('button').click();
    const binned = library.getByTestId('devices-trashed:A book of my own');
    await binned.hover();
    await binned.getByTestId('devices-restore').click();
    await expect(library.getByTestId('devices-trashed')).toHaveCount(0);
    await expect(book).toBeVisible();
    expect(BINNED.size).toBe(0);

    // Renamed, then moved to a folder in another, each folder offered by its path; where it is already not to be chosen.
    await book.hover();
    await book.getByTestId('devices-more').click();
    await page.getByTestId('devices-rename').click();
    await ask.locator('input').fill('My book');
    await ask.locator('input').press('Enter');
    const mine = library.getByTestId('devices-entry:My book');
    await expect(mine).toBeVisible();
    await mine.hover();
    await mine.getByTestId('devices-more').click();
    await page.getByTestId('devices-move').click();
    await expect(page.getByRole('menuitemcheckbox', { name: 'your Tablet' })).toBeDisabled();
    await page.getByRole('menuitemcheckbox', { name: 'Books / Read later' }).click();
    await expect.poll(() => CHANGED.get('lib-pdf')).toEqual({ name: 'My book', parent: MADE.at(-1)!.id });
  } finally {
    CHANGED.clear();
    await writes(false);
    for (const id of [...BINNED]) BINNED.delete(id);
    MADE.splice(0);
  }
});

/** Files of the computer dropped on `on`, as a drag from the desktop gives them. */
async function dropFiles(on: Locator, files: { name: string; text: string }[]) {
  await on.evaluate((el, files) => {
    const data = new DataTransfer();
    for (const f of files) data.items.add(new File([f.text], f.name));
    const fire = (type: string) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: data }));
    fire('dragenter');
    fire('dragover');
    fire('drop');
  }, files);
}

test('PDFs dropped on a tablet’s folder in the Devices view added there (0720): only once switched on, told by their bytes, the rest said', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const writes = (on: boolean) => fetch(`${host.url}/api/features/devices/paired/writes`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ device: 'tablet', on }) });
  expect((await writes(false)).ok).toBe(true);
  const pdf = { name: 'Reading list.pdf', text: '%PDF-1.4\n%%EOF\n' };
  try {
    await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
    await expect(page.getByTestId('file:paper.md')).toBeVisible();
    await showView(page, 'devices:devices');
    const tablet = page.getByTestId('devices-view').getByTestId('device:tablet');
    const books = tablet.getByTestId('devices-library').getByTestId('devices-entry:Books');
    await expect(books).toBeVisible();

    // Off: nothing added, and where to switch it on said.
    await dropFiles(books, [pdf]);
    await expect(page.getByTestId('notice')).toContainText('turn on Change it from Kuraa');
    expect(ADDED).toEqual([]);

    // On: a PDF added in Books, named without its extension, Books opened to show it; a text file not sent, said; a
    // file named a PDF that is not one refused by the host, in words.
    expect((await writes(true)).ok).toBe(true);
    await page.getByTestId('devices-refresh').first().click();
    await expect(books).toHaveAttribute('title', 'Drop PDFs or EPUBs here to add them to Books');
    await dropFiles(books, [pdf, { name: 'notes.txt', text: 'hello' }, { name: 'fake.pdf', text: '<html>' }]);
    const notice = page.getByTestId('notice');
    await expect(notice).toContainText('Added it to Books. Not added: notes.txt. Your Tablet takes only PDFs and EPUBs.');
    await expect(notice).toContainText('“fake.pdf” is not a PDF, which is what your Tablet takes.');
    await expect(tablet.getByTestId('devices-library').getByTestId('devices-entry:Reading list')).toBeVisible();
    expect(ADDED).toEqual([{ id: 'added-0', name: 'Reading list', parent: 'books', format: 'pdf', bytes: pdf.text.length }]);

    // On the device's name: at its top.
    await dropFiles(tablet.getByTestId('devices-head'), [{ name: 'Top.PDF', text: pdf.text }]);
    await expect.poll(() => ADDED.at(-1)).toMatchObject({ name: 'Top', parent: '' });

    // Chosen in place of dragged, by the button on Books' row.
    await books.hover();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), books.getByTestId('devices-add-files-in').click()]);
    await chooser.setFiles({ name: 'Chosen.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.text) });
    await expect.poll(() => ADDED.at(-1)).toMatchObject({ name: 'Chosen', parent: 'books' });
  } finally {
    await writes(false);
    ADDED.splice(0);
  }
});

test('typing on a notebook’s page from the Devices view (0392): its typed text edited where it is, in its styles, written to the tablet by its characters’ ids; what is typed there meanwhile merged in', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const writes = (on: boolean) => fetch(`${host.url}/api/features/devices/paired/writes`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ device: 'tablet', on }) });
  expect((await writes(true)).ok).toBe(true);
  const real = DRAWN.get('drawn-nb')!;
  const first = async () => (await remarkableOpened.pages!.read(real)).pages[0]!;
  const paragraphs = async () => (await first()).text!.paragraphs.map((p) => [p.style, p.text]);
  try {
    // As the tablet has it now (earlier tests typed on it too), and its handwriting hung from the text.
    const before = await paragraphs();
    const hung = (await first()).groups.map((g) => [g.anchor, g.strokes.length]);
    await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
    await expect(page.getByTestId('file:paper.md')).toBeVisible();
    await showView(page, 'devices:devices');
    const library = page.getByTestId('devices-view').getByTestId('device:tablet').getByTestId('devices-library');
    await library.getByTestId('devices-entry:Books').locator('.devices-tree-row').click();
    await library.getByTestId('devices-entry:Notebook 3').locator('.devices-tree-row').click();
    const nb = page.getByTestId('device-notebook');
    const bar = nb.getByTestId('ink-bar');

    // The text tool: the page's typed text an editor where it is drawn, a paragraph a block; no style until the caret is in it.
    await bar.getByTestId('ink-text').click();
    const text = nb.getByTestId('device-page-text');
    await expect(text).toBeVisible();
    await expect(nb.locator('g.devices-page-ink-typed')).toHaveCount(0);
    await expect(text.locator('.devices-page-text-p')).toHaveCount(before.length);
    await expect(bar.getByTestId('ink-paragraph')).toBeDisabled();
    await expect(bar.getByTestId('ink-undo')).toHaveCount(0);

    // Typed at the end of its last paragraph, and a paragraph after it made a heading: written to the tablet.
    await text.locator('.devices-page-text-p').last().click();
    await page.keyboard.press(KEYS.lineEnd);
    await expect(bar.getByTestId('ink-paragraph')).toHaveValue(before.at(-1)![0]!);
    await page.keyboard.type(' typed here');
    await page.keyboard.press('Enter');
    await page.keyboard.type('A heading from Kuraa');
    await bar.getByTestId('ink-paragraph').selectOption('heading');
    const typed = [...before.slice(0, -1), [before.at(-1)![0], `${before.at(-1)![1]} typed here`], ['heading', 'A heading from Kuraa']];
    await expect.poll(paragraphs, { timeout: 30_000 }).toEqual(typed);
    // Every character the tablet wrote kept: the handwriting hung where it was.
    expect((await first()).groups.map((g) => [g.anchor, g.strokes.length])).toEqual(hung);
    await expect(bar.getByTestId('ink-failed')).toHaveCount(0);

    // Typed on the tablet meanwhile, and synced: merged into what is shown here, and what is typed here after it sent beside it.
    // (Once nothing is on its way from here: while something is, the view does not read the notebook again.)
    await expect(bar.getByTestId('ink-state')).toHaveText('');
    await expect.poll(() => HEARING.size).toBeGreaterThan(0);
    const t = await first();
    await remarkableOpened.pages!.edit!(real, [{ kind: 'text', page: t.id, inserts: [{ after: null, text: 'Tablet: ' }], deletes: [], styles: [] }]);
    for (const fn of [...HEARING]) fn();
    await expect(text.locator('.devices-page-text-p').first()).toHaveText(`Tablet: ${before[0]![1]}`, { timeout: 30_000 });
    await page.keyboard.type(', and more');
    const both = [[before[0]![0], `Tablet: ${before[0]![1]}`], ...typed.slice(1, -1), ['heading', 'A heading from Kuraa, and more']];
    await expect.poll(paragraphs, { timeout: 30_000 }).toEqual(both);

    // The tool put down: the text drawn again, as the tablet has it.
    await bar.getByTestId('ink-look').click();
    await expect(text).toHaveCount(0);
    await expect(nb.locator('g.devices-page-ink-typed text').filter({ hasText: 'A heading from Kuraa, and more' })).toHaveCount(1);
  } finally {
    await writes(false);
  }
});

test('a folder of the tablet linked whole from the Devices view (0465): its documents brought in, said beside it, copies once unlinked', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  // Paired (as the first test pairs it), so that this one runs on its own too.
  const paired = await fetch(`${host.url}/api/credentials`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: PAIRING, secret: CODE }) });
  expect(paired.ok).toBe(true);
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);
  await expect(page.getByTestId('file:paper.md')).toBeVisible();
  await showView(page, 'devices:devices');
  const tablet = page.getByTestId('devices-view').getByTestId('device:tablet');
  const library = tablet.getByTestId('devices-library');
  const books = library.getByTestId('devices-entry:Books');
  await expect(books).toBeVisible();
  // Offered for the whole tablet beside its name, and on each folder's row, whether or not it may be changed from here.
  await expect(tablet.getByTestId('devices-link-all')).toBeVisible();
  await books.hover();
  await books.getByTestId('devices-link-folder').click();
  const ask = page.getByTestId('ask');
  await expect(ask).toContainText('Link the folder Books to a folder here.');
  await expect(ask).toContainText('everyone in this workspace can read it.');
  await expect(ask.locator('input')).toHaveValue('Books');
  await ask.locator('input').fill('From my tablet');
  await ask.locator('input').press('Enter');
  await expect(books.getByTestId('devices-linked-at')).toHaveText('↔ From my tablet/');

  // Brought in a moment after: the notebook as a linked document, the PDF as one naming it.
  await expect.poll(() => existsSync(join(dir, 'From my tablet/thursday.md')), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => existsSync(join(dir, 'From my tablet/a-book-of-my-own.md')), { timeout: 30_000 }).toBe(true);
  expect(readFileSync(join(dir, 'From my tablet/thursday.md'), 'utf8')).toContain('kuraa-tablet-folder: "books"');

  // Said in Settings › Workspace too, beside its linked sites, how it stands with it.
  await openSettings(page);
  const card = page.getByTestId('devices-folder-link:From my tablet');
  await expect(card).toContainText('From my tablet/ · Books on your Tablet');
  await expect(card.getByTestId('devices-folder-unlink')).toBeVisible();
  await page.keyboard.press('Escape');

  // Unlinked from its row, asked first: its documents stay, as copies.
  await books.hover();
  await books.getByTestId('devices-unlink-folder').click();
  await expect(ask).toContainText('Unlink From my tablet/?');
  await ask.getByRole('button', { name: 'Unlink' }).click();
  await expect(books.getByTestId('devices-linked-at')).toHaveCount(0);
  await expect.poll(() => existsSync(join(dir, 'From my tablet/.kuraa-link'))).toBe(false);
  expect(readFileSync(join(dir, 'From my tablet/thursday.md'), 'utf8')).not.toContain('kuraa-tablet-folder');
});
