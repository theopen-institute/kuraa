// A file's fields wherever it keeps them (0766, after 0207): in its header, where its type has one (a document: read
// and written there by its format's own form); in the file, where its shown type keeps them (`ShownType.properties`: a
// Word or OpenDocument file's custom properties); else beside it, in its own files' folder (`report.pdf.files/
// fields.yml`, `fieldsFileOf`), YAML, which moves, is copied, deleted and shared with it as its other own files are
// (0109). For Document settings, which shows and changes them for any file, as YAML: what a header's form edits.
import { lstat, readFile } from 'node:fs/promises';
import { documentIdFields, fieldsFileOf, shownTypeFor, type ShownProperties } from '@kuraa-writer/kernel';
import type { Json } from '@kuraa-writer/host-kit';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { isMap, parseDocument, stringify, type Document } from 'yaml';
import { creditFor } from './committer.js';
import { HttpError, NotAllowed } from './base/errors.js';
import { deleteFile, type MovesHost } from './file-moves.js';
import { isThereAsync, TREE_READ_MOST, writeAtomic } from './base/files.js';
import type { HostPorts } from './host-ports.js';

/** What a file's fields need of the host (0792 R1: its port): a file of them taken away as deleteFile takes it. */
type FieldsHost = MovesHost & Pick<HostPorts, 'commitIntoSpace' | 'commitPaths' | 'editFile' | 'peers' | 'requireWritable' | 'resolvePath' | 'serial' | 'shown' | 'spaceOf' | 'typeFor'>;

/** Where a file keeps its fields: its header, its own properties, or a file beside it. */
export type FieldsPlace = { place: 'header' } | { place: 'properties'; properties: ShownProperties } | { place: 'beside'; file: string };

/** What Document settings is told of a file's fields. */
export interface FileFields {
  place: FieldsPlace['place'];
  /** Where they are kept, in a phrase for people (`in report.pdf.files/fields.yml`); null for a header's. */
  where: string | null;
  /** The fields, by name ({} for none); null where they cannot be read (YAML that is not fields, a file not of its kind). */
  fields: Record<string, unknown> | null;
  /** As YAML, to edit (beside: the file as written, its comments kept); null for none, and for a header's. */
  text: string | null;
}

/** Where a workspace file keeps its fields (0766). */
export function fieldsPlaceOf(host: Pick<HostPorts, 'typeFor' | 'shown'>, path: string): FieldsPlace {
  const type = host.typeFor(path);
  if (type?.header) return { place: 'header' };
  const properties = type ? undefined : shownTypeFor(host.shown, path)?.properties;
  if (properties) return { place: 'properties', properties };
  return { place: 'beside', file: fieldsFileOf(path) };
}

/** YAML as fields: none for nothing; throws, in words, where it is not a list of names and values. */
export function fieldsFromYaml(text: string | null): Record<string, unknown> {
  if (text === null || !text.trim()) return {};
  const doc = parseDocument(text);
  if (doc.errors.length) throw new HttpError(400, `The fields are not YAML that can be read: ${doc.errors[0]!.message}`);
  if (doc.contents === null) return {};
  if (!isMap(doc.contents)) throw new HttpError(400, 'The fields are not a list of names and values (name: value).');
  const fields = doc.toJS() as Record<string, unknown>;
  for (const key of Object.keys(fields)) if (!key.trim()) throw new HttpError(400, 'A field has no name.');
  return fields;
}

/** A file's fields, wherever it keeps them. Throws 404 where there is no such file. */
export async function readFileFields(host: FieldsHost, path: string): Promise<FileFields> {
  const abs = host.resolvePath(path);
  // eslint-disable-next-line kuraa/read-not-absent -- 404
  if (!(await lstat(abs).catch(() => null))?.isFile()) throw new HttpError(404, 'No such file');
  const at = fieldsPlaceOf(host, path);
  if (at.place === 'header') {
    // eslint-disable-next-line kuraa/read-not-absent -- only shown
    const text = await readFile(abs, 'utf8').catch(() => null);
    return { place: 'header', where: null, fields: text === null ? null : host.typeFor(path)!.header!.read(text), text: null };
  }
  if (at.place === 'properties') {
    const fields = await at.properties.read(new Uint8Array(await readFile(abs))).catch(() => null);
    return { place: 'properties', where: at.properties.where, fields, text: fields && Object.keys(fields).length ? stringify(fields, { lineWidth: 0 }) : null };
  }
  const file = host.resolvePath(at.file);
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  const text = (await lstat(file).catch(() => null))?.isFile() ? await readFile(file, 'utf8') : null;
  let fields: Record<string, unknown> | null;
  try {
    fields = fieldsFromYaml(text);
  } catch {
    fields = null;
  }
  return { place: 'beside', where: `in ${at.file}`, fields, text };
}

/**
 * A file's fields written as this YAML says (null, or none: none), every one it had replaced, where it keeps them
 * (not a header's: its format's form writes those), and committed, credited to `by`. Whether anything changed. Throws
 * where the YAML is not fields, where they cannot be kept there (a list in an Office file's properties), or where this
 * person may not change the file.
 */
export async function writeFileFields(host: FieldsHost, path: string, text: string | null, by: PresenceUser | null): Promise<boolean> {
  const abs = host.resolvePath(path);
  if (!(await isThereAsync(abs))) throw new HttpError(404, 'No such file');
  const at = fieldsPlaceOf(host, path);
  if (at.place === 'header') throw new HttpError(400, `${path} keeps its fields in its header: its own form changes them.`);
  const fields = fieldsFromYaml(text);
  const message = `Change the fields of ${path}`;
  if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);

  if (at.place === 'properties') {
    return host.serial(async (turn) => {
      await host.requireWritable();
      const before = new Uint8Array(await readFile(abs));
      let after: Uint8Array;
      try {
        after = await at.properties.write(before, fields);
      } catch (e) {
        throw new HttpError(400, (e as Error).message, e);
      }
      if (Buffer.from(after).equals(Buffer.from(before))) return false;
      await writeAtomic(abs, Buffer.from(after));
      const space = host.spaceOf(path);
      if (space) await host.commitIntoSpace(turn, space, [path], message, creditFor(by));
      else await host.commitPaths(turn, [path], message, creditFor(by));
      return true;
    });
  }

  // Beside it: as typed (its comments and order kept), or taken away where none is left.
  if (!Object.keys(fields).length) {
    if (!(await isThereAsync(host.resolvePath(at.file)))) return false;
    await deleteFile(host, at.file, { message, by: creditFor(by) });
    return true;
  }
  const yaml = `${text!.replace(/\s+$/, '')}\n`;
  return host.editFile(at.file, () => yaml, { message, by });
}

/**
 * Some of a file's fields set where it keeps them beside it, as a header's are (1156: the id a link names it by): its
 * others, and its comments, as they were; null takes one away. Whether anything changed. Throws where it keeps them
 * elsewhere (an Office file's own properties: read whole for each, so nothing finds it by one), or as writeFileFields.
 */
export async function setBesideFields(host: FieldsHost, path: string, fields: { readonly [field: string]: unknown }, by: PresenceUser | null): Promise<boolean> {
  const now = await readFileFields(host, path);
  if (now.place !== 'beside') throw new HttpError(400, `${path} keeps its fields ${now.where ?? 'in its header'}`);
  if (!now.fields) throw new HttpError(400, `The fields of ${path} cannot be read`);
  const doc: Document = parseDocument(now.text ?? '');
  // None yet: an empty text holds no map to put them in.
  doc.contents ??= doc.createNode({});
  for (const [name, value] of Object.entries(fields)) {
    if (value === null) doc.delete(name);
    else doc.set(name, value);
  }
  return writeFileFields(host, path, String(doc), by);
}

/** A file's fields as a copy of it has them (1156): without the id it is linked to by, which stays the original's. */
export function copiedFields(text: string): string {
  const doc = parseDocument(text);
  if (doc.errors.length || !isMap(doc.contents)) return text;
  const ids = Object.keys(documentIdFields('-')).filter((k) => doc.has(k));
  for (const k of ids) doc.delete(k);
  return ids.length ? (doc.contents.items.length ? String(doc) : '') : text;
}

/** Fields read of files that are not documents, by path: as read (`stamp`: of what holds them), for `fieldsOf`. */
export type FieldsKept = Map<string, { stamp: string; fields: { [field: string]: Json } | null }>;
/** How many of them are kept in memory. */
const KEPT_MOST = 5000;

/**
 * The fields of a file that is not a document, as components read them (1115: a set's columns, a status in the outline,
 * Search), read again only once what holds them has changed: `{}` for none; null where there is no such file, it keeps
 * them in a header, or they cannot be read.
 */
export async function fieldsOf(host: Pick<HostPorts, 'typeFor' | 'shown' | 'resolvePath'>, path: string, kept: FieldsKept): Promise<{ [field: string]: Json } | null> {
  const at = fieldsPlaceOf(host, path);
  if (at.place === 'header') return null;
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  const stat = (p: string) => lstat(p).then((s) => (s.isFile() ? s : null), () => null);
  const file = host.resolvePath(at.place === 'beside' ? at.file : path);
  const s = await stat(file);
  if (!s) return at.place === 'beside' && (await stat(host.resolvePath(path))) ? {} : null;
  const stamp = `${s.mtimeMs}:${s.size}`;
  const hit = kept.get(path);
  if (hit?.stamp === stamp) return hit.fields;
  let fields: { [field: string]: Json } | null;
  try {
    const read = at.place === 'properties' ? await at.properties.read(new Uint8Array(await readFile(file))) : s.size > TREE_READ_MOST ? null : fieldsFromYaml(await readFile(file, 'utf8'));
    // As JSON has them (a date YAML read as one, as its text).
    fields = read && (JSON.parse(JSON.stringify(read)) as { [field: string]: Json });
    // eslint-disable-next-line kuraa/read-not-absent -- only shown: none where they cannot be read
  } catch {
    fields = null;
  }
  if (kept.size >= KEPT_MOST) kept.delete(kept.keys().next().value!);
  kept.set(path, { stamp, fields });
  return fields;
}
