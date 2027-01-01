// A PDF of a library's on a device, its marks written to the library as its own annotations (decision 0251): sent
// from the item's page in the Library, how the link stands under its file, what is marked on the tablet written
// there when asked; the same PDF opened from the Devices view, saying it is linked; unlinked, then copied once and
// linked again from there. The owner's field note and their marks on it (the host's test fixtures: its PDF, and its
// first page's marks as the reMarkable component reads them) on a tablet and a library of the test's own, on a host
// of the test's own: the library keeps annotations as Zotero does (a key made from a mark, made once).
import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEVICE_KINDS, type DeviceConnection, type DeviceHighlight, type DeviceInk, type SentItem } from '../../../components/devices/src/contract.js';
import { contribute, defineHost, type PersonContext } from '../../../contracts/host-kit/src/index.js';
import { REFERENCE_SOURCES, type PdfMarkWrite, type ReferenceItem, type ReferenceSource } from '../../../components/references/src/contract.js';
import { startHost, type RunningHost } from '../../../core/host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '../../../core/own-components/src/node.js';
import { showView } from './sidebar.js';

const PDF = new Uint8Array(readFileSync(new URL('../../../core/host/test/fixtures/field-note.pdf', import.meta.url)));
const MD5 = createHash('md5').update(PDF).digest('hex');
const MARKS = JSON.parse(readFileSync(new URL('../../../core/host/test/fixtures/field-note-marks.json', import.meta.url), 'utf8')) as (DeviceHighlight | DeviceInk)[];
const PAGE_ID = MARKS[0]!.id.split(':')[0]!;
const CODE = 'abcdefgh';
const KEY = 'refs-key-0123456789';
const ITEM = 'http://refs.test/items/FIELD';
const TITLE = 'A Field Note on Flooded Councils';

/** The tablet: what it was sent, by id, and whether it has been marked on. */
const DOCS = new Map<string, { item: SentItem; bytes: Uint8Array; marked: boolean }>();
/** Its provider (0427 §4): a person's feature contributing the tablet to Devices, with its own pairing. */
const tabletFeature = defineHost({
  id: 'test-tablet',
  credentials: [{
    name: 'pairing',
    label: 'One-time code',
    placeholder: 'abcdefgh',
    help: 'Any code the test knows.',
    reach: 'Pairing lets Kuraa read and change everything on your tablet. Kuraa only adds documents to a folder named Kuraa.',
    async check({ secret }) {
      if (secret !== CODE) throw new Error('Tablet did not accept this code.');
      return { credential: 'tablet-pairing', account: { name: 'ana@example.org' } };
    },
  }],
  person: (ctx) => ({
    contributes: [contribute(DEVICE_KINDS, {
      id: 'tablet',
      label: 'Tablet',
      description: 'A tablet of the test’s own.',
      account: async () => (await ctx.credential('pairing'))?.account ?? null,
      open: async () => ((await ctx.credential('pairing')) ? openTablet() : null),
      onAccount: (fn) => ctx.onCredentialsChange(fn),
    })],
  }),
});
const TABLET = { id: 'test-tablet', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['test-tablet'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'devices.kinds': '1.0' } };
const PAIRING = 'features.test-tablet/pairing';

function openTablet(): DeviceConnection {
    return {
      send: {
        formats: ['pdf'],
        async send(file, _format, name, folder) {
          const id = `doc${DOCS.size + 1}`;
          DOCS.set(id, { item: { id, version: 'v1', name, folder }, bytes: file, marked: false });
          return DOCS.get(id)!.item;
        },
        async sent() { return [...DOCS.values()].map((d) => d.item); },
        async file(item) { return DOCS.get(item.id)!.bytes; },
        async find(id) { return DOCS.get(id)?.item ?? null; },
      },
      marks: { async marks(item) { return DOCS.get(item.id)?.marked ? [{ id: PAGE_ID, page: 0, marks: structuredClone(MARKS) }] : []; } },
      library: {
        async list() {
          const docs = [...DOCS.entries()].map(([id, d]) => ({ id, name: d.item.name, parent: 'refs-folder', folder: false, modified: null }));
          return { entries: [{ id: 'kuraa', name: 'Kuraa', parent: '', folder: true, modified: null }, { id: 'refs-folder', name: 'Refs', parent: 'kuraa', folder: true, modified: null }, ...docs], own: 'kuraa' };
        },
        async open(id) {
          const d = DOCS.get(id);
          if (!d) throw new Error('gone');
          return { name: d.item.name, format: 'pdf' as const, bytes: d.bytes };
        },
      },
      close() {},
    };
}

/** The library's annotations on the PDF, as Zotero keeps them: by a key made from their mark. */
const ANNOTATIONS = new Map<string, { version: number; a: PdfMarkWrite; colour: string }>();
let libraryVersion = 1;
const keyOf = (from: string) => createHash('sha256').update(from).digest('hex').slice(0, 8).toUpperCase();
const FIELD: ReferenceItem = {
  id: ITEM, citationKey: null, csl: { id: 'field', type: 'report', title: TITLE, author: [{ family: 'Spike', given: 'Kuraa' }], issued: { 'date-parts': [[2026]] } },
  files: [{ key: 'PDF00001', title: 'Full text', type: 'application/pdf', name: 'field-note.pdf', kind: 'stored', md5: MD5 }],
};
/** The test's library, as its provider's person part contributes it (0427): reached with its own key. */
const sourceOf = (ctx: PersonContext): ReferenceSource => ({
  id: 'refs',
  label: 'Refs',
  account: async () => ((await ctx.credential('key'))?.secret === KEY ? { name: 'ana', libraries: [{ id: 'lib/1', name: 'My Library', read: true, notes: true, write: true }] } : null),
  onAccount: (fn) => ctx.onCredentialsChange(fn),
  async open() {
    if ((await ctx.credential('key'))?.secret !== KEY) return null;
    let updated: string | null = null;
    return {
      async update() { updated = new Date().toISOString(); },
      updated: () => updated,
      size: () => 1,
      async search() { return [FIELD]; },
      async item(id) { return id === ITEM ? FIELD : null; },
      async items() { return { total: 1, items: [FIELD] }; },
      async collections() { return []; },
      async file(item, key) { return item === ITEM && key === 'PDF00001' ? { bytes: PDF, type: 'application/pdf', name: 'field-note.pdf' } : null; },
      async fileByHash(md5) { return md5 === MD5 ? { item: ITEM, key: 'PDF00001' } : null; },
      async annotations() {
        return [...ANNOTATIONS].map(([id, x]) => ({ id, version: x.version, kind: x.a.mark.kind, page: x.a.page, colour: x.colour, comment: '' }));
      },
      async writeAnnotations(_file, writes) {
        return writes.map(({ mark: a, version }) => {
          const key = keyOf(a.from);
          const there = ANNOTATIONS.get(key);
          if (version === undefined && there) return { exists: { id: key, version: there.version } };
          if (version !== undefined && (!there || there.version !== version)) return there ? { changed: true as const } : { gone: true as const };
          const given = a.keepColour ? undefined : a.mark.kind === 'highlight' ? a.mark.hex : a.mark.strokes?.[0]?.colour;
          ANNOTATIONS.set(key, { version: ++libraryVersion, a, colour: given ?? there?.colour ?? '#ffd400' });
          return { id: key, version: libraryVersion, colour: ANNOTATIONS.get(key)!.colour };
        });
      },
      async deleteAnnotation(id, version) {
        const there = ANNOTATIONS.get(id);
        if (!there) return 'gone' as const;
        if (there.version !== version) return 'changed' as const;
        ANNOTATIONS.delete(id);
        return 'deleted' as const;
      },
      async deleted() { return { ids: [], version: libraryVersion }; },
      close() {},
    };
  },
});

/** Its provider: a person's feature with its own key, contributing the library to References (0427 §3). */
const testRefs = defineHost({
  id: 'test-refs',
  credentials: [{
    name: 'key',
    label: 'API key',
    async check({ secret }) {
      if (secret !== KEY) throw new Error('Refs did not accept this key.');
      return { credential: secret, account: { name: 'ana' } };
    },
  }],
  person: (ctx) => ({ contributes: [contribute(REFERENCE_SOURCES, sourceOf(ctx))] }),
});
const TEST_REFS = { id: 'test-refs', label: 'Refs', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['test-refs'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'references.sources': '1.0' } };
/** The key's name, as the core keeps it: its provider's credential. */
const KEY_NAME = 'features.test-refs/key';

let host: RunningHost;
let dir: string;

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-e2e-pdf-links-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Owner');
  git('config', 'user.email', 'owner@example.org');
  writeFileSync(join(dir, 'notes.md'), '---\ntitle: Notes\n---\n\nOn councils.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  host = await startHost({
    dir,
    managePerson: true,
    features: [...standardFeatures, testRefs, tabletFeature], manifests: [...standardManifests, TEST_REFS, TABLET],
    run: { engines: [], dataDir: mkdtempSync(join(tmpdir(), 'kuraa-e2e-pdf-links-data-')) },
    staticDir: fileURLToPath(new URL('../../../apps/web/dist', import.meta.url)),
    timings: { flushMs: 300, idleCommitMs: 1500, maxCommitMs: 10_000, dropMs: 1000 },
  });
});

test.afterAll(async () => {
  const auth = { authorization: `Bearer ${host.token}` };
  for (const l of ((await (await fetch(`${host.url}/api/features/devices/pdf-links`, { headers: auth })).json()) as { links: { id: string }[] }).links) {
    await fetch(`${host.url}/api/features/devices/pdf-links/unlink`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ id: l.id }) }).catch(() => undefined);
  }
  await fetch(`${host.url}/api/credentials?name=${encodeURIComponent(KEY_NAME)}`, { method: 'DELETE', headers: auth }).catch(() => undefined);
  await fetch(`${host.url}/api/credentials?name=${encodeURIComponent(PAIRING)}`, { method: 'DELETE', headers: auth }).catch(() => undefined);
  await host?.close();
});

test('a library’s PDF sent to a tablet from its item’s page, what is marked there written back, and the link seen and changed from the Devices view', async ({ page }) => {
  page.on('pageerror', (e) => console.error(`page error: ${e.message}`));
  const call = (path: string, body: object) => fetch(`${host.url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await call('/api/credentials', { name: KEY_NAME, secret: KEY });
  await call('/api/credentials', { name: PAIRING, secret: CODE });
  await page.goto(`${host.url}/?token=${host.token}&name=Ana%20Lima&email=ana%40example.org`);

  // Writing marks to the library: off until the person says so, in its settings.
  await showView(page, 'library:library');
  const library = page.getByTestId('library-view');
  // One library: its items straight away, nothing to choose.
  await library.getByTestId(`library-item:${ITEM}`).getByRole('button', { name: /Spike/ }).click();
  const itemPage = page.getByTestId('item-page');
  await itemPage.getByTestId('item-send:tablet').click();
  await expect(page.getByTestId('notice').getByText(/is off\. Turn it on in /)).toBeVisible();
  expect(DOCS.size).toBe(0);
  // In References' panel (0427): what the person chose, whole, with marks written to My Library.
  await call('/api/features/references/choices', { libraries: { refs: { 'lib/1': { marks: true } } } });

  // Sent: the PDF as it is, into the tablet's folder for the library; the link under its file.
  await itemPage.getByTestId('item-send:tablet').click();
  const row = itemPage.getByTestId('item-pdf-link:tablet');
  await expect(row).toContainText('On your Tablet');
  await expect(row).toContainText('0 marks in Refs');
  expect(DOCS.size).toBe(1);
  const [sent] = [...DOCS.values()];
  expect(sent!.item.folder).toEqual(['Refs']);
  expect(sent!.item.name).toBe(TITLE);
  expect(createHash('md5').update(sent!.bytes).digest('hex')).toBe(MD5);
  await expect(itemPage.getByTestId('item-send:tablet')).toHaveCount(0);

  // Marked on the tablet: written to the library when asked, each a highlight or ink given with its page's glyphs, for
  // the library to draw as its reader draws its own (0298 step 5; Zotero's drawing: references-zotero's pdf-marks.test.ts).
  sent!.marked = true;
  sent!.item = { ...sent!.item, version: 'v2' };
  await row.getByTestId('item-pdf-keep:tablet').click();
  await expect(row).toContainText('8 marks in Refs');
  await expect(row).toContainText(/synced/);
  expect(ANNOTATIONS.size).toBe(8);
  const sequence = [...ANNOTATIONS.values()].find((x) => x.a.mark.kind === 'highlight' && x.a.mark.text === 'described the same sequence:')!;
  expect(sequence.a.page).toBe(0);
  expect(sequence.a.glyphs.glyphs.length).toBeGreaterThan(900);
  expect([...ANNOTATIONS.values()].filter((x) => x.a.mark.kind === 'ink')).toHaveLength(4);

  // The same PDF opened from the Devices view: linked, how it stands.
  await showView(page, 'devices:devices');
  const tablet = page.getByTestId('devices-view').getByTestId('device:tablet');
  await tablet.getByTestId('devices-entry:Refs').locator('.devices-tree-row').click();
  await tablet.getByTestId(`devices-entry:${TITLE}`).locator('.devices-tree-row').click();
  // At the end of the tools' bar: a link icon, how it stands said by its look and its name; in full, and what may be
  // done, in the menu it opens.
  const bar = page.getByTestId('device-pdf-link');
  await expect(page.locator('.devices-ink-bar').getByTestId('device-pdf-link')).toBeVisible();
  const icon = bar.getByTestId('bar-menu-button');
  await expect(bar).toHaveAttribute('data-state', 'linked');
  await expect(icon).toHaveAttribute('aria-label', /Synced with Refs|Linked to Refs/);
  // Nothing of it in words on the bar itself.
  await expect(page.locator('.devices-ink-bar')).not.toContainText('Refs');
  // A popover of the window's (0417), over the page.
  const menu = page.getByTestId('bar-menu-pop');
  await icon.click();
  await expect(menu).toContainText('From Refs');
  await expect(menu).toContainText('8 marks written to Refs');
  // Escape closes it.
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // Its item's page in the Library, and back (1152).
  await icon.click();
  await menu.getByTestId('device-pdf-item').click();
  await expect(itemPage).toContainText(TITLE);
  await expect(page.getByTestId('device-document')).toHaveCount(0);
  await tablet.getByTestId(`devices-entry:${TITLE}`).locator('.devices-tree-row').click();
  await expect(icon).toBeVisible();

  // Unlinked: what was written stays; the PDF then known as the library's file, to copy from or link again.
  await icon.click();
  await menu.getByTestId('device-pdf-unlink').click();
  await expect(bar).toHaveAttribute('data-state', 'available');
  await expect(icon).toHaveAttribute('aria-label', 'In Refs');
  await icon.click();
  await expect(menu).toContainText(`The same PDF as ${TITLE} in Refs (My Library)`);
  expect(ANNOTATIONS.size).toBe(8);
  await menu.getByTestId('device-pdf-copy').click();
  await expect(page.getByTestId('device-pdf-link-said')).toHaveText('8 marks written to Refs.');
  expect(ANNOTATIONS.size).toBe(8);
  await icon.click();
  await menu.getByTestId('device-pdf-link-it').click();
  await expect(bar).toHaveAttribute('data-state', 'linked');
  await icon.click();
  await expect(menu).toContainText('From Refs');
  await expect(menu).toContainText('8 marks written to Refs');
  expect(ANNOTATIONS.size).toBe(8);
});
