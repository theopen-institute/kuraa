// A file's fields wherever it keeps them (0766, after 0207): in its header, where its type has one (a document: read
// and written there by its format's own form); in the file, where its shown type keeps them (`ShownType.properties`: a
// Word or OpenDocument file's custom properties); else beside it, in its own files' folder (`report.pdf.files/
// fields.yml`, `fieldsFileOf`), YAML, which moves, is copied, deleted and shared with it as its other own files are
// (0109). For Document settings, which shows and changes them for any file, as YAML: what a header's form edits.
import { lstat, readFile } from 'node:fs/promises';
import { fieldsFileOf, shownTypeFor, type ShownProperties } from '@kuraa-writer/kernel';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { isMap, parseDocument, stringify } from 'yaml';
import { creditFor } from './committer.js';
import { HttpError, NotAllowed } from './base/errors.js';
import { deleteFile, type MovesHost } from './file-moves.js';
import { isThereAsync, writeAtomic } from './base/files.js';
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
