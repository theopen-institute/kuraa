// The editor's words (0423 step 5), in English: the language chosen in Settings › You where a pack gives them (0269),
// in its own namespace of the packs (`editor`). Messages that take values are ICU MessageFormat; a date is said by the
// browser in the page's language (code, untranslated, as a table may hold).
import { message, messages } from '@kuraa-writer/language-kit';

const dateTime = (d: Date | string) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export const S = messages('editor', {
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
    moreIcons: message('{n, plural, one {# more icon} other {# more icons}}: type to find one.', 'n'),
  },
  editor: {
    /** The editor's feature, as its document tab is named (0423 §2). */
    label: 'Editor',
    /** A component asked for a document's editor that is none (0148). */
    cannotEmbed: message('{path} is not a document that opens here.', 'path'),
    /** The formatting bar on a touch screen (0315). */
    bar: { name: 'Formatting', undo: 'Undo', redo: 'Redo', done: 'Put the keyboard away', style: 'Text style', noStyle: 'Style' },
    opening: message('Opening {name}…', 'name'),
    couldNotOpen: message('Could not open {name}.', 'name'),
    /** What was typed as the document opened (0653) and what its room held otherwise, where the two are merged with a conflict. */
    typedAsItOpened: 'Typed as it opened',
    inTheDocument: 'In the document',
  },
  /** The editor's settings for you (Settings › Components, yours): how what you type is taken (0274, step 4). */
  typing: {
    label: 'Typing',
    smart: 'Smart punctuation',
    about: 'Quotation marks as the document’s language writes them (“…”, „…“, « … »), apostrophes, -- as –, --- as — and ... as …. Undo or Backspace straight after gives back what you typed. Not in code.',
    /** The formatting bar over the text faded while you type (0525). */
    barFades: 'Fade the formatting bar while you type',
    barFadesAbout: 'It comes back when you move the pointer, select text or leave the text.',
  },
  /** The text's right-click menu (0791). */
  menu: {
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    noSuggestions: 'No suggestions',
    learn: 'Add to Dictionary',
    /** Over a word the system corrected (0891): the word as it was typed, put back. */
    changeBack: (word: string) => `Change back to “${word}”`,
    /** Where the browser does not let the page cut, copy or paste: how to do it instead. */
    byKeys: message('This browser lets Kuraa do that only from the keyboard: {keys}.', 'keys'),
  },
  /** A past version, or an outside edit's copy, in the document's place (PastVersion.vue). */
  past: {
    readOnly: '· read only',
    comparedWithNow: '· compared with now',
    version: message('Version {hash}', 'hash'),
    then: message(' · then {path}', 'path'),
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
    differ: message('{n, plural, one {# part differs} other {# parts differ}}.', 'n'),
    onlyThen: 'Only in this version',
    onlyNow: 'Only now',
    folded: message('{n, plural, one {# unchanged part} other {# unchanged parts}}', 'n'),
    notKept: 'Not applied: whoever made these changes may not change this document. They stay in its history, for someone who can to take up.',
    outside: message('The outside edit, kept as {name}', 'name'),
    date: dateTime,
  },
  code: {
    copyTitle: 'Copy all of this code',
    headerTitle: 'Click to select the whole block: Delete takes it away, typing replaces it',
    drawingTitle: 'Click to change what it draws, or to delete it',
    drawingUnreadable: 'What was drawn could not be shown.',
    /** A block changed from its drawing (0475): the drawing clicked opens it to be changed there. */
    drawingEditTitle: 'Click to change the drawing itself',
    showCode: 'Code',
    showCodeTitle: 'Change it as text',
    showDrawing: 'Drawing',
    showDrawingTitle: 'Change the drawing itself',
    /** What a block's renderer needs downloaded first (0475). */
    needs: message('{renderer} draws this once {what} ({size}) is downloaded to this computer.', 'renderer', 'what', 'size'),
    needsItself: message('{renderer} draws this once it is downloaded to this computer ({size}).', 'renderer', 'size'),
    needsHere: message('{renderer} cannot draw this here: {why}', 'renderer', 'why'),
    download: 'Download',
    downloading: 'Downloading…',
    language: 'language',
    editAtom: message('Edit {what}', 'what'),
    doubleClick: 'Double-click to edit',
    /** Math typeset (0495): its TeX shown to be changed as it is clicked; a formula in the line, double-clicked. */
    mathTitle: 'Click to change the formula',
    mathInlineTitle: message('${tex}$ (double-click to edit)', 'tex'),
    mathCannot: message('This cannot be typeset: {why} (double-click to edit)', 'why'),
    mathDefines: message('Defines {names}', 'names'),
    /** A plain block in a language this document runs as a chunk (0510): shown, not run, and how to make it run. */
    shownNotRun: 'Shown, not run',
    shownNotRunTitle: message('This block shows {language} code; nothing runs it. A chunk ({fence}) runs.', 'language', 'fence'),
    makeChunk: 'Make it a chunk',
    makeChunkTitle: message('Make it a chunk ({fence}), to run it', 'fence'),
    /** A language nothing knows, a letter or two from one something does (0510). */
    meant: message('Did you mean {word}?', 'word'),
    meantTitle: message('Nothing knows “{written}”: neither drawn nor highlighted. Click to make it {word}.', 'written', 'word'),
  },
});
