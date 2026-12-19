// The person's PDF links (0251): a PDF on a device linked to a library's file, its marks written to the library as its
// own annotations, one way. The owner's field note as their tablet left it (fixtures/field-note-marks.json: four
// highlights and four ink marks) on its PDF (fixtures/field-note.pdf), a tablet of the test's own, and a library kept
// in memory that does what Zotero does (0251's spike): a key made from a mark, refused where it exists; a change or
// deletion only at its version; what was deleted listed since a version.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { pdfFile } from '@kuraa-writer/format-pdf';
import type { DeviceConnection, DeviceHighlight, DeviceInk, MarkedPage, SentItem } from '../src/contract.js';
import type { PdfAnnotation, PdfAnnotationWritten, PdfMarkWrite, ReferenceLibrary } from '@kuraa-writer/references/contract';
import type { RoundOptions } from '@kuraa-writer/host-kit';
import { markUrn, PdfLinks, type PdfLinkPace, type PdfLinkWorld } from '../src/pdf-links.js';

const PDF = new Uint8Array(readFileSync(new URL('../../../core/host/test/fixtures/field-note.pdf', import.meta.url)));
const MD5 = createHash('md5').update(PDF).digest('hex');
const MARKS = JSON.parse(readFileSync(new URL('../../../core/host/test/fixtures/field-note-marks.json', import.meta.url), 'utf8')) as (DeviceHighlight | DeviceInk)[];
const PAGE_ID = MARKS[0]!.id.split(':')[0]!;
const ITEM = 'http://zotero.org/users/4242/items/ITEM0001';

/** A tablet of the test's own: what it was sent, its documents' marks, each change a new version. */
class Tablet {
  docs = new Map<string, { item: SentItem; bytes: Uint8Array; pages: MarkedPage[] }>();
  sends: { name: string; folder: string[]; bytes: Uint8Array }[] = [];
  /** Why each call fails, while it does (its cloud asking Kuraa to slow down); how many times its marks were read. */
  failing: string | null = null;
  marksRead = 0;
  /** How many times a document was looked for. */
  finds = 0;
  private n = 0;
  put(id: string, bytes: Uint8Array, pages: MarkedPage[]) {
    this.docs.set(id, { item: { id, version: `v${++this.n}`, name: 'A Field Note', folder: [] }, bytes, pages });
  }
  /** Its marks changed, as marking on the tablet does: a new version. */
  mark(id: string, change: (pages: MarkedPage[]) => MarkedPage[]) {
    const d = this.docs.get(id)!;
    d.pages = change(structuredClone(d.pages));
    d.item = { ...d.item, version: `v${++this.n}` };
  }
  connection(): DeviceConnection {
    return {
      send: {
        formats: ['pdf'],
        send: async (bytes, _f, name, folder) => {
          this.sends.push({ name, folder, bytes });
          const id = `sent${this.sends.length}`;
          this.docs.set(id, { item: { id, version: `v${++this.n}`, name, folder }, bytes, pages: [] });
          return this.docs.get(id)!.item;
        },
        sent: async () => [...this.docs.values()].map((d) => d.item),
        file: async (item) => this.docs.get(item.id)!.bytes,
        find: async (id) => {
          this.finds++;
          if (this.failing) throw new Error(this.failing);
          return this.docs.get(id)?.item ?? null;
        },
      },
      marks: {
        marks: async (item) => {
          this.marksRead++;
          return structuredClone(this.docs.get(item.id)?.pages ?? []);
        },
      },
      close: () => undefined,
    };
  }
}

const keyOf = (from: string) => createHash('sha256').update(from).digest('hex').slice(0, 8).toUpperCase();

/** A library in memory, doing what Zotero does with annotations. */
class Library {
  version = 100;
  md5 = MD5;
  annotations = new Map<string, { version: number; a: PdfMarkWrite; colour: string; comment: string }>();
  deletedLog: { key: string; version: number }[] = [];
  writes: { key: string; version?: number; colour?: string }[] = [];
  deletes: string[] = [];
  private bump() {
    return ++this.version;
  }
  /** Changed in the library by the person (a comment, a colour). */
  edit(key: string, o: { comment?: string; colour?: string }) {
    const x = this.annotations.get(key)!;
    this.annotations.set(key, { ...x, ...(o.comment !== undefined ? { comment: o.comment } : {}), ...(o.colour ? { colour: o.colour } : {}), version: this.bump() });
  }
  /** Deleted in the library by the person. */
  remove(key: string) {
    this.annotations.delete(key);
    this.deletedLog.push({ key, version: this.bump() });
  }
  lib(): ReferenceLibrary {
    const view = (key: string): PdfAnnotation => {
      const x = this.annotations.get(key)!;
      return { id: key, version: x.version, kind: x.a.mark.kind, page: x.a.page, colour: x.colour, comment: x.comment, ...(x.a.mark.kind === 'highlight' ? { text: x.a.mark.text } : {}) };
    };
    return {
      update: async () => undefined,
      updated: () => new Date().toISOString(),
      search: async () => [],
      size: () => 1,
      close: () => undefined,
      item: async (id) => (id === ITEM ? { id, citationKey: null, csl: { title: 'A Field Note on Flooded Councils' }, files: [{ key: 'ATTACH01', title: 'PDF', type: 'application/pdf', name: 'field-note.pdf', kind: 'stored', md5: this.md5 }] } : null),
      file: async () => ({ bytes: PDF, type: 'application/pdf', name: 'field-note.pdf' }),
      fileByHash: async (md5) => (md5 === this.md5 ? { item: ITEM, key: 'ATTACH01' } : null),
      annotations: async () => [...this.annotations.keys()].map(view),
      writeAnnotations: async (_file, writes) => writes.map(({ mark: a, version }): PdfAnnotationWritten => {
        const key = keyOf(a.from);
        const there = this.annotations.get(key);
        // Its colour as the library would draw it: a highlight's as shown, ink's first stroke's; none where it is kept.
        const given = a.keepColour ? undefined : a.mark.kind === 'highlight' ? a.mark.hex : a.mark.strokes?.[0]?.colour;
        this.writes.push({ key, ...(version !== undefined ? { version } : {}), ...(given ? { colour: given } : {}) });
        if (version === undefined) {
          if (there) return { exists: { id: key, version: there.version } };
          const colour = given ?? '#ffd400';
          this.annotations.set(key, { version: this.bump(), a, colour, comment: '' });
          return { id: key, version: this.version, colour };
        }
        if (!there) return { gone: true };
        if (there.version !== version) return { changed: true };
        const colour = given ?? there.colour;
        this.annotations.set(key, { ...there, a, colour, version: this.bump() });
        return { id: key, version: this.version, ...(given ? { colour } : {}) };
      }),
      deleteAnnotation: async (id, version) => {
        const there = this.annotations.get(id);
        if (!there) return 'gone';
        if (there.version !== version) return 'changed';
        this.deletes.push(id);
        this.remove(id);
        return 'deleted';
      },
      deleted: async (since) => ({ ids: this.deletedLog.filter((d) => d.version > since).map((d) => d.key), version: this.version }),
    };
  }
}

let tablet: Tablet;
let library: Library;
let links: PdfLinks;
let kept: string | null;
let why: string | null;

const world = (): PdfLinkWorld => ({
  device: async (id) => (id === 'remarkable' ? tablet.connection() : null),
  library: async (source, lib) => (source === 'zotero' && lib === 'users/4242' ? library.lib() : null),
  mayWrite: async () => why,
  glyphs: (pdf) => pdfFile.glyphs!(pdf),
  label: (kind, id) => (kind === 'device' ? (id === 'remarkable' ? 'reMarkable' : id) : id === 'zotero' ? 'Zotero' : id),
  log: () => undefined,
});
/** The host's clock and turn, as the test's: the turn as the host's (each after the one before), the clock's rounds run by the test (`clock`). */
let clock: { o: RoundOptions; nudged: number; stopped: boolean } | null = null;
const pace = (): PdfLinkPace => ({
  serial: () => {
    let tail: Promise<unknown> = Promise.resolve();
    return <T>(fn: () => T | Promise<T>) => {
      const next = tail.then(fn, fn);
      tail = next.catch(() => undefined);
      return next;
    };
  },
  every: (o) => {
    const c = { o, nudged: 0, stopped: false };
    clock = c;
    return { nudge: () => void c.nudged++, stop: () => void (c.stopped = true) };
  },
});
const target = { device: 'remarkable', source: 'zotero', library: 'users/4242', item: ITEM, file: 'ATTACH01' };
const fieldNote = (): MarkedPage[] => [{ id: PAGE_ID, page: 0, marks: structuredClone(MARKS) }];
const keyFor = (doc: string, mark: string) => keyOf(markUrn('remarkable', doc, mark));
/** The link's first round, which `link`/`send` start and do not wait on: done once the next turn is. */
const settled = () => links.idle();

beforeEach(() => {
  tablet = new Tablet();
  library = new Library();
  kept = null;
  why = null;
  links = new PdfLinks({ read: async () => kept, write: async (t) => void (kept = t) }, world(), pace());
});

describe('a PDF on a device linked to a library’s (0251)', () => {
  it('sends the library’s PDF as it is, into the device’s folder for the library, and links it', async () => {
    const link = await links.send(target);
    expect(tablet.sends).toHaveLength(1);
    expect(tablet.sends[0]!.folder).toEqual(['Zotero']);
    expect(tablet.sends[0]!.name).toBe('A Field Note on Flooded Councils');
    // Byte for byte: no marks, nothing written into it.
    expect(createHash('md5').update(tablet.sends[0]!.bytes).digest('hex')).toBe(MD5);
    expect(link).toMatchObject({ device: { id: 'remarkable', label: 'reMarkable' }, source: { id: 'zotero', label: 'Zotero' }, item: ITEM, file: 'ATTACH01', state: 'in-step' });
    // Kept with the person's settings: ids, versions and hashes, no text.
    expect(kept).toContain(MD5);
    expect(kept).not.toContain('council');
  });

  it('writes what is marked on it to the library, each with the key its mark gives, and nothing twice', async () => {
    await links.send(target);
    tablet.mark('sent1', fieldNote);
    await links.keepAll();
    expect(library.annotations.size).toBe(8);
    for (const m of MARKS) expect(library.annotations.has(keyFor('sent1', m.id))).toBe(true);
    const [view] = await links.list();
    expect(view).toMatchObject({ state: 'in-step', notWritten: [], marks: { written: 8, deletedThere: 0, goneHere: 0 } });
    // Given as the tablet has it, with its page's glyphs, for the library to draw (Zotero's pdf-marks.test.ts).
    const sequence = library.annotations.get(keyFor('sent1', MARKS.find((m) => m.kind === 'highlight' && m.text.startsWith('described'))!.id))!;
    expect(sequence.a.page).toBe(0);
    expect(sequence.a.glyphs.glyphs.length).toBeGreaterThan(900);
    // Again, nothing changed on the tablet: nothing written.
    const writes = library.writes.length;
    await links.keepAll();
    expect(library.writes.length).toBe(writes);
  });

  it('changes an annotation whose mark changed, at its version, and deletes one whose mark was erased', async () => {
    await links.send(target);
    tablet.mark('sent1', fieldNote);
    await links.keepAll();
    const [council, affluent] = MARKS.filter((m): m is DeviceHighlight => m.kind === 'highlight');
    tablet.mark('sent1', (pages) => {
      const marks = pages[0]!.marks.filter((m) => m.id !== affluent!.id);
      const h = marks.find((m) => m.id === council!.id) as DeviceHighlight;
      h.hex = '#3faa4f';
      return [{ ...pages[0]!, marks }];
    });
    const before = library.annotations.get(keyFor('sent1', council!.id))!.version;
    await links.keepAll();
    const last = library.writes.at(-1)!;
    expect(last).toMatchObject({ key: keyFor('sent1', council!.id), version: before, colour: '#3faa4f' });
    expect(library.deletes).toEqual([keyFor('sent1', affluent!.id)]);
    expect(library.annotations.size).toBe(7);
  });

  it('keeps an annotation worked on in the library when its mark is erased, and says so', async () => {
    await links.send(target);
    tablet.mark('sent1', fieldNote);
    await links.keepAll();
    const council = MARKS[0]!;
    library.edit(keyFor('sent1', council.id), { comment: 'My thought on this.' });
    tablet.mark('sent1', (pages) => [{ ...pages[0]!, marks: pages[0]!.marks.filter((m) => m.id !== council.id) }]);
    await links.keepAll();
    expect(library.annotations.get(keyFor('sent1', council.id))!.comment).toBe('My thought on this.');
    expect((await links.list())[0]!.marks).toEqual({ written: 7, deletedThere: 0, goneHere: 1 });
  });

  it('never writes again what was deleted in the library', async () => {
    await links.send(target);
    tablet.mark('sent1', fieldNote);
    await links.keepAll();
    const council = MARKS[0] as DeviceHighlight;
    library.remove(keyFor('sent1', council.id));
    // Marked again on the tablet, that highlight changed too: still not written.
    tablet.mark('sent1', (pages) => {
      (pages[0]!.marks.find((m) => m.id === council.id) as DeviceHighlight).hex = '#2f6fd6';
      return pages;
    });
    await links.keepAll();
    expect(library.annotations.has(keyFor('sent1', council.id))).toBe(false);
    expect((await links.list())[0]!.marks).toEqual({ written: 7, deletedThere: 1, goneHere: 0 });
  });

  it('leaves a colour changed in the library as it is, and writes the rest of a change', async () => {
    await links.send(target);
    tablet.mark('sent1', fieldNote);
    await links.keepAll();
    const council = MARKS[0] as DeviceHighlight;
    const key = keyFor('sent1', council.id);
    library.edit(key, { colour: '#a28ae5' });
    tablet.mark('sent1', (pages) => {
      const h = pages[0]!.marks.find((m) => m.id === council.id) as DeviceHighlight;
      h.hex = '#3faa4f';
      h.rects = h.rects!.map((r) => ({ ...r, w: r.w - 10 }));
      return pages;
    });
    await links.keepAll();
    expect(library.annotations.get(key)!.colour).toBe('#a28ae5');
    // Its place written all the same, at the version it has there now.
    expect(library.writes.at(-1)).toEqual({ key, version: expect.any(Number) });
  });

  it('links a PDF already on the device only where it is the same file as the library’s', async () => {
    tablet.put('mine', new TextEncoder().encode('%PDF-1.4 another file'), []);
    await expect(links.link({ ...target, document: 'mine' })).rejects.toThrow(/is not the library’s file/);
    tablet.put('same', PDF, fieldNote());
    const link = await links.link({ ...target, document: 'same' });
    expect(link.document).toBe('same');
    await settled();
    expect(library.annotations.size).toBe(8);
    await expect(links.link({ ...target, document: 'same' })).rejects.toThrow(/linked already/);
  });

  it('copies what is marked once, keeping nothing; linked later, finds them there and makes none twice', async () => {
    tablet.put('same', PDF, fieldNote());
    expect(await links.copy({ ...target, document: 'same' })).toEqual({ written: 8, notWritten: [] });
    expect(await links.list()).toEqual([]);
    await links.link({ ...target, document: 'same' });
    await settled();
    expect(library.annotations.size).toBe(8);
    expect((await links.list())[0]!.marks.written).toBe(8);
  });

  it('says what it did not write: a page added on the tablet', async () => {
    tablet.put('same', PDF, [...fieldNote(), { id: 'added', page: null, marks: [{ ...(MARKS[4] as DeviceInk), id: 'added:1' }] }]);
    await links.link({ ...target, document: 'same' });
    await settled();
    const [view] = await links.list();
    expect(view!.notWritten).toEqual([expect.stringMatching(/page added on your reMarkable/)]);
    expect(view!.marks.written).toBe(8);
  });

  it('stops, saying why: writing switched off, the PDF gone from the tablet, its file replaced in the library', async () => {
    tablet.put('same', PDF, fieldNote());
    why = 'Writing your devices’ marks to My Library is off: switch it on in Settings › Components › Library.';
    await expect(links.link({ ...target, document: 'same' })).rejects.toThrow(/is off/);
    why = null;
    const link = await links.link({ ...target, document: 'same' });
    await settled();
    why = 'Writing your devices’ marks to My Library is off.';
    await links.keepAll();
    expect((await links.list())[0]).toMatchObject({ state: 'stopped', why: [why] });
    why = null;
    library.md5 = 'ffffffffffffffffffffffffffffffff';
    await links.keepNow(link.id);
    expect((await links.list())[0]).toMatchObject({ state: 'stopped', why: [expect.stringMatching(/was replaced in Zotero/)] });
    library.md5 = MD5;
    tablet.docs.delete('same');
    await links.keepNow(link.id);
    expect((await links.list())[0]).toMatchObject({ state: 'stopped', why: [expect.stringMatching(/no longer on your reMarkable/)] });
    // Ended: what was written stays.
    await links.unlink(link.id);
    expect(await links.list()).toEqual([]);
    expect(library.annotations.size).toBe(8);
  });

  it('after a round the device failed, says so once, and is in step again without reading its marks again (0287)', async () => {
    const lines: string[] = [];
    links = new PdfLinks({ read: async () => kept, write: async (t) => void (kept = t) }, { ...world(), log: (l) => lines.push(l) }, pace());
    tablet.put('same', PDF, fieldNote());
    await links.link({ ...target, document: 'same' });
    await settled();
    expect(library.annotations.size).toBe(8);
    const read = tablet.marksRead;
    tablet.failing = 'reMarkable asked Kuraa to slow down (when looking for a document in your library): it is asked again after 14:32.';
    await links.keepAll();
    await links.keepAll();
    expect((await links.list())[0]).toMatchObject({ state: 'stopped', why: [tablet.failing] });
    expect(lines.filter((l) => l.includes('slow down'))).toHaveLength(1);
    tablet.failing = null;
    await links.keepAll();
    expect((await links.list())[0]).toMatchObject({ state: 'in-step', why: [] });
    expect(tablet.marksRead).toBe(read);
    // Marked again on the tablet: read again.
    tablet.mark('same', (pages) => pages.map((p) => ({ ...p, marks: p.marks.slice(1) })));
    await links.keepAll();
    expect(tablet.marksRead).toBe(read + 1);
    expect(library.annotations.size).toBe(7);
  });

  it('leaves a link to another Kuraa on this computer while it keeps its document, says so once, and keeps it again after (0581)', async () => {
    const lines: string[] = [];
    let mine = true;
    let released = 0;
    const scopes: string[] = [];
    links = new PdfLinks({ read: async () => kept, write: async (t) => void (kept = t) }, { ...world(), log: (l) => lines.push(l) }, pace(), {
      mine: (scope) => (scopes.push(scope), mine),
      release: () => void released++,
    });
    tablet.put('same', PDF, fieldNote());
    await links.link({ ...target, document: 'same' });
    await settled();
    expect(library.annotations.size).toBe(8);
    const finds = tablet.finds;
    // Held by another: nothing asked of the tablet, said once.
    mine = false;
    tablet.mark('same', (pages) => pages.map((p) => ({ ...p, marks: p.marks.slice(1) })));
    await links.keepAll();
    await links.keepAll();
    expect(tablet.finds).toBe(finds);
    expect(lines.filter((l) => l.includes('another Kuraa on this computer'))).toHaveLength(1);
    // The same document, kept with the same file: what the scope names.
    expect(scopes.at(-1)).toBe(`pdf-link:remarkable:same:${target.source}:${target.library}:${target.file}`);
    // Let go by it: kept in step from here again.
    mine = true;
    await links.keepAll();
    expect(library.annotations.size).toBe(7);
    links.stop();
    expect(released).toBe(1);
  });

  it('rests the clock’s rounds after rounds that failed, not those news asks for (0287), on the host’s clock', async () => {
    let news: (() => void) | null = null;
    links = new PdfLinks({ read: async () => kept, write: async (t) => void (kept = t) }, { ...world(), watch: (fn) => {
      news = fn;
      return () => void (news = null);
    } }, pace());
    tablet.put('same', PDF, fieldNote());
    await links.link({ ...target, document: 'same' });
    await settled();
    links.start();
    // Every minute, news settled for 3 s; caught up as it starts (news).
    expect(clock).toMatchObject({ o: { ms: 60_000, soonMs: 3000 }, nudged: 1 });
    const round = () => clock!.o.due() as Promise<void>;
    tablet.failing = 'reMarkable asked Kuraa to slow down.';
    await round();
    expect((await links.list())[0]).toMatchObject({ state: 'stopped' });
    // The clock's next round rests: nothing asked of the tablet.
    tablet.failing = null;
    const finds = tablet.finds;
    await round();
    expect(tablet.finds).toBe(finds);
    expect((await links.list())[0]).toMatchObject({ state: 'stopped' });
    // News of a change (watched once a round found links): a round whatever the rest, in step again.
    news!();
    expect(clock!.nudged).toBe(2);
    await round();
    expect(tablet.finds).toBeGreaterThan(finds);
    expect((await links.list())[0]).toMatchObject({ state: 'in-step' });
    links.stop();
    expect(clock!.stopped).toBe(true);
    expect(news).toBeNull();
  });

  it('keeps its links across restarts, from what it wrote', async () => {
    await links.send(target);
    const again = new PdfLinks({ read: async () => kept, write: async (t) => void (kept = t) }, world(), pace());
    expect((await again.list()).map((l) => l.file)).toEqual(['ATTACH01']);
  });
});
