// Notion import's words.
export const S = {
  label: 'a Notion export',
  name: 'Notion',
  hint: 'An export, as HTML or Markdown & CSV',
  workspace: 'Notion',
  notOne: 'No Notion pages found in this.',
  unconverted: (title: string, why: string) => `${title}: brought in without formatting (${why})`,
  unlinked: (path: string) => `${path}: no page shows or links to it`,
  rowsWithPages: (n: number, set: string) => `${n} ${n === 1 ? 'row' : 'rows'} of “${set}” with pages in them, now folders, which its list does not show`,
};
