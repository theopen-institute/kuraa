// The system's search (0391, step 3: the platform's `searchIndex`), kept in step with the person's workspaces on this
// device (0629: `kuraa.workspaces`): each document of each given to the system's own index (Spotlight, through
// CoreSpotlight on a Mac and an iPhone), by its title, a line under it, and its words, so that searching the device
// finds it and a click opens it in Kuraa. Read from each workspace's index (0196): a document is read again only where
// the index says it changed, and given again only where what is given changed; one gone is taken out, a workspace off
// the list too.
//
// What was given is kept on this device beside the person's own things (the part's `kept`: each workspace's documents,
// by path, with the index's stamp and a hash of what was given). Where that is gone or from another version, the
// system's index of this person's is cleared and everything given again: what it has is never left unknown. Whose the
// documents are (0479) is the core's to say: the index it is given gives each as its person's.
import { createHash } from 'node:crypto';
import type { Kept, WorkspaceHere, WorkspacesService } from '@kuraa-writer/host-kit';
import type { SearchIndexService, SearchItem } from '@kuraa-writer/platform-kit';

/** What the record's form is: another, and everything is given again. */
const RECORD_VERSION = 1;
/** The most of a document's words given: the start of a long one is what a search is likely to find it by. */
export const MOST_TEXT = 100_000;
/** The most of the line under its title. */
const MOST_LINE = 160;
/** Documents given at once, and the most of their words in one call. */
const BATCH = 50;
const BATCH_TEXT = 2_000_000;

/** What was given of a workspace's: its name (in each document's line), and each document's stamp and hash. */
interface Given {
  name: string;
  items: { [path: string]: [stamp: string, hash: string] };
}

interface Record {
  version: number;
  workspaces: { [id: string]: Given };
}

/** The record as read: null where there is none, or none of this version. */
export function recordOf(value: unknown): Record | null {
  const o = value as Partial<Record> | null;
  if (!o || typeof o !== 'object' || o.version !== RECORD_VERSION || !o.workspaces || typeof o.workspaces !== 'object') return null;
  return { version: RECORD_VERSION, workspaces: o.workspaces };
}

/** A document's words in one line, at most `most` characters, cut at a word. */
function oneLine(text: string, most: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= most) return line;
  const cut = line.slice(0, most);
  const space = cut.lastIndexOf(' ');
  return `${(space > most / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** A path's last name, without its extension. */
function bareName(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * What the system's search is given of a document: its title (else its file's name), the workspace's name and how it
 * starts under it, and its words.
 */
export function searchItem(workspace: { id: string; name: string }, path: string, title: string | null, text: string): SearchItem {
  const name = title?.trim() || bareName(path);
  let words = text.trim();
  // The title again at its start is not how it starts.
  if (title && words.startsWith(title.trim())) words = words.slice(title.trim().length).trimStart();
  const start = oneLine(words, MOST_LINE);
  return {
    workspace: workspace.id,
    path,
    title: name,
    description: start ? `${workspace.name} · ${start}` : workspace.name,
    text: text.length > MOST_TEXT ? text.slice(0, MOST_TEXT) : text,
  };
}

const hashOf = (item: SearchItem) => createHash('sha1').update(JSON.stringify(item)).digest('hex');

/**
 * What was given of the person's taken out of the system's search, it being off for them (1000 R7): nothing asked where
 * there is no record, as nothing was given or all is out. The record is first made one that says nothing is known, so
 * that where the search cannot be cleared now (thrown) it is asked again, and where it is on again meanwhile everything
 * is given again. Left where the device offers no search now.
 */
export async function takeOut(index: SearchIndexService | null, kept: Kept): Promise<void> {
  if (!index || (await kept.read()) === null) return;
  await kept.setJson({ version: 0 });
  await index.clear();
  await kept.remove();
}

/** The system's search, kept in step with the person's workspaces here. */
export class SystemSearch {
  private record: Record | null = null;
  /** The person left the device (ended): nothing more given or kept. */
  private ended = false;
  /** Its part closing: nothing more given, what was given already kept in the record. */
  private stopped = false;
  /** One round at a time. */
  private busy: Promise<void> | null = null;

  constructor(
    private readonly o: {
      /** The system's index, as the core gives it now: none while the device offers none. */
      index: () => SearchIndexService | null;
      workspaces: WorkspacesService;
      /** Where the record is kept. */
      kept: Kept;
      log: (m: string) => void;
    },
  ) {}

  private async load(index: SearchIndexService): Promise<Record> {
    if (this.record) return this.record;
    this.record = recordOf(await this.o.kept.json().catch(() => null));
    if (!this.record) {
      // Nothing known of what the system has of this person's: none of it kept.
      await index.clear();
      this.record = { version: RECORD_VERSION, workspaces: {} };
      await this.save();
    }
    return this.record;
  }

  private async save(): Promise<void> {
    if (this.record && !this.ended) await this.o.kept.setJson(this.record as never);
  }

  /**
   * One round: each workspace open brought in step, then those no longer on the list taken out. One at a time: a
   * round asked for while one runs is that one. Nothing where there is no index to give to.
   */
  keep(): Promise<void> {
    if (this.ended || this.stopped) return Promise.resolve();
    if (this.busy) return this.busy;
    const run = (async () => {
      const index = this.o.index();
      if (!index) return;
      const record = await this.load(index);
      const listed = await this.o.workspaces.list();
      for (const ws of listed.filter((w) => w.open)) {
        if (this.ended || this.stopped) return;
        try {
          await this.keepOne(index, record, ws);
        } catch (e) {
          this.o.log(`[${ws.id}] the system's search could not be brought in step: ${(e as Error).message}`);
        }
      }
      const here = new Set(listed.map((w) => w.id));
      for (const id of Object.keys(record.workspaces)) if (!here.has(id)) await this.forgetIn(index, record, id);
    })().finally(() => {
      this.busy = null;
    });
    this.busy = run;
    return run;
  }

  /** A workspace's documents taken out of the system's search: it is off the list. */
  async forget(id: string): Promise<void> {
    const index = this.o.index();
    if (this.ended || !index) return;
    await this.forgetIn(index, await this.load(index), id);
  }

  private async forgetIn(index: SearchIndexService, record: Record, id: string): Promise<void> {
    if (this.ended || !record.workspaces[id]) return;
    await index.forget(id);
    delete record.workspaces[id];
    await this.save();
  }

  /**
   * Its person leaving the device (0402): nothing more given or kept from now on, its record taken away (the core takes
   * what the system has of theirs out), a round under way meanwhile writing nothing.
   */
  async end(): Promise<void> {
    this.ended = true;
    await this.busy?.catch(() => undefined);
    this.record = null;
    await this.o.kept.remove();
  }

  /** Its part closing: nothing more given, a round under way waited for; what was given stays, its record saying it. */
  async stop(): Promise<void> {
    this.stopped = true;
    await this.busy?.catch(() => undefined);
  }

  private async keepOne(index: SearchIndexService, record: Record, ws: WorkspaceHere): Promise<void> {
    const docs = await this.o.workspaces.documents(ws.id);
    const was = record.workspaces[ws.id];
    // Renamed: every document's line says it, so each is given again.
    const given: Given = was && was.name === ws.name ? was : { name: ws.name, items: {} };
    const before = { ...(was?.items ?? {}) };
    const now: Given['items'] = {};
    let changed = given !== was;
    let batch: { item: SearchItem; stamp: string; hash: string }[] = [];
    let size = 0;
    const send = async () => {
      if (!batch.length || this.ended || this.stopped) return;
      await index.put(batch.map((b) => b.item));
      for (const b of batch) now[b.item.path] = [b.stamp, b.hash];
      batch = [];
      size = 0;
      changed = true;
    };
    for (const doc of docs) {
      if (this.stopped) break;
      const had = given.items[doc.path];
      if (had && had[0] === doc.stamp) {
        now[doc.path] = had;
        continue;
      }
      const text = await this.o.workspaces.words(ws.id, doc.path);
      if (text === null) continue;
      const item = searchItem(ws, doc.path, doc.title, text);
      const hash = hashOf(item);
      if (had && had[1] === hash) {
        // Its stamp changed (its room closed, its file touched), not what is given.
        now[doc.path] = [doc.stamp, hash];
        changed = true;
        continue;
      }
      batch.push({ item, stamp: doc.stamp, hash });
      size += item.text?.length ?? 0;
      if (batch.length >= BATCH || size >= BATCH_TEXT) await send();
    }
    await send();
    if (this.ended) return;
    if (this.stopped) {
      // Cut short: what was given of it kept with what was known, by the name that was given.
      if (Object.keys(now).length) {
        record.workspaces[ws.id] = { name: was?.name ?? ws.name, items: { ...before, ...now } };
        await this.save();
      }
      return;
    }
    const gone = Object.keys(before).filter((p) => !now[p]);
    if (gone.length) {
      await index.remove(ws.id, gone);
      changed = true;
    }
    if (!changed) return;
    record.workspaces[ws.id] = { name: ws.name, items: now };
    await this.save();
  }
}
