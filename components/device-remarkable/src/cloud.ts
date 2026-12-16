// What of reMarkable's cloud the folder is given (decisions 0181, 0277): the only
// calls the component makes there, over rmapi-js 15's client. Reading the library and
// a document's files, making a folder, adding a document; given to the folder's `edit`
// alone (0252), writing a document's pages and naming Kuraa among its authors; and given
// to the folder's library changes alone (0390), a folder made anywhere and items moved
// to the trash; since 0465 (step 2), for a folder linked whole, items moved and renamed
// and a notebook made; since 0720, a PDF or an EPUB added in any folder. Nothing that deletes for good is here to call.
//
// The library's own client keeps a time limit on every request, tries again what
// may be tried again (never a root write or an upload), and keeps at most so many
// requests in flight (0277: what 0181's own listing did around 14.4.3).
import { zipSync } from 'fflate';
import { DocumentContent as Content, ItemRef, Metadata, Page, type Client, type DocumentContent, type DocumentRef, type FolderRef, type ItemRef as Ref } from 'rmapi-js/lazy';

/** An item of the library, as the folder needs it: never its content. */
export interface Item {
  id: string;
  /** Its version: the hash of its state, another once anything of it changes. */
  hash: string;
  name: string;
  /** Its folder's id: '' at the top, 'trash' in the trash. */
  parent: string;
  folder: boolean;
  /** When it last changed (ms since 1970, as the cloud writes it), where it says. */
  modified?: string;
}

/** A reference to an item at a state, as the cloud takes one. */
export type At = { id: string; hash: string };

export interface Cloud {
  /** Every item of the library, read now (`fresh`: the root read again first); those that could not be read, left out. */
  list(fresh: boolean): Promise<Item[]>;
  /** A document's `.content`, as the library reads it. */
  content(at: At): Promise<DocumentContent>;
  /** A page's file, as the cloud holds it; null where the page has none. */
  page(at: At, page: string): Promise<Uint8Array | null>;
  /** Every page file of a document, by page id. */
  pages(at: At): Promise<Map<string, Uint8Array>>;
  /** A document's PDF or EPUB. */
  body(at: At, kind: 'pdf' | 'epub'): Promise<Uint8Array>;
  /** A folder made, in `parent` ('' at the top). */
  makeFolder(name: string, parent: string): Promise<At>;
  /** A document added, in `parent`. Never replaces: a name already there is another document. */
  addDocument(name: string, bytes: Uint8Array, kind: 'pdf' | 'epub', parent: string): Promise<At>;
}

/** What writes a document's pages (0252), given to the folder's `edit` alone. */
export interface PageWriter {
  /** Pages written, each its file's bytes, in one write; the document's new version. */
  putPages(at: At, pages: Map<string, Uint8Array>): Promise<At>;
  /** Kuraa named among the document's authors in its `.content` (`uuid` as `.content` writes it); its new version. */
  nameAuthor(at: At, uuid: string, author: number): Promise<At>;
}

/**
 * What changes the library as the person asks in Kuraa (0390), given to the folder's `makeFolderIn` and `trash` alone:
 * a folder made anywhere, and items moved to the trash, where the tablet can take them out again. Never deleted for good.
 */
export interface LibraryWriter {
  /** A folder made, in `parent` ('' at the top). */
  makeFolder(name: string, parent: At | null): Promise<At>;
  /**
   * Items moved to the trash, in one write, each at the version given: those moved, those found at another version
   * (not moved), and those not there.
   */
  trash(items: At[]): Promise<{ done: string[]; changed: string[]; notFound: string[] }>;
  /** Items moved into `to` (null: the top), in one write, each at the version given, as `trash` moves them (0465, step 2). */
  move(items: At[], to: At | null): Promise<{ done: string[]; changed: string[]; notFound: string[] }>;
  /** An item renamed, at the version given; its new version. */
  rename(item: At, name: string): Promise<At>;
  /** A notebook made, in `parent` (null: the top), with `pages` blank pages: its version. */
  makeNotebook(name: string, parent: At | null, pages: number): Promise<At>;
  /** A PDF or an EPUB added, in `parent` (null: the top), as the person drops it there (0720). Never replaces. */
  addDocument(name: string, bytes: Uint8Array, kind: 'pdf' | 'epub', parent: At | null): Promise<At>;
}

const plain = (r: Ref): At => ({ id: r.id, hash: r.hash });
/** A reference of the cloud's own from one Kuraa keeps; of a document, which every call here is about. */
const doc = (at: At) => new ItemRef(at.id, at.hash) as DocumentRef;
/**
 * A listing shared by several callers: `fresh`, one read within the last `ms` (or read now); not `fresh`, the last
 * read, whenever (read now where there is none). `stale()`: the next one asked for read again.
 */
export type SharedListing<L> = ((fresh: boolean) => Promise<L>) & { stale(): void };

/**
 * The library's listing, shared (0287): one read at a time, and none again within `ms` of the last, so that the calls
 * of one round (each link looking for its document, the notebooks listed) take one root read, not one each. Made
 * stale where the device says it changed, so that the round its news starts sees the change, and where Kuraa writes
 * to the library, so that a call after the write sees it. (rmapi-js 15's `listItems` reads the root at each call:
 * a `refresh` shared before it saved nothing, and each call cost a root read of its own, 0287 as meant only now.)
 */
export function sharedListing<L>(read: () => Promise<L>, ms: number, now: () => number = Date.now): SharedListing<L> {
  /** The read going, and how stale things were when it began. */
  let going: { run: Promise<L>; asOf: number } | null = null;
  /** The last read, when it began, and whether it is stale since (`asOf` then). */
  let last: { listing: L; at: number; asOf: number } | null = null;
  /** Counted up by each `stale()`. */
  let asOf = 0;
  const list = (fresh: boolean): Promise<L> => {
    // One going since the last change is the one; one from before, waited for and then one more.
    if (going) return going.asOf === asOf ? going.run : going.run.catch(() => undefined).then(() => list(fresh));
    if (last && last.asOf === asOf && (!fresh || now() - last.at < ms)) return Promise.resolve(last.listing);
    const mine = asOf;
    const at = now();
    const run = (async () => {
      try {
        const listing = await read();
        last = { listing, at, asOf: mine };
        return listing;
      } finally {
        going = null;
      }
    })();
    going = { run, asOf: mine };
    return run;
  };
  return Object.assign(list, {
    stale() {
      asOf++;
    },
  });
}

/** What a listing of the library gives the `Cloud`: as rmapi-js's `Listing`. */
type ClientListing = Awaited<ReturnType<Client['listItems']>>;

/** The listings whose unreadable items were told of already: once each, not at each call that shares it. */
const told = new WeakSet<object>();

/**
 * The library's client as a `Cloud`; `log` told of each item the listing could not read (left out); `listing`, how
 * the library is listed (a read of its own for each fresh call, unless one shared).
 */
export function clientCloud(client: Client, log: (line: string) => void = () => {}, listing: (fresh: boolean) => Promise<ClientListing> = () => client.listItems()): Cloud {
  const folders = new Map<string, FolderRef>();
  const where = (parent: string) => (parent ? folders.get(parent) ?? (new ItemRef(parent, '') as FolderRef) : 'root');
  return {
    async list(fresh) {
      const read = await listing(fresh);
      if (!told.has(read)) {
        told.add(read);
        for (const [ref, e] of read.unreadable()) log(`reMarkable: left out of the list, unreadable: ${ref.id} (${e.message})`);
      }
      const out: Item[] = [];
      for (const it of read.items) {
        const m = it.metadata;
        if (it.item.kind === 'template') continue;
        if (it.item.kind === 'folder') folders.set(it.item.id, it.item);
        const at = m.lastModified?.getTime();
        out.push({ id: it.item.id, hash: it.item.hash, name: m.name, parent: m.parent ?? '', folder: it.item.kind === 'folder', ...(at && Number.isFinite(at) && at > 0 ? { modified: String(at) } : {}) });
      }
      return out;
    },
    async content(at) {
      const c = await client.content(doc(at));
      return c as unknown as DocumentContent;
    },
    async page(at, page) {
      const raw = client.raw();
      const file = (await raw.itemIndex(doc(at))).get({ type: 'page', page });
      return file ? raw.blob(file) : null;
    },
    async pages(at) {
      const raw = client.raw();
      const out = new Map<string, Uint8Array>();
      const files = (await raw.itemIndex(doc(at))).files().filter((f) => f.name.type === 'page');
      await Promise.all(files.map(async (f) => out.set((f.name as { page: string }).page, await raw.blob(f))));
      return out;
    },
    async body(at, kind) {
      return (await client.body(doc(at), kind)).bytes;
    },
    async makeFolder(name, parent) {
      const f = await client.createFolder(name, where(parent));
      folders.set(f.id, f);
      return plain(f);
    },
    async addDocument(name, bytes, kind, parent) {
      return plain(await client.createDocument(name, { kind, body: bytes }, where(parent)));
    },
  };
}

/** What writes pages, as `client` writes them. */
export function clientWriter(client: Client): PageWriter {
  return {
    async putPages(at, pages) {
      return plain(await client.putManyPages(doc(at), [...pages].map(([id, bytes]): [string, Page] => [id, Page.parse(bytes)])));
    },
    async nameAuthor(at, uuid, author) {
      const content = await client.content(doc(at));
      const list = (content as unknown as DocumentContent).pageList();
      if (!list) return at;
      (content as unknown as DocumentContent).setPageList({ ...list, authors: [...(list.authors ?? []), { uuid, author, extra: {} }] });
      return plain(await content.push());
    },
  };
}

/** What changes the library (0390), as `client` changes it. */
export function clientLibraryWriter(client: Client): LibraryWriter {
  /** A folder at a version, as the cloud takes one to put something in (null: the top). */
  const into = async (to: At | null) => (to ? await client.checkKind(new ItemRef(to.id, to.hash), 'folder') : 'root' as const);
  return {
    async makeFolder(name, parent) {
      return plain(await client.createFolder(name, parent ? await client.checkKind(new ItemRef(parent.id, parent.hash), 'folder') : 'root'));
    },
    async trash(items) {
      const r = await client.trashMany(items.map((i) => new ItemRef(i.id, i.hash)));
      const ids = (refs: Ref[]) => refs.map((x) => x.id);
      return { done: ids(r.done), changed: ids(r.changed), notFound: ids(r.notFound) };
    },
    async move(items, to) {
      const r = await client.moveMany(items.map((i) => new ItemRef(i.id, i.hash)), await into(to));
      const ids = (refs: Ref[]) => refs.map((x) => x.id);
      return { done: ids(r.done), changed: ids(r.changed), notFound: ids(r.notFound) };
    },
    async rename(item, name) {
      return plain(await client.rename(new ItemRef(item.id, item.hash), name));
    },
    async makeNotebook(name, parent, pages) {
      // As the tablet would archive a notebook of blank pages: its `.content` and `.metadata`, no page file yet (a
      // page typed on is given one: edit.ts). Its id, the cloud's.
      const id = crypto.randomUUID();
      const content = Content.create('notebook');
      for (let i = 0; i < Math.max(1, pages); i++) content.addPage('end');
      const metadata = Metadata.create(name, parent?.id ?? '', 'document');
      const archive = zipSync({ [`${id}.content`]: content.toBytes(), [`${id}.metadata`]: metadata.toBytes() });
      return plain(await client.createDocumentFromArchive(archive, { name, to: await into(parent) }));
    },
    async addDocument(name, bytes, kind, parent) {
      return plain(await client.createDocument(name, { kind, body: bytes }, await into(parent)));
    },
  };
}
