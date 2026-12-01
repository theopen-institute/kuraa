// The shared index of the workspace (0196 §7, step 14): each document's title, id, header fields, headings and links,
// out and in, kept as its text changes, so that no component parses every document for itself. The core's
// `workspace-index` service: a document is read again only where its file changed (its size and time) or, open in a
// room, its text there did; it is parsed by its own type, so any format with headings and links is indexed. What the
// Links feature's Linked from asked of every document, and what blocks that read the workspace (§8) will build on.
// Kept in this process's memory, never in the workspace.
import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import type { Node as PMNode } from 'prosemirror-model';
import { fieldIn, workspacePath } from '@kuraa/kernel';
import { documentIdOf } from '@kuraa/format-pandoc';
import { readWorkspaceFile } from '@kuraa/run-kit';
import type { IndexedDocument, Json, WorkspaceIndexService } from '@kuraa/feature-kit/host';
import type { Host } from './host.js';

/** The most of a document read for the index: larger ones are listed by their path alone. */
const MOST = 4 * 1024 * 1024;
/** The header field naming a document's id (0182; 0207: Kuraa's own), as a link to it names it. */
const ID_FIELD = 'kuraa-document-id';
const DOCUMENT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** What a parsed document says of itself: its headings, and what it links to. */
function read(doc: PMNode, from: string): Pick<IndexedDocument, 'headings' | 'links'> {
  const headings: IndexedDocument['headings'] = [];
  const links: IndexedDocument['links'] = [];
  const seen = new Set<string>();
  const add = (href: string) => {
    if (!href || seen.has(href)) return;
    seen.add(href);
    const id = documentIdOf(href);
    links.push(id !== null ? { href, id, path: null } : { href, id: null, path: workspacePath(from, href) });
  };
  doc.descendants((node) => {
    if (node.type.name === 'heading') headings.push({ level: Number(node.attrs.level) || 1, text: node.textContent.trim() });
    if (node.type.name === 'doc_link' && node.attrs.id) add(`doc:${String(node.attrs.id)}`);
    for (const mark of node.marks) if (mark.type.name === 'link') add(String(mark.attrs.href ?? ''));
    return true;
  });
  return { headings, links };
}

/** The index of one host's workspace. */
export class WorkspaceIndex {
  private readonly entries = new Map<string, { stamp: string; doc: IndexedDocument }>();
  private reading: Promise<IndexedDocument[]> | null = null;

  constructor(private readonly host: Host) {}

  /** A document's entry, read again only where its text changed; null for what is not a document with a title here. */
  private async entry(path: string): Promise<IndexedDocument | null> {
    const type = this.host.typeFor(path);
    if (!type?.title || this.host.belongsTo(path) !== null) return null;
    const live = await this.host.liveTextOf(path);
    let stamp: string;
    if (live !== undefined) stamp = `room:${createHash('sha1').update(live).digest('hex')}`;
    else {
      const st = await stat(this.host.resolvePath(path)).catch(() => null);
      if (!st?.isFile()) return null;
      stamp = `file:${st.size}:${st.mtimeMs}`;
    }
    const was = this.entries.get(path);
    if (was?.stamp === stamp) return was.doc;
    let text = live;
    if (text === undefined) {
      const bytes = await readWorkspaceFile(this.host.dir, path).catch(() => null);
      text = bytes && bytes.length <= MOST ? bytes.toString('utf8') : undefined;
    }
    const doc: IndexedDocument = { path, title: null, id: null, fields: {}, headings: [], links: [] };
    if (text !== undefined) {
      try {
        doc.title = type.title.read(text) ?? null;
        const fields = (type.header?.read(text) ?? {}) as { [field: string]: Json };
        doc.fields = fields;
        const id = fieldIn(fields, ID_FIELD);
        const idText = typeof id === 'string' ? id.trim() : typeof id === 'number' ? String(id) : '';
        doc.id = DOCUMENT_ID.test(idText) ? idText : null;
        Object.assign(doc, read(type.parse(text).doc, path));
      } catch (e) {
        this.host.log(`the workspace's index could not read ${path}: ${(e as Error).message}`);
      }
    }
    this.entries.set(path, { stamp, doc });
    return doc;
  }

  /** Every document of the workspace this device holds, as it is now: one reading at a time, shared by whoever asks. */
  documents(): Promise<IndexedDocument[]> {
    if (this.reading) return this.reading;
    const run = (async () => {
      const files = (await this.host.listFiles()).sort();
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

  /** The service, for features. */
  service(): WorkspaceIndexService {
    return {
      documents: () => this.documents(),
      document: async (path) => (await this.documents()).find((d) => d.path === path) ?? null,
      linksTo: async (path) => {
        const all = await this.documents();
        const id = all.find((d) => d.path === path)?.id ?? null;
        return all.filter((d) => d.path !== path && d.links.some((l) => l.path === path || (id !== null && l.id === id)));
      },
    };
  }
}
