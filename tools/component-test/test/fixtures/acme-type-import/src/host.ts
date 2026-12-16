// Its host half's module, which says the type both halves use: the page half takes it with a type's import, which
// reaches nothing, so this file is the host half's alone (sealed-reach.test).

/** A mark in a document, as the host half keeps it and the page half draws it. */
export interface Mark {
  from: number;
  to: number;
}

/** What only the host half runs. */
export const marksKept: Mark[] = [];
