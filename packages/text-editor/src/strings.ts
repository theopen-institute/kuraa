// The editor's words (0423 step 4), moved with its code from the client's strings.ts: English, plain strings and
// functions for those that take values. Its own namespace in the language packs (`messages('editor', …)`) is step 5's,
// with its look; until then none of these is translated (as they were not in the client).

const rules = new Intl.PluralRules('en');

/** A count with its noun: count(3, 'part', 'parts') → '3 parts'. */
function count(n: number, one: string, other: string): string {
  return `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;
}

const dateTime = (d: Date | string) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export const S = {
  common: {
    close: 'Close',
    save: 'Save',
    remove: 'Remove',
    delete: 'Delete',
    details: 'Details',
    copy: 'Copy',
    copied: 'Copied',
  },
  /** What an empty document says: little (the cues and keys are in Markdown and shortcuts, ⌘/). */
  placeholder: 'Start writing…',
  /** Over a document's title (0413): its icon, and the picker. */
  overTitle: {
    addIcon: 'Add icon',
    changeIcon: 'Change the icon',
    pickerTitle: 'Icon',
    emoji: 'Emoji',
    icons: 'Icons',
    searchIcons: 'Find an icon',
    loading: 'Loading the icons…',
    noIcons: 'No icon has that name.',
    moreIcons: (n: number) => `${count(n, 'more icon', 'more icons')}: type to find one.`,
  },
  editor: {
    /** The editor's feature, as its document tab is named (0423 §2). */
    label: 'Editor',
    /** A component asked for a document's editor that is none (0148). */
    cannotEmbed: (path: string) => `${path} is not a document that opens here.`,
    /** The formatting bar on a touch screen (0315). */
    bar: { name: 'Formatting', undo: 'Undo', redo: 'Redo', done: 'Put the keyboard away', style: 'Text style', noStyle: 'Style' },
    opening: (name: string) => `Opening ${name}…`,
    couldNotOpen: (name: string) => `Could not open ${name}.`,
  },
  /** Beside a selection. */
  selection: 'What to do with the selection',
  /** A past version, or an outside edit's copy, in the document's place (PastVersion.vue). */
  past: {
    readOnly: '· read only',
    comparedWithNow: '· compared with now',
    version: (hash: string) => `Version ${hash}`,
    then: (path: string) => ` · then ${path}`,
    source: 'Source',
    rendered: 'Rendered',
    compare: 'Compare with now',
    showVersion: 'Show this version',
    restore: 'Restore this version…',
    restoreTitle: 'Make the document read as this version again',
    useOutside: 'Use this version',
    back: 'Back to live',
    notOpen: 'The document is not open, so there is nothing to compare with.',
    same: 'This version reads the same as the document now.',
    differ: (n: number) => `${count(n, 'part differs', 'parts differ')}.`,
    onlyThen: 'Only in this version',
    onlyNow: 'Only now',
    folded: (n: number) => count(n, 'unchanged part', 'unchanged parts'),
    notKept: 'Not kept: whoever made these changes could not change this document. They are kept here, in its history, to read, and for someone who can change it to take up.',
    outside: (name: string) => `The outside edit, kept as ${name}`,
    date: dateTime,
  },
  code: {
    copyTitle: 'Copy all of this code',
    deleteTitle: 'Delete this block (Undo brings it back)',
    drawingTitle: 'Click to change what it draws, or to delete it',
    drawingUnreadable: 'What was drawn could not be shown.',
    language: 'language',
    editAtom: (what: string) => `Edit ${what}`,
    doubleClick: 'Double-click to edit',
  },
};
