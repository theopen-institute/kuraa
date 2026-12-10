// The libraries a project's reading responses may be found in (0600), as Settings › Components › Kuraa Khaani offers
// them: every library of the writer's first, then each one switched on, the writer's own (My Library) at the top and
// the rest by name; a library the project names that this writer's key does not reach kept, said so.
import type { ProjectLibrary } from './method.js';

/** A source of libraries as the Library lists them (`ReferenceSourceView`): what this needs of one. */
export interface LibrarySource {
  id: string;
  label: string;
  libraries: { id: string; name: string }[];
}

/** A library offered: by a key of its own, its name as shown, and itself (null: every library of the writer's). */
export interface LibraryOption {
  key: string;
  label: string;
  library: ProjectLibrary | null;
  /** Named by the project, though not among this writer's libraries switched on. */
  unreached?: boolean;
}

/** Every library of the writer's: the key it is offered by. */
export const EVERY_LIBRARY = '*';

/** A library's key among those offered. */
export const libraryKey = (l: { source: string; id: string } | null): string => (l ? `${l.source}:${l.id}` : EVERY_LIBRARY);

/** A writer's own library (Zotero's My Library, `users/123`), as against a group's. */
const ownLibrary = (l: { id: string; name: string }) => /^users\//.test(l.id) || l.name === 'My Library';

const byName = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/**
 * The libraries offered, in order: every one of the writer's (`everyLabel`); their own library (or libraries, one for each
 * source); the rest by name; and the project's own where it is none of these (`unreached` names it). Each named with
 * its source where there are several.
 */
export function libraryOptions(sources: readonly LibrarySource[], now: ProjectLibrary | null, labels: { every: string; unreached: (name: string) => string }): LibraryOption[] {
  const several = sources.length > 1;
  const all = sources.flatMap((src) => src.libraries.map((l) => ({ library: { source: src.id, id: l.id, name: l.name }, own: ownLibrary(l), label: several ? `${l.name} (${src.label})` : l.name })));
  all.sort((a, b) => Number(b.own) - Number(a.own) || byName.compare(a.label, b.label));
  const out: LibraryOption[] = [{ key: EVERY_LIBRARY, label: labels.every, library: null }, ...all.map((o) => ({ key: libraryKey(o.library), label: o.label, library: o.library }))];
  if (now && !out.some((o) => o.key === libraryKey(now))) out.splice(1, 0, { key: libraryKey(now), label: labels.unreached(now.name), library: now, unreached: true });
  return out;
}
