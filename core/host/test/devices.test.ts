// Devices on a host (docs/decisions/0181-devices.md): a person's pairing kept
// with their settings on this computer and never shown, only where the host
// manages its person; and a document's latest PDF sent to the device, named by its
// title and when, with where it came from given for the device to write into it
// (0242), and nothing written to the workspace. A device of the tests' own stands
// in for a reMarkable (placing its ink by the PDF's text the host gives it, as the
// reMarkable's does), and a renderer of their own makes the PDF.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import type { Renderer } from '@kuraa-writer/run-kit';
import { placeInk } from '@kuraa-writer/device-remarkable';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { DEVICE_KINDS, type DeviceConnection, type PdfOrigin, type PdfPage, type SentItem } from '@kuraa-writer/devices/contract';
import { startHost, type RunningHost } from './kuraa-host.js';
import { codeFeature, withCode } from './code-features.js';
import { devicesFeature, sentStamp } from '@kuraa-writer/devices';
import { personFile } from '../src/peers/person.js';
import { standardManifests } from '@kuraa-writer/own-components';

const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const CODE = 'abcdefgh';
const TOKEN = 'device-token-not-for-pages';
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/** What the test device was sent, and where it was told it came from. */
const SENT: { item: SentItem; file: Uint8Array; origin: PdfOrigin | null }[] = [];
/** Who listens for the test device's changes (its subscriptions, as made), and how many were made. */
const HEARING = new Set<() => void>();
let subscriptions = 0;
let serial = 0;
const INK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"><path d="M1 1L9 9" fill="none" stroke="#000000" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
let cacheSeen: string | null = null;
/** The notebook in the Kuraa folder, as the tablet has it now: changed by a test to see a linked document follow it. */
/** The notebook: `listed` in the Kuraa folder; `findable`, found anywhere on the device (0233: a device that can, `find`). */
const NOTEBOOK = { version: 'v1', name: 'Field Notebook', listed: true, findable: null as boolean | null, heading: 'Thursday', drawings: 1 };
const notebookNow = () => ({ id: 'nb-1', version: NOTEBOOK.version, name: NOTEBOOK.name, folder: [] as string[] });

/**
 * A tablet of the tests' own, as a provider of Devices gives one (0427 §4): a person's feature contributing it as a kind
 * of device, opened with its own pairing (`features.test-tablet/pairing`, kept in a server device too).
 */
const tabletFeature = defineHost({
  id: 'test-tablet',
  credentials: [{
    name: 'pairing',
    serverDevice: true,
    label: 'One-time code',
    reach: 'Pairing lets Kuraa change everything on the tablet.',
    async check({ secret }, ctx) {
      cacheSeen = ctx.cacheDir;
      if (secret !== CODE) throw new Error('Tablet did not accept this code.');
      return { credential: TOKEN, account: { name: 'ana@example.org', limits: 'Kept for a month.' } };
    },
  }],
  person: (ctx) => ({
    contributes: [contribute(DEVICE_KINDS, {
      id: 'tablet',
      label: 'Tablet',
      account: async () => (await ctx.credential('pairing'))?.account ?? null,
      open: async () => {
        const c = await ctx.credential('pairing');
        return c ? openTablet(c.secret, { pdfText: async (pdf) => ctx.shownType('sent.pdf')!.layout!(pdf) as Promise<PdfPage[]> }) : null;
      },
      onAccount: (fn) => ctx.onCredentialsChange(fn),
    })],
  }),
});
const tabletManifest = { id: 'test-tablet', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['test-tablet'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'devices.kinds': '1.0' } };
const PAIRING = 'features.test-tablet/pairing';
const PAIRING_Q = encodeURIComponent(PAIRING);

function openTablet(credential: string, ctx: { pdfText(pdf: Uint8Array): Promise<PdfPage[]> }): DeviceConnection {
      if (credential !== TOKEN) throw new Error('not paired');
      return {
        // Highlights on what was sent: on the first page of each, two passages of paper.md as rendered, and one of no document's.
        marks: {
          async marks(item) {
            const sent = SENT.find((s) => s.item.id === item.id);
            if (!sent) throw new Error('not sent');
            // Its ink placed by the words of the page it is on: the PDF's text as the host reads it (the PDF format's).
            const page = (await ctx.pdfText(sent.file))[0]!;
            const box = { x: 0, y: 88, w: 80, h: 18 };
            const about = placeInk(page, { x0: page.width / 2 + box.x, y0: box.y, x1: page.width / 2 + box.x + box.w, y1: box.y + box.h });
            return [{ id: 'p1', page: 0, marks: [
              { kind: 'highlight', id: 'p1:1', text: 'After the “flood”, the ﬁrst', colour: 'yellow' },
              { kind: 'highlight', id: 'p1:2', text: 'Something that was never in the field note at all', colour: 'green' },
              // A circle round the end of the line (from the page's middle, 88–106 points from its top).
              { kind: 'ink', id: 'p1:3', svg: INK, box, about },
            ] }, { id: 'p2', page: null, marks: [
              // On a page added on the tablet, kept relative to typed text: about the page.
              { kind: 'ink', id: 'p2:1', svg: INK, box: null },
            ] }];
          },
        },
        send: {
          formats: ['pdf'],
          async send(file, _format, name, folder, o) {
            // An id never used before, as a device's are (what the host keeps of an item is by it).
            const item = { id: `doc-${++serial}`, version: 'v1', name, folder };
            SENT.push({ item, file, origin: o?.origin ?? null });
            return item;
          },
          async sent() { return SENT.map((s) => ({ ...s.item, origin: s.origin })); },
          async file(item) { return SENT.find((s) => s.item.id === item.id)!.file; },
        },
        // A notebook in the Kuraa folder, to bring in.
        captures: {
          async list() { return NOTEBOOK.listed ? [notebookNow()] : []; },
          // Only where the test says the device finds one anywhere (null: a device with no `find`, as one before 1.6).
          get find() {
            return NOTEBOOK.findable === null ? undefined : async (id: string) => (NOTEBOOK.findable && id === 'nb-1' ? { ...notebookNow(), folder: ['Elsewhere'] } : null);
          },
          async take(_capture, filesDir) {
            const pages = Array.from({ length: NOTEBOOK.drawings }, (_, i) => `page-${i + 1}-1.svg`);
            return {
              markdown: `# ${NOTEBOOK.heading}\n\n1. The bridge\n2. The school\n\n${pages.map((n) => `![Handwriting](<${filesDir}/${n}>)\n`).join('\n')}`,
              files: pages.map((name) => ({ name, bytes: new TextEncoder().encode(INK), type: 'image/svg+xml' })),
            };
          },
        },
        // Its whole library, to browse: a folder of the person's with a PDF and a notebook in it, an EPUB at the top.
        library: {
          async list() {
            return { own: 'kuraa', entries: [
              { id: 'kuraa', name: 'Kuraa', parent: '', folder: true, modified: null },
              { id: 'books', name: 'Books', parent: '', folder: true, modified: '2026-11-30T10:00:00.000Z' },
              { id: 'lib-pdf', name: 'A book', parent: 'books', folder: false, modified: '2026-11-30T10:00:00.000Z' },
              { id: 'lib-nb', name: 'Thursday', parent: 'books', folder: false, modified: null },
              { id: 'lib-epub', name: 'A novel', parent: '', folder: false, modified: null },
            ] };
          },
          async open(id) {
            if (id === 'lib-pdf') return { name: 'A book', format: 'pdf', bytes: new TextEncoder().encode('%PDF-1.4\n%%EOF\n') };
            if (id === 'lib-epub') return { name: 'A novel', format: 'epub', bytes: new Uint8Array([80, 75, 3, 4]) };
            if (id === 'lib-nb') return { name: 'Thursday', format: 'notebook', pages: [[{ kind: 'text', style: 'heading', text: 'Thursday' }, { kind: 'drawing', svg: INK, share: 40 }]] };
            throw new Error('That document is no longer in your tablet’s library.');
          },
        },
        changes(fn) {
          subscriptions++;
          HEARING.add(fn);
          return () => HEARING.delete(fn);
        },
        close() {},
      };
}

/** A renderer of the tests' own: any Markdown, a one-page PDF. */
const testRenderer: Renderer = {
  id: 'pdfs',
  label: 'PDFs',
  extensions: ['.md'],
  formats: ['pdf'],
  async unavailable() { return null; },
  async render(ctx) {
    const doc = await PDFDocument.create();
    // A line of the document's text, a hundred points from the top, from 100 points left of the middle.
    const page = doc.addPage();
    const { width, height } = page.getSize();
    page.drawText('After the flood, the first thing.', { x: width / 2 - 100, y: height - 100, size: 12 });
    mkdirSync(join(ctx.scratch, 'out'), { recursive: true });
    writeFileSync(join(ctx.scratch, 'out', 'document.pdf'), await doc.save());
    return { ok: true, output: 'out/document.pdf', message: 'Rendered.', log: '' };
  },
};

/** A document's text with the id the core gives it as it is made (0182, 1000 M6) taken out, once seen there. */
const idAside = (text: string): string => {
  expect(text).toMatch(/^kuraa-document-id: ["']?[a-z0-9]{8}["']?$/m);
  return text.replace(/^kuraa-document-id: .*\n/m, '');
};

describe('devices on a host', () => {
  let dir: string;
  let running: RunningHost;
  // What is done with the devices is the Devices feature's routes now (0196, step 10): those paths go there, a body as
  // a typed route takes one (0417 §8: as it is, who asks in its header). Pairing stays the core's.
  const moved = (path: string) => {
    // The person's devices as listed are the Devices' part for the person's (0298).
    if (path === '/api/devices') return '/api/features/devices/paired';
    const m = /^\/api\/devices\/(send|marks|captures|take|link|overview|library|document)(?=\?|$)(.*)$/.exec(path);
    return m ? `/api/features/devices/${m[1]}${m[2]}` : null;
  };
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + (moved(path) ?? path), { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  const post = (path: string, b: object) => {
    const { by, ...rest } = b as { by?: unknown };
    if (!moved(path)) return api(path, { method: 'POST', body: JSON.stringify(b) });
    return api(path, { method: 'POST', body: JSON.stringify(rest), headers: by ? { [ASKED_BY]: encodeURIComponent(JSON.stringify(by)) } : {} });
  };
  const start = async (o: { managePerson?: boolean; deviceCredentials?: { folder: string }; deviceBackups?: { credentials: string } } = { managePerson: true }) => {
    running = await startHost({ dir, timings: FAST, managePerson: o.managePerson, ...(o.deviceCredentials ? { deviceCredentials: o.deviceCredentials } : {}), ...(o.deviceBackups ? { deviceBackups: o.deviceBackups } : {}), ...withCode([codeFeature('test-renderer', { renderers: [testRenderer] })], { features: [devicesFeature, tabletFeature], manifests: [...standardManifests, tabletManifest] }), run: { engines: [] } });
  };
  type Listed = { devices: { id: string; account: { name: string; limits?: string } | null; send: { formats: string[] } | null }[] };

  beforeEach(async () => {
    SENT.length = 0;
    Object.assign(NOTEBOOK, { version: 'v1', name: 'Field Notebook', listed: true, findable: null, heading: 'Thursday', drawings: 1 });
    dir = mkdtempSync(join(tmpdir(), 'kuraa-devices-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: A Field Note / on councils\n---\n\nAfter the flood.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
  });

  afterEach(async () => {
    await api(`/api/credentials?name=${PAIRING_Q}`, { method: 'DELETE' }).catch(() => undefined);
    await running?.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps a pairing with the person’s settings on this computer, readable by its owner, never shown or in the workspace', async () => {
    await start();
    const before = await (await api('/api/devices')).json() as Listed;
    expect(before.devices).toEqual([expect.objectContaining({ id: 'tablet', account: null, send: null })]);
    // What a pairing reaches, said before it is made (0298: by the credential the device declares).
    const credentials = (await (await api('/api/credentials')).json()) as { credentials: { name: string; credential: { reach: string } }[] };
    expect(credentials.credentials.find((c) => c.name === PAIRING)!.credential.reach).toContain('everything');
    expect((await post('/api/credentials', { name: PAIRING, secret: 'wrong' })).status).toBe(422);
    const r = await post('/api/credentials', { name: PAIRING, secret: CODE });
    expect(r.status).toBe(200);
    const after = await (await api('/api/devices')).json() as Listed;
    expect(after.devices[0]!.account).toEqual({ name: 'ana@example.org', limits: 'Kept for a month.' });
    expect(after.devices[0]!.send).toEqual({ formats: ['pdf'] });
    expect(JSON.stringify(after)).not.toContain(TOKEN);
    const file = join(dirname(personFile()), 'features.test-tablet', 'pairing.json');
    expect(readFileSync(file, 'utf8')).toContain(TOKEN);
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    // The component's own folder is beside it, never in the workspace.
    expect(cacheSeen).toBe(join(dirname(personFile()), 'features.test-tablet', 'cache', 'pairing'));
    expect(git(dir, 'log', '-p', '--all')).not.toContain(TOKEN);
    expect(git(dir, 'status', '--porcelain')).toBe('');

    expect((await api(`/api/credentials?name=${PAIRING_Q}`, { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(file)).toBe(false);
    expect(existsSync(cacheSeen!)).toBe(false);
  }, 30_000);

  it('pairs and sends nothing on a host open to the network', async () => {
    await start({ managePerson: false });
    // The person's devices are not here at all (the Devices' part for the person is not started on such a host).
    expect((await api('/api/devices')).status).toBe(404);
    expect((await post('/api/credentials', { name: PAIRING, secret: CODE })).status).toBe(404);
    expect((await post('/api/devices/send', { device: 'tablet', path: 'paper.md' })).status).toBe(404);
  }, 30_000);

  it('pairs in a server device that keeps its person’s devices, in the server device’s own folder, said to be on the server (0385)', async () => {
    const serverDevice = mkdtempSync(join(tmpdir(), 'kuraa-server-device-'));
    try {
      await start({ managePerson: false, deviceCredentials: { folder: serverDevice } });
      const credentials = (await (await api('/api/credentials')).json()) as { canConnect: boolean; onServer?: boolean; credentials: { name: string }[] };
      expect(credentials).toMatchObject({ canConnect: true, onServer: true });
      expect(credentials.credentials.map((c) => c.name)).toEqual([PAIRING]);
      expect((await post('/api/credentials', { name: PAIRING, secret: CODE })).status).toBe(200);
      // Kept in the server device's folder, its component's own beside it: never with the server's own person's.
      const file = join(serverDevice, 'features.test-tablet', 'pairing.json');
      expect(readFileSync(file, 'utf8')).toContain(TOKEN);
      expect(existsSync(join(dirname(personFile()), 'features.test-tablet', 'pairing.json'))).toBe(false);
      expect(cacheSeen).toBe(join(serverDevice, 'features.test-tablet', 'cache', 'pairing'));
      // Listed by the Devices' part for the person, and its library browsed and read, as on a computer of theirs.
      const listed = await (await api('/api/devices')).json() as Listed;
      expect(listed.devices[0]!.account).toEqual({ name: 'ana@example.org', limits: 'Kept for a month.' });
      const library = await (await api('/api/devices/library?device=tablet')).json() as { entries: { id: string }[] };
      expect(library.entries.map((e) => e.id)).toContain('lib-pdf');
      expect((await api('/api/devices/document?device=tablet&id=lib-pdf')).headers.get('content-type')).toBe('application/pdf');
      // Shared with no other computer of theirs: a server device keeps none of their settings.
      expect((await post('/api/credentials/share', { name: PAIRING, on: true })).status).toBe(404);
      expect((await api(`/api/credentials?name=${PAIRING_Q}`, { method: 'DELETE' })).status).toBe(200);
      expect(existsSync(file)).toBe(false);
    } finally {
      await running?.close().catch(() => undefined);
      rmSync(serverDevice, { recursive: true, force: true });
    }
  }, 30_000);

  it('pairs nothing in a server device that keeps only its person’s backups', async () => {
    const serverDevice = mkdtempSync(join(tmpdir(), 'kuraa-server-device-'));
    try {
      await start({ managePerson: false, deviceBackups: { credentials: serverDevice } });
      expect((await api('/api/devices')).status).toBe(404);
      expect((await post('/api/credentials', { name: PAIRING, secret: CODE })).status).toBe(404);
      expect(existsSync(join(serverDevice, 'features.test-tablet'))).toBe(false);
    } finally {
      await running?.close().catch(() => undefined);
      rmSync(serverDevice, { recursive: true, force: true });
    }
  }, 30_000);

  it('sends the latest PDF, named by its title and when, saying in it where it came from, and writes nothing to the workspace', async () => {
    await start();
    await post('/api/credentials', { name: PAIRING, secret: CODE });
    // Nothing rendered yet.
    const early = await post('/api/devices/send', { device: 'tablet', path: 'paper.md' });
    expect(early.status).toBe(422);
    expect(((await early.json()) as { error: { message: string } }).error.message).toMatch(/Render it as a PDF first/);

    expect((await post('/api/renders', { path: 'paper.md', format: 'pdf' })).status).toBeLessThan(300);
    for (let i = 0; i < 100; i++) {
      const info = await (await api('/api/renders?path=paper.md')).json() as { renders: { format: string; state: string }[] };
      if (info.renders.find((x) => x.format === 'pdf')?.state === 'done') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const head = git(dir, 'rev-parse', 'HEAD');
    const r = await post('/api/devices/send', { device: 'tablet', path: 'paper.md' });
    expect(r.status).toBe(200);
    const said = await r.json() as { name: string; folder: string[]; device: string };
    expect(said.device).toBe('Tablet');
    // Its title, with nothing a device would take for a folder, and when.
    expect(said.name).toMatch(/^A Field Note on councils · \d{1,2} [A-Z][a-z]{2} \d\d:\d\d$/);
    expect(said.folder).toEqual([running.host.name]);
    expect(SENT).toHaveLength(1);
    // The workspace by its first commit; the PDF by the one it was made from: given for the device to write in.
    expect(SENT[0]!.origin).toEqual({ workspace: git(dir, 'rev-list', '--max-parents=0', 'HEAD'), name: running.host.name, path: 'paper.md', commit: head, sent: expect.any(String) });
    // The PDF the one rendered: its page and its text.
    expect((await PDFDocument.load(SENT[0]!.file)).getPageCount()).toBe(1);
    // Nothing of it in the workspace: no commit, no file.
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 30_000);

  it('reads the marks made on what was sent of a document, each placed in its text now, and writes nothing', async () => {
    await start();
    await post('/api/credentials', { name: PAIRING, secret: CODE });
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: A Field Note\n---\n\nAfter the "flood", the *first* thing.\n');
    git(dir, 'commit', '-qam', 'Words');
    expect((await post('/api/renders', { path: 'paper.md', format: 'pdf' })).status).toBeLessThan(300);
    for (let i = 0; i < 100; i++) {
      const info = await (await api('/api/renders?path=paper.md')).json() as { renders: { format: string; state: string }[] };
      if (info.renders.find((x) => x.format === 'pdf')?.state === 'done') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect((await post('/api/devices/send', { device: 'tablet', path: 'paper.md' })).status).toBe(200);
    const head = git(dir, 'rev-parse', 'HEAD');
    type Marks = { marks: { id: string; kind: string; device: { label: string }; page: number | null; text: string | null; colour: string; svg?: string; placed?: string; passage: { exact: string } | null }[]; problems: string[] };
    const got = await (await api('/api/devices/marks?path=paper.md&fresh=1')).json() as Marks;
    expect(got.problems).toEqual([]);
    expect(got.marks.filter((m) => m.kind === 'highlight').map((m) => [m.text, m.passage?.exact ?? null, m.page, m.colour])).toEqual([
      ['After the “flood”, the ﬁrst', 'After the "flood", the *first*', 1, 'yellow'],
      ['Something that was never in the field note at all', null, 1, 'green'],
    ]);
    // Ink: placed by the PDF's text under it, then in the document's; on a page added on the tablet, about the page.
    const ink = got.marks.filter((m) => m.kind === 'ink');
    expect(ink.map((m) => [m.id, m.placed, m.page, m.svg === INK])).toEqual([[`urn:kuraa:tablet:${SENT[0]!.item.id}:p1:3`, 'over', 1, true], [`urn:kuraa:tablet:${SENT[0]!.item.id}:p2:1`, 'anchored', null, true]]);
    expect(ink[0]!.text).toMatch(/first thing\.$/);
    expect(ink[0]!.passage?.exact).toMatch(/\*first\* thing\.$/);
    expect(ink[1]!.passage).toBeNull();
    expect(got.marks[0]!.id).toBe(`urn:kuraa:tablet:${SENT[0]!.item.id}:p1:1`);
    // Another document of the workspace: nothing sent of it, so no marks.
    writeFileSync(join(dir, 'other.md'), 'After the "flood", the first thing.\n');
    expect(((await (await api('/api/devices/marks?path=other.md')).json()) as Marks).marks).toEqual([]);
    // Reading marks writes nothing to the workspace.
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(dir, 'status', '--porcelain')).toBe('?? other.md');
  }, 30_000);

  it('hears a paired device’s changes once, however many workspaces listen; a change lists what was sent afresh', async () => {
    subscriptions = 0;
    HEARING.clear();
    await start();
    // A second workspace served by the same process (as a hub serves several): the same person's device.
    const other = mkdtempSync(join(tmpdir(), 'kuraa-devices-'));
    git(other, 'init', '-q', '-b', 'main');
    git(other, 'commit', '-q', '--allow-empty', '-m', 'Initial');
    const second = await startHost({ dir: other, timings: FAST, managePerson: true, ...withCode([codeFeature('test-renderer', { renderers: [testRenderer] })], { features: [devicesFeature, tabletFeature], manifests: [...standardManifests, tabletManifest] }), run: { engines: [] } });
    try {
      // Not paired: nothing to hear. Paired: one subscription for both.
      expect(subscriptions).toBe(0);
      await post('/api/credentials', { name: PAIRING, secret: CODE });
      await expect.poll(() => subscriptions).toBe(1);
      expect(HEARING.size).toBe(1);

      expect((await post('/api/renders', { path: 'paper.md', format: 'pdf' })).status).toBeLessThan(300);
      for (let i = 0; i < 100; i++) {
        const info = await (await api('/api/renders?path=paper.md')).json() as { renders: { format: string; state: string }[] };
        if (info.renders.find((x) => x.format === 'pdf')?.state === 'done') break;
        await new Promise((r) => setTimeout(r, 50));
      }
      type Marks = { marks: { id: string }[] };
      const ids = async (fresh = false) => ((await (await api(`/api/devices/marks?path=paper.md${fresh ? '&fresh=1' : ''}`)).json()) as Marks).marks.map((m) => m.id.split(':')[3]);
      // Listed afresh (nothing sent yet), the listing kept a while.
      expect(await ids(true)).toEqual([]);
      // A send from here lets go of what was kept: the document sent listed at once (0780).
      expect((await post('/api/devices/send', { device: 'tablet', path: 'paper.md' })).status).toBe(200);
      const first = SENT[0]!.item.id;
      expect(new Set(await ids())).toEqual(new Set([first]));
      // What reached the tablet otherwise (a copy made there of what was sent): the listing kept, until the device
      // says it changed (a tablet synced), then listed afresh when next asked.
      SENT.push({ ...SENT[0]!, item: { ...SENT[0]!.item, id: `doc-${++serial}` } });
      expect(new Set(await ids())).toEqual(new Set([first]));
      for (const fn of [...HEARING]) fn();
      expect(new Set(await ids())).toEqual(new Set([first, SENT[1]!.item.id]));
    } finally {
      await second.close();
      rmSync(other, { recursive: true, force: true });
    }
    // Both hosts stopped listening: the subscription let go.
    await running.close();
    expect(HEARING.size).toBe(0);
  }, 30_000);

  it('gives the Devices view an overview: what was sent from here with its marks, how many are not kept, the notebooks', async () => {
    await start();
    type Overview = { devices: { id: string; account: string | null; browse: boolean; sent: { id: string; name: string; path: string; highlights: number; drawings: number; notKept: number }[]; notebooks: { name: string }[] | null; problems: string[] }[] };
    // Not paired (a test before may have left its pairing, closing its host first): the device by its name alone.
    await api(`/api/credentials?name=${PAIRING_Q}`, { method: 'DELETE' });
    expect(((await (await api('/api/devices/overview')).json()) as Overview).devices).toEqual([{ id: 'tablet', label: 'Tablet', account: null, browse: false, sent: [], notebooks: null, problems: [] }]);
    await post('/api/credentials', { name: PAIRING, secret: CODE });
    expect((await post('/api/renders', { path: 'paper.md', format: 'pdf' })).status).toBeLessThan(300);
    for (let i = 0; i < 100; i++) {
      const info = await (await api('/api/renders?path=paper.md')).json() as { renders: { format: string; state: string }[] };
      if (info.renders.find((x) => x.format === 'pdf')?.state === 'done') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect((await post('/api/devices/send', { device: 'tablet', path: 'paper.md' })).status).toBe(200);
    // Something sent from another workspace: not this one's to list.
    SENT.push({ item: { id: `doc-${++serial}`, version: 'v1', name: 'Elsewhere', folder: [] }, file: await PDFDocument.create().then(async (d) => (d.addPage(), d.save())), origin: { workspace: 'another', name: 'Another', path: 'x.md', commit: null, sent: new Date().toISOString() } });
    const head = git(dir, 'rev-parse', 'HEAD');
    let got = (await (await api('/api/devices/overview?fresh=1')).json()) as Overview;
    const tablet = got.devices[0]!;
    expect(tablet).toMatchObject({ account: 'ana@example.org', browse: true, problems: [], notebooks: [{ name: 'Field Notebook' }] });
    expect(tablet.sent.map((s) => [s.path, s.highlights, s.drawings, s.notKept])).toEqual([['paper.md', 2, 2, 4]]);
    // One kept: an annotation of the document's names it.
    const id = `urn:kuraa:tablet:${SENT[0]!.item.id}:p1:1`;
    mkdirSync(join(dir, 'paper.md.annotations'));
    writeFileSync(join(dir, 'paper.md.annotations', `@${'a'.repeat(64)}.jsonld`), JSON.stringify({ type: 'AnnotationPage', items: [{ id, type: 'Annotation' }] }));
    got = (await (await api('/api/devices/overview')).json()) as Overview;
    expect(got.devices[0]!.sent[0]!.notKept).toBe(3);
    // Asking writes nothing to the workspace.
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
  }, 30_000);

  it('lists a device’s whole library, and gives one document read now: a PDF or an EPUB as it is, a notebook as pages', async () => {
    await start();
    expect((await api('/api/devices/library?device=tablet')).status).toBe(422);
    await post('/api/credentials', { name: PAIRING, secret: CODE });
    const listed = await (await api('/api/devices/library?device=tablet')).json() as { own: string; entries: { id: string; parent: string }[] };
    expect(listed.own).toBe('kuraa');
    expect(listed.entries.map((e) => e.id)).toEqual(['kuraa', 'books', 'lib-pdf', 'lib-nb', 'lib-epub']);
    const pdf = await api('/api/devices/document?device=tablet&id=lib-pdf');
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('x-content-type-options')).toBe('nosniff');
    expect(pdf.headers.get('content-disposition')).toBe('inline; filename="A book"');
    expect(new TextDecoder().decode(await pdf.arrayBuffer())).toBe('%PDF-1.4\n%%EOF\n');
    const epub = await api('/api/devices/document?device=tablet&id=lib-epub');
    expect(epub.headers.get('content-type')).toBe('application/epub+zip');
    expect(epub.headers.get('content-disposition')).toMatch(/^attachment/);
    const nb = await (await api('/api/devices/document?device=tablet&id=lib-nb')).json() as { format: string; pages: { kind: string }[][] };
    expect(nb.format).toBe('notebook');
    expect(nb.pages[0]!.map((b) => b.kind)).toEqual(['text', 'drawing']);
    const gone = await api('/api/devices/document?device=tablet&id=nothing');
    expect(gone.status).toBe(422);
    expect(((await gone.json()) as { error: { message: string } }).error.message).toMatch(/no longer in your tablet’s library/);
    expect((await api('/api/devices/library?device=nothing')).status).toBe(404);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 30_000);

  it('brings a notebook in as a new document, its drawings in its own folder, in one commit, credited', async () => {
    await start();
    expect((await api('/api/devices/captures')).status).toBe(200);
    await post('/api/credentials', { name: PAIRING, secret: CODE });
    const listed = await (await api('/api/devices/captures')).json() as { captures: { id: string; name: string; device: { label: string } }[] };
    expect(listed.captures).toEqual([{ id: 'nb-1', version: 'v1', name: 'Field Notebook', folder: [], device: { id: 'tablet', label: 'Tablet' } }]);
    const by = { name: 'Ana Lima', email: 'ana@example.org' };
    const r = await post('/api/devices/take', { device: 'tablet', id: 'nb-1', folder: 'notes', by });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ path: 'notes/field-notebook.md', files: 1 });
    expect(idAside(readFileSync(join(dir, 'notes/field-notebook.md'), 'utf8'))).toBe('---\ntitle: "Field Notebook"\n---\n\n# Thursday\n\n1. The bridge\n2. The school\n\n![Handwriting](<field-notebook.md.files/page-1-1.svg>)\n');
    expect(readFileSync(join(dir, 'notes/field-notebook.md.files/page-1-1.svg'), 'utf8')).toBe(INK);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Copy Field Notebook from Tablet');
    expect(git(dir, 'log', '-1', '--format=%b')).toContain('Ana Lima <ana@example.org>');
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['notes/field-notebook.md', 'notes/field-notebook.md.files/page-1-1.svg']);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Brought in again: another document beside it, never over it.
    const again = await (await post('/api/devices/take', { device: 'tablet', id: 'nb-1', folder: 'notes', by })).json() as { path: string };
    expect(again.path).not.toBe('notes/field-notebook.md');
    expect(again.path.startsWith('notes/field-notebook')).toBe(true);
    // One no longer there: said in words.
    const gone = await post('/api/devices/take', { device: 'tablet', id: 'nb-2', folder: '', by });
    expect(gone.status).toBe(422);
    expect(((await gone.json()) as { error: { message: string } }).error.message).toMatch(/no longer in the Kuraa folder/);
  }, 30_000);

  it('links a notebook (0191): a document kept in step from the tablet, one way, its drawings with it, until unlinked', async () => {
    await start();
    await post('/api/credentials', { name: PAIRING, secret: CODE });
    const by = { name: 'Ana Lima', email: 'ana@example.org' };
    const doc = () => readFileSync(join(dir, 'field-notebook.md'), 'utf8');
    type View = { path: string; field: string; source: string; what: string; name: string | null; both: boolean; by: { name: string; you: boolean } | null; keptHere: boolean; state: string; why?: string[] };
    const link = async () => ((await (await api('/api/outside-links?path=field-notebook.md')).json()) as { link: View | null }).link;
    const sync = () => post('/api/outside-links/sync', {});

    // Linked: brought in as a copy is, its header naming the notebook and who linked it.
    const r = await post('/api/devices/link', { device: 'tablet', id: 'nb-1', folder: '', by });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ path: 'field-notebook.md' });
    // Who linked it by identity too where this computer has one (another test may have made it).
    expect(idAside(doc()).replace(/kuraa-linked-by-id: .*\n/, '')).toBe('---\ntitle: "Field Notebook"\nkuraa-tablet-notebook: "nb-1"\nkuraa-linked-by: "Ana Lima"\n---\n\n# Thursday\n\n1. The bridge\n2. The school\n\n![Handwriting](<field-notebook.md.files/page-1-1.svg>)\n');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Link Field Notebook from Tablet');
    expect(await link()).toMatchObject({ field: 'kuraa-tablet-notebook', source: 'Tablet', label: 'Linked to your Tablet', about: 'The notebook Field Notebook on your Tablet', name: 'Field Notebook', both: false, by: { name: 'Ana Lima', you: true }, keptHere: true, state: 'in-step' });
    // Linked again: the document linked to it, not another; and the overview says which.
    expect(await (await post('/api/devices/link', { device: 'tablet', id: 'nb-1', folder: '', by })).json()).toEqual({ path: 'field-notebook.md', already: true });
    const overview = await (await api('/api/devices/overview')).json() as { devices: { notebooks: { id: string; linked: string | null }[] | null }[] };
    expect(overview.devices[0]!.notebooks).toEqual([expect.objectContaining({ id: 'nb-1', linked: 'field-notebook.md' })]);

    // Not changed on the tablet: nothing read again, nothing committed.
    const head = git(dir, 'rev-parse', 'HEAD');
    await sync();
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);

    // Changed on the tablet (a page written, another drawn, renamed): the body and the drawings made again, the header kept.
    Object.assign(NOTEBOOK, { version: 'v2', heading: 'Friday', drawings: 2, name: 'Field Notebook 2' });
    await sync();
    expect(doc().replace(/kuraa-linked-by-id: .*\n/, '')).toContain('title: "Field Notebook 2"\nkuraa-tablet-notebook: "nb-1"\nkuraa-linked-by: "Ana Lima"\n');
    expect(doc()).toContain('# Friday\n');
    expect(doc()).toContain('![Handwriting](<field-notebook.md.files/page-2-1.svg>)');
    expect(existsSync(join(dir, 'field-notebook.md.files/page-2-1.svg'))).toBe(true);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/From Tablet: Field Notebook 2[\s\S]*Ana Lima <ana@example.org>/);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // A drawing taken away there: gone here too, in the same commit as the text.
    Object.assign(NOTEBOOK, { version: 'v3', drawings: 1 });
    await sync();
    expect(existsSync(join(dir, 'field-notebook.md.files/page-2-1.svg'))).toBe(false);
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['field-notebook.md', 'field-notebook.md.files/page-2-1.svg']);

    // Moved out of the Kuraa folder: said, and the document left as it is.
    NOTEBOOK.listed = false;
    const before = doc();
    await sync();
    expect(await link()).toMatchObject({ state: 'gone', why: [expect.stringMatching(/no longer in the Kuraa folder/)] });
    expect(doc()).toBe(before);

    // Unlinked: the workspace's own, never changed by the notebook again.
    expect((await post('/api/outside-links/unlink', { path: 'field-notebook.md', by })).status).toBe(200);
    expect(doc()).not.toMatch(/tablet-notebook|linked-by/);
    expect(await link()).toBeNull();
    Object.assign(NOTEBOOK, { listed: true, version: 'v4', heading: 'Saturday' });
    await sync();
    expect(doc()).not.toContain('Saturday');
  }, 60_000);

  it('brings in and links a notebook anywhere on a device that finds one (0233), kept in step wherever it is, until gone', async () => {
    await start();
    await post('/api/credentials', { name: PAIRING, secret: CODE });
    const by = { name: 'Ana Lima', email: 'ana@example.org' };
    type View = { state: string; why?: string[] };
    const link = async (path: string) => ((await (await api(`/api/outside-links?path=${path}`)).json()) as { link: View | null }).link;
    const sync = () => post('/api/outside-links/sync', {});
    // Not in the Kuraa folder, but on the device: brought in, and linked.
    Object.assign(NOTEBOOK, { listed: false, findable: true });
    expect((await (await api('/api/devices/captures')).json() as { captures: unknown[] }).captures).toEqual([]);
    const taken = await post('/api/devices/take', { device: 'tablet', id: 'nb-1', folder: '', by });
    expect(taken.status).toBe(200);
    expect(readFileSync(join(dir, 'field-notebook.md'), 'utf8')).toContain('# Thursday');
    const linked = await post('/api/devices/link', { device: 'tablet', id: 'nb-1', folder: '', by });
    expect(linked.status).toBe(200);
    const { path } = await linked.json() as { path: string };
    expect(path).not.toBe('field-notebook.md');
    // Changed there: kept in step, though it is in no Kuraa folder.
    Object.assign(NOTEBOOK, { version: 'v2', heading: 'Friday' });
    await sync();
    expect(readFileSync(join(dir, path), 'utf8')).toContain('# Friday');
    expect(await link(path)).toMatchObject({ state: 'in-step' });
    // Gone from the device: said so, and the document left as it is.
    NOTEBOOK.findable = false;
    const before = readFileSync(join(dir, path), 'utf8');
    await sync();
    expect(await link(path)).toMatchObject({ state: 'gone', why: [expect.stringMatching(/no longer on your Tablet/)] });
    expect(readFileSync(join(dir, path), 'utf8')).toBe(before);
    const gone = await post('/api/devices/take', { device: 'tablet', id: 'nb-1', folder: '', by });
    expect(gone.status).toBe(422);
    expect(((await gone.json()) as { error: { message: string } }).error.message).toBe('That is no longer on your Tablet.');
  }, 60_000);

  it('names what is sent by when', () => {
    expect(sentStamp(new Date(2026, 10, 30, 9, 5))).toBe('30 Nov 09:05');
  });
});
