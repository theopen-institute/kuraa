// The shared index of the workspace (0196 §7, step 14): each document's title, id, header fields, headings and links,
// out and in, kept as its text changes, so that no component parses every document for itself. The core's
// `workspace-index` service: a document is read again only where its file changed (its size and time) or, open in a
// room, its text there did; it is parsed by its own type, so any format with headings and links is indexed. What the
// Links feature's Linked from asked of every document, and what blocks that read the workspace (§8) will build on.
// Kept in this process's memory, never in the workspace.
import { hashing } from './base/crypto.js';
import type { Node as PMNode } from 'prosemirror-model';
import { documentIdIn, documentIdOf, fieldsFileOf, workspacePath, type DocumentType, type Reference } from '@kuraa-writer/kernel';
import type { IndexedDocument, Json, WorkspaceIndexService } from '@kuraa-writer/host-kit';
import { fieldsFromYaml } from './file-fields.js';
import type { WorkspaceFiles } from './workspace-files.js';

/** The most of a document read for the index: larger ones are listed by their path alone. */
const MOST = 4 * 1024 * 1024;

/** What a parsed document says of itself, as its type reads its nodes (0428 §3: `semantics`): its headings, and what it links to. */
function read(type: DocumentType, doc: PMNode, from: string): Pick<IndexedDocument, 'headings' | 'links'> {
  const headings: IndexedDocument['headings'] = [];
  const links: IndexedDocument['links'] = [];
  const seen = new Set<string>();
  const add = (href: string) => {
    if (!href || seen.has(href)) return;
    seen.add(href);
    const id = documentIdOf(href);
    links.push(id !== null ? { href, id, path: null } : { href, id: null, path: workspacePath(from, href) });
  };
  const meaning = type.semantics;
  if (!meaning?.heading && !meaning?.links) return { headings, links };
  doc.descendants((node) => {
    const level = meaning.heading?.(node) ?? null;
    if (level !== null) headings.push({ level, text: node.textContent.trim() });
    for (const href of meaning.links?.(node) ?? []) add(href);
    return true;
  });
  return { headings, links };
}

/**
 * The workspace paths a document refers to (0109: its images', links' and definitions' targets, as `rewriteReferences`
 * reads each from where the document is), and what names each; null where its type finds none it can read.
 */
function referredTo(type: DocumentType, text: string, from: string): { path: string; kind: Reference['kind'] }[] | null {
  if (!type.references) return null;
  try {
    return type.references(text).flatMap((r) => {
      const path = workspacePath(from, r.target);
      return path === null ? [] : [{ path, kind: r.kind }];
    });
  } catch {
    return null;
  }
}

/** The index of one host's workspace. */
export class WorkspaceIndex {
  /** Each document's entry: as read (`stamp`), what it says, and what it refers to (null: not known; referredTo). */
  private readonly entries = new Map<string, { stamp: string; doc: IndexedDocument; refs: string[] | null }>();
  private reading: Promise<IndexedDocument[]> | null = null;

  /** Of the host, its files alone (workspace-files.ts, 0632). */
  constructor(private readonly files: WorkspaceFiles, private readonly log: (message: string) => void) {}

  /** A document's entry, read again only where its text changed; null for what is not a document with a title here. */
  private async entry(path: string): Promise<IndexedDocument | null> {
    const type = this.files.typeFor(path);
    const title = type?.header?.title;
    if (!type || !title || this.files.belongsTo(path) !== null) return null;
    const live = await this.files.liveTextOf(path);
    let stamp: string;
    if (live !== undefined) stamp = `room:${hashing('sha1').update(live).digest('hex')}`;
    else {
      // A link, or a path refused, is not a document here (the port's stat is null): never the whole index failing for one.
      const st = await this.files.stat(path);
      if (!st?.isFile()) return null;
      stamp = `file:${st.size}:${st.mtimeMs}`;
    }
    const was = this.entries.get(path);
    if (was?.stamp === stamp) return was.doc;
    let text = live;
    if (text === undefined) {
      const bytes = await this.files.read(path).catch(() => null);
      text = bytes && bytes.length <= MOST ? bytes.toString('utf8') : undefined;
    }
    const doc: IndexedDocument = { path, title: null, id: null, fields: {}, headings: [], links: [], shows: [] };
    const refs = text !== undefined ? referredTo(type, text, path) : null;
    if (text !== undefined) {
      try {
        doc.title = title.read(text) ?? null;
        const fields = (type.header?.read(text) ?? {}) as { [field: string]: Json };
        doc.fields = fields;
        doc.id = documentIdIn(fields);
        Object.assign(doc, read(type, type.parse(text).doc, path));
        // What it shows (1154): what its images name. (Not one written by reference, whose definition does not say what it is for.)
        doc.shows = [...new Set((refs ?? []).filter((r) => r.kind === 'image').map((r) => r.path))];
      } catch (e) {
        this.log(`the workspace's index could not read ${path}: ${(e as Error).message}`);
      }
    }
    this.entries.set(path, { stamp, doc, refs: refs && [...new Set(refs.map((r) => r.path))] });
    return doc;
  }

  /** Every document of the workspace this device holds, as it is now: one reading at a time, shared by whoever asks. */
  documents(): Promise<IndexedDocument[]> {
    if (this.reading) return this.reading;
    const run = (async () => {
      const files = (await this.files.list()).sort();
      const out: IndexedDocument[] = [];
      for (const path of files) {
        const doc = await this.entry(path);
        if (doc) out.push(doc);
      }
      const here = new Set(out.map((d) => d.path));
      for (const p of [...this.entries.keys()]) if (!here.has(p)) this.entries.delete(p);
      return out;
    })().finally(() => {
      this.reading = null;
    });
    this.reading = run;
    return run;
  }

  /**
   * What each document listed refers to (0109: the workspace paths its images, links and definitions name), as it is now
   * (a reading begun before the caller's change waited out, not taken for one after it); null for one whose references
   * are not known (too large to read, or its type's reading failed). What the index does not list is not in it: a type
   * without a title, a file belonging to a document. For references written again after a move (file-edits.ts), so that
   * only the documents naming what moved are read (0613 2H).
   */
  async references(): Promise<Map<string, string[] | null>> {
    if (this.reading) await this.reading.catch(() => undefined);
    const out = new Map<string, string[] | null>();
    for (const { path } of await this.documents()) out.set(path, this.entries.get(path)?.refs ?? null);
    return out;
  }

  /**
   * What a document was last read as, as the index last read it (`documents()`): another after it changed. What is kept
   * in step with the index (the system's search, 0391) asks it; undefined for what it does not list.
   */
  stampOf(path: string): string | undefined {
    return this.entries.get(path)?.stamp;
  }

  /** The service, for features. */
  service(): WorkspaceIndexService {
    return {
      documents: () => this.documents(),
      // One document, read alone where its file changed (0613 2H): as `documents()` would list it, not every one stat'd.
      document: async (path) => ((await this.files.isListed(path)) ? this.entry(path) : null),
      linksTo: async (path) => {
        const all = await this.documents();
        // A file shown as it is (a PDF) carries its id in its fields beside it (1156).
        const id = all.find((d) => d.path === path)?.id ?? (await this.files.read(fieldsFileOf(path)).then((b) => (b ? documentIdIn(fieldsFromYaml(b.toString('utf8'))) : null), () => null));
        return all.filter((d) => d.path !== path && d.links.some((l) => l.path === path || (id !== null && l.id === id)));
      },
    };
  }
}
