// A PDF on a device linked to a file in a reference library (0251): what is marked on it there, highlights and ink,
// written by Kuraa to the library as its own annotations on that file. One way, from the device to the library. Not
// a workspace's: the person's, as their key and pairing are, kept with their settings on this computer.
//
// A link's record names the document on the device, the file in the library (and its MD5 when linked: the same bytes
// on both sides, 0251's spike), and a map of its marks: each mark's annotation's key, what was last written of it (a
// fingerprint) and the annotation's version then, and how it stands. No text, ink or comment is kept: ids, versions
// and hashes (the fingerprint: of the mark as the device gave it). Each annotation's key is made from its mark's id (the library's `keyFor`), so writing twice makes it
// once, from any computer, and a lost map is made again from the two sides.
//
// A round, for a link: the document as the device has it now (skipped where its version is the one last seen and
// nothing is left to do), its marks given to the library with the page's glyphs, for it to draw as its own reader
// draws one (0298, step 5: Zotero's pdf-marks.ts), then, by the map: new marks made, changed ones changed at the version last written, erased ones deleted where the library's
// is still as Kuraa wrote it. Who owns what: the device its marks' places, text and kind, and their colour until it
// is changed in the library; the library its comments and tags, a colour changed there, and what was deleted there
// (never written again). Rounds run when the device says it synced, when the library says it changed, and every
// minute besides; one at a time. The clock and the turn are the host's (ctx.every, ctx.serial: 0417 §4).
import { createHash, randomBytes } from 'node:crypto';
import type { ShownGlyphPage } from '@kuraa-writer/feature-kit';
import type { BaseContext, Round, Serial } from '@kuraa-writer/host-kit';
import type { DeviceConnection, DeviceHighlight, DeviceInk, SentItem } from './contract.js';
import type { PdfMarkWrite, ReferenceLibrary } from '@kuraa-writer/references/contract';
import { ALWAYS_KEEPER, type Keepers } from './keepers.js';
import { restAfterFailures } from './rest.js';

/** What the keeper reaches: the person's devices and libraries, a PDF's glyphs, and news of change. */
export interface PdfLinkWorld {
  /** A device opened with the person's pairing; null where it is not paired here. */
  device(id: string): Promise<DeviceConnection | null>;
  /** A library opened with the person's key; null where the key does not reach it. */
  library(source: string, library: string): Promise<ReferenceLibrary | null>;
  /** Why marks may not be written to a library now, in words; null where they may (the key may write, and the person said so). */
  mayWrite(source: string, library: string): Promise<string | null>;
  /** A PDF's glyphs, as the PDF format reads them (ShownType.glyphs). */
  glyphs(pdf: Uint8Array): Promise<ShownGlyphPage[]>;
  /** What people call a device or a source ('reMarkable', 'Zotero'). */
  label(kind: 'device' | 'source', id: string): string;
  /** Told when a device or a library may have changed; returns how to stop. */
  watch?(onChange: () => void): () => void;
  log(message: string): void;
}

/** The host's clock and turn (0417 §4): its rounds paced by the device's budget (0389), its work refused once it closes. */
export type PdfLinkPace = Pick<BaseContext, 'every' | 'serial'>;

/** How a mark stands in its library. */
export interface MarkEntry {
  /** Its annotation's key in the library. */
  key: string;
  kind: 'highlight' | 'ink';
  /** Its page, from 0. */
  page: number;
  /** The mark as last written, hashed (fingerprintOf); what says it changed on the device. */
  fingerprint: string;
  /** The annotation's version once written; what a change or deletion is sent at. */
  version: number;
  /** Its colour as the library keeps it, as last written; `colourTheirs` once it was changed there (never written again). */
  colour?: string;
  colourTheirs?: boolean;
  /** written; deleted there (by the person, in the library: not written again); gone here (erased on the device, kept there as it was worked on there). */
  status: 'written' | 'deleted-there' | 'gone-here';
}

/** A link, as kept. */
export interface PdfLink {
  id: string;
  device: string;
  /** The document on the device: its id, and its name there when last seen. */
  document: string;
  name: string;
  source: string;
  library: string;
  /** The library's item (its address) and its file's key, and the file's MD5 when linked. */
  item: string;
  file: string;
  md5: string;
  linkedAt: string;
  /** in step: kept so (`at` when last), what was not written aside (`notWritten`); stopped: why, nothing done until it is looked at again. */
  state: 'in-step' | 'stopped';
  why: string[];
  at: string | null;
  notWritten: string[];
  /** The document's version on the device when last read, and the library's version its deletions were last asked from. */
  seen: { version: string | null; library: number };
  /** By the mark's id on the device. */
  marks: Record<string, MarkEntry>;
}

/** Where the links are kept: a file of the person's (read whole, written whole). */
export interface PdfLinkStore {
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

/** A link as shown: how it stands, and how many of its marks are where. */
export interface PdfLinkView {
  id: string;
  device: { id: string; label: string };
  document: string;
  name: string;
  source: { id: string; label: string };
  library: string;
  item: string;
  file: string;
  state: 'in-step' | 'stopped';
  why: string[];
  at: string | null;
  notWritten: string[];
  marks: { written: number; deletedThere: number; goneHere: number };
}

/** The mark's id that never changes, as an annotation made from it names it: the device's, its document's, its own. */
export const markUrn = (device: string, document: string, mark: string) => `urn:kuraa:${device}:${document}:${mark}`;

const md5Of = (b: Uint8Array) => createHash('md5').update(b).digest('hex');
/** What says a mark changed on the device: its page and the mark as the device gives it, hashed (not the page's glyphs, which the file's MD5 keeps). */
const fingerprintOf = (w: PdfMarkWrite) => createHash('sha256').update(JSON.stringify([w.page, w.mark])).digest('hex').slice(0, 32);
/** The device's folder a PDF from a library is sent to, below its own (0251: `Kuraa/Zotero/`). */
export const sentFolder = (sourceLabel: string) => [sourceLabel];
/** How many PDFs' glyphs are kept in memory at once. */
const GLYPHS_KEPT = 8;
/** How often every link is looked at, besides when the device or library says it changed. */
export const PDF_LINK_ROUND_MS = 60_000;
/** How long after news of a change its round waits, for more news to come with it. */
const SETTLE_MS = 3_000;
/**
 * After a round where a link failed, how long the rounds of the clock rest (0287): doubled by each such round in a
 * row, to the longest; a round with no failure ends it. News of a change still starts a round.
 */
export const PDF_LINK_REST = { first: 2 * 60_000, most: 15 * 60_000 };

export class PdfLinks {
  private links: PdfLink[] | null = null;
  /** One thing at a time: rounds, links made and ended, in turn. */
  private readonly inTurn: Serial;
  private readonly glyphsKept = new Map<string, Promise<ShownGlyphPage[]>>();
  private stopWatch: (() => void) | null = null;
  /** The clock's rounds, once started. */
  private clock: Round | null = null;
  /** Whether the round coming was asked for by news of a change (or by starting), not by the clock. */
  private news = false;
  /** How the clock's rounds rest after rounds where a link failed (0287). */
  private readonly rest = restAfterFailures(PDF_LINK_REST);

  /** The links kept in step by another Kuraa on this computer at the last round (0581): said once as it starts. */
  private readonly elsewhere = new Set<string>();

  /** `keepers`: which Kuraa on this computer keeps each link's document in step (0581); this one, unless said. */
  constructor(private readonly store: PdfLinkStore, private readonly world: PdfLinkWorld, private readonly pace: PdfLinkPace, private readonly keepers: Keepers = ALWAYS_KEEPER) {
    this.inTurn = pace.serial();
  }

  private async load(): Promise<PdfLink[]> {
    if (this.links) return this.links;
    try {
      const text = await this.store.read();
      const v = text ? (JSON.parse(text) as { links?: PdfLink[] }) : {};
      this.links = Array.isArray(v.links) ? v.links : [];
    } catch {
      this.links = [];
    }
    return this.links;
  }

  private async save(): Promise<void> {
    await this.store.write(JSON.stringify({ links: this.links ?? [] }));
  }

  /** Done with what it was doing (a link's first round, which making it starts and does not wait on). */
  idle(): Promise<void> {
    return this.inTurn(async () => undefined).catch(() => undefined);
  }

  /** Every link, as shown: as it stands now, not waiting on a round under way. */
  async list(): Promise<PdfLinkView[]> {
    return (await this.load()).map((l) => this.view(l));
  }

  private view(l: PdfLink): PdfLinkView {
    const marks = Object.values(l.marks);
    return {
      id: l.id, device: { id: l.device, label: this.world.label('device', l.device) }, document: l.document, name: l.name,
      source: { id: l.source, label: this.world.label('source', l.source) }, library: l.library, item: l.item, file: l.file,
      state: l.state, why: l.why, at: l.at, notWritten: l.notWritten,
      marks: { written: marks.filter((m) => m.status === 'written').length, deletedThere: marks.filter((m) => m.status === 'deleted-there').length, goneHere: marks.filter((m) => m.status === 'gone-here').length },
    };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Making and ending links

  /** The library, where marks may be written to it; throws, in words, where they may not. */
  private async writable(source: string, library: string): Promise<ReferenceLibrary> {
    const why = await this.world.mayWrite(source, library);
    if (why) throw new Error(why);
    const lib = await this.world.library(source, library);
    if (!lib) throw new Error(`Your ${this.world.label('source', source)} key does not reach that library.`);
    if (!lib.writeAnnotations || !lib.annotations || !lib.deleteAnnotation || !lib.deleted) throw new Error(`${this.world.label('source', source)} here cannot take annotations.`);
    return lib;
  }

  /** The device, where it can be sent a PDF and give back its marks; throws, in words, where not. */
  private async reachable(device: string): Promise<DeviceConnection & { send: NonNullable<DeviceConnection['send']>; marks: NonNullable<DeviceConnection['marks']> }> {
    const c = await this.world.device(device);
    const label = this.world.label('device', device);
    if (!c) throw new Error(`Pair your ${label} first, in Settings › Components › Devices.`);
    if (!c.send || !c.marks || !c.send.find) throw new Error(`Marks cannot be read from a ${label} here.`);
    return c as DeviceConnection & { send: NonNullable<DeviceConnection['send']>; marks: NonNullable<DeviceConnection['marks']> };
  }

  /** A file of a library's item: its bytes and title, and its MD5 as the library says it. */
  private async fileOf(lib: ReferenceLibrary, item: string, file: string): Promise<{ bytes: Uint8Array; title: string; md5: string | null }> {
    const it = await lib.item(item);
    const f = it?.files?.find((x) => x.key === file);
    if (!it || !f) throw new Error('That file is no longer in the library.');
    if (f.kind !== 'stored') throw new Error('That file is not kept at the library, so it cannot be read from here.');
    if (!/pdf/i.test(f.type) && !/\.pdf$/i.test(f.name ?? '')) throw new Error('Only a PDF can be sent and its marks written back.');
    const got = await lib.file?.(item, file);
    if (!got) throw new Error('The library did not give the file.');
    return { bytes: got.bytes, title: String(it.csl.title ?? f.title ?? 'Untitled'), md5: f.md5 ?? null };
  }

  /**
   * A library's PDF sent to the device, as it is (no marks, nothing written into it), into its own folder there, and
   * linked: the link made. Throws, in words, where the library takes no marks, the device is not paired, or the file
   * is not a PDF kept at the library.
   */
  send(o: { device: string; source: string; library: string; item: string; file: string }): Promise<PdfLinkView> {
    return this.inTurn(async () => {
      const lib = await this.writable(o.source, o.library);
      const c = await this.reachable(o.device);
      const { bytes, title, md5 } = await this.fileOf(lib, o.item, o.file);
      const sum = md5Of(bytes);
      if (md5 && md5.toLowerCase() !== sum) throw new Error('The file the library gave is not the one it says it has: try again in a moment.');
      const sent = await c.send.send(bytes, 'pdf', title, sentFolder(this.world.label('source', o.source)));
      const link = await this.made(o, sent, sum);
      return this.view(link);
    });
  }

  /**
   * A PDF already on the device linked to a library's file (adopted): only where they are the same file (the same
   * MD5). Throws, in words, where they are not, or either cannot be reached.
   */
  link(o: { device: string; document: string; source: string; library: string; item: string; file: string }): Promise<PdfLinkView> {
    return this.inTurn(async () => {
      const lib = await this.writable(o.source, o.library);
      const c = await this.reachable(o.device);
      const { doc, md5 } = await this.sameFile(lib, c, o);
      const link = await this.made(o, doc, md5);
      return this.view(link);
    });
  }

  /** The document on the device, where it is the same file as the library's (the same MD5); throws, in words, where not. */
  private async sameFile(lib: ReferenceLibrary, c: Awaited<ReturnType<PdfLinks['reachable']>>, o: { device: string; document: string; item: string; file: string }): Promise<{ doc: SentItem; md5: string }> {
    const label = this.world.label('device', o.device);
    const doc = await c.send.find!(o.document);
    if (!doc) throw new Error(`That document is no longer on your ${label}.`);
    const here = md5Of(await c.send.file(doc));
    const f = await this.fileOf(lib, o.item, o.file);
    const there = (f.md5 ?? md5Of(f.bytes)).toLowerCase();
    if (here !== there) throw new Error(`The PDF on your ${label} is not the same file as the library’s: its marks would not lie where they should.`);
    return { doc, md5: here };
  }

  private async made(o: { device: string; source: string; library: string; item: string; file: string }, doc: SentItem, md5: string): Promise<PdfLink> {
    const links = await this.load();
    const was = links.find((l) => l.device === o.device && l.document === doc.id);
    if (was) throw new Error(`That document is linked already, to ${was.name}.`);
    const lib = await this.writable(o.source, o.library);
    // Deletions in the library are asked from now on: what was deleted before is not this link's.
    const { version } = await lib.deleted!(Number.MAX_SAFE_INTEGER).catch(() => ({ version: 0 }));
    const link: PdfLink = {
      id: randomBytes(12).toString('hex'), device: o.device, document: doc.id, name: doc.name, source: o.source, library: o.library,
      item: o.item, file: o.file, md5, linkedAt: new Date().toISOString(), state: 'in-step', why: [], at: null, notWritten: [],
      seen: { version: null, library: version }, marks: {},
    };
    links.push(link);
    await this.save();
    this.watching(true);
    // Its first round straight away, not waited on: the link is made whatever the marks do.
    void this.inTurn(() => this.keep(link)).catch(() => undefined);
    return link;
  }

  /** A link ended: the annotations written stay in the library, as they are. */
  unlink(id: string): Promise<void> {
    return this.inTurn(async () => {
      const links = await this.load();
      const i = links.findIndex((l) => l.id === id);
      if (i < 0) throw new Error('No such link.');
      links.splice(i, 1);
      await this.save();
      this.watching(links.length > 0);
    });
  }

  /** A link kept in step now, whatever its version (and a stopped one tried again). */
  keepNow(id: string): Promise<PdfLinkView> {
    return this.inTurn(async () => {
      const l = (await this.load()).find((x) => x.id === id);
      if (!l) throw new Error('No such link.');
      l.seen.version = null;
      await this.keep(l);
      return this.view(l);
    });
  }

  /**
   * What is on a PDF on the device written to a library's file once, kept in step with nothing after (0191's copy,
   * beside the link): with the same keys a link would make, so linking it later finds them there.
   */
  copy(o: { device: string; document: string; source: string; library: string; item: string; file: string }): Promise<{ written: number; notWritten: string[] }> {
    return this.inTurn(async () => {
      const { md5 } = await this.sameFile(await this.writable(o.source, o.library), await this.reachable(o.device), o);
      const temp: PdfLink = {
        id: 'copy', device: o.device, document: o.document, name: '', source: o.source, library: o.library, item: o.item, file: o.file, md5,
        linkedAt: new Date().toISOString(), state: 'in-step', why: [], at: null, notWritten: [], seen: { version: null, library: Number.MAX_SAFE_INTEGER }, marks: {},
      };
      await this.round(temp, { erase: false });
      if (temp.state === 'stopped') throw new Error(temp.why.join(' '));
      return { written: Object.values(temp.marks).filter((m) => m.status === 'written').length, notWritten: temp.notWritten };
    });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Keeping them in step

  /** Every link in step, one after another; each failure said on its link, not thrown. */
  keepAll(): Promise<void> {
    return this.inTurn(async () => {
      const links = await this.load();
      this.watching(links.length > 0);
      let failed = false;
      for (const l of links) {
        // The same document kept in step with the same file by another Kuraa on this computer (0581): left to it.
        if (!this.keepers.mine(`pdf-link:${l.device}:${l.document}:${l.source}:${l.library}:${l.file}`)) {
          if (!this.elsewhere.has(l.id)) this.world.log(`${l.name}: kept in step by another Kuraa on this computer, so not from here while it runs.`);
          this.elsewhere.add(l.id);
          continue;
        }
        this.elsewhere.delete(l.id);
        if (!(await this.keep(l))) failed = true;
      }
      // The device or the library failing (reMarkable asking Kuraa to slow down, 0287): the clock's rounds rest a while.
      this.rest.after(failed);
    });
  }

  /** A link's round; whether it went without failing. */
  private async keep(l: PdfLink): Promise<boolean> {
    let ok = true;
    try {
      await this.round(l, { erase: true });
    } catch (e) {
      this.halt(l, (e as Error).message);
      ok = false;
    }
    await this.save().catch((e: Error) => this.world.log(`could not keep the links between your devices and libraries: ${e.message}`));
    return ok;
  }

  private halt(l: PdfLink, why: string): void {
    // Said once, not again each round while it is so.
    const again = l.state === 'stopped' && l.why.length === 1 && l.why[0] === why;
    l.state = 'stopped';
    l.why = [why];
    if (!again) this.world.log(`${l.name}: not kept in step: ${why}`);
  }

  /** A PDF's glyphs, kept by its MD5 (the same file has the same glyphs). */
  private glyphsOf(md5: string, read: () => Promise<Uint8Array>): Promise<ShownGlyphPage[]> {
    let g = this.glyphsKept.get(md5);
    if (!g) {
      g = read().then((b) => this.world.glyphs(b));
      g.catch(() => this.glyphsKept.delete(md5));
      this.glyphsKept.set(md5, g);
      while (this.glyphsKept.size > GLYPHS_KEPT) this.glyphsKept.delete(this.glyphsKept.keys().next().value!);
    }
    return g;
  }

  /** One round for a link (above). `erase`: annotations of marks gone from the device deleted (a copy deletes nothing). */
  private async round(l: PdfLink, o: { erase: boolean }): Promise<void> {
    const deviceLabel = this.world.label('device', l.device);
    const lib = await this.writable(l.source, l.library);
    const c = await this.reachable(l.device);
    const doc = await c.send.find!(l.document);
    if (!doc) {
      // Gone from the device: nothing more to write; what was written stays in the library.
      l.state = 'stopped';
      l.why = [`It is no longer on your ${deviceLabel}: what was written to ${this.world.label('source', l.source)} stays there.`];
      return;
    }
    l.name = doc.name;
    // The library's file, as it is now: one replaced there is not the one marked here.
    const it = await lib.item(l.item);
    const f = it?.files?.find((x) => x.key === l.file);
    if (!f) {
      l.state = 'stopped';
      l.why = [`Its file is no longer in your ${this.world.label('source', l.source)} library.`];
      return;
    }
    if (l.md5 && f.md5 && f.md5.toLowerCase() !== l.md5) {
      l.state = 'stopped';
      l.why = [`Its file was replaced in ${this.world.label('source', l.source)}: the marks on your ${deviceLabel} may not lie where they should on it. Unlink it, and send the new one.`];
      return;
    }
    // What was deleted in the library since last asked: those annotations not written again.
    const deleted = await lib.deleted!(l.seen.library);
    const gone = new Set(deleted.ids);
    for (const m of Object.values(l.marks)) if (gone.has(m.key)) m.status = 'deleted-there';
    l.seen.library = deleted.version;
    // Nothing new on the device since its marks were last all written: in step, whatever stopped a round between (a
    // failure of the device or the library, 0287: its marks not read again for it; what stops a link for good is
    // looked at above).
    if (doc.version === l.seen.version) {
      l.state = 'in-step';
      l.why = [];
      l.at = new Date().toISOString();
      return;
    }
    const pages = await c.marks.marks(doc);
    const md5 = l.md5 || f.md5 || '';
    const glyphs = await this.glyphsOf(md5 || doc.id, () => c.send.file(doc));
    // Each mark as it is given to the library to draw, or why it is not.
    const wanted = new Map<string, PdfMarkWrite>();
    const notWritten: string[] = [];
    for (const p of pages) {
      for (const m of p.marks) {
        const urn = markUrn(l.device, l.document, m.id);
        if (p.page === null) {
          notWritten.push(`${m.kind === 'ink' ? 'Writing' : 'A highlight'} on a page added on your ${deviceLabel}: the PDF has no such page.`);
          continue;
        }
        const page = glyphs[p.page];
        if (!page) {
          notWritten.push(`A mark on page ${p.page + 1}, which the PDF does not have.`);
          continue;
        }
        const mark = m as DeviceHighlight | DeviceInk;
        // A mark that says nowhere on the page it lies: ink tied to typed text, a highlight with no boxes.
        if (mark.kind === 'ink' ? !mark.box || !mark.strokes?.length : !mark.rects?.length) notWritten.push(mark.kind === 'ink' ? `Writing on page ${p.page + 1} tied to typed text, not to a place on the page.` : `A highlight on page ${p.page + 1} that says nowhere it lies.`);
        else wanted.set(m.id, { from: urn, page: p.page, glyphs: page, mark });
      }
    }
    // New marks made, as many at once as the library takes.
    const fresh = [...wanted].filter(([id]) => !l.marks[id]);
    if (fresh.length) {
      const out = await lib.writeAnnotations!(l.file, fresh.map(([, a]) => ({ mark: a })));
      fresh.forEach(([id, a], i) => {
        const r = out[i]!;
        const entry = (version: number, key: string, colour?: string): MarkEntry => ({ key, kind: a.mark.kind, page: a.page, fingerprint: fingerprintOf(a), version, ...(colour ? { colour } : {}), status: 'written' });
        if ('id' in r) l.marks[id] = entry(r.version, r.id, r.colour);
        // Made before (another computer, or a map lost): taken as it is there, its colour theirs from now (not known to be ours).
        else if ('exists' in r) l.marks[id] = { ...entry(r.exists.version, r.exists.id), colourTheirs: true };
        else if ('failed' in r) notWritten.push(`A mark ${this.world.label('source', l.source)} refused: ${r.failed}`);
      });
    }
    // Changed marks changed, each at the version last written; one changed there meanwhile looked at first.
    for (const [id, a] of wanted) {
      const m = l.marks[id];
      if (!m || m.status !== 'written' || fresh.some(([f]) => f === id)) continue;
      const print = fingerprintOf(a);
      if (print === m.fingerprint) continue;
      await this.change(lib, l, m, a);
      m.fingerprint = print;
    }
    // Marks erased on the device: their annotations deleted, where still as written; one worked on there kept.
    if (o.erase) {
      for (const [id, m] of Object.entries(l.marks)) {
        if (wanted.has(id)) continue;
        if (m.status !== 'written') {
          if (m.status === 'deleted-there') delete l.marks[id];
          continue;
        }
        const r = await lib.deleteAnnotation!(m.key, m.version);
        if (r === 'changed') m.status = 'gone-here';
        else delete l.marks[id];
      }
    }
    l.seen.version = doc.version;
    l.notWritten = notWritten;
    l.state = 'in-step';
    l.why = [];
    l.at = new Date().toISOString();
  }

  /** A mark's annotation changed: at its version; where it changed there meanwhile, its colour theirs if they changed it, then again. */
  private async change(lib: ReferenceLibrary, l: PdfLink, m: MarkEntry, a: PdfMarkWrite): Promise<void> {
    const write = (version: number) => lib.writeAnnotations!(l.file, [{ mark: m.colourTheirs ? { ...a, keepColour: true } : a, version }]);
    let [r] = await write(m.version);
    if (r && 'changed' in r) {
      const there = (await lib.annotations!(l.file)).find((x) => x.id === m.key);
      if (!there) r = { gone: true };
      else {
        // Its colour changed there (not the one last written): theirs from now on.
        if (there.colour.toLowerCase() !== (m.colour ?? '').toLowerCase()) m.colourTheirs = true;
        [r] = await write(there.version);
      }
    }
    if (!r) return;
    if ('gone' in r) m.status = 'deleted-there';
    else if ('id' in r) {
      m.version = r.version;
      if (r.colour) m.colour = r.colour;
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Running

  /** A round a moment from now (SETTLE_MS), for more news to come with the news that asked for it; whatever the rest. */
  private readonly soonAfter = () => {
    if (!this.clock) return;
    this.news = true;
    this.clock.nudge();
  };

  /** Told of changes by the device and the library only while there are links (as the Library watches only while notes are linked). */
  private watching(on: boolean): void {
    if (on && !this.stopWatch && this.clock) this.stopWatch = this.world.watch?.(this.soonAfter) ?? null;
    if (!on && this.stopWatch) {
      this.stopWatch();
      this.stopWatch = null;
    }
  }

  /** Kept in step while it runs: when the device or library says it changed (after a moment), and every minute (less often after rounds that failed: PDF_LINK_REST). */
  start(): void {
    if (this.clock) return;
    // The host's clock: on it, none while the rounds rest (0287); at their resting pace while the device saves its
    // battery, none offline (0389). A round asked for by news runs whatever the rest.
    this.clock = this.pace.every({
      ms: PDF_LINK_ROUND_MS,
      soonMs: SETTLE_MS,
      due: async () => {
        const asked = this.news;
        this.news = false;
        if (!asked && this.rest.resting()) return;
        await this.keepAll();
      },
    });
    // Caught up at once: what changed while nothing ran (and told of changes from then on, where there are links).
    this.soonAfter();
  }

  stop(): void {
    this.stopWatch?.();
    this.stopWatch = null;
    this.clock?.stop();
    this.clock = null;
    // Another Kuraa on this computer keeps them from its next round.
    this.keepers.release();
  }
}
