// Every word the client shows (decision 0044), put together here as one object, `S`, by area: English for now,
// laid out to be translated. Plain strings, and functions for those that take values. Vue templates and the
// plain-DOM code (ask.ts, nodeviews.ts, runs.ts) read them from here. The words common to all are below; the rest are
// in strings/, by what they are for (0613): the window (shell.ts), documents and files (files.ts), workspaces
// (workspaces.ts), you (identity.ts), the people in a workspace (people.ts) and Settings (settings.ts), with how they
// put words together in wording.ts.
//
// The words: a document is *saved* (written to its file, and kept in its
// history as a *version*); a workspace has a *personal backup* and other
// *devices*; the app talks to a *host* with an *access code*. Commit ids,
// branch names and command-line flags stay behind a "Details" disclosure.
// Spelling is British, as in the docs.
//
// Translated (0269): a section made with `messages('core', {…}, '<section>')` is in the language chosen in Settings ›
// You, where a pack gives its words, else in this English; a message that takes values is ICU MessageFormat
// (`message('{count, plural, one {# file} other {# files}}', 'count')`). Every section is made so; the functions in
// them are English alone until each is converted to a `message()`, a section at a time.
import { message, messages } from '@kuraa-writer/language-kit';
import { filesStrings } from './strings/files.js';
import { workspacesStrings } from './strings/workspaces.js';
import { identityStrings } from './strings/identity.js';
import { peopleStrings } from './strings/people.js';
import { settingsStrings } from './strings/settings.js';
import { shellStrings } from './strings/shell.js';

export { count, listOf, plural } from './strings/wording.js';

export const S = {
  common: messages('core', {
    cancel: 'Cancel',
    close: 'Close',
    ok: 'OK',
    yes: 'Yes',
    no: 'No',
    save: 'Save',
    remove: 'Remove',
    removeEllipsis: 'Remove…',
    rename: 'Rename',
    renameEllipsis: 'Rename…',
    delete: 'Delete',
    deleteEllipsis: 'Delete…',
    create: 'Create',
    dismiss: 'Dismiss',
    /** What a screen reader says before a note in passing (the toast's), and calls the corner they are in (F8 goes there). */
    notification: 'Notification',
    notifications: 'Notifications',
    details: 'Details',
    retry: 'Try again',
    back: 'Back',
    done: 'Done',
    copy: 'Copy',
    copied: 'Copied',
    share: 'Share…',
    loading: 'Loading…',
    none: '—',
    anonymous: 'Anonymous',
    you: ' (you)',
    open: 'Open',
    compare: 'Compare',
    /** A (?) beside a setting (0152): its name. */
    aboutThis: message('About {what}', 'what'),
    moreAbout: 'More about this',
  }, 'common'),
  ...filesStrings,
  ...workspacesStrings,
  ...identityStrings,
  ...peopleStrings,
  ...settingsStrings,
  ...shellStrings,
} as const;

/** The connection's state, for people. */
export const connectionLabel = (state: string): string => {
  const c = S.connection;
  return ({ connecting: c.connecting, connected: c.connected, disconnected: c.disconnected, unauthorized: c.unauthorized, none: c.none } as Record<string, string>)[state] ?? state;
};
