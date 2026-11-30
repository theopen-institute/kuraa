// What the Library's view and its note window share: the note the window edits (0177, step 3).
import { ref } from 'vue';

/** The note being edited in place, by its address; null with none. */
export const editing = ref<string | null>(null);

/** The document Link to a Zotero note… was asked for (its ⋯ menu), by its path; null with none. */
export const linkAsked = ref<string | null>(null);
