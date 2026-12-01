// Notion import's words.
export const S = {
  label: 'a Notion export',
  about: 'A Notion export (HTML, or Markdown & CSV) becomes a folder of its pages, its databases as document sets and the links between pages kept.',
  hint: 'a Notion export (HTML, or Markdown & CSV), as its .zip or its folder',
  workspace: 'Notion',
  notOne: 'This has no Notion pages in it (files named with a page’s id, “Plans 1a2b…7f.html” or “….md”).',
  unconverted: (title: string, why: string) => `${title}: its text could not be converted (${why}); its words are kept, without their formatting`,
  unlinked: (path: string) => `${path}: no page shows or links to it`,
  rowsWithPages: (n: number, set: string) => `${n} ${n === 1 ? 'row' : 'rows'} of “${set}” with pages in them, now folders, which its list does not show`,
};
