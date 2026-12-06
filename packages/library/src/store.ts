// What the Library's view and its note window share: the note the window edits (0177, step 3); and what the view
// showed, for it drawn again (0429).
import { ref } from 'vue';
import type { ReferenceCollectionView, ReferenceListItem, ReferenceNoteView, ReferenceSourceView } from './contract.js';

/** The window a note is edited in, over the page: the Library's surface in the dialog layer (0417 §2). */
export const NOTE_WINDOW = 'library.note';

/** The window Link to a Zotero note… is chosen in, over the page (0417 §2). */
export const LINK_WINDOW = 'library.link';

/** The note being edited in place, by its address; null with none. */
export const editing = ref<string | null>(null);

/** The document Link to a Zotero note… was asked for (its ⋯ menu), by its path; null with none. */
export const linkAsked = ref<string | null>(null);

/** The Markdown document last open (0179): where an item's page cites, and what a new note is made from. */
export const lastDocument = ref<string | null>(null);

/**
 * The Library's view as last drawn (0429, step 2): what it showed, kept while the page lives, so the view drawn again
 * when the open workspace changes starts where it was, looking again meanwhile. `query` says which list `items` is
 * (library, collection, text, order); `items` without where the workspace cites each, which is the workspace's.
 */
export const lastShown: {
  sources: ReferenceSourceView[] | null;
  library: string | null;
  collections: ReferenceCollectionView[];
  copy: { updated: string | null; size: number; problem: string | null } | null;
  ownNotes: ReferenceNoteView[];
  query: string | null;
  items: ReferenceListItem[];
  total: number;
} = { sources: null, library: null, collections: [], copy: null, ownNotes: [], query: null, items: [], total: 0 };
