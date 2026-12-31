// Document sets' words (0142).
import type { Op, PropertyType } from './set.js';
import type { InnateKey } from './innate.js';
import type { FilterKind } from './values.js';

const n = (x: number) => x.toLocaleString();
/** How many there are: documents, or items where files that are not documents are among them. */
const items = (x: number, files = false) => `${n(x)} ${files ? 'item' : 'document'}${x === 1 ? '' : 's'}`;

export const S = {
  // In the inspector (0210).
  section: 'Document set',
  inSet: (name: string) => `In the set ${name}`,
  topLevel: 'the top level',
  noColumnsHere: 'The set has no columns yet.',
  // Under a document's title (0375).
  pageLine: (name: string) => `The set ${name}’s fields`,
  pageEmpty: '—',
  pageMore: (x: number) => `+${x}`,
  pageLess: 'Fewer',
  pageUnfold: 'Show every field the set puts here',
  pageFold: 'Back to one line',
  list: 'List',
  mark: 'Document set',
  top: 'Workspace',
  crumbs: 'The folders above it',
  /** The folders in a set's own (1118), above its documents. */
  folders: 'Folders in it',
  // A folder's menu.
  makeSet: 'Make a document set',
  // The top level's menu, ＋'s (0571): a new folder that is a set, its name asked.
  create: 'Create document set…',
  createAsk: 'Name of the new document set',
  createOk: 'Create',
  /** A name taken by a folder there already (a tester: the warning stayed, the dialog gone): asked again, the name kept. */
  createTaken: (name: string) => `A folder called ${name} exists. Choose another name.`,
  unmake: 'Stop being a document set…',
  unmakeAsk: (name: string) => `Make ${name} an ordinary folder again? Its columns, filters and sort are lost. Its documents stay.`,
  unmakeOk: 'Stop',
  made: (name: string) => `${name} is a document set.`,
  // The list.
  summary: (all: number, shown: number, files = false) => (shown === all ? items(all, files) : `${n(shown)} of ${items(all, files)}`),
  loading: 'Loading the documents…',
  tryAgain: 'Try again',
  notASet: 'This folder is no longer a document set.',
  makeAgain: 'Make it one again',
  empty: 'No documents yet.',
  noneShown: 'No document matches the filters.',
  allFinished: 'Every document here is finished.',
  finishedCount: (x: number) => `${n(x)} finished`,
  showFinished: 'Show',
  hideFinished: 'Hide',
  title: 'Title',
  untitled: 'Untitled',
  newItem: 'New document…',
  /** A document made from a picture pasted with nothing typed (0679). */
  pictureTitle: 'Picture',
  newItemLabel: 'New document’s title',
  fresh: 'Just added',
  adding: 'Being added',
  open: (title: string) => `Open ${title}`,
  rename: (title: string) => `Edit the title: ${title}`,
  bodyOpen: 'Open the document',
  // A narrow list's (0546): a document's values pressed, its fields in a sheet.
  fieldsOf: (title: string) => `${title}: its fields`,
  openDocument: 'Open',
  noBody: '-',
  images: (x: number) => `${n(x)} ${x === 1 ? 'image' : 'images'}`,
  imputed: (name: string) => `${name}: the set’s default`,
  clear: (name: string, d: string) => (d ? `Clear ${name}, back to ${d}` : `Clear ${name}`),
  saveFailed: (why: string) => `Not saved: ${why}`,
  dragHint: 'Drag to arrange, or press Alt+↑ or Alt+↓',
  sortedHint: 'Sorted. Choose Sort › Folder order to arrange by hand.',
  // The board (1116).
  view: (choice: string) => `View · ${choice}`,
  board: 'Board',
  boardBy: (name: string) => `Board by ${name}`,
  /** The column of the documents without a value. */
  noValue: (name: string) => `No ${name}`,
  /** A column, to a screen reader: its value (which field's), and how many there are in it. */
  column: (value: string, x: number, files: boolean) => `${value}, ${items(x, files)}`,
  addIn: (value: string) => `New document in ${value}`,
  boardHint: (name: string) => `Drag to change ${name}, or press Alt+Shift+← or Alt+Shift+→`,
  // The calendar (1117).
  calendar: 'Calendar',
  calendarBy: (name: string) => `Calendar by ${name}`,
  today: 'Today',
  monthBack: 'The month before',
  monthOn: 'The month after',
  /** A day, to a screen reader, and how many there are on it. */
  day: (day: string, x: number, files: boolean) => (x ? `${day}, ${items(x, files)}` : day),
  more: (x: number) => `${n(x)} more`,
  fewer: 'Fewer',
  calendarHint: (name: string) => `Drag to change ${name}, or press Alt+Shift and an arrow`,
  // The toolbar.
  filter: 'Filter',
  filters: (x: number) => (x ? `Filter · ${n(x)}` : 'Filter'),
  columns: 'Columns',
  sort: (name: string | null) => (name ? `Sort · ${name}` : 'Sort'),
  folderOrder: 'Folder order',
  /** Those alike by the sort, sorted by another (1122): the item that opens its menu, and that menu's first. */
  thenBy: (name: string | null) => (name ? `Then by ${name}…` : 'Then by…'),
  thenNone: 'Nothing',
  sortHeader: (name: string) => `Sort by ${name}. Drag to arrange.`,
  // Sort (0175).
  /** Which way a sort goes, as its kind of value reads: ascending, then descending. */
  orderWords: (kind: FilterKind): [string, string] =>
    kind === 'date' ? ['Oldest first', 'Newest first'] : kind === 'number' ? ['Lowest first', 'Highest first'] : kind === 'checkbox' ? ['Unchecked first', 'Checked first'] : ['A → Z', 'Z → A'],
  sortHelp: 'Documents without a value come last.',
  folderOrderHelp: 'Drag a row to arrange, or press Alt+↑ or Alt+↓.',
  // Filters.
  where: 'Where',
  and: 'and',
  addFilter: '＋ Add a filter',
  removeFilter: 'Remove this filter',
  filterValue: 'Value',
  ops: {
    checked: 'is checked',
    unchecked: 'is not checked',
    is: 'is',
    'is-not': 'is not',
    contains: 'contains',
    'not-contains': 'does not contain',
    lt: 'is less than',
    le: 'is at most',
    gt: 'is more than',
    ge: 'is at least',
    empty: 'is empty',
    'not-empty': 'is not empty',
  } satisfies Record<Op, string>,
  dateOps: { lt: 'is before', le: 'is on or before', gt: 'is after', ge: 'is on or after' } as Partial<Record<Op, string>>,
  tagOps: { contains: 'has', 'not-contains': 'does not have' } as Partial<Record<Op, string>>,
  body: 'Text',
  // Where a document clicked opens (0490).
  openAs: (choice: string) => `Open in · ${choice}`,
  openAsHelp: 'Where a clicked document opens',
  /** In the same menu (1002): one added by Return opened at once, else Return again opens it (0902). */
  openAdded: 'Open what you add',
  // Columns.
  columnName: 'Column name',
  settingName: 'Name',
  columnType: 'Kind',
  columnDefault: 'Default',
  columnChoices: 'Choices',
  columnChoicesHint: 'Separated by commas',
  columnKey: (key: string) => `Field: ${key}`,
  titleColumn: 'Can be moved, not removed',
  arrangeColumns: 'Drag to arrange, or press Alt+↑ or Alt+↓. Click one for its settings.',
  settingsOf: (name: string) => `${name}: its settings`,
  remove: (name: string) => `Remove ${name}. Documents keep their fields.`,
  removeColumn: 'Remove',
  shownInList: (name: string) => `${name} shown in the list`,
  showColumn: (name: string) => `Show ${name} in the list`,
  hideColumn: (name: string) => `Hide ${name} from the list`,
  titleAlwaysShown: 'The title is always shown',
  addColumn: 'Add a column',
  add: 'Add',
  keyTaken: (key: string) => `A column for ${key} exists`,
  keyOwn: (key: string) => `“${key}” is always shown`,
  badName: 'The name needs a letter or digit',
  showBody: 'Show each document’s text',
  finishes: 'Checked means finished',
  finishesHelp: 'Checked documents are faint, and can be hidden',
  onPage: 'Under the title',
  onPageHelp: 'Shown under each document’s title too',
  found: 'In the headers, not shown',
  innateFound: 'From each document’s history',
  innateHelp: 'From the document’s history',
  innate: { 'file.created': 'Created', 'file.created-by': 'Created by', 'file.modified': 'Modified', 'file.modified-by': 'Modified by' } satisfies Record<InnateKey, string>,
  notCommitted: 'Not in the history yet',
  foundIn: (key: string, x: number) => `${key} · ${items(x)}`,
  types: { checkbox: 'Checkbox', text: 'Text', number: 'Number', date: 'Date', select: 'Choice', tags: 'Tags' } satisfies Record<PropertyType, string>,
  noDefault: 'None',
  checked: 'Checked',
  unchecked: 'Not checked',
};
