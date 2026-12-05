// What the Library's view and its note window share: the note the window edits (0177, step 3).
import { ref } from 'vue';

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
