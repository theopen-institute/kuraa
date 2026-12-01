// What a comment imported on some words quotes (0082, 0116): the words as they
// read, and a little of what is around them in their paragraph, to say which
// where they are there twice. Scrivener's comments and Word's (0198) alike.

/** Markdown as it reads, its spacing kept: notes' marks, links' addresses, emphasis and escapes taken away. */
export const asRead = (md: string) => md
  .replace(/\[\^[^\]]*\]/g, '')
  .replace(/!?\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?/g, '$1')
  .replace(/(\*\*|__|\*|_|~~|`)/g, '')
  .replace(/\\(.)/g, '$1')
  .replace(/\n/g, ' ');

/** The quote of the words from `from` to `to` in a text: null where they are none (a comment on the whole document). */
export function quoteAt(text: string, from: number, to: number): { exact: string; prefix: string; suffix: string } | null {
  const exact = asRead(text.slice(from, to)).replace(/\s+/g, ' ').trim();
  if (!exact) return null;
  const before = text.slice(0, from).split(/\n\s*\n/).pop()!;
  const after = text.slice(to).split(/\n\s*\n/)[0]!;
  return { exact, prefix: asRead(before).slice(-32), suffix: asRead(after).slice(0, 32) };
}
