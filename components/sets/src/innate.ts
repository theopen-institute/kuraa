// Columns of each document's own, from its history (0166): when it was made and last changed, and by whom. Shown,
// arranged and taken away as a property is, never written; their keys have a `.`, which no header field's has.
// Apart from ./set and ./values, which each read them, so neither imports the other's code.
export const INNATE = ['file.created', 'file.created-by', 'file.modified', 'file.modified-by'] as const;
export type InnateKey = (typeof INNATE)[number];
export const isInnate = (key: string): key is InnateKey => (INNATE as readonly string[]).includes(key);
