// Obsidian import's words.
export const S = {
  label: 'an Obsidian vault',
  name: 'Obsidian',
  hint: 'A vault, or any folder of Markdown notes',
  notOne: 'This has no Markdown notes in it.',
  unresolved: (n: number) => `${n} ${n === 1 ? 'link' : 'links'} to notes not in the vault (kept as their words)`,
  embedded: (n: number) => `${n} embedded ${n === 1 ? 'note' : 'notes'} (![[…]]), made links`,
  canvas: (path: string) => `${path}: kept as a file, not shown in Kuraa`,
  badHeader: (path: string) => `${path}: its properties could not be read, and are at the top of its text`,
};
