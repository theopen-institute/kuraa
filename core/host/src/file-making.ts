// Files made by the app (0097, 0109, 0116, 0136, 0182): new files, all or none, each in the space of who reads its
// folder, with the header fields features give a new document; a document's own files made as they are now; and a
// file converted into Markdown to import it.
import { randomBytes } from './base/crypto.js';
import { mkdir, readdir, readFile, rm, rmdir, writeFile as writeFileAsync } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { filesFolderOf, isOwnFileName } from '@kuraa-writer/kernel';
import type { PresenceUser } from '@kuraa-writer/session/server';
import type { ConvertedFile } from '@kuraa-writer/host-kit';
import { creditFor } from './committer.js';
import { copiedTrailer, splitTrailer } from './history.js';
import { HttpError } from './base/errors.js';
import { SLOW_MS, type Turn } from './base/serial.js';
import { absent, exists, present, readBytesIfThere, unportablePath, writeAtomic } from './base/files.js';
import type { HostPorts } from './host-ports.js';
import { readOutput } from './renders.js';
import { imageAsKept } from './image-check.js';
import { inState, stateDirIn } from './base/stateFolder.js';


/** The files the app makes. */
export class FileMaking {
  constructor(private readonly host: Pick<HostPorts, 'options' | 'resolvePath' | 'peers' | 'log' | 'features' | 'typeFor' | 'serial' | 'runner' | 'requireWritable' | 'relPath' | 'git' | 'dir' | 'spaceForNewFile' | 'filesOfDocument' | 'filesChanged' | 'commitPaths' | 'commitIntoSpace' | 'makeFiles' | 'placeNew' | 'shown' | 'documentIds'>) {}

  /**
   * New files, all or none, in one commit for each space they go into (0116:
   * importing): documents, folders' orders, images and other files. Each must
   * be new (nothing overwritten), portable, and somewhere this host's person
   * may write; an image is kept without its details (0108: its format's `clean`, 0630), and
   * one whose details could not be found, or that no format here cleans, is left out, said in `skipped`.
   * `space`: the one a file goes into where its folder puts it in none (1111: a copy, read by those its original is).
   */
  async createFiles(files: { path: string; text?: string; bytes?: Uint8Array; copiedFrom?: string; split?: true; space?: string | null }[], o: { message: string; by?: PresenceUser | null; asIs?: boolean }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }> {
    if (!files.length) return { created: [], skipped: [] };
    const started = Date.now();
    const seen = new Set<string>();
    const ready: { path: string; abs: string; data: string | Uint8Array; copiedFrom?: string; split?: true; space: string | null }[] = [];
    const skipped: { path: string; why: string }[] = [];
    for (const f of files) {
      const path = this.host.relPath(f.path);
      const why = unportablePath(path);
      if (why) throw new HttpError(400, why);
      if (seen.has(path.toLowerCase())) throw new HttpError(400, `${path} is named twice`);
      seen.add(path.toLowerCase());
      const abs = this.host.resolvePath(path);
      if (await exists(abs)) throw new HttpError(409, `${path} is there already: nothing was added`);
      if (this.host.peers && !(await this.host.peers.access(path)).canWrite) throw new HttpError(403, `You can’t add files to ${dirname(path) === '.' ? 'the top of the workspace' : dirname(path)}`);
      // A copy of a file of the workspace (0604): said in the commit, for what counts the words written.
      let copiedFrom: string | undefined;
      if (f.copiedFrom !== undefined) {
        copiedFrom = this.host.relPath(f.copiedFrom);
        if (unportablePath(copiedFrom) || copiedFrom === path || !(await exists(this.host.resolvePath(copiedFrom)))) throw new HttpError(400, `${f.copiedFrom}, which ${path} is said to copy, is not a file of the workspace`);
      }
      let data: string | Uint8Array = f.text ?? f.bytes ?? '';
      // An image, known by its bytes (0976), kept only cleaned (0108: image-check.ts); moved from another workspace
      // (0393), byte for byte, as it was kept there.
      if (f.bytes && !o.asIs) {
        const kept = imageAsKept(this.host.shown, path, f.bytes);
        if ('skip' in kept) {
          skipped.push({ path, why: kept.skip });
          continue;
        }
        data = kept.bytes;
      }
      ready.push({ path, abs, data, space: f.space ?? null, ...(copiedFrom ? { copiedFrom } : {}), ...(copiedFrom && f.split ? { split: true as const } : {}) });
    }
    // Made in a folder fewer read: into their space, never onto the workspace's own branch (0069).
    const bySpace = new Map<string | null, string[]>();
    for (const f of ready) {
      const space = (await this.host.spaceForNewFile(f.path)) ?? f.space;
      bySpace.set(space, [...(bySpace.get(space) ?? []), f.path]);
    }
    const by = creditFor(o.by);
    // A second or more in all: each part's time said (checked, waited for the queue, committed, placed).
    const checked = Date.now();
    let turn = 0;
    let done = 0;
    await this.host.serial(async (step) => {
      turn = Date.now();
      await this.host.requireWritable();
      await this.host.makeFiles(step, ready, async (committed) => {
        for (const [space, paths] of bySpace) {
          const copies = ready.filter((f) => f.copiedFrom && paths.includes(f.path)).flatMap((f) => [copiedTrailer(f.copiedFrom!, f.path), ...(f.split ? [splitTrailer(f.copiedFrom!, f.path)] : [])]);
          if (space) await this.host.commitIntoSpace(step, space, paths, o.message, by, copies);
          else await this.host.commitPaths(step, paths, o.message, by, copies);
          committed(paths);
        }
      });
      done = Date.now();
    });
    this.host.filesChanged(ready.map((f) => f.path), { rooms: true });
    // At the top of an arranged folder (0306): an import's folder, files dropped or added.
    await this.host.placeNew(ready.map((f) => f.path));
    const end = Date.now();
    if (end - started >= SLOW_MS) this.host.log(`slow: ${ready.length} new file${ready.length === 1 ? '' : 's'} in ${end - started} ms: checked ${checked - started}, waited for the queue ${turn - checked}, committed ${done - turn}, placed ${end - done}`);
    return { created: ready.map((f) => f.path), skipped };
  }

  /**
   * A folder's files made these (0471, step 4: a style imported from another workspace brought up to date), in one
   * commit: each written over the one there or new, those there not among them taken away. All or none: where one
   * cannot be written or the commit fails, the folder is as it was. Not a folder fewer read (0069), whose commits go
   * into a space of their own. Images kept without their details, as `createFiles` keeps them.
   */
  async replaceFolder(given: string, files: { path: string; text?: string; bytes?: Uint8Array }[], o: { message: string; by: PresenceUser | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }> {
    const folder = this.host.relPath(given).replace(/\/+$/, '');
    const bad = unportablePath(folder);
    if (bad || !folder || folder === '.') throw new HttpError(400, bad ?? `${given} is not a folder of the workspace`);
    const seen = new Set<string>();
    const ready: { path: string; abs: string; data: string | Uint8Array }[] = [];
    const skipped: { path: string; why: string }[] = [];
    for (const f of files) {
      const path = this.host.relPath(f.path);
      const why = unportablePath(path);
      if (why) throw new HttpError(400, why);
      if (!path.startsWith(`${folder}/`)) throw new HttpError(400, `${path} is not in ${folder}, whose files these replace`);
      if (seen.has(path.toLowerCase())) throw new HttpError(400, `${path} is named twice`);
      seen.add(path.toLowerCase());
      let data: string | Uint8Array = f.text ?? f.bytes ?? '';
      if (f.bytes) {
        const kept = imageAsKept(this.host.shown, path, f.bytes);
        if ('skip' in kept) {
          skipped.push({ path, why: kept.skip });
          continue;
        }
        data = kept.bytes;
      }
      ready.push({ path, abs: this.host.resolvePath(path), data });
    }
    if (this.host.peers) {
      if (!(await this.host.peers.access(folder)).canWrite) throw new HttpError(403, `You may not change ${folder}`);
      if ((await this.host.peers.spaceForNew(`${folder}/x`)) !== null) throw new HttpError(403, `Fewer people can read ${folder}, so its files can’t be replaced from here`);
    }
    const by = creditFor(o.by);
    const changed = await this.host.serial(async (turn) => {
      await this.host.requireWritable();
      const root = this.host.resolvePath(folder);
      const there = (await readdir(root, { recursive: true, withFileTypes: true }).catch((e) => absent(e, [])))
        .filter((e) => e.isFile() || e.isSymbolicLink())
        .map((e) => `${folder}/${join(e.parentPath, e.name).slice(root.length + 1).split('\\').join('/')}`);
      const keep = new Set(ready.map((f) => f.path));
      const gone = there.filter((p) => !keep.has(p));
      // What was there, to put back where it cannot all be done.
      const before = new Map<string, Buffer | null>();
      // Only a file not there is none: one that cannot be read refuses the whole, as putting back nothing would delete it (0832).
      for (const p of [...ready.map((f) => f.path), ...gone]) before.set(p, await readBytesIfThere(this.host.resolvePath(p, { link: 'self' })));
      const paths: string[] = [];
      try {
        for (const f of ready) {
          const data = typeof f.data === 'string' ? Buffer.from(f.data) : Buffer.from(f.data);
          const now = before.get(f.path);
          if (now && Buffer.compare(now, data) === 0) continue;
          await mkdir(dirname(f.abs), { recursive: true });
          await writeAtomic(f.abs, data);
          paths.push(f.path);
        }
        for (const p of gone) {
          await rm(this.host.resolvePath(p, { link: 'self' }), { force: true });
          paths.push(p);
        }
        if (paths.length) await this.host.commitPaths(turn, paths, o.message, by);
        return paths;
      } catch (e) {
        for (const p of paths) {
          const was = before.get(p);
          const abs = this.host.resolvePath(p, { link: 'self' });
          if (was) await writeAtomic(abs, was).catch(() => undefined);
          else await rm(abs, { force: true }).catch(() => undefined);
        }
        if (paths.length) await this.host.git.stage(paths).catch(() => undefined);
        throw e;
      }
    });
    if (changed.length) this.host.filesChanged(changed, { rooms: true });
    return { created: ready.map((f) => f.path), skipped };
  }

  /**
   * New files written and committed (`commit`), or none of them left (0136): each whole or not at all
   * (writeAtomic), and none where something is already; if one cannot be written, or the commit fails
   * (another program holds git), those written are taken away again, with the folders made for them
   * and what was staged of them. A file left written and uncommitted was nobody's to commit later,
   * and its name was taken ("File exists") when it was asked for again.
   */
  async makeFiles<T>(_turn: Turn, files: { path: string; abs: string; data: string | Uint8Array }[], commit: (committed: (paths: string[]) => void) => Promise<T>): Promise<T> {
    let written: string[] = [];
    const folders: string[] = [];
    // Where they go into several commits (a space's each), those in one already made stay.
    const committed = (paths: string[]) => {
      const done = new Set(paths.map((p) => this.host.resolvePath(p)));
      written = written.filter((abs) => !done.has(abs));
    };
    // A new document's header as the features in use would have it, with its id (0182, 1000 M6), in its first version:
    // two made together that come with one id each given their own.
    const taken = new Set<string>();
    const given: typeof files = [];
    for (const f of files) given.push(typeof f.data === 'string' ? { ...f, data: await this.withNewFields(f.path, f.data, taken) } : f);
    files = given;
    try {
      for (const f of files) {
        // Asked again here, in the queue: two asked for at once are not both made.
        if (present(f.abs)) throw new HttpError(409, `${f.path} is there already`);
        // The folders made for it: the first of them new (as mkdir says), and those under it.
        const first = await mkdir(dirname(f.abs), { recursive: true });
        for (let d = dirname(f.abs); first && d.length >= first.length && !folders.includes(d); d = dirname(d)) folders.push(d);
        await writeAtomic(f.abs, typeof f.data === 'string' ? f.data : Buffer.from(f.data));
        written.push(f.abs);
      }
      return await commit(committed);
    } catch (e) {
      for (const abs of written) await rm(abs, { force: true }).catch(() => undefined);
      // The deepest first; one that something else is in by now stays.
      for (const d of folders.sort((a, b) => b.length - a.length)) await rmdir(d).catch(() => undefined);
      // The index as it was, where the commit had staged them.
      const gone = files.filter((f) => written.includes(f.abs)).map((f) => f.path);
      if (gone.length) await this.host.git.stage(gone).catch(() => undefined);
      throw e;
    }
  }

  /**
   * A new file's text with the header fields a document is given as it is made (0182: its id, the core's, and the
   * features'); as it was for a file of a type without header fields, where none are given, or where its header cannot
   * be read as fields.
   */
  private async withNewFields(path: string, text: string, taken: Set<string>): Promise<string> {
    const header = this.host.typeFor(path)?.header;
    // Only into a header there is (a document made with its title, say): a plain Markdown file (a README) is never
    // given a header for them, which other places show (GitHub, as a table).
    const has = header?.read(text);
    if (!header || !has || !Object.keys(has).length) return text;
    const fields = await this.host.documentIds.newDocumentFields(path, text, taken);
    if (!Object.keys(fields).length) return text;
    try {
      return header.write(text, fields);
    } catch (e) {
      this.host.log(`could not give the new document ${path} its fields: ${(e as Error).message}`);
      return text;
    }
  }

  /**
   * A document's own files (0109) made these, and those in its folder not among them taken away (0191: a linked
   * notebook's drawings, the notebook's alone): each written whole, only where it differs, an image only cleaned. The
   * paths changed. Not committed here.
   */
  async replaceOwnFiles(_turn: Turn, doc: string, files: { name: string; data: Uint8Array }[]): Promise<string[]> {
    const folder = filesFolderOf(doc);
    // Names a component gives (a device's drawings): each in the document's folder, never another file of the workspace.
    const bad = files.find((f) => !isOwnFileName(f.name));
    if (bad) throw new HttpError(400, `${JSON.stringify(bad.name)} is not a name for one of ${doc}'s own files.`);
    const changed: string[] = [];
    const keep = new Set(files.map((f) => `${folder}/${f.name}`));
    for (const f of files) {
      const path = `${folder}/${f.name}`;
      const abs = this.host.resolvePath(path);
      // An image among them kept only cleaned, as every file the app adds (0108, 0976: image-check.ts); one that cannot
      // be is left out.
      const kept = imageAsKept(this.host.shown, path, f.data);
      if ('skip' in kept) {
        this.host.log(`${path} left out: ${kept.skip}`);
        continue;
      }
      const data = Buffer.from(kept.bytes);
      // eslint-disable-next-line kuraa/read-not-absent -- only skips a no-op check; writes anyway
      const now = await readFile(abs).catch(() => null);
      if (now && Buffer.compare(now, data) === 0) continue;
      await mkdir(dirname(abs), { recursive: true });
      await writeAtomic(abs, data);
      changed.push(path);
    }
    for (const path of await this.host.filesOfDocument(doc)) {
      if (keep.has(path)) continue;
      await rm(this.host.resolvePath(path, { link: 'self' }), { force: true });
      changed.push(path);
    }
    return changed;
  }

  /**
   * A file converted into Markdown (0116: importing) by a renderer that
   * converts its kind (pandoc.wasm: Word, RTF, …), in a scratch folder of its
   * own, given nothing of the workspace: the Markdown, and the media it held,
   * by the names the Markdown gives them. A refusal, in words, where nothing
   * here converts it or it could not be read.
   */
  async convertFile(name: string, bytes: Uint8Array, o: { comments?: boolean } = {}): Promise<ConvertedFile> {
    const ext = extname(name).toLowerCase();
    const renderer = this.host.runner.converterFor(ext);
    if (!renderer?.convert) return { ok: false, message: `${basename(name)}: nothing here converts ${ext || 'files of this kind'}.` };
    const scratch = inState(stateDirIn(await this.host.git.gitDir()), 'run', 'convert', randomBytes(8).toString('hex'));
    await mkdir(scratch, { recursive: true });
    try {
      const input = join(scratch, `in${ext}`);
      // eslint-disable-next-line kuraa/write-whole -- the converter's input, made afresh in a scratch folder of its own
      await writeFileAsync(input, bytes);
      const r = await renderer.convert({
        scratch, workspace: this.host.dir, read: async () => null, timeLimitMs: this.host.runner.renderTimeLimitMs, signal: new AbortController().signal,
        log: (m) => this.host.log(`${renderer.id} convert: ${m}`), status: () => {},
        ...(this.host.options.webAssembly ? { webAssembly: this.host.options.webAssembly } : {}),
      }, { input, ...(o.comments ? { comments: true } : {}) });
      if (!r.ok || r.markdown === undefined) return { ok: false, message: `${basename(name)}: ${r.message}` };
      const media: { name: string; bytes: Buffer }[] = [];
      for (const m of r.media ?? []) {
        const got = await readOutput(scratch, m.file);
        if (got) media.push({ name: m.name, bytes: got });
      }
      return { ok: true, markdown: r.markdown, media, ...(r.comments ? { comments: r.comments } : {}) };
    } finally {
      await rm(scratch, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
