// Notion import's words.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const S = {
  label: 'a Notion export',
  name: 'Notion',
  hint: 'An export, as HTML or Markdown & CSV',
  workspace: 'Notion',
  notOne: 'No Notion pages found in this.',
  unconverted: (title: string, why: string) => `${title}: brought in without formatting (${why})`,
  unlinked: (path: string) => `${path}: no page shows or links to it`,
  /** Asked where a property's dates written with slashes could be either (0957). */
  datesAsk: (example: string) => `Dates like ${example}: day or month first?`,
  dayFirst: (day: number, month: number, year: number) => `Day first (${day} ${MONTHS[month - 1]} ${year})`,
  monthFirst: (day: number, month: number, year: number) => `Month first (${MONTHS[month - 1]} ${day}, ${year})`,
  rowsWithPages: (n: number, set: string) => `${n} ${n === 1 ? 'row' : 'rows'} of “${set}” with pages in them, now folders, which its list does not show`,
};
