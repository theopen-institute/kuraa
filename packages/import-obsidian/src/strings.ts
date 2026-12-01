// Obsidian import's words.
export const S = {
  label: 'an Obsidian vault',
  about: 'An Obsidian vault (or any folder of Markdown notes) becomes a folder as it is, its [[links]] and embeds kept as Kuraa’s links and images.',
  hint: 'an Obsidian vault, or any folder of Markdown notes, as its folder or a .zip of it',
  notOne: 'This has no Markdown notes in it.',
  unresolved: (n: number) => `${n} ${n === 1 ? 'link' : 'links'} to notes not in the vault (kept as their words)`,
  embedded: (n: number) => `${n} embedded ${n === 1 ? 'note' : 'notes'} (![[…]]), each made a link to it: Kuraa does not show one note inside another`,
  canvas: (path: string) => `${path}: kept as a file; Kuraa does not show Obsidian’s canvases or bases`,
  badHeader: (path: string) => `${path}: its properties could not be read as YAML, so they are kept at the top of its text`,
};
