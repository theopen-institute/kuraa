// The kinds of file offered for a new file or a file's kind (FileActions.vue, RenameDialog.vue), and a document's own files.
import { documentOfFiles, fieldsFileOf, type TypeRegistry } from '@kuraa-writer/kernel';
import type { TreeFile } from './api.js';

/**
 * The files kept with a document (0109) that its writer put there, by name (1109): not its fields' file, nor the documents
 * a component keeps there (the Inspector's notes), which are shown where they are written.
 */
export function ownFilesOf(doc: string, files: ReadonlyMap<string, TreeFile>, registry: TypeRegistry): TreeFile[] {
  return [...files.values()]
    .filter((f) => f.of === doc && documentOfFiles(f.path) === doc && f.path !== fieldsFileOf(doc) && !registry.resolve(f.path)?.header?.title)
    .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
}

export interface FileTypeChoice {
  id: string;
  label: string;
  /** The usual extension for new files of this type, with the dot. */
  extension: string;
  /** Heading the type is listed under. */
  group: string;
  /** Documents of this type have a title: a new one is asked for its title, not a filename. */
  titled: boolean;
  /** What New file makes (its type's `defaultNew`): at most one choice. */
  isDefault: boolean;
}

/**
 * Types offered for new files: the one New file makes first (a type's `defaultNew`; of several, the one of highest
 * priority, then by id; of none, the first titled), then documents, then text and source files, by name.
 */
export function fileTypeChoices(registry: TypeRegistry): FileTypeChoice[] {
  const offered = registry.all().filter((t) => t.extensions?.length);
  const defaults = offered.filter((t) => t.defaultNew).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.id.localeCompare(b.id));
  const choices = offered.map((t) => ({ id: t.id, label: t.label, extension: t.extensions![0]!, group: t.lines ? 'Text and source files' : 'Documents', titled: !!t.header?.title, isDefault: false }));
  const rank = (c: FileTypeChoice) => (c.isDefault ? -1 : c.group === 'Documents' ? 0 : 1);
  const chosen = choices.find((c) => c.id === defaults[0]?.id) ?? choices.find((c) => c.titled);
  if (chosen) chosen.isDefault = true;
  return choices.sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
}
