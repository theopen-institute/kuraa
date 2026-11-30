// Kuraa's own folder in a person's reMarkable cloud (decision 0178), and the only
// calls the component makes there. A pairing may read, change and delete
// everything in the person's cloud; Kuraa keeps itself to this: list what is
// under `Kuraa`, make a folder inside it, add a document inside it, read a
// document inside it. Nothing that moves, renames, changes or deletes is
// reachable: `Cloud` is the part of rmapi-js this file is given, and nothing else
// of the component holds a client.
//
// Every call has a time limit: rmapi-js's listing of a large library sometimes
// never finishes (the spike: one run in three), and its requests have no time
// limit of their own. A listing, which changes nothing, is tried again; adding,
// which might have gone through, is not.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CollectionEntry, DocumentEntry, Entry, ItemRef, remarkable } from 'rmapi-js';
import type { SentItem } from '@kuraa/run-kit';

/** rmapi-js's client (its class is not exported by name). */
export type Remarkable = Awaited<ReturnType<typeof remarkable>>;

/** What of rmapi-js the folder uses: reading, making a folder, adding a document. No call that changes or removes. */
export type Cloud = Pick<Remarkable, 'listItems' | 'putFolder' | 'putPdf' | 'putEpub' | 'getPdf' | 'getEpub'>;

/** The folder at the top of the library Kuraa keeps to. */
export const TOP = 'Kuraa';

export interface Limits {
  /** The longest a listing may take before it is tried again. */
  listMs: number;
  /** The longest adding a document or a folder, or reading one, may take. */
  callMs: number;
  /** How many times a listing is tried. */
  tries: number;
}

export const LIMITS: Limits = { listMs: 45_000, callMs: 120_000, tries: 3 };

export class TimedOut extends Error {}

/** `p`, or a TimedOut after `ms` (whose timer also keeps the process waiting for it). */
async function within<T>(ms: number, what: string, p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimedOut(`reMarkable’s cloud did not answer ${what} in ${Math.round(ms / 1000)} seconds.`)), ms);
  });
  try {
    return await Promise.race([p, limit]);
  } finally {
    clearTimeout(timer);
  }
}

const isFolder = (e: Entry): e is CollectionEntry => e.type === 'CollectionType';
const isDocument = (e: Entry): e is DocumentEntry => e.type === 'DocumentType';

/** The folder's ids, remembered on this computer (in the component's own folder there) so they need not be looked for each time. */
interface Remembered { top?: string }

export class KuraaFolder {
  constructor(private readonly cloud: Cloud, private readonly cacheDir: string, private readonly limits: Limits = LIMITS) {}

  private async remembered(): Promise<Remembered> {
    try {
      return JSON.parse(await readFile(join(this.cacheDir, 'folder.json'), 'utf8')) as Remembered;
    } catch {
      return {};
    }
  }

  private async remember(r: Remembered): Promise<void> {
    await writeFile(join(this.cacheDir, 'folder.json'), JSON.stringify(r));
  }

  /** Every item in the library: tried again where it does not finish (a fresh listing then). */
  private async list(refresh = false): Promise<Entry[]> {
    let last: Error | null = null;
    for (let i = 0; i < this.limits.tries; i++) {
      try {
        return await within(this.limits.listMs, 'with the list of your documents', this.cloud.listItems(refresh || i > 0));
      } catch (e) {
        last = e as Error;
        if (!(e instanceof TimedOut)) throw e;
      }
    }
    throw last!;
  }

  /** The top folder, if it is there (not in the trash). */
  private top(items: Entry[], id?: string): CollectionEntry | undefined {
    const live = items.filter((e): e is CollectionEntry => isFolder(e) && e.parent !== 'trash');
    return (id ? live.find((e) => e.id === id && !e.parent) : undefined) ?? live.find((e) => !e.parent && e.visibleName === TOP);
  }

  /** The folders below the top one an item is in, by name; null if it is not under it. */
  private pathOf(items: Entry[], top: string, parent: string | undefined): string[] | null {
    const names: string[] = [];
    for (let at = parent, n = 0; at && n < 64; n++) {
      if (at === top) return names.reverse();
      const f = items.find((e) => e.id === at);
      if (!f || !isFolder(f)) return null;
      names.push(f.visibleName);
      at = f.parent;
    }
    return null;
  }

  /** The folder `path` below the top one, made where it is not there (and the top one too). */
  private async folder(path: string[]): Promise<string> {
    let items = await this.list();
    const r = await this.remembered();
    let top = this.top(items, r.top)?.id;
    if (!top) {
      top = (await within(this.limits.callMs, 'when making the Kuraa folder', this.cloud.putFolder(TOP, { parent: '' }))).id;
      items = await this.list(true);
    }
    if (r.top !== top) await this.remember({ ...r, top });
    let at = top;
    for (const name of path) {
      const found = items.find((e) => isFolder(e) && e.parent === at && e.visibleName === name);
      at = found ? found.id : (await within(this.limits.callMs, `when making the folder ${name}`, this.cloud.putFolder(name, { parent: at }))).id;
    }
    return at;
  }

  /** Add a document in `path` below the top folder. Never replaces: a name already there is another document. */
  async add(bytes: Uint8Array, format: 'pdf' | 'epub', name: string, path: string[]): Promise<SentItem> {
    const parent = await this.folder(path);
    const what = `when adding ${name}`;
    const ref: ItemRef = format === 'pdf'
      ? await within(this.limits.callMs, what, this.cloud.putPdf(name, bytes, { parent }))
      : await within(this.limits.callMs, what, this.cloud.putEpub(name, bytes, { parent }));
    return { id: ref.id, version: ref.hash, name, folder: path };
  }

  /** The documents under the top folder, each with the folders below it it is in. */
  async documents(): Promise<(SentItem & { format: 'pdf' | 'epub' | 'notebook' })[]> {
    const items = await this.list(true);
    const top = this.top(items, (await this.remembered()).top);
    if (!top) return [];
    const out: (SentItem & { format: 'pdf' | 'epub' | 'notebook' })[] = [];
    for (const e of items) {
      if (!isDocument(e)) continue;
      const folder = this.pathOf(items, top.id, e.parent);
      if (folder) out.push({ id: e.id, version: e.hash, name: e.visibleName, folder, format: e.fileType });
    }
    return out;
  }

  /** A document's file, as sent; only one under the top folder. */
  async file(item: SentItem): Promise<Uint8Array> {
    const doc = (await this.documents()).find((d) => d.id === item.id);
    if (!doc) throw new Error(`${item.name} is no longer in the Kuraa folder on your reMarkable.`);
    if (doc.format === 'notebook') throw new Error(`${item.name} is a notebook, not a document Kuraa sent.`);
    const ref = { id: doc.id, hash: doc.version };
    return within(this.limits.callMs, `with ${doc.name}`, doc.format === 'pdf' ? this.cloud.getPdf(ref) : this.cloud.getEpub(ref));
  }
}
