// Notion import's words.
export const S = {
  label: 'a Notion export',
  about: 'A Notion export (HTML) becomes a folder of its pages, its databases as document sets and the links between pages kept.',
  hint: 'a Notion export (HTML), as its .zip or its folder',
  workspace: 'Notion',
  markdownExport: 'This is a Notion export as Markdown & CSV, which does not say what kind each database property is. Export it again from Notion as HTML (Settings › Export, Export format: HTML) and import that.',
  notOne: 'This has no Notion pages in it (files named with a page’s id, “Plans 1a2b…7f.html”).',
  unconverted: (title: string, why: string) => `${title}: its text could not be converted (${why}); its words are kept, without their formatting`,
  unlinked: (path: string) => `${path}: no page shows or links to it`,
  rowsWithPages: (n: number, set: string) => `${n} ${n === 1 ? 'row' : 'rows'} of “${set}” with pages in them, now folders, which its list does not show`,
};
