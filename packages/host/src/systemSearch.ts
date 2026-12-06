// The system's search (0391, step 3: the platform's `searchIndex`): each document of each workspace this device holds
// given to the system's own index (Spotlight, through CoreSpotlight on a Mac and an iPhone), by its title, a line under
// it, and its words, so that searching the device finds it and a click opens it in Kuraa. Fed from the workspace's
// index (0196), on the hub's clock (paced by the device's budget): a document is read again only where the index says
// it changed, and given again only where what is given changed; one gone is taken out, a workspace off the list too.
//
// What was given is kept beside the hub's list of workspaces (`.kuraa-system-search.json`: each workspace's documents,
// by path, with the index's stamp and a hash of what was given). Where that is gone or from another version, the
// system's index of Kuraa's is cleared and everything given again: what it has is never left unknown.
import { readFile, rm } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { readWorkspaceFile } from '@kuraa-writer/run-kit/node';
import type { SearchIndexService, SearchItem } from '@kuraa-writer/feature-kit/platform';
import { hashing } from './crypto.js';
import { writeAtomic } from './files.js';
import type { Host } from './host.js';

/** What the record's form is: another, and everything is given again. */
const RECORD_VERSION = 1;
/** The most of a document's words given: the start of a long one is what a search is likely to find it by. */
export const MOST_TEXT = 100_000;
/** The most of a file read for its words, as the workspace's index reads it. */
const MOST_READ = 4 * 1024 * 1024;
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
  /**
   * Whose documents the system's index holds, on a device several people use (0402): their folder. Absent: the first
   * person's (`''`), as every record before.
   */
  owner?: string;
  workspaces: { [id: string]: Given };
}

/** A workspace, as the hub has it open. */
export interface SearchedWorkspace {
  id: string;
  name: string;
  host: Pick<Host, 'workspaceIndex' | 'typeFor' | 'liveTextOf' | 'dir' | 'log'>;
}

/** The record as read: null where there is none, or none of this version. */
export function recordOf(text: string | null): Record | null {
  if (text === null) return null;
  try {
    const o = JSON.parse(text) as Partial<Record>;
    if (o?.version !== RECORD_VERSION || !o.workspaces || typeof o.workspaces !== 'object') return null;
    return { version: RECORD_VERSION, ...(typeof o.owner === 'string' && o.owner ? { owner: o.owner } : {}), workspaces: o.workspaces };
  } catch {
    return null;
  }
}

/** A document's words in one line, at most `most` characters, cut at a word. */
function oneLine(text: string, most: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= most) return line;
  const cut = line.slice(0, most);
  const space = cut.lastIndexOf(' ');
  return `${(space > most / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * What the system's search is given of a document: its title (else its file's name), the workspace's name and how it
 * starts under it, and its words.
 */
export function searchItem(workspace: { id: string; name: string }, path: string, title: string | null, text: string): SearchItem {
  const name = title?.trim() || basename(path, extname(path));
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

const hashOf = (item: SearchItem) => hashing('sha1').update(JSON.stringify(item)).digest('hex');

/** The system's search, kept in step with the workspaces open here. */
export class SystemSearch {
  private record: Record | null = null;
  /** Cleared for good (clearAll): nothing more given or kept. */
  private ended = false;
  private loaded = false;
  /** One round at a time. */
  private busy: Promise<void> | null = null;

  constructor(
    private readonly o: {
      index: SearchIndexService;
      /** Where the record is kept. */
      file: string;
      /** Whose hub this is, on a device several people use (0402): their folder; '' (or none) for the first person. */
      owner?: string;
      log: (m: string) => void;
    },
  ) {}

  private async load(): Promise<Record> {
    if (this.record) return this.record;
    if (!this.loaded) {
      this.loaded = true;
      this.record = recordOf(await readFile(this.o.file, 'utf8').catch(() => null));
      // Someone else's documents (0402: the last person signed in on this device): none of them left for this one.
      if (this.record && (this.record.owner ?? '') !== (this.o.owner ?? '')) this.record = null;
    }
    if (!this.record) {
      // Nothing known of what the system has of Kuraa's, or not this person's: none of it kept.
      await this.o.index.clear();
      this.record = { version: RECORD_VERSION, ...(this.o.owner ? { owner: this.o.owner } : {}), workspaces: {} };
      await this.save();
    }
    return this.record;
  }

  private async save(): Promise<void> {
    if (this.record && !this.ended) await writeAtomic(this.o.file, JSON.stringify(this.record));
  }

  /**
   * One round: each workspace open brought in step, then those no longer on the list (`listed`, by id) taken out.
   * One at a time: a round asked for while one runs is that one.
   */
  keep(open: SearchedWorkspace[], listed: string[]): Promise<void> {
    if (this.ended) return Promise.resolve();
    if (this.busy) return this.busy;
    const run = (async () => {
      const record = await this.load();
      for (const ws of open) {
        try {
          await this.keepOne(record, ws);
        } catch (e) {
          this.o.log(`[${ws.id}] the system's search could not be brought in step: ${(e as Error).message}`);
        }
      }
      const here = new Set(listed);
      for (const id of Object.keys(record.workspaces)) if (!here.has(id)) await this.forget(id);
    })().finally(() => {
      this.busy = null;
    });
    this.busy = run;
    return run;
  }

  /**
   * Everything of Kuraa's taken out of the system's search, its record with it, and nothing given or kept from now on
   * (0402: its person leaving the device): a round or a workspace's forgetting under way meanwhile writes nothing.
   */
  async clearAll(): Promise<void> {
    this.ended = true;
    await this.busy?.catch(() => undefined);
    await this.o.index.clear();
    this.record = null;
    await rm(this.o.file, { force: true });
  }

  /** A workspace's documents taken out of the system's search: it is off the list. */
  async forget(id: string): Promise<void> {
    if (this.ended) return;
    const record = await this.load();
    if (!record.workspaces[id]) return;
    await this.o.index.forget(id);
    delete record.workspaces[id];
    await this.save();
  }

  private async keepOne(record: Record, ws: SearchedWorkspace): Promise<void> {
    const docs = await ws.host.workspaceIndex.documents();
    const was = record.workspaces[ws.id];
    // Renamed: every document's line says it, so each is given again.
    const given: Given = was && was.name === ws.name ? was : { name: ws.name, items: {} };
    const before = { ...(was?.items ?? {}) };
    const now: Given['items'] = {};
    let changed = given !== was;
    let batch: { item: SearchItem; stamp: string; hash: string }[] = [];
    let size = 0;
    const send = async () => {
      if (!batch.length) return;
      await this.o.index.put(batch.map((b) => b.item));
      for (const b of batch) now[b.item.path] = [b.stamp, b.hash];
      batch = [];
      size = 0;
      changed = true;
    };
    for (const doc of docs) {
      const stamp = ws.host.workspaceIndex.stampOf(doc.path);
      if (stamp === undefined) continue;
      const had = given.items[doc.path];
      if (had && had[0] === stamp) {
        now[doc.path] = had;
        continue;
      }
      const text = await this.wordsOf(ws, doc.path);
      if (text === null) continue;
      const item = searchItem(ws, doc.path, doc.title, text);
      const hash = hashOf(item);
      if (had && had[1] === hash) {
        // Its stamp changed (its room closed, its file touched), not what is given.
        now[doc.path] = [stamp, hash];
        changed = true;
        continue;
      }
      batch.push({ item, stamp, hash });
      size += item.text?.length ?? 0;
      if (batch.length >= BATCH || size >= BATCH_TEXT) await send();
    }
    await send();
    const gone = Object.keys(before).filter((p) => !now[p]);
    if (gone.length) {
      await this.o.index.remove(ws.id, gone);
      changed = true;
    }
    if (!changed) return;
    record.workspaces[ws.id] = { name: ws.name, items: now };
    await this.save();
  }

  /** A document's words, as its type reads them; null where it cannot be read. */
  private async wordsOf(ws: SearchedWorkspace, path: string): Promise<string | null> {
    const type = ws.host.typeFor(path);
    if (!type) return null;
    let text = await ws.host.liveTextOf(path);
    if (text === undefined) {
      const bytes = await readWorkspaceFile(ws.host.dir, path).catch(() => null);
      if (!bytes) return null;
      // One too large to read whole is found by its title alone, as the workspace's index lists it.
      if (bytes.length > MOST_READ) return '';
      text = bytes.toString('utf8');
    }
    try {
      const doc = type.parse(text).doc;
      return doc.textBetween(0, doc.content.size, '\n', ' ');
    } catch {
      return text;
    }
  }
}
