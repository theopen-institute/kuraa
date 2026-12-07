// pandoc and Typst run on files handed to them, in memory (0300): what a host that runs no WebAssembly itself (an
// iPhone's) hands to somewhere that does (the app's sealed render page), and what that runs. Nothing of Node's here,
// so the page can have it as it is: pandoc.wasm under WASI (browser_wasi_shim) with /work and /out made of the job's
// files and nothing else, no environment and no network; Typst (typst.ts) given the job's files and its fonts by the
// same access model as typst.ts's own run (typst.ts), and no package.
import { ConsoleStdout, Directory, File, OpenFile, PreopenDirectory, WASI, wasi as defs, type Inode } from '@bjorn3/browser_wasi_shim';
import type { JobFiles, ProgramJob, ProgramRun } from '@kuraa-writer/run-kit';

/** The folders a job's files may be in, as the program sees them (/work, /out). */
const TOPS = ['work', 'out'] as const;

/** A job's path, if it is one: in work/ or out/, no part empty, '.' or '..'. */
export function jobPath(path: string): string | null {
  const parts = path.split('/');
  if (parts.length < 2 || !(TOPS as readonly string[]).includes(parts[0]!)) return null;
  if (parts.some((p) => p === '' || p === '.' || p === '..' || p.includes('\0'))) return null;
  return path;
}

// A file written a piece at a time (pandoc writes a book 8 KB at once) grows by doubling, not by each piece: the shim's
// own copies the whole file on every write.
function grow(file: File, end: number): void {
  const data = file.data;
  if (end <= data.byteLength) return;
  const buffer = data.buffer;
  // Its spare room, beyond its length, only ever written as it grows into it: zeros until then.
  if (data.byteOffset === 0 && buffer instanceof ArrayBuffer && buffer.byteLength >= end) {
    file.data = new Uint8Array(buffer, 0, end);
    return;
  }
  const next = new Uint8Array(Math.max(end, data.byteLength * 2, 64 * 1024));
  next.set(data);
  file.data = next.subarray(0, end);
}
OpenFile.prototype.fd_write = function fd_write(this: OpenFile, data: Uint8Array) {
  if (this.file.readonly) return { ret: defs.ERRNO_BADF, nwritten: 0 };
  const at = Number(this.file_pos);
  grow(this.file, at + data.byteLength);
  this.file.data.set(data, at);
  this.file_pos += BigInt(data.byteLength);
  return { ret: defs.ERRNO_SUCCESS, nwritten: data.byteLength };
};
OpenFile.prototype.fd_pwrite = function fd_pwrite(this: OpenFile, data: Uint8Array, offset: bigint) {
  if (this.file.readonly) return { ret: defs.ERRNO_BADF, nwritten: 0 };
  const at = Number(offset);
  grow(this.file, at + data.byteLength);
  this.file.data.set(data, at);
  return { ret: defs.ERRNO_SUCCESS, nwritten: data.byteLength };
};

type Tree = Map<string, Tree | Uint8Array>;

/** The job's files under one of its folders, as the shim's directories (built from the leaves up, as it needs). */
function folder(files: JobFiles, top: string): Map<string, Inode> {
  const root: Tree = new Map();
  for (const [path, bytes] of Object.entries(files)) {
    if (!jobPath(path)) throw new Error(`Not a path a program is given: ${path}`);
    const parts = path.split('/');
    if (parts[0] !== top) continue;
    let at = root;
    for (const part of parts.slice(1, -1)) {
      let next = at.get(part);
      if (!(next instanceof Map)) at.set(part, (next = new Map()));
      at = next;
    }
    at.set(parts.at(-1)!, bytes);
  }
  const inodes = (t: Tree): Map<string, Inode> => new Map([...t].map(([name, v]) => [name, v instanceof Map ? new Directory(inodes(v)) : new File(v)]));
  return inodes(root);
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** What a program wrote: each file under its folders it made, or changed from what it was given. */
function written(given: JobFiles, folders: Record<string, Map<string, Inode>>): JobFiles {
  const out: JobFiles = {};
  const walk = (contents: Map<string, Inode>, at: string) => {
    for (const [name, inode] of contents) {
      const path = `${at}/${name}`;
      if (inode instanceof Directory) walk(inode.contents, path);
      else if (inode instanceof File) {
        const was = given[path];
        if (!was || !same(was, inode.data)) out[path] = inode.data.slice();
      }
    }
  };
  for (const [top, contents] of Object.entries(folders)) walk(contents, top);
  return out;
}

/** What a program prints, as text (each stream decoded on its own, a character split between writes kept whole). */
function printed(said: string[]): ConsoleStdout {
  const dec = new TextDecoder();
  return new ConsoleStdout((b) => said.push(dec.decode(b, { stream: true })));
}

/** pandoc (`module`, pandoc.wasm compiled) run on a job: its arguments, seeing /work and /out alone, nothing to read on its input. */
export async function pandocJob(module: WebAssembly.Module, job: ProgramJob): Promise<ProgramRun> {
  const folders = { work: folder(job.files, 'work'), out: folder(job.files, 'out') };
  const said: string[] = [];
  const wasi = new WASI(['pandoc', ...job.args], [], [
    new OpenFile(new File([], { readonly: true })),
    printed(said),
    printed(said),
    new PreopenDirectory('/work', folders.work),
    new PreopenDirectory('/out', folders.out),
  ], { debug: false });
  let code = 1;
  try {
    const instance = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: wasi.wasiImport as WebAssembly.ModuleImports });
    code = wasi.start(instance as unknown as Parameters<WASI['start']>[0]);
  } catch (e) {
    said.push(`\n${(e as Error)?.message ?? String(e)}\n`);
  }
  return { code, files: written(job.files, folders), said: said.join('') };
}

/** typst.ts's glue as a job drives it: initialised with its module (initSync) before the first. */
export interface TypstGlue {
  TypstCompilerBuilder: new () => {
    set_access_model(context: unknown, mtime: (p: string) => number, isFile: (p: string) => boolean, realPath: (p: string) => string, readAll: (p: string) => Uint8Array): Promise<void> | void;
    set_package_registry(context: unknown, resolve: () => never): Promise<void> | void;
    add_raw_font(bytes: Uint8Array): Promise<void>;
    build(): Promise<{ add_source(path: string, source: string): boolean; compile(main: string, inputs: unknown[], format: 'pdf', diagnostics: number): { result?: Uint8Array } }>;
  };
}

/**
 * Typst run on a job: `args[0]` (/out/document.typ, among its files) compiled to a PDF beside it, Typst given the job's
 * files at their paths (/work/…) and these fonts, nothing else, and no package. What it says when it fails is its
 * diagnostics, as typst.ts gives them (`error`).
 */
export async function typstJob(glue: TypstGlue, fonts: Uint8Array[], job: ProgramJob): Promise<ProgramRun> {
  const main = job.args[0] ?? '';
  const mainPath = jobPath(main.replace(/^\//, ''));
  if (!mainPath || !mainPath.endsWith('.typ') || !job.files[mainPath]) return { code: 2, files: {}, said: '', error: `Typst is given no ${main || 'file'} to compile.` };
  const files = new Map<string, Uint8Array>();
  for (const [path, bytes] of Object.entries(job.files)) {
    if (!jobPath(path)) throw new Error(`Not a path a program is given: ${path}`);
    if (path !== mainPath) files.set(`/${path}`, bytes);
  }
  try {
    const builder = new glue.TypstCompilerBuilder();
    // The only files it can have: the job's, by path; nothing else exists.
    await builder.set_access_model({}, (p) => (files.has(p) ? 1 : 0), (p) => files.has(p), (p) => p, (p) => {
      const f = files.get(p);
      if (!f) throw new Error(`not found: ${p}`);
      return f;
    });
    // No packages: none is fetched or read.
    await builder.set_package_registry({}, () => {
      throw new Error('packages are not available when rendering here');
    });
    // Its own fonts, then those a style brings (0470), copied in by the render beside the document's files.
    const own = Object.entries(job.files).filter(([p]) => /^work\/fonts\/[^/]+\.(otf|ttf|ttc)$/i.test(p)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, b]) => b);
    await Promise.all([...fonts, ...own].map((f) => builder.add_raw_font(f)));
    const compiler = await builder.build();
    compiler.add_source(`/${mainPath}`, new TextDecoder().decode(job.files[mainPath]));
    const r = compiler.compile(`/${mainPath}`, [], 'pdf', 1);
    if (!r.result) return { code: 1, files: {}, said: '', error: 'Typst made no PDF.' };
    return { code: 0, files: { [mainPath.replace(/\.typ$/, '.pdf')]: r.result }, said: '' };
  } catch (e) {
    return { code: 1, files: {}, said: '', error: String((e as Error)?.message ?? e) };
  }
}
