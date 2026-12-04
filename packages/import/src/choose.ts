// What was chosen to import (0116), made into files with their places: a Word
// file, as it is; a Scrivener project (a folder, dropped or picked, or a .zip
// of one) as only what the import reads of it: its project file, its texts,
// synopses, notes, comments, project notes and research files. Not its snapshots, search indexes,
// backups, settings or Dropbox's conflicted copies. What is neither is offered to
// the kinds other components bring (0194: SOURCES), in their order, each saying
// whether it is one of its own and what of it to send.
import { unzipSync } from 'fflate';
import type { Contributed } from '@kuraa/feature-kit';
import type { PickedFile } from '@kuraa/feature-kit/platform';
import type { ImportSource, Offered, SourceEntry } from './contract.js';

export interface Chosen {
  kind: 'word' | 'scrivener' | 'source';
  /** For another component's kind: that component's id, and what one is called ('a Notion export'). */
  source?: string;
  label?: string;
  /** The file's or project's name, without its extension. */
  name: string;
  files: { path: string; bytes: () => Promise<Uint8Array> }[];
  /** A Scrivener project with snapshots (left out, and said so). */
  snapshots: boolean;
  /** Its size, to send. */
  size: number;
}

/** What was chosen, or why it cannot be imported as it is (a source's words), or null: nothing knows it. */
export type Choice = Chosen | { problem: string } | null;

/** The kinds other components bring, as the dialog is given them. */
export type Sources = readonly Contributed<ImportSource>[];

export const WORD = /\.(docx|odt|rtf|epub|html?)$/i;

/** Whether a path within a Scrivener project is one the import reads. */
export function scrivenerWants(path: string): boolean {
  if (/conflicted copy/i.test(path)) return false;
  if (!path.includes('/')) return /\.scrivx$/i.test(path);
  // Scrivener 2: texts, synopses, notes, research, and comments (.links).
  if (/^Files\/Docs\/[^/]+$/.test(path)) return !/\.(checksum|styles)$/i.test(path);
  // Scrivener 2's project notes.
  if (/^Files\/ProjectNotes\/[^/]+\.(xml|rtf)$/i.test(path)) return true;
  // Scrivener 3: texts, research, comments (content.comments), synopses, notes.
  return /^Files\/Data\/[^/]+\/(content\.(?!styles$)[^/]+|synopsis\.txt|notes\.rtf)$/i.test(path);
}

const stem = (name: string) => name.replace(/\.[^.]*$/, '');

/** A project's files (paths from inside the .scriv folder), as Chosen. */
export function scrivenerChosen(name: string, entries: SourceEntry[]): Chosen {
  const files = entries.filter((e) => scrivenerWants(e.path));
  return {
    kind: 'scrivener', name, files: files.map((e) => ({ path: e.path, bytes: e.bytes })),
    snapshots: entries.some((e) => e.path.startsWith('Snapshots/')),
    size: files.reduce((n, e) => n + e.size, 0),
  };
}

/** What was offered, put to each source in turn: the first that knows it. */
export async function fromSources(offered: Offered, sources: Sources): Promise<Choice> {
  for (const { from, value } of sources) {
    const r = await value.recognize(offered);
    if (!r) continue;
    if ('problem' in r) return { problem: r.problem };
    return {
      kind: 'source', source: from, label: value.label, name: r.name,
      files: r.files.map((f) => ({ path: f.path, bytes: f.bytes })),
      snapshots: false,
      size: r.files.reduce((n, f) => n + f.size, 0),
    };
  }
  return null;
}

const hasScrivx = (entries: SourceEntry[]) => entries.some((e) => !e.path.includes('/') && /\.scrivx$/i.test(e.path));

/** A folder's files (paths inside it): a Scrivener project, or what a source knows. */
async function fromEntries(name: string, entries: SourceEntry[], sources: Sources): Promise<Choice> {
  if (hasScrivx(entries)) return scrivenerChosen(name, entries);
  return fromSources({ name, from: 'folder', entries }, sources);
}

/** Files picked from a folder (their webkitRelativePath: Project.scriv/Files/…). */
export async function fromFolder(files: File[], sources: Sources = []): Promise<Choice> {
  const first = (files[0] as File & { webkitRelativePath?: string })?.webkitRelativePath ?? '';
  const top = first.split('/')[0] ?? '';
  const entries = files.map((f) => ({ path: ((f as File & { webkitRelativePath?: string }).webkitRelativePath ?? f.name).split('/').slice(1).join('/'), size: f.size, bytes: async () => new Uint8Array(await f.arrayBuffer()) }));
  return fromEntries(stem(top), entries, sources);
}

/** A folder's files as the system's picker gives them (0369: `pick.folderFiles`), each with its path in it. */
export async function fromPickedFolder(files: PickedFile[], sources: Sources = []): Promise<Choice> {
  const top = (files[0]?.path ?? '').split('/')[0] ?? '';
  const entries = files.map((f) => ({ path: (f.path ?? f.name).split('/').slice(1).join('/'), size: f.data.size, bytes: async () => new Uint8Array(await f.data.arrayBuffer()) }));
  return fromEntries(stem(top), entries, sources);
}

/** A file as the system's picker gives it (0369: `pick.files`). */
export async function fromPickedFile(f: PickedFile, sources: Sources = []): Promise<Choice> {
  return fromFile(typeof File !== 'undefined' && f.data instanceof File ? f.data : new File([await f.data.arrayBuffer()], f.name, { type: f.type }), sources);
}

/** A .zip with a Scrivener project in it (its .scriv folder anywhere, or the project's files at its top), or what a source knows of it. */
export async function fromZip(name: string, bytes: Uint8Array, sources: Sources = []): Promise<Choice> {
  const all = unzipSync(bytes, { filter: (f) => !f.name.endsWith('/') && !f.name.startsWith('__MACOSX/') });
  const paths = Object.keys(all);
  const scrivx = paths.find((p) => /\.scrivx$/i.test(p) && !/conflicted copy/i.test(p)) ?? paths.find((p) => /\.scrivx$/i.test(p));
  if (scrivx) {
    const base = scrivx.includes('/') ? scrivx.slice(0, scrivx.lastIndexOf('/') + 1) : '';
    const project = base ? stem(base.replace(/\/$/, '').split('/').pop()!) : stem(name);
    const entries = paths.filter((p) => p.startsWith(base)).map((p) => ({ path: p.slice(base.length), size: all[p]!.length, bytes: async () => all[p]! }));
    return scrivenerChosen(project, entries);
  }
  return fromSources({ name: stem(name), from: 'zip', entries: paths.map((p) => ({ path: p, size: all[p]!.length, bytes: async () => all[p]! })) }, sources);
}

/**
 * One file: a .zip of a Scrivener project, what a source knows (asked first, as one may know an
 * .html of its own: a Notion page), or a Word document (or the like).
 */
export async function fromFile(file: File, sources: Sources = []): Promise<Choice> {
  if (/\.zip$/i.test(file.name)) return fromZip(file.name, new Uint8Array(await file.arrayBuffer()), sources);
  const known = await fromSources({ name: stem(file.name), from: 'file', entries: [{ path: file.name, size: file.size, bytes: async () => new Uint8Array(await file.arrayBuffer()) }] }, sources);
  if (known || !WORD.test(file.name)) return known;
  return { kind: 'word', name: stem(file.name), files: [{ path: file.name, bytes: async () => new Uint8Array(await file.arrayBuffer()) }], snapshots: false, size: file.size };
}

type Entry = { isFile: boolean; isDirectory: boolean; name: string; file?: (ok: (f: File) => void, fail: (e: unknown) => void) => void; createReader?: () => { readEntries(ok: (es: Entry[]) => void, fail: (e: unknown) => void): void } };

/** Every file under a dropped folder, with its path inside it. */
async function filesUnder(dir: Entry, prefix = ''): Promise<{ path: string; file: File }[]> {
  const reader = dir.createReader!();
  const out: { path: string; file: File }[] = [];
  for (;;) {
    const batch = await new Promise<Entry[]>((ok, fail) => reader.readEntries(ok, fail));
    if (!batch.length) break;
    for (const e of batch) {
      if (e.isDirectory) out.push(...await filesUnder(e, `${prefix}${e.name}/`));
      else if (e.isFile) out.push({ path: `${prefix}${e.name}`, file: await new Promise<File>((ok, fail) => e.file!(ok, fail)) });
    }
  }
  return out;
}

/** What was dropped: a folder or a file. */
export async function fromDrop(data: DataTransfer, sources: Sources = []): Promise<Choice> {
  const item = [...data.items].find((i) => i.kind === 'file');
  const entry = (item as DataTransferItem & { webkitGetAsEntry?: () => Entry | null } | undefined)?.webkitGetAsEntry?.();
  if (entry?.isDirectory) {
    const files = await filesUnder(entry);
    return fromEntries(stem(entry.name), files.map((f) => ({ path: f.path, size: f.file.size, bytes: async () => new Uint8Array(await f.file.arrayBuffer()) })), sources);
  }
  const file = data.files[0];
  return file ? fromFile(file, sources) : null;
}

/** Bytes as base64, in pieces small enough for the browser. */
export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
