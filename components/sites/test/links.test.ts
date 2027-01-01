// A site linked to a place of the workspace (0873), kept in step one way by the linker's Kuraa: a Ghost-like site of the
// test's own (its posts by year, its drafts, its pages, its own files, images on its host) and a workspace in memory.
// The whole workspace or a folder linked; documents made with their images and the site's record beside them; nothing
// written again where nothing changed; what changed there followed (a post edited, a draft published and moved, one
// deleted, taken away at the second round); what changed here put back; and what may not be linked refused.
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, type DocumentType, type OutsideLinks } from '@kuraa-writer/host-kit';
import { FAKE_ME, fakeHostContext } from '@kuraa-writer/component-fakes';
import type { SiteConnection, SiteConnections, SiteDocument, SiteKindView } from '../src/contract.js';
import { sitesFeature } from '../src/index.js';
import { LINK_FILE, madeByLink } from '../src/links.js';
import { DRAFTS, KEEP, LINK, LINKS, UNLINK } from '../src/routes.js';
import { headerValue } from '../src/writing.js';

const SITE = 'https://admin.example.org';
const KIND: SiteKindView = {
  id: 'ghost', label: 'Ghost', feature: 'site-ghost', siteFolder: 'Site',
  collections: [{ id: 'posts', folder: 'Posts', one: 'post' }, { id: 'pages', folder: 'Pages', one: 'page' }],
};
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const doc = (id: string, o: Partial<SiteDocument> = {}): SiteDocument => ({
  id, collection: 'posts', version: 'v1', place: ['2024'], name: id, title: `Title ${id}`,
  fields: { status: 'Published', keywords: ['Essays'] }, html: `<p>Text of ${id}</p>`, record: { id, lexical: '{}' }, image: null, url: null, ...o,
});

/** A site of the test's own: its documents and files, changed by the test; what was read, counted. */
function fakeSite() {
  const docs = new Map<string, SiteDocument>([
    ['p1', doc('p1', { html: `<p>One</p><img src="${SITE}/content/images/a.jpg" srcset="x 2x"><img src="https://elsewhere.example.net/b.jpg">`, image: `${SITE}/content/images/cover.jpg` })],
    ['p2', doc('p2')],
    ['d1', doc('d1', { place: ['Drafts'], fields: { status: 'Draft' }, draft: true })],
    ['g1', doc('g1', { collection: 'pages', place: [], name: 'about' })],
  ]);
  const own = [{ name: 'settings.json', text: '{"title":"The Daily"}\n' }];
  const reads: string[][] = [];
  /** Each thing asked of the site, in order. */
  const asked: string[] = [];
  const connection: SiteConnection = {
    list: async () => {
      asked.push('list');
      return [...docs.values()].map(({ id, collection, version, place, name, draft }) => ({ id, collection, version, place, name, ...(draft ? { draft } : {}) }));
    },
    read: async (ids) => {
      asked.push('read');
      reads.push(ids);
      return ids.flatMap((id) => (docs.has(id) ? [structuredClone(docs.get(id)!)] : []));
    },
    files: async () => {
      asked.push('files');
      return { files: own.map((f) => ({ ...f })), unread: [{ name: 'offers.json', why: 'An integration’s key may not read offers.' }] };
    },
    asset: async (url) => (url.startsWith(SITE) ? { bytes: JPEG, type: 'image/jpeg' } : null),
  };
  return { docs, own, reads, asked, connection };
}

/** A header written as the core writes one, for the test's documents: each field set, or taken out where null. */
const md = {
  id: 'markdown',
  header: {
    write(text: string, fields: Record<string, unknown>) {
      const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)!;
      let lines = m[1]!.split('\n');
      for (const [k, v] of Object.entries(fields)) {
        lines = lines.filter((l) => !l.startsWith(`${k}:`));
        if (v !== null && v !== undefined && v !== '') lines.push(`${k}: ${JSON.stringify(v)}`);
      }
      return `---\n${lines.join('\n')}\n---\n${m[2]}`;
    },
  },
} as unknown as DocumentType;

function setup(o: { files?: Record<string, string>; me?: string; account?: boolean; yours?: Record<string, string> } = {}) {
  const site = fakeSite();
  let account = o.account ?? true;
  const sites: SiteConnections = {
    kinds: () => [KIND],
    account: async () => (account ? { name: 'The Daily', address: SITE } : null),
    connection: async () => (account ? site.connection : null),
    onAccount: () => () => undefined,
  };
  // The core's linked documents, by their headers: each document's fields as the test's header says them.
  const linked = {
    find: async (fields: string[]) => [...host.files].flatMap(([path, text]) => {
      if (!path.endsWith('.md')) return [];
      return fields.flatMap((field) => {
        const value = headerValue(text, field);
        return value === null ? [] : [{ path, field, value, fields: { [field]: value, 'kuraa-ghost-site': headerValue(text, 'kuraa-ghost-site') } }];
      });
    }),
  };
  const host = fakeHostContext({
    feature: sitesFeature,
    files: o.files ?? { 'Notes/idea.md': '---\ntitle: "Idea"\n---\n\nMine.\n' },
    me: o.me ?? FAKE_ME,
    services: { 'sites.connections': sites, 'kuraa.linked-documents': linked },
    yours: o.yours ?? {},
    typeOf: (p) => (p.endsWith('.md') ? md : undefined),
    // Pandoc, as the test's: the HTML's body kept, marked, so that what reached it can be read.
    convert: (_name, bytes) => ({ ok: true, markdown: `MD ${/<body>\n([\s\S]*)\n<\/body>/.exec(new TextDecoder().decode(bytes))?.[1] ?? ''}`, media: [] }),
  });
  const part = sitesFeature.workspace!(host);
  const keep = () => callRoute(part.routes, KEEP, {});
  return { host, part, site, keep, setAccount: (on: boolean) => void (account = on) };
}

describe('a site linked to a place (0873)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('linked to the whole workspace, brings in its posts, pages and own files, with their images and its record beside them', async () => {
    t = setup({ files: {} });
    expect((await callRoute(t.part.routes, LINKS, {})).empty).toBe(true);
    expect(await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' }, person: { name: 'Ana', email: 'ana@example.org', color: '#3366cc' } })).toEqual({ path: '' });
    expect(JSON.parse(t.host.files.get(LINK_FILE)!)).toMatchObject({ kind: 'ghost', site: SITE, name: 'The Daily', 'kuraa-linked-by': 'Ana', 'kuraa-linked-by-id': FAKE_ME, drafts: false, left: [] });

    // Written there since: left alone.
    t.host.files.set('Notes/idea.md', 'Mine.');
    const { links } = await t.keep();
    expect(links).toEqual([expect.objectContaining({ path: '', state: 'in-step', documents: 3, waiting: 0, drafts: false, why: [expect.stringMatching(/^offers\.json not read/), expect.stringMatching(/An image not copied here/)] })]);
    const files = [...t.host.files.keys()].sort();
    expect(files).toEqual([
      '.kuraa-link', 'Notes/idea.md',
      'Pages/about.md', 'Pages/about.md.files/ghost.json',
      'Posts/2024/p1.md', 'Posts/2024/p1.md.files/a.jpg', 'Posts/2024/p1.md.files/cover.jpg', 'Posts/2024/p1.md.files/ghost.json',
      'Posts/2024/p2.md', 'Posts/2024/p2.md.files/ghost.json',
      'Site/settings.json',
    ]);
    const p1 = t.host.files.get('Posts/2024/p1.md')!;
    expect(p1).toBe([
      '---', 'title: "Title p1"', 'status: "Published"', 'keywords: ["Essays"]', 'image: "p1.md.files/cover.jpg"',
      'kuraa-ghost-document: "p1"', `kuraa-ghost-site: "${SITE}"`, 'kuraa-linked-by: "Ana"', `kuraa-linked-by-id: "${FAKE_ME}"`, '---', '',
      // The image kept here shown from beside it, its other sizes taken off; the one elsewhere left as the site has it.
      'MD <p>One</p><img src="p1.md.files/a.jpg"><img src="https://elsewhere.example.net/b.jpg">', '',
    ].join('\n'));
    expect(t.host.fileBytes.get('Posts/2024/p1.md.files/a.jpg')).toEqual(JPEG);
    expect(JSON.parse(t.host.files.get('Posts/2024/p1.md.files/ghost.json')!)).toEqual({ id: 'p1', lexical: '{}' });
    // Their own commit for the site's files; the three documents in one.
    expect(t.host.commits.map((c) => c.message)).toEqual(['Link The Daily (Ghost) to the whole workspace', 'From Ghost: The Daily’s own files', 'From Ghost: 3 documents of The Daily']);
    expect(t.host.files.get('Notes/idea.md')).toContain('Mine.');
  });

  it('brings the site’s drafts only where asked to (1108), one published in any case; those here stay when no longer asked for', async () => {
    t = setup({ files: {} });
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' } });
    await t.keep();
    const drafts = () => [...t.host.files.keys()].filter((f) => f.startsWith('Posts/Drafts/') && f.endsWith('.md'));
    expect(drafts()).toEqual([]);
    // Published: brought in, and followed where it is made a draft again.
    t.site.docs.set('d1', doc('d1', { version: 'v2' }));
    await t.keep();
    expect(t.host.files.has('Posts/2024/d1.md')).toBe(true);
    t.site.docs.set('d1', doc('d1', { version: 'v3', place: ['Drafts'], draft: true }));
    t.site.docs.set('d2', doc('d2', { place: ['Drafts'], draft: true }));
    await t.keep();
    await t.keep();
    expect(drafts()).toEqual(['Posts/Drafts/d1.md']);
    // Asked for: every one. No longer: those here stay, and are followed; no other comes.
    await callRoute(t.part.routes, DRAFTS, { body: { path: '', drafts: true } });
    expect((await t.keep()).links[0]).toMatchObject({ drafts: true, state: 'in-step' });
    expect(drafts().sort()).toEqual(['Posts/Drafts/d1.md', 'Posts/Drafts/d2.md']);
    await callRoute(t.part.routes, DRAFTS, { body: { path: '', drafts: false } });
    t.site.docs.set('d3', doc('d3', { place: ['Drafts'], draft: true }));
    await t.keep();
    await t.keep();
    expect(drafts().sort()).toEqual(['Posts/Drafts/d1.md', 'Posts/Drafts/d2.md']);
    // A link from before says nothing of drafts: it has them, as it did.
    t.host.files.set(LINK_FILE, t.host.files.get(LINK_FILE)!.replace(/ *"drafts": false,\n/, ''));
    expect((await t.keep()).links[0]).toMatchObject({ drafts: true });
    expect(drafts()).toContain('Posts/Drafts/d3.md');
  });

  it('writes nothing again where nothing changed, and follows what changed on the site', async () => {
    t = setup({ files: {} });
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' } });
    await callRoute(t.part.routes, DRAFTS, { body: { path: '', drafts: true } });
    await t.keep();
    const commits = t.host.commits.length;
    t.site.reads.length = 0;
    await t.keep();
    expect(t.host.commits.length).toBe(commits);
    expect(t.site.reads).toEqual([]);

    // Edited there; a draft published, so in its year; a page gone; the site's settings changed.
    t.site.docs.set('p2', doc('p2', { version: 'v2', title: 'Retitled', html: '<p>New text</p>' }));
    t.site.docs.set('d1', doc('d1', { version: 'v2', place: ['2025'] }));
    t.site.docs.delete('g1');
    t.site.own[0]!.text = '{"title":"The Weekly"}\n';
    await t.keep();
    expect(t.host.files.get('Posts/2024/p2.md')).toMatch(/title: "Retitled"[\s\S]*MD <p>New text<\/p>/);
    expect(t.host.files.has('Posts/Drafts/d1.md')).toBe(false);
    expect(t.host.files.get('Posts/2025/d1.md')).toContain('kuraa-ghost-document: "d1"');
    expect(t.host.files.get('Site/settings.json')).toContain('The Weekly');
    expect(t.site.reads).toEqual([['p2', 'd1']]);
    // A page gone there is taken away here only when it is gone at the next round too.
    expect(t.host.files.has('Pages/about.md')).toBe(true);
    await t.keep();
    expect(t.host.files.has('Pages/about.md')).toBe(false);
    expect(t.host.files.has('Pages/about.md.files/ghost.json')).toBe(false);
    expect(t.host.commits.at(-1)!.message).toBe('From Ghost: about is no longer on the site');
  });

  it('puts back what changed here: a document deleted made again, one moved moved back', async () => {
    t = setup({ files: {} });
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' } });
    await t.keep();
    await t.host.remove('Posts/2024/p2.md');
    await t.host.rename('Pages/about.md', 'Notes/about.md');
    await t.keep();
    expect(t.host.files.get('Posts/2024/p2.md')).toContain('kuraa-ghost-document: "p2"');
    expect(t.host.files.has('Notes/about.md')).toBe(false);
    expect(t.host.files.get('Pages/about.md')).toContain('kuraa-ghost-document: "g1"');
  });

  it('linked to a folder, lays the site out inside it, beside what else the workspace holds', async () => {
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: 'Blog/' } });
    await t.keep();
    expect(t.host.files.has(`Blog/${LINK_FILE}`)).toBe(true);
    expect(t.host.files.has('Blog/Posts/2024/p1.md')).toBe(true);
    expect(t.host.files.has('Blog/Site/settings.json')).toBe(true);
    expect((await callRoute(t.part.routes, LINKS, {})).links.map((l) => l.path)).toEqual(['Blog']);
  });

  it('refuses a place it cannot hold the site in', async () => {
    const refused = async (path: string, re: RegExp, o?: Parameters<typeof setup>[0]) => {
      const s = o ? setup(o) : t;
      await expect(callRoute(s.part.routes, LINK, { body: { kind: 'ghost', path } })).rejects.toThrow(re);
    };
    // A folder it would claim holding files already.
    await refused('Blog', /Blog\/Posts\/ already has files/, { files: { 'Blog/Posts/mine.md': 'Mine.' } });
    // The whole of a workspace with files of its own (1085); what an app keeps in it is none.
    await refused('', /This workspace already has files/);
    expect((await callRoute(t.part.routes, LINKS, {})).empty).toBe(false);
    expect((await callRoute(setup({ files: { '.kuraa/workspace.json': '{}' } }).part.routes, LINKS, {})).empty).toBe(true);
    // Inside a tablet's folder link (0465), or claiming one.
    await refused('Notebooks/Blog', /is inside Notebooks\/, which is linked already/, { files: { 'Notebooks/.kuraa-link': '{"device":"remarkable","folder":""}' } });
    await refused('', /Posts\/ is part of Posts\//, { files: { 'Posts/.kuraa-link': '{"device":"remarkable","folder":""}' } });
    // An app's folder; no key given here.
    await refused('.kuraa', /can’t be linked/);
    await refused('', /Enter your Ghost site’s address and key first/, { account: false });
    // The site linked twice.
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: 'Blog' } });
    await refused('Other', /The Daily is linked already, to Blog\//);
    await refused('Blog', /Blog\/ is linked already/);
  });

  it('is kept in step by its linker’s Kuraa alone; another’s says whose, and writes nothing', async () => {
    const theirs = setup({ files: { [LINK_FILE]: JSON.stringify({ kind: 'ghost', site: SITE, name: 'The Daily', 'kuraa-linked-by': 'Bo', 'kuraa-linked-by-id': 'someone-else', left: [] }) } });
    const { links } = await theirs.keep();
    expect(links[0]).toMatchObject({ state: 'elsewhere', by: { name: 'Bo', you: false } });
    expect(theirs.host.commits).toEqual([]);
  });

  it('shows the documents of a link kept in step elsewhere read only too, as they are written over from there (1152)', async () => {
    const link = { kind: 'ghost', site: SITE, name: 'The Daily', 'kuraa-linked-by': 'Bo', 'kuraa-linked-by-id': 'someone-else', left: ['p9'] };
    const from = (id: string, site = SITE) => `---\ntitle: "T"\nkuraa-ghost-document: ${JSON.stringify(id)}\nkuraa-ghost-site: ${JSON.stringify(site)}\n---\n\nText.\n`;
    const theirs = setup({ files: { [LINK_FILE]: JSON.stringify(link), 'Posts/p1.md': from('p1'), 'Posts/p9.md': from('p9'), 'Other/x.md': from('p1', 'https://other.example.org'), 'mine.md': '---\ntitle: "M"\n---\n\nMine.\n' } });
    const outside = theirs.part.contributes!.find((c) => c.point.id === 'kuraa.outside-links')!.contribution as OutsideLinks;
    const banners = await outside.statuses();
    expect(banners).toEqual([expect.objectContaining({ path: 'Posts/p1.md', both: false, keptHere: false, state: 'elsewhere', by: { name: 'Bo', you: false } })]);
    expect(theirs.site.asked).toEqual([]);
  });

  it('keeps in step only a link made on this computer (0967): another member’s declaration, naming no one or this person, asks nothing of the site', async () => {
    for (const named of [{}, { 'kuraa-linked-by': 'Ana', 'kuraa-linked-by-id': FAKE_ME }]) {
      const forged = setup({ files: { 'Notes/idea.md': 'x', [`Blog/${LINK_FILE}`]: JSON.stringify({ kind: 'ghost', site: SITE, ...named }) } });
      const { links } = await forged.keep();
      expect(links[0]).toMatchObject({ path: 'Blog', state: 'elsewhere', why: [Object.keys(named).length ? 'Synced from your other computer.' : 'Synced from the computer it was linked on.'] });
      expect(forged.site.asked).toEqual([]);
      expect(forged.host.commits).toEqual([]);
      expect([...forged.host.files.keys()].sort()).toEqual([`Blog/${LINK_FILE}`, 'Notes/idea.md']);
    }
  });

  it('declared again elsewhere, its site’s documents stay where the link made here has them (0967)', async () => {
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: 'Blog' } });
    await t.keep();
    const before = [...t.host.files.keys()].sort();
    t.host.files.set(`Other/${LINK_FILE}`, JSON.stringify({ kind: 'ghost', site: SITE, 'kuraa-linked-by': 'Ana', 'kuraa-linked-by-id': FAKE_ME }));
    t.site.docs.set('p3', doc('p3'));
    const { links } = await t.keep();
    expect(Object.fromEntries(links.map((l) => [l.path, l.state]))).toEqual({ Blog: 'in-step', Other: 'elsewhere' });
    expect([...t.host.files.keys()].filter((f) => !before.includes(f)).sort()).toEqual(['Blog/Posts/2024/p3.md', 'Blog/Posts/2024/p3.md.files/ghost.json', `Other/${LINK_FILE}`]);
    const outside = t.part.contributes!.find((c) => c.point.id === 'kuraa.outside-links')!.contribution as OutsideLinks;
    expect((await outside.statuses()).every((b) => b.path.startsWith('Blog/'))).toBe(true);
  });

  it('asked for its banners again and again with nothing linked here, lists the workspace’s files once', async () => {
    let listed = 0;
    const list = t.host.list;
    t.host.list = () => (listed++, list());
    const outside = t.part.contributes!.find((c) => c.point.id === 'kuraa.outside-links')!.contribution as OutsideLinks;
    for (let n = 0; n < 5; n++) expect(await outside.statuses()).toEqual([]);
    expect(listed).toBe(1);
  });

  it('follows a link made here when its place is moved whole, as on another computer (0967)', async () => {
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: 'Blog' } });
    await t.keep();
    for (const [p, text] of [...t.host.files]) {
      if (!p.startsWith('Blog/')) continue;
      t.host.files.delete(p);
      t.host.files.set(`Writing/${p.slice('Blog/'.length)}`, text);
    }
    t.site.docs.set('p3', doc('p3'));
    const { links } = await t.keep();
    expect(links).toEqual([expect.objectContaining({ path: 'Writing', state: 'in-step' })]);
    expect(t.host.files.has('Writing/Posts/2024/p3.md')).toBe(true);
    expect([...t.host.files.keys()].some((f) => f.startsWith('Blog/'))).toBe(false);
  });

  it('forgets a link here once its own declaration is gone, never following it to one planted beside it (0967)', async () => {
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: 'Blog' } });
    await t.keep();
    const own = t.host.files.get(`Blog/${LINK_FILE}`)!;
    // Planted while the link made here is there: a second declaration, with files named as the link's are.
    t.host.files.set(`Other/${LINK_FILE}`, JSON.stringify({ kind: 'ghost', site: SITE }));
    for (const p of [...t.host.files.keys()]) if (p.startsWith('Blog/') && p.endsWith('.md')) t.host.files.set(`Other/${p.slice('Blog/'.length)}`, 'Planted.');
    expect(Object.fromEntries((await t.keep()).links.map((l) => [l.path, l.state]))).toEqual({ Blog: 'in-step', Other: 'elsewhere' });
    // The person's place deleted whole, not unlinked; then the site changes.
    for (const p of [...t.host.files.keys()]) if (p.startsWith('Blog/')) t.host.files.delete(p);
    t.site.docs.set('p3', doc('p3'));
    const planted = [...t.host.files.keys()].sort();
    const asked = t.site.asked.length;
    const commits = t.host.commits.length;
    await t.keep();
    const { links } = await t.keep();
    expect(links).toEqual([expect.objectContaining({ path: 'Other', state: 'elsewhere' })]);
    expect(t.site.asked.length).toBe(asked);
    expect(t.host.commits.length).toBe(commits);
    expect([...t.host.files.keys()].sort()).toEqual(planted);
    // Forgotten here: the planted declaration gone and the person's back as it was, it is not this computer's now.
    t.host.files.delete(`Other/${LINK_FILE}`);
    t.host.files.set(`Blog/${LINK_FILE}`, own);
    expect((await t.keep()).links).toEqual([expect.objectContaining({ path: 'Blog', state: 'elsewhere' })]);
    expect(t.site.asked.length).toBe(asked);
  });

  it('says why where the key here is missing or for another site', async () => {
    t = setup({ files: {} });
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' } });
    t.setAccount(false);
    expect((await t.keep()).links[0]).toMatchObject({ state: 'problem', why: [expect.stringMatching(/Enter your Ghost site’s address and key/)] });
  });

  it('unlinked, leaves its documents as the workspace’s own, their link’s fields taken out', async () => {
    t = setup({ files: {} });
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' } });
    await t.keep();
    await callRoute(t.part.routes, UNLINK, { body: { path: '' } });
    expect(t.host.files.has(LINK_FILE)).toBe(false);
    const p1 = t.host.files.get('Posts/2024/p1.md')!;
    expect(p1).toContain('title: "Title p1"');
    expect(p1).not.toMatch(/kuraa-ghost-document|kuraa-ghost-site|kuraa-linked-by/);
    expect((await callRoute(t.part.routes, LINKS, {})).links).toEqual([]);
  });

  it('unlinked, deletes its documents with it only where asked to, and nothing the person put among them (1086)', async () => {
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: 'Blog' } });
    await t.keep();
    const before = [...t.host.files.keys()].filter((f) => !f.startsWith('Blog/'));
    // The person's own, beside a post, and in the place linked.
    t.host.files.set('Blog/Posts/2024/mine.md', 'Mine.');
    t.host.files.set('Blog/plan.md', 'Mine.');
    await callRoute(t.part.routes, UNLINK, { body: { path: 'Blog', documents: 'delete' } });
    expect([...t.host.files.keys()].sort()).toEqual([...before, 'Blog/Posts/2024/mine.md', 'Blog/plan.md'].sort());
    expect((await callRoute(t.part.routes, LINKS, {})).links).toEqual([]);
    // Its next round brings nothing back.
    await t.keep();
    expect(t.host.files.has('Blog/Posts/2024/p1.md')).toBe(false);
  });

  it('unlinked with its documents, a place holding nothing else goes whole; the whole workspace is empty again (1086)', async () => {
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: 'Blog' } });
    await t.keep();
    const commits = t.host.commits.length;
    await callRoute(t.part.routes, UNLINK, { body: { path: 'Blog', documents: 'delete' } });
    expect([...t.host.files.keys()].filter((f) => f.startsWith('Blog'))).toEqual([]);
    expect(t.host.commits.length).toBe(commits + 1);

    t = setup({ files: {} });
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' } });
    await t.keep();
    await callRoute(t.part.routes, UNLINK, { body: { path: '', documents: 'delete' } });
    expect([...t.host.files.keys()]).toEqual([]);
    expect((await callRoute(t.part.routes, LINKS, {})).empty).toBe(true);
  });

  it('what goes with a link: the fewest folders holding only what it made (1086)', () => {
    const docs = new Set(['Posts/2024/a.md', 'Posts/2025/b.md']);
    const files = ['.kuraa-link', 'Posts/.kuraa-order', 'Posts/2024/a.md', 'Posts/2024/a.md.files/x.jpg', 'Posts/2025/b.md', 'Posts/2025/b.md.files/ghost.json', 'Posts/2025/note.txt', 'Site/settings.json', 'Notes/n.md'];
    expect(madeByLink('', files, docs, 'Site').sort()).toEqual(['Posts/2024', 'Posts/2025/b.md', 'Site']);
    // Its kind not on here: the site's own files are not known to be its.
    expect(madeByLink('', files, docs, null).sort()).toEqual(['Posts/2024', 'Posts/2025/b.md']);
    // A document of it moved out of the place goes too.
    expect(madeByLink('Blog', ['Blog/.kuraa-link', 'Blog/a.md', 'Else/b.md'], new Set(['Blog/a.md', 'Else/b.md']), 'Blog/Site').sort()).toEqual(['Blog', 'Else/b.md']);
  });

  it('shows a banner above each of its documents, and one unlinked there is left out from then', async () => {
    t = setup({ files: {} });
    await callRoute(t.part.routes, LINK, { body: { kind: 'ghost', path: '' } });
    await t.keep();
    const outside = t.part.contributes!.find((c) => c.point.id === 'kuraa.outside-links')!.contribution as OutsideLinks;
    const banners = await outside.statuses();
    expect(banners.map((b) => b.path).sort()).toEqual(['Pages/about.md', 'Posts/2024/p1.md', 'Posts/2024/p2.md']);
    expect(banners[0]).toMatchObject({ source: 'Ghost', label: 'Linked to The Daily', both: false, keptHere: true, state: 'in-step' });
    expect(await outside.unlink('Posts/2024/p2.md', null)).toBe(true);
    expect(JSON.parse(t.host.files.get(LINK_FILE)!).left).toEqual(['p2']);
    t.site.docs.set('p2', doc('p2', { version: 'v9' }));
    await t.keep();
    expect(t.host.files.get('Posts/2024/p2.md')).not.toContain('kuraa-ghost-document');
    expect(t.host.files.get('Posts/2024/p2.md')).toContain('Text of p2');
  });
});
