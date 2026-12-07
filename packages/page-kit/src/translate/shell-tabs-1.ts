// `shell.tabs` 1 → 2 (0434 §4, §5): a provider contract alone (the shell gives tabs nothing but what `mount` is given,
// the same frames in both majors). 2 is 1 without a document's surface, now a point of its own
// (`shell.document-surface`), so that a change in what draws a document majors that point alone. A component built
// against 1 (its manifest naming `shell.tabs` 1.0) has each of its contributions read as before: a folder's view and a
// page as they are (2 takes them unchanged), a document tab (`shows: 'document'`) as a contribution to
// `shell.document-surface` in its place (`split`); and its manifest naming `shell.tabs` 1 names `shell.document-surface`
// too (`names`), so the page reads that surface as it reads the point's own.
import { contribute, translation } from '@kuraa-writer/feature-kit';
import { SHELL_DOCUMENT_SURFACE, type DocumentSurface, type Tab, type Tab2 } from '../shell.js';

/** The points `shell.tabs` 2 left 1's members to, at the version they started at: a part naming 1 names them. */
export const MOVED_FROM_TABS_1 = Object.freeze({
  // A document's surface, its frame, the open document and a past version (0434 §5).
  'shell.document-surface': '1.0',
} as const);

/** A document tab of 1 as a surface: each function asked as the old contribution's member, as the page asked it before. */
function surfaceOf(old: Extract<Tab, { shows: 'document' }>): DocumentSurface {
  const surface: DocumentSurface = { id: old.id, label: old.label, mount: (element, frame) => old.mount(element, frame) };
  if (old.opens) surface.opens = (type) => old.opens!(type);
  if (old.version) surface.version = (element, version) => old.version!(element, version);
  return surface;
}

/** The step: a document tab moved to its own point, a folder's view and a page kept as they are. */
export const SHELL_TABS_1 = translation<Tab2, Tab>('shell.tabs', 1, {
  contributed: (old) => old as Tab2,
  split: (old) => (old && typeof old === 'object' && old.shows === 'document' && typeof old.mount === 'function' ? [contribute(SHELL_DOCUMENT_SURFACE, surfaceOf(old))] : []),
  names: MOVED_FROM_TABS_1,
});
