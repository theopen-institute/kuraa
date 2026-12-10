// Every word the client shows, in one place (decision 0044): English for now,
// laid out to be translated later. Plain strings, and functions for those that
// take values. Vue templates and the plain-DOM code (ask.ts, nodeviews.ts,
// runs.ts) read them from here. No framework: a translation would be another
// object of the same shape.
//
// The words: a document is *saved* (written to its file, and kept in its
// history as a *version*); a workspace has a *personal backup* and other
// *devices*; the app talks to a *host* with an *access code*. Commit ids,
// branch names and command-line flags stay behind a "Details" disclosure.
// Spelling is British, as in the docs.
//
// Translated (0269): a section made with `messages('core', {…}, '<section>')` is in the language chosen in Settings ›
// You, where a pack gives its words, else in this English; a message that takes values is ICU MessageFormat
// (`message('{count, plural, one {# file} other {# files}}', 'count')`). The rest is English alone until it is
// converted, a section at a time.
import { message, messages } from '@kuraa-writer/language-kit';
import { keyLabel } from './keys.js';
import type { FeatureCategory } from '@kuraa-writer/feature-kit';

const rules = new Intl.PluralRules('en');

/** A count with its noun: count(3, 'file', 'files') → '3 files'. */
export function count(n: number, one: string, other: string): string {
  return `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;
}

/** The noun alone, for a count shown elsewhere: plural(1, 'change', 'changes') → 'change'. */
export function plural(n: number, one: string, other: string): string {
  return rules.select(n) === 'one' ? one : other;
}

/** A list in words: 'a, b and c'. */
export function listOf(items: string[]): string {
  return new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(items);
}

const quote = (s: string) => `“${s}”`;
const dateTime = (d: Date | string) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** Names as words: "Ada", "Ada and Bo", "Ada, Bo and Cy". */
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
/** Names as alternatives: "A", "A or B", "A, B or C". */
const either = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`);

/** A component's word for a credential, inside a sentence: 'One-time code' → 'one-time code', but 'API key' kept. */
const lowered = (w: string) => (/^[A-Z]{2}/.test(w) ? w : w.charAt(0).toLowerCase() + w.slice(1));

export const S = {
  common: messages('core', {
    cancel: 'Cancel',
    close: 'Close',
    ok: 'OK',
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

  /** The connection to the host: the light beside the workspace's name, and the document's menu. */
  connection: {
    connecting: 'Connecting…',
    connected: 'Connected',
    disconnected: 'Offline',
    unauthorized: 'Access code not accepted',
    none: 'No document open',
    here: (n: number) => `${n.toLocaleString()} here`,
    /** With no document open: the host, and how the workspace syncs. */
    host: 'Connected to the host',
    noHost: 'Cannot reach the host',
    devices: (online: number, total: number, servers = 0) => (total === 1 && servers === 1 ? (online ? 'Syncing with the server' : 'The server is not connected') : total === 1 ? (online ? 'Syncing with your other device' : 'Your other device is not connected') : `Syncing with ${online.toLocaleString()} of ${total.toLocaleString()} devices`),
    alone: 'Not shared with other devices',
    onlineSyncing: 'Personal backup: syncing…',
    onlinePending: (n: number) => `Personal backup: ${count(n, 'save', 'saves')} not there yet`,
    onlineUpToDate: 'Personal backup: up to date',
    /** A link naming a host this browser does not know (M4, 0613): asked before the page connects to it. */
    askOther: (host: string) => `Connect to ${host}? The link you opened names this host, which this browser has not used before. Connect only if you trust it.`,
    connect: 'Connect',
  },

  /** The banners at the top of the page while the connection is lost. */
  offline: {
    title: 'You are offline.',
    kept: 'Your changes are kept and will be sent when the connection returns.',
    unsent: (n: number) => (n ? `${count(n, 'change', 'changes')} not yet sent.` : 'Nothing is waiting to be sent.'),
    retry: 'Try again now',
    rejectedManaged: 'The app lost its connection to your workspaces.',
    reconnect: 'Reconnect',
    rejected: 'The host did not accept your access code.',
    changeCode: 'Change the access code…',
  },

  /** The core's commands as Go to file lists them after `>` (0192). */
  commands: {
    documentGroup: 'The open document',
    newDocument: 'New document',
    /** File › Add a workspace… in the desktop app: the dialog's three ways (a new folder, an existing one, joined). */
    addWorkspace: 'Add a workspace…',
    /** Edit › Undo and Redo (0398): the text's where it is typed, else the files' (0397). */
    undo: 'Undo',
    redo: 'Redo',
    /** The panes (0489): split either way, the whole area split along an edge, the active one closed. */
    splitRight: 'Split right',
    splitDown: 'Split down',
    splitWindowRight: 'Split the window right',
    splitWindowDown: 'Split the window down',
    closePane: 'Close this pane',
    closeTab: 'Close this tab',
    /** Navigation's column (0168), whichever surface is in it (the sidebar, or another: 0424). */
    showNavigation: 'Show navigation',
    hideNavigation: 'Hide navigation',
    source: 'Show the source',
    text: 'Show the text, not its source',
    /** The formatting bar over the text, on a computer (0396). */
    showFormatBar: 'Show the formatting bar',
    hideFormatBar: 'Hide the formatting bar',
    insertTable: 'Insert a table',
    /** A `kuraa://open` link to the open document, for other apps (0502). */
    copyLink: 'Copy Kuraa link',
    nextConflict: 'Next conflict',
    settings: 'Settings',
    /** The shortcuts sheet, opened to change them (0526). */
    changeShortcuts: 'Change shortcuts…',
  },

  /** The main area's panes and their tabs (0178). */
  panes: {
    divider: 'Share between the panes',
    dividerTip: 'Drag to share the room between the panes; double-click for equal shares',
    tabs: 'Open in this pane',
    close: (name: string) => `Close ${name}`,
    closeTab: 'Close',
    closeOthers: 'Close the others',
    /** A tab's menu and a pane's (0489): what it shows, again in a new pane to the right or below. */
    splitRight: 'Split right',
    splitDown: 'Split down',
    /** A tab's menu, while there are several panes (0489): the tab moved to the pane after its own. */
    moveToNext: 'Move to the next pane',
    /** A pane's menu (0489): the pane moved along an edge of the whole area. */
    moveToEdge: (edge: 'left' | 'right' | 'up' | 'down') => `Move to the ${{ left: 'left', right: 'right', up: 'top', down: 'bottom' }[edge]} of the window`,
    /** A pane's grip (0489), beside its × while there are several: dragged, the pane moved; pressed, its menu. */
    grip: 'Move this pane',
    gripTip: 'Drag to move this pane; click for its menu',
    /** A pane's ×, while there are several (0192). */
    closePane: 'Close this pane',
    /** A split asked for where a pane would be too small to use (0489). */
    noRoom: 'There is no room for another pane there. Make the window larger, or close a pane.',
    /** Where one pane is seen at a time (0343): the tabs' ＋, a file's menu; the other pane shown. */
    newTab: 'Open in a new tab',
    /** ＋ in a pane's tabs (0352): a new document in a new tab; held (or right-clicked), a document to open in one. */
    newDocumentTab: 'New document in a new tab',
    newDocumentTabTitle: 'New document in a new tab (hold, or right-click, to open a document in one)',
    /** The button at the right of the tabs, while there is one pane (0192, 0489). */
    beside: 'Split right: what this pane shows, again to its right (⌥: below it)',
    /** A file's menu, and ⌥-click (0192). */
    openToSide: 'Open beside',
    /** A new tab: ⌘-click (0192), said where it is not plain. */
    back: 'Back',
    forward: 'Forward',
    history: 'Back and forward in this tab',
    empty: 'Nothing open here. Open a file from the file tree, or drag one here.',
    chosen: (n: number) => `${n.toLocaleString()} chosen`,
    /** A new document's tab, before it has a title or a file (0097). */
    untitled: 'New document',
  },

  /** A peek over the page (0490): a document opened without leaving where you are. */
  peek: {
    label: 'Peek',
    close: 'Close',
    openAsPage: 'Open as a page',
    openBeside: 'Open in a pane beside',
    toCenter: 'Show in the middle',
    toSide: 'Show at the side',
    /** A file's menu, a link's (0490). */
    inSide: 'Open in a side peek',
    inCenter: 'Open in a centre peek',
  },

  /** Links to Kuraa from other apps (0391, step 2: appLinks.ts). */
  links: {
    untitled: 'Untitled',
    make: 'Make it',
    add: 'Add it',
    run: 'Run it',
    askNew: (title: string, ws: string) => `A link from another app asks to make a new document, “${title}”, in ${ws || 'this workspace'}.`,
    askAdd: (text: string, doc: string, ws: string) => `A link from another app asks to add this to “${doc}” in ${ws || 'this workspace'}:\n\n${text}`,
    askCommand: (label: string, ws: string) => `A link from another app asks to run “${label}” in ${ws || 'this workspace'}.`,
    dontAsk: 'Don’t ask again on this device (Settings › This computer)',
    added: (doc: string) => `Added to “${doc}”.`,
    notUnderstood: 'A link from another app was not understood.',
    noWorkspace: (name: string) => `A link from another app names a workspace that is not here: ${name}.`,
    theirs: (name: string | null) => `That is ${name ? `${name}’s` : 'someone else’s'}, who is signed in on this device too: it is not opened in yours.`,
    noneOpen: 'A link from another app names no workspace, and none is open.',
    noDocument: (path: string) => `A link from another app names a document that is not here: ${path}.`,
    noCommand: (id: string) => `A link from another app names a command there is not here: ${id}.`,
    failed: (why: string) => `A link from another app could not be followed: ${why}`,
    allowed: 'Links from other apps may make and add to documents, and run commands, without asking',
    allowedHint: 'Shortcuts and scripts open kuraa: links; so may any web page. Opening a document or Settings is never asked about.',
    /** The open document's link copied (0502). */
    copied: (doc: string) => `A link to “${doc}” is on the clipboard: other apps open it in Kuraa.`,
    notCopied: 'The link could not be put on the clipboard.',
  },
  app: {
    title: 'Kuraa',
    /** Above a document in a set (0167) or in another document (0574): the folders and documents it is in, to go back to. */
    documentCrumbs: 'Where it is',
    updateReady: (version: string) => `Kuraa ${version} is ready. It is put in place when Kuraa next starts.`,
    restartToUpdate: 'Restart now',
    /** An update held, as it would leave servers behind (0293): each server as hub (Notes, 0.19.2). */
    updateHeld: (version: string, servers: { server: string; workspace: string; release: string | null }[]) => {
      const named = servers.map((s) => `${s.server} (${s.workspace}${s.release ? `, ${s.release}` : ''})`).join(', ');
      const many = servers.length > 1;
      return `Kuraa ${version} is out, but it would no longer sync with ${named} until ${many ? 'those servers are' : 'that server is'} updated. After a week it updates as usual.`;
    },
    updateAnyway: 'Update anyway',
    /** Shows the update's release notes in the app (0262), or opens them in the browser where it has only their page (0143). */
    releaseNotes: 'Release notes',
    releaseNotesTitle: (version: string) => `What’s new in Kuraa ${version}`,
    /** Several releases' notes at once (0296): those since the version running, up to the update's. */
    releaseNotesTitleSince: (oldest: string, newest: string) => `What’s new in Kuraa ${oldest} to ${newest}`,
    /** A release's heading among several. */
    releaseNotesVersion: (version: string) => `Kuraa ${version}`,
    /** The release's page, in the browser. */
    releaseNotesPage: 'View on GitHub',
    chooseWorkspace: 'Choose a workspace',
    noWorkspaces: 'No workspaces yet',
    workspaceIs: 'A folder of documents, with every version kept. Make one, or join one with an invite link.',
    noneOpen: 'None of this host’s workspaces can be opened now.',
    addWorkspace: 'Add a workspace…',
    openFolder: 'Open a folder…',
    /** The quiet button where navigation was, while it is hidden (0168): the sidebar, or another surface (0424). */
    showNavigation: 'Show navigation',
    /** The window's row (0514): the button that puts navigation away, at the row's part over it. */
    hideNavigation: 'Hide navigation',
    /** In the window's row (0514), while an update waits: pressed, what it is is said again. */
    updateReadySign: 'Update ready',
    updateReadySignTip: (version: string) => `Kuraa ${version} is ready: restart to put it in place`,
    updateHeldSign: 'Update waiting',
    updateHeldSignTip: (version: string) => `Kuraa ${version} is out, held for your servers`,
    /** Who else has the open document open, in the window's row (0514). */
    hereNow: (names: string[]) => `Here now: ${names.join(', ')}`,
    /** Whose window this is, where several people are signed in on this computer (0479), in its row (0514). */
    whoseWindow: (name: string) => `${name}’s window: Settings › You`,
    /** The same, in place of the document's ⋯ (0568), its menu. */
    whoseWindowMenu: (name: string) => `${name}’s window: this document’s views, versions and settings`,
    /** The page alone (0120) left, on a touch screen, where there is no Escape key (0349). */
    leavePageAlone: 'Done',
    leavePageAloneLabel: 'Show everything again',
    /** The edge of navigation's column (0186), dragged to make it wider or narrower. */
    navigationWidth: 'Width of navigation',
    navigationWidthTip: 'Drag to make navigation wider or narrower; double-click for its first width',
    cannotOpenFolder: 'Folders cannot be opened here: this host holds one workspace.',
    versionMismatch: (label: string) => `This app and the host read ${label} documents differently, as one of them is newer. Update the app, or ask whoever runs the host to update it, before editing.`,
    versionMismatchDetails: (label: string, mine: number, theirs: number) => `${label}: version ${mine} here, ${theirs} on the host.`,
    /** A document's tab with no surface in use that opens it (0423 §2, step 4): the editor turned off, say. */
    noEditor: (label: string) => `No editor in use opens ${label} documents here.`,
    noEditorVersion: 'No editor in use shows past versions of this document here.',
    noEditorSettings: 'Choose an editor in Settings',
    noEditorSettingsTip: 'Turn an editor on in Settings › Components',
    cannotOpenWorkspace: (name: string, why: string) => `${name} cannot be opened: ${why}`,
    removeBroken: (name: string, why: string) => `${quote(name)} cannot be opened: ${why}. Remove it from this list?`,
    /** `onlyHere` (0545): this device holds work no other has, said before its folder may go to the Trash. */
    removeWorkspace: (name: string, path?: string, onlyHere = false) =>
      `Remove this device from ${quote(name)}? This computer stops syncing it. The folder stays${path ? ` (${path})` : ''} unless you tick below, you stay in the workspace, and no one is told. To leave it, use Leave this workspace.${onlyHere ? ' No other device has all of its work yet: if its folder goes to the Trash, the Trash holds the only copy.' : ''}`,
    stopUsing: 'Remove this device',
    /** The box under Remove this device… (0545). */
    removeFolderToo: 'Also move its folder to the Trash',
    /** Delete this workspace… (0545), asked once it may be. */
    deleteWorkspace: (name: string) =>
      `Delete ${quote(name)}? It is taken off all your computers, and each moves its folder to the Trash as it hears (where a device has no Trash, Kuraa keeps it 30 days). Your personal backups of it are kept. No one else is in it.`,
    delete: 'Delete',
    /** Where a workspace's folder went (0545). */
    folderInTrash: (name: string) => `The folder of ${quote(name)} is in the Trash.`,
    folderKept: (name: string, path: string) => `The folder of ${quote(name)} is kept for 30 days at ${path}, then deleted.`,
    /** A workspace whose folder a cloud storage service keeps (0103). */
    inCloud: (name: string, service: string) => `${quote(name)} is in a folder ${service} syncs, which slows it down and can damage its history. Move it out.`,
    moveOutOfCloud: 'Move it…',
    moveAsk: (name: string, service: string, from: string | undefined, into: string) => `Move ${quote(name)}${from ? ` from ${from}` : ''} into ${into}? R packages its code uses are reinstalled on its next run.`,
    move: 'Move',
    moving: (name: string, service: string) => `Moving ${quote(name)}… This can take a few minutes while ${service} lets go of it.`,
    moved: (name: string, path?: string) => (path ? `Moved ${quote(name)} to ${path}.` : `Moved ${quote(name)}.`),
    joined: (name: string) => `Joined ${quote(name)}.`,
    made: (name: string) => `Made ${quote(name)}.`,
    workspace: 'Workspace',
    workspaces: 'Workspaces',
    files: 'Files',
    thisWorkspace: 'this workspace',
  },

  /** Renaming the workspace for everyone in it (0061). */
  workspaceName: {
    prompt: 'Rename this workspace for everyone in it',
    rename: 'Rename',
    renamed: (name: string) => `Renamed the workspace ${quote(name)}, for everyone in it.`,
  },

  versions: {
    restorePaused: (why: string) => `${why} Restore the version once it is done.`,
    restoreAsk: (date: string) => `Make the document read as it did on ${date}? You can undo it (${keyLabel('Mod-z')}).`,
    restore: 'Restore',
    cannotRestore: 'The document cannot be changed here now, so the version was not restored.',
    restored: (date: string) => `Restored the version of ${date}.`,
    useOutsideAsk: (name: string) => `Make the document read as ${name}? You can undo it (${keyLabel('Mod-z')}).`,
    useOutside: 'Use this version',
    usedOutside: 'The document now reads as the outside edit.',
    date: dateTime,
  },

  /** Saving, as the host reports it (decision 0037). */
  saving: {
    paused: 'Saving is paused',
    failing: 'Saving is not working just now',
    ok: 'Saving again: everything is saved.',
    retrying: 'Kuraa keeps trying. Your edits are kept in the meantime.',
  },

  menu: {
    source: 'Source',
    /** The formatting bar over the text, on a computer (0396), shown or not. */
    formatBar: 'Formatting bar',
    documentSettings: 'Document settings…',
    /** Over the panels a document's menu shows (0192). */
    show: 'Show',
    /** The bar over a document while it keeps conflicts (0192: their Next was in the ⋯ menu). */
    conflicts: (n: number) => `${count(n, 'conflict', 'conflicts')} in the text`,
    nextConflict: 'Next',
    nextConflictTitle: 'Go to the next conflict',
    /** The menu's foot: what was typed here has reached the host (it keeps it, and writes it to the file). */
    allSaved: 'All changes saved',
    saving: 'Saving…',
    /** Not connected, with changes made here waiting: kept in this window, sent when it reconnects. */
    notSaved: (n: number) => `${count(n, 'change', 'changes')} not saved yet`,
    /** The latest version in the history, this session. */
    lastVersion: (t: string) => `Last version ${t}`,
    versionDetails: (hash: string) => `Latest version: ${hash}`,
    renameWorkspace: 'Rename workspace…',
    renameWorkspaceTitle: 'Rename this workspace for everyone in it',
    removeWorkspace: 'Remove this device from this workspace…',
    removeWorkspaceTitle: 'Stop syncing it on this computer; the folder stays unless you choose to move it to the Trash',
    removeWorkspaceAbout: 'This computer only: it stops syncing. The folder stays, or goes to the Trash if you tick so. You stay in the workspace.',
    /** For a workspace you are alone in (0545). */
    deleteWorkspace: 'Delete this workspace…',
    deleteWorkspaceTitle: 'Delete it on all your computers; their folders go to the Trash',
    deleteWorkspaceAbout: 'For a workspace no one else is in: taken off all your computers, each folder moved to the Trash. Your personal backups of it are kept.',
    /** Leave this workspace… chosen by its owner when no one else is in it (0545): no one to hand it to. */
    leaveAlone: (name: string) => `No one else is in ${quote(name)}, so there is no one to leave it to. To be rid of it, use Delete this workspace…`,
    leaveWorkspace: 'Leave this workspace…',
    leaveTitle: 'Take yourself out of this workspace; everyone in it is told',
    leaveAbout: 'You are taken out, on all your computers, and everyone is told. You keep your copy; someone can invite you back.',
    /** Leave this workspace… chosen by its owner, who may not leave (0230): why, and what to do (0484). */
    leaveOwner: (name: string) => `You are the owner of ${quote(name)}, so you can’t leave it yet. First make someone else the owner: choose them in the list above, then Transfer ownership. Then you can leave.`,
    leave: 'Leave',
    leaveAsk: (name: string) => `Leave ${quote(name)}? Your computers stop syncing it, and everyone is told. You keep your copy, and someone can invite you back.`,
    help: 'Markdown and shortcuts',
    helpTitle: (key: string) => `Everything you can type, and the keys (${key})`,
  },

  /** This device's name (0332): asked when Kuraa first starts here, and in Settings › You. */
  device: {
    label: 'This device’s name, seen by everyone in your workspaces',
    /** A suggestion: your first name and the device's kind. */
    suggestion: (first: string, kind: string) => `${first}’s ${kind}`,
    kinds: { iphone: 'iPhone', ipad: 'iPad', phone: 'phone', tablet: 'tablet', mac: 'Mac', pc: 'PC', computer: 'computer' },
    failed: (why: string) => `This device could not be named: ${why}`,
  },

  /** Your keys in Settings › You (0433): who you are, on which devices, and the acts that change that. */
  account: {
    signedIn: (name: string, device: string | null) => (device ? `Signed in as ${name} on ${device}.` : `Signed in as ${name}.`),
    noIdentity: 'Set your name in Settings › You, and what you save here is marked as yours.',
    /** At the top of Settings › You while it is so (0577), and in the welcome. */
    recoveryHere: 'Your recovery key is on this device only. If this device is lost, your recovery key is lost with it, and with it the way to get your identity back.',
    /** Under Your identity, where the line above says the rest. */
    recoveryHereShort: 'Your recovery key is on this device only.',
    recoverySaved: 'Your recovery key is saved elsewhere.',
    /** Where this device keeps your identity's key (0454). */
    identityKeyMemory: 'This device has no key store, so your identity’s key is kept only until Kuraa closes. Copy your identity now and keep it in a password manager: you paste it when something needs it.',
    identityKeyElsewhere: (holder: string | null) => `Your identity is kept on ${holder ?? 'another device of yours'}. Adding or removing a device is done there, or here with your identity line, pasted when you are asked for it.`,
    /** The device keeping your identity, in its row (0454). */
    keeps: 'keeps your identity',
    move: 'Move your identity…',
    moveTitle: 'Move your identity',
    moveAbout: 'On the device that is to keep your identity, open Settings › You and choose Keep your identity on this device…, then type the three words it shows here. This device then goes on as one of your devices, vouched for.',
    moveLabel: 'The three words the other device shows',
    movePlaceholder: 'three words',
    moveGo: 'Move',
    movingAsks: (name: string) => `${quote(name)} asks to keep your identity.`,
    movingYes: 'Move it there',
    notMoved: (name: string) => `Your identity stays here: ${name} was not given it.`,
    moved: (name: string) => `Your identity is kept on ${name} now. If you keep its line in a password manager, copy it again from there: the old line no longer works.`,
    keepHereInstead: 'Keep your identity on this device…',
    keepHereAbout: 'Type these three words on the device keeping your identity now, in Settings › You › Move your identity…. Your identity is then kept here, with a key made here.',
    keptHereNow: 'Your identity is kept on this device now. If you keep its line in a password manager, copy it again: the old line no longer works.',
    onlyAsk: 'Your identity may also be kept on other devices of yours, copied there before. Keep it only on this device: it moves to a key made here, and your other devices go on as devices vouched for.',
    keepOnly: 'Keep it only here',
    keptOnly: 'Your identity is kept only on this device now. If you keep its line in a password manager, copy it again: the old line no longer works.',
    // 0578: renamed while the identity's key is in the system's key store, which Kuraa reads only when you confirm it is you.
    nameToSay: (name: string) => `Your workspaces still show your old name. Your identity says ${quote(name)} to them once you confirm it is you.`,
    sayName: 'Confirm…',
    nameSaid: 'Your workspaces show your new name as they sync.',
    // 0453, M4: not on this device, and never said to be saved (from before Kuraa asked, or lost as it was written).
    recoveryMissing: 'Your recovery key is not on this device. Without it, a lost device cannot be recovered from.',
    recoveryHaveIt: 'I have it saved',
    saveRecovery: 'Save it…',
    devices: 'Your devices',
    thisDevice: 'this device',
    unnamed: (key: string) => `A device of yours (${key})`,
    seen: (ago: string) => `seen ${ago}`,
    seat: 'browser on a server',
    remove: 'Remove…',
    removeTitle: (name: string) => `Stop ${name} syncing your workspaces`,
    add: 'Add a device…',
    /** What kind of device, chosen in Add a device…: the steps differ (0435). */
    addKind: 'Where you will use Kuraa',
    addDevice: 'Another computer or phone',
    addDeviceAbout: 'It shows three words; you type them here. Your identity stays here.',
    /** Adding a device (0454): the words it shows, typed on the device holding your identity. */
    addDeviceWords: 'On the new device, choose Sign in from another device, and type the three words it shows here while it stays open. No one from Kuraa will ever ask you for them.',
    addDeviceLabel: 'The words your new device shows',
    addDevicePlaceholder: 'three words',
    addDeviceGo: 'Add',
    added: (name: string) => `${name} is one of your devices now. Your identity stays on this one.`,
    /** A device's request, shown before anything is signed for it (0473 W4). */
    asks: (name: string) => `${quote(name)} asks to be one of your devices.`,
    asksAbout: 'Say yes only if that is the device showing these words, and it is yours. Nothing is signed for it until you do.',
    asksYes: 'It’s mine',
    asksNo: 'Not mine',
    notAdded: (name: string) => `${name} was not added. Nothing was signed for it.`,
    addBrowser: 'A browser, on a server',
    addBrowserAbout: 'Type the four words the server’s sign-in page shows.',
    /** Settings › You: who you are here, your recovery key and the keys (0484). */
    identityHead: 'Your identity',
    lost: 'Lost a device, or someone has your identity?',
    lostAbout: 'Recovering gives your identity a new key, shutting out any device someone else may have. Your other devices then sign in again, and you save a new recovery key.',
    signInHere: 'Sign in here as you from another device',
    signInHereAbout: 'Show three words here and type them on the device holding your identity (Settings › You › Add a device…). Or paste your identity line, to keep your identity on this device.',
    replaceAsk: (name: string) => `This device stops working as ${name}. To let someone else use Kuraa here, sign out instead.`,
    replace: 'Replace it',
    keys: 'Keys',
    /** A device whose key your identity revoked, from another device of yours: it comes back by signing in again. */
    removedHere: 'This device was removed from your workspaces on another of your devices. Sign in again to use them here.',
    again: 'Sign in again',
    againAbout: 'Type the three words shown here on the device holding your identity (Settings › You › Add a device…), or paste your identity line or recovery key.',
    againPlaceholder: 'kuraa-id:…  or kuraa-recovery:…',
    againLabel: 'Your identity, from another device, or your recovery key',
    againDone: 'Signed in again: your workspaces sync here again.',
    /** Removing one of your devices (0433): one dialog, from Account and from a workspace's People. */
    removeAsk: (name: string, seen: string | null) => (seen ? `Remove ${name} (seen ${seen})?` : `Remove ${name}?`),
    removeWhat: 'It stops syncing your workspaces and no longer counts as you. It keeps the copies it has, and can come back by signing in again.',
    recentlySeen: (ago: string) => `It was in use ${ago}. Is it really gone?`,
    /** A server's place removed with the browsers signing in through it (0533). */
    removeBrowsers: (browsers: string[]) => `${listOf(browsers)} ${browsers.length === 1 ? 'signs' : 'sign'} in there, and ${browsers.length === 1 ? 'is' : 'are'} signed out with it.`,
    elsewhere: 'It is lost or stolen: block it from my workspaces',
    elsewhereWarning: 'Warning: this alone does not shut it out for good.',
    elsewhereWhat: 'It still holds your identity, so whoever has it can sign in as you again. Recover your identity next (Settings › You › Lost a device…) to block it for good.',
    /** Lost or stolen, where your identity is on this device (0435): blocked, then your identity recovered at once. */
    recoverWhat: (name: string) => `Your identity also gets a new key, so the copy on ${name} counts for nothing. Whoever recovers your identity first keeps it, so do it now.`,
    recoverKeyHere: 'Your recovery key is on this device, and is used.',
    recoverKeyAsk: 'Paste the recovery key you saved when you made your identity.',
    recoverKeyLabel: 'Your recovery key',
    recoverNoKey: (name: string) => `Warning: without your recovery key, ${name} is blocked only until whoever has it signs in as you again.`,
    keepAsk: 'Your other devices keep syncing. Untick any you also doubt.',
    blockRecover: (name: string) => `Block ${name} and recover my identity`,
    blockOnly: (name: string) => `Block ${name} only`,
    /** A lost device that never held your identity (0473, W2): removing it is enough. */
    keyOnlyWhat: (name: string) => `${name} never held your identity, only a key of its own, so removing it is enough: it can no longer act as you, and each workspace it was in gets a new secret. No recovery is needed.`,
    recoveredNotRemoved: (name: string, why: string) => `Your identity is recovered, and kept on this device now, but ${name} could not be removed yet: ${why}. Try again.`,
    recoverAgain: 'Recover my identity',
    recovering: 'Recovering…',
    recoverNotYours: 'That recovery key is another identity’s.',
    blockedNotRecovered: (name: string, why: string) => `${name} is blocked, but your identity was not recovered: ${why}`,
    recoveredTitle: (name: string) => `${name} is blocked, and your identity recovered`,
    recoveredWhat: 'A new recovery key was made on this device. Save it somewhere safe, away from your devices.',
    recoveredOthers: (names: string[]) => `${list(names)} ${names.length > 1 ? 'keep' : 'keeps'} syncing, as ${names.length > 1 ? 'devices' : 'a device'} of yours: your identity is kept on this one now.`,
    /** The list a recovery ends with (0454): the credentials the lost device had. */
    lostCredentials: 'The lost device had the credentials your devices share. Kuraa cannot revoke them: change each where it was made.',
    /**
     * What to do about one credential: the component that keeps it (by its name for people, else the name it is kept
     * by), on which site for one kept by site, whose account it reaches, and what the component says to do where it was
     * made (its `revoke`, 0474), else the core's sentence.
     */
    credentialAdvice: (c: { name: string; account: string | null; label?: string; site?: string; revoke?: string }): string =>
      `${c.label ?? c.name}${c.site ? ` on ${c.site}` : ''}${c.account ? ` (${c.account})` : ''}: ${c.revoke ?? 'change it where it was made, and enter the new one in Kuraa.'}`,
    removedRecovered: (name: string) => `${name} is blocked, and your identity recovered.`,
    removeButton: (name: string) => `Remove ${name}`,
    removing: 'Removing…',
    removed: (name: string) => `${name} is removed. It can come back by signing in again on it.`,
    removedElsewhere: (name: string) => `${name} is removed, and your workspaces have new secrets. Recover your identity next to block it for good.`,
    /** How long ago: just now, minutes, hours, days, else the date. */
    ago: { now: 'just now', minute: 'a minute ago', minutes: (n: number) => `${n} minutes ago`, hour: 'an hour ago', hours: (n: number) => `${n} hours ago`, day: 'yesterday', days: (n: number) => `${n} days ago`, on: (date: string) => `on ${date}` },
  },

  /** Several people on one device (0402): signing out of it, and who is using it. */
  onDevice: {
    /** The welcome, where others are kept on this device. */
    whoIs: 'Who is using Kuraa?',
    whoIsAbout: 'Choose yourself to carry on.',
    switching: (name: string) => `Signing in as ${name}…`,
    /** Settings › You. */
    signOut: 'Sign out…',
    signOutTitle: 'Sign out of Kuraa on this device, so someone else can use it',
    signOutAsk: 'Sign out of this device?',
    signOutAbout: 'Your workspaces stop syncing here until you sign in again. Anyone using this device can sign back in as you by choosing your name.',
    signOutComputer: 'Your workspaces stay where they are, and anyone using this computer can open their folders.',
    signOutPhone: 'Your workspaces stay on this device, out of the Files app’s sight until you sign in again.',
    remove: 'Remove my workspaces from this device',
    removeAbout: 'Their folders are deleted here, once their newest work is on another of your devices or a server.',
    onlyHere: (names: string[]) => `${list(names)} ${names.length === 1 ? 'has' : 'have'} work no other device of yours has yet. Removing ${names.length === 1 ? 'it' : 'them'} now loses that work.`,
    keepAndSignOut: 'Keep them and sign out',
    removeAnyway: 'Remove them anyway',
    signOutButton: 'Sign out',
    signingOut: 'Signing out…',
    /** Signing out from the desktop app's Accounts menu: the page covered meanwhile. */
    signingOutAbout: 'Saving your work and syncing it before you go.',
    failed: (why: string) => `Could not sign out: ${why}`,
    /** Deleting your keys as you sign out (step 3): warned of, never refused. */
    deleteKeys: 'Delete my keys from this device',
    deleteKeysWarning: 'To sign in here again you will need another device of yours, or your recovery key.',
    noOtherDevice: 'No other device of yours is known to this one: to sign in again, here or anywhere, you will need your recovery key.',
    recoveryOnlyHere: 'Your recovery key is on this device only, and is deleted with the rest: save it somewhere safe first.',
    lastCopy: 'This is the only device with your identity, and your recovery key is not saved elsewhere. If you delete your keys, no one can sign in as you again.',
    credentialsLost: (names: string[]) => `Lost with your keys, as only this device has them: ${list(names)}.`,
    showRecovery: 'Show my recovery key',
    recoveryLabel: 'Your recovery key',
    recoverySaved: 'I have saved it',
    deleteAnywayAsk: 'Delete your keys anyway?',
    deleteAnywayAbout: 'Your work stays in your workspaces, but no one can sign in as you again.',
    deleteAnyway: 'Delete them anyway',
    /** Signing in again where your keys were deleted. */
    signInAs: (name: string) => `Sign in as ${name}`,
    signInAsAbout: (name: string) => `${name}’s keys were deleted when they signed out. Type the three words another of their devices shows (Settings › You › Add a device… › Show as words), or paste their identity line or recovery key.`,
    signInAsLabel: 'Words, identity line or recovery key',
    signInAsButton: 'Sign in',
    signingInAs: 'Signing in…',
    notThem: (name: string) => `Not ${name}?`,
    /** Who is using Kuraa?: someone whose keys were deleted, and forgetting them. */
    keysGone: 'signs in again',
    forget: 'Forget',
    forgetTitle: (name: string) => `Take ${name} off this device, with the workspaces kept for them`,
    forgetAsk: (name: string) => `Forget ${name}? Their name, their settings and the workspaces kept for them are deleted from this device.`,
    forgetOnlyHere: (names: string[]) => `${list(names)} ${names.length === 1 ? 'has' : 'have'} work no other device has yet: forgetting loses it.`,
    forgetAnyway: 'Forget anyway',
    /** Several people signed in at once (0479, step 5): Settings › You's, and its dialog. */
    someone: 'Someone',
    signedInHere: 'Signed in on this device',
    you: 'you',
    show: 'Show',
    signInSomeone: 'Sign in to another account…',
    signInSomeoneHeading: 'Sign in to another account',
    signInSomeoneTitle: 'Another account signed in beside yours, in a window of its own',
    signInSomeoneAbout: 'Another account signs in beside yours, in a window of its own. You stay signed in.',
    someoneNew: 'Someone new',
    someoneNewAbout: 'A window of their own asks who they are: new to Kuraa, or using it on another device.',
    signingInSomeone: 'Signing in…',
    signInFailed: (why: string) => `Could not sign them in: ${why}`,
    /** A person's window brought forward (a computer's), or their page shown in this window (a phone's). */
    showTitle: (name: string) => `${name}’s window`,
    switchTitle: (name: string) => `Switch to ${name}`,
  },

  settings: {
    title: 'Settings',
    welcome: 'Welcome to Kuraa',
    welcomeQuestion: 'What should we call you?',
    welcomeAbout: 'Your name and colour show beside what you type; your email credits you as a co-author.',
    /** Your recovery key, made with your identity and on this device only (0577). */
    welcomeRecovery: 'Kuraa made you a recovery key, kept on this device only. Save it somewhere else from Settings › You: if this device is lost, your recovery key is lost with it.',
    name: 'Your name',
    /** Your name changed in Settings, before it is saved (0292). */
    nameChangeAbout: 'Everyone in your workspaces will see the new name.',
    changeName: 'Change name',
    email: 'Email (optional), saved with your changes for everyone in your workspaces',
    colour: 'Cursor colour',
    /**
     * A setting of yours set differently on this device (0201, step 2), where your settings follow you (0205): offered
     * beside the setting as it is pointed at, and once set, said beneath it with a way back (0241).
     */
    setHere: 'Set differently on this device',
    setHereAbout: 'Changes here then stay on this device.',
    here: 'This device',
    hereAbout: 'Set differently on this device: a change to it here stays here.',
    otherDevicesUse: 'Your other devices use',
    otherDevicesNone: 'Your other devices have none set.',
    otherDevicesChoices: 'Your other devices use your usual choices.',
    useThat: 'Use that here too',
    useThose: 'Use those here too',
    host: 'Host address',
    code: 'Access code',
    saveConnection: 'Save connection',
    save: 'Save settings',
    start: 'Start writing',
    /** Welcome to Kuraa, for someone who uses it on another device already (0386). */
    haveKuraa: 'I use Kuraa on another device',
    haveKuraaAbout: 'Sign in with three words from it; your name and settings come with you.',
    signInQuestion: 'Sign in from your other device',
    signInAbout: 'On the device holding your identity, open Settings › You › Add a device…, and type the three words shown here.',
    /** Pasting the identity line instead (0454): it is then held on this device. */
    signInPaste: 'Or paste your identity line',
    signingIn: 'Signing in…',
    signInNone: 'Nothing arrived that signs you in. Try again with new words.',
    newHere: 'I am new to Kuraa',
    signedInAs: (name: string) => `Signed in as ${name}`,
    bringing: 'Bringing your settings from your other device…',
    broughtAbout: 'Your name, email and colour come from your other devices, and stay in step with them.',
    /** Your workspaces on your other devices, offered as the welcome signs you in (0387). */
    yoursLegend: 'Your workspaces',
    /** Settings › You › Your workspaces, beneath their order (0484): those on your other devices, not here. */
    yoursElsewhere: 'On your other devices',
    yoursAbout: 'Tick those to copy to this device.',
    /** Where it would be copied from (0464): "from", so that it is not read as on this device already. */
    yoursOn: (on: string[], backups: string[] = []) => (on.length ? `from ${either(on)}` : `from your backup at ${backups[0] ?? ''}`),
    /** The same list in Settings › You, each with its own Copy here… (0376). */
    yoursHereAbout: 'On your other devices or backups, but not on this one. A workspace shows here once this device has synced with one that holds it. One opened from a folder and never shared shows once it syncs.',
    yoursNone: 'Every workspace your devices hold is on this one too.',
    yoursCopy: 'Copy here…',
    /** How far this device has heard from your others (0461), under the list: why one may be missing. */
    yoursArriving: 'Your settings are still coming from your other device. Your workspaces show here once they arrive.',
    yoursConnected: (names: string[]) => `Connected to ${list(names)}. A workspace just added there can take a few minutes to show here.`,
    yoursNotConnected: (names: string[], ago: string | null) =>
      `Not connected to ${list(names)}${ago ? ` (last connected ${ago})` : ''}. A workspace added there since shows here once ${names.length > 1 ? 'one of them' : 'it'} is on.`,
    /**
     * In a browser signed in to a server (0467): the server cannot see your list of workspaces, so your other devices
     * are asked for it, as you confirm with your passkey.
     */
    yoursAskAbout: 'This server can’t see which workspaces are on your other devices. Ask them, and confirm with your passkey.',
    yoursAsk: 'Ask your other devices…',
    yoursAskAgain: 'Ask again…',
    yoursAsking: 'Asking…',
    yoursAsked: 'As your other devices answered.',
    yoursAskedNone: 'Your other devices have no workspace that isn’t here already.',
    yoursAskNoKey: 'This browser has no key of yours to confirm with, so your other devices can’t be asked from here. Sign in here again from the Kuraa app.',
    yoursAskConnected: (names: string[]) => `Connected to ${list(names)}.`,
    yoursAskNotConnected: (names: string[], ago: string | null) =>
      `Not connected to ${list(names)}${ago ? ` (last connected ${ago})` : ''}. Open Kuraa on ${names.length > 1 ? 'one of them' : 'it'} to ask.`,
  },

  help: {
    title: 'Markdown and shortcuts',
    about: 'Type markdown and it is formatted as you go; Backspace straight after turns it back.',
    filter: 'Filter',
    filterLabel: 'Filter the list',
    none: (q: string) => `Nothing here for “${q}”.`,
    /** Between a cue and the Enter that makes it (``` then ↵), and between keys that do the same. */
    then: 'then',
    or: 'or',
    findYourWay: 'Finding your way',
    app: 'Undo, settings, help',
    tree: 'File list',
    newDocument: 'New document',
    navigation: 'Hide or show navigation',
    beside: 'Split the pane right',
    splitDown: 'Split the pane down',
    back: 'Back, to what this tab showed before',
    forward: 'Forward again',
    /** One of the first nine workspaces, by its key (0532). */
    openWorkspace: (name: string) => `Open ${name}`,
    /** Its key is its place in the workspaces' order (0532), arranged in Settings › You, not here. */
    workspaceNote: 'by its place in the workspaces menu',
    menu: 'Settings',
    /** ⌥⌘, (0483: Settings at You, as ⌘, opens it), the one Safari lets the page have (0526). */
    preferences: 'Settings, another key for it',
    help: 'This list',
    undo: 'Undo',
    redo: 'Redo',
    /** Where no text is typed, ⌘Z undoes a change to files (0397). */
    undoNote: 'in text; elsewhere, the last change to files',
    /** The app's commands with no keys at first, which you may give some (0526). */
    source: 'Show the source, or the text',
    formatBar: 'Show or hide the formatting bar',
    /** Your shortcuts (0526). */
    change: 'Change shortcuts',
    doneChanging: 'Done',
    changeAbout: 'Click a shortcut and press the keys you want for it. Backspace leaves it with none; Esc keeps it as it was. Your shortcuts follow you to your other devices.',
    pressKeys: 'Press keys…',
    noKeys: 'None',
    changeKeys: (does: string, keys: string) => `Change the shortcut for ${does}, now ${keys}`,
    giveKeys: (does: string) => `Give ${does} a shortcut`,
    fixed: 'This one stays as it is',
    backTo: (keys: string) => `Back to ${keys}`,
    backToNone: 'Back to none',
    resetAll: 'Put every shortcut back',
    resetAllSure: 'Put them all back? Click again',
    notAShortcut: (keys: string, mod: string) => `${keys} can’t be a shortcut: hold ${mod} with it.`,
    browserKeeps: (keys: string) => `The browser keeps ${keys} for itself, so it never reaches Kuraa. The desktop app has it.`,
    appKeeps: (keys: string) => `${keys} is kept for editing or for the app’s menus.`,
    workspaceKeeps: (keys: string) => `${keys} is kept for a workspace’s key (Settings › You).`,
    fixedOwner: (keys: string, does: string) => `${keys} is already for “${does}”, which stays as it is.`,
    taken: (keys: string, theirs: string, ours: string) => `${keys} is already for “${theirs}”. Use it for “${ours}” instead?`,
    takeIt: 'Use it here',
    keepIt: 'Keep it there',
  },

  editor: {
    /** A component asked for a document's editor that is none (0148). */
    cannotEmbed: (path: string) => `${path} is not a document that opens here.`,
    noLinkTarget: (href: string) => `${href} is not a file in this workspace, so there is nothing here to open.`,
    outsideMerged: 'A change made outside the app was combined with this document.',
    outsideApplied: 'A change made outside the app is now in this document.',
    outsideConflict: (name: string) => `This file was changed outside the app while being edited here. That version was kept beside it, as ${name}.`,
    joinedOther: 'Joined the people editing this on another device.',
    /** Who made each side of edits carried into a joined room, should they clash: these edits, and the room's. */
    yourEdits: 'Your edits',
    joinedSide: 'Another device',
    outputsFailed: 'Could not load the outputs of the code chunks.',
  },

  tree: {
    label: 'Files',
    /** New file or New folder where you may not make one (0508). */
    mayNotMake: 'You can read this workspace, but not add to it.',
    mayNotMakeIn: (folder: string) => `You can’t add files to ${folder}.`,
    newFile: 'New file',
    referencesLeft: (paths: string[]) => `Moved. ${listOf(paths)} ${paths.length === 1 ? 'still points' : 'still point'} to the old place: ${paths.length === 1 ? 'it is' : 'they are'} not yours to change.`,
    newFileMenu: (where: string) => `New file${where}…`,
    /** The space below the files, with none yet: its menu has a new file or folder. */
    space: 'New file or folder…',
    newFolderMenu: (where: string) => `New folder${where}…`,
    addFilesMenu: (where: string) => `Add files${where}…`,
    /** Moved into a folder chosen from a list (0312): as a drag does, for a finger or the keyboard. */
    moveTo: 'Move to…',
    /** On a row chosen with others (0150): all of them moved. */
    moveSeveralTo: (n: number) => `Move ${count(n, 'item', 'items')} to…`,
    inFolder: (name: string) => ` in ${name}`,
    /** A folder arranged by hand (0093): its order forgotten. */
    sortByName: 'Sort by name',
    documentSettings: 'Document settings…',
    /** What a new document's file is called until it has a title. */
    untitledName: 'untitled',
    renameTo: 'Rename to',
    renameFolderTo: 'Rename folder to',
    newFolder: 'New folder',
    deleteFolderAsk: (name: string, files: number) =>
      `Delete the folder ${quote(name)}${files ? ` and ${count(files, 'file', 'files')} in it` : ''}? It goes for everyone; you can undo it (${keyLabel('Mod-z')}).`,
    conflicts: (n: number) => count(n, 'conflict', 'conflicts'),
    untitled: (path: string) => `${path}: no title yet (Rename… or Document settings… gives it one)`,
  },

  /** File actions undone and redone (0397): what each was, as the note after ⌘Z says it. */
  fileUndo: {
    undo: 'Undo',
    redo: 'Redo',
    /** The note after a delete, with Undo. */
    deleted: (name: string) => `Deleted ${quote(name)}.`,
    delete: (name: string) => `delete ${quote(name)}`,
    rename: (name: string) => `rename ${quote(name)}`,
    move: (name: string) => `move ${quote(name)}`,
    /** Several chosen together moved at once (0150). */
    moveSeveral: (n: number) => `move ${count(n, 'item', 'items')}`,
    arrange: (folder: string) => (folder ? `arrange ${quote(folder)}` : 'arrange the top level'),
    newFolder: (name: string) => `new folder ${quote(name)}`,
    newFile: (name: string) => `new file ${quote(name)}`,
    undone: (said: string) => `Undone: ${said}.`,
    redone: (said: string) => `Redone: ${said}.`,
  },


  newFile: {
    title: 'New file',
    type: 'File type',
    titleLabel: 'Title',
    titlePlaceholder: 'Field notes from the harbour',
    savedAs: 'Saved as',
    name: 'Name',
    needsTitle: 'A document needs a title.',
    needsName: 'A file needs a name.',
    exists: (p: string) => `${p} already exists.`,
  },

  rename: {
    title: 'Rename',
    type: 'File type',
    titleLabel: 'Title',
    filename: 'Filename',
    stays: 'The filename stays as it is when the title changes.',
    match: 'Match the title',
    needsTitle: 'A document needs a title.',
    noSlash: 'A filename cannot contain “/”. Drag the file onto a folder to put it there.',
    needsName: 'The file needs a name.',
    exists: (p: string) => `${p} already exists.`,
  },

  /** A file of a kind Kuraa does not open, in its pane (0301): one button. */
  openElsewhere: {
    open: 'Open',
    openTip: (name: string) => `Open ${name} in the app your computer uses for its kind`,
    showIn: (where: string | null) => (where ? `Show in ${where}` : 'Show in its folder'),
    runsTip: (name: string) => `${name} would run as a program if opened, so Kuraa only shows where it is.`,
    download: 'Download',
    downloadTip: (name: string) => `Download ${name}: Kuraa does not show this kind of file`,
    /** Offered to this device's other apps (0369: an iPhone's Open In…). */
    openIn: 'Open In…',
    openInTip: (name: string) => `Open ${name} in another app on this device: Kuraa does not show this kind of file`,
  },

  /** Open in… (0527): the file open in front of you handed to another app, as it is. */
  openIn: {
    menu: 'Open in…',
    menuTip: 'Open this file in another app',
    title: (name: string) => `Open “${name}” in`,
    finding: 'Finding the apps that open it…',
    apps: 'Apps',
    /** Beside the app the computer opens this kind in. */
    default: 'Default',
    inDefault: 'Open in its default app',
    /** Windows' own Open with dialog. */
    chooser: 'Choose another app…',
    failed: (why: string) => `It could not be opened in another app: ${why}`,
  },

  addFiles: {
    /** Files dropped, added or pasted where you may not make one (0508). */
    mayNot: (folder: string) => (folder ? `Nothing was added: you can’t add files to ${folder}.` : 'Nothing was added: you can read this workspace, but not add to it.'),
    tooLarge: 'it is larger than 50 MB.',
    tooMany: (most: number) => `Nothing was added: more than ${most.toLocaleString()} files at once. Copy a folder that large into the workspace’s folder instead.`,
    title: (n: number) => (n === 1 ? 'Add a large file' : `Add ${n.toLocaleString()} files`),
    add: (n: number) => (n === 1 ? 'Add file' : `Add ${n.toLocaleString()} files`),
    more: (n: number) => `and ${n.toLocaleString()} more`,
    unreadable: 'it could not be read. A folder is not added by a drop: Import… brings one in.',
    failed: (name: string, why: string) => `${name} was not added: ${why}`,
  },

  images: {
    title: (n: number) => (n === 1 ? 'Add an image' : `Add ${n} images`),
    add: (n: number) => (n === 1 ? 'Add image' : `Add ${n} images`),
    size: 'Size',
    full: (w: number, h: number) => (w && h ? `Full size, ${w} × ${h}` : 'Full size'),
    smaller: (w: number, h: number) => `${w} × ${h}`,
    choiceSize: (bytes: string | null) => (bytes === null ? '…' : bytes),
    alt: 'Description, for people who cannot see it (alt text)',
    working: 'Getting it ready…',
    removed: (details: string[]) => `Removed from the file: ${listOf(details)}.`,
    nothingHidden: 'Nothing else is stored in the file: only the picture.',
    detail: {
      location: 'where it was taken',
      camera: 'the camera and its settings',
      date: 'when it was taken',
      author: 'who made it',
      description: 'descriptions and comments',
      thumbnail: 'a small copy of the original (which can show what was cropped out)',
      appended: 'more pictures or video stored after it',
      software: 'the software that made it',
      other: 'other hidden details',
    } as Record<string, string>,
    resaved: 'Its file could not be read as it is, so it is saved again from its picture.',
    keptAsIs: 'Kept at its own size: GIFs and SVGs are not made smaller.',
    notImage: 'Not an image that can be added: PNG, JPEG, GIF, WebP or SVG.',
    noCleaner: 'Images cannot be added here: none of its formats can remove their details.',
    unreadable: 'This image could not be read: its file may be damaged.',
    tooLarge: 'Larger than 20 MB, the most an image may be.',
    sourceTooLarge: (max: string) => `Larger than ${max}: too large to add, or to make smaller here.`,
    adds: (bytes: string) => `Adds ${bytes} to the workspace.`,
    history: (bytes: string) => `Its history is ${bytes} on this computer now.`,
    forGood: 'Everyone in the workspace downloads it, and it stays in the history even if taken out later.',
    large: 'That is large for a document: a smaller size is usually plenty.',
    largeFile: 'That is large: a smaller size is usually plenty.',
    forGoodFiles: 'Everyone in the workspace downloads it, and it stays in the history even if deleted later.',
    sizes: (before: string, after: string) => `${before} → ${after}`,
    /** A number of bytes, as people read them. */
    bytes: (n: number): string => {
      if (n < 1024) return `${n} bytes`;
      if (n < 1024 * 1024) return `${n < 10 * 1024 ? (n / 1024).toFixed(1) : Math.round(n / 1024)} KB`;
      if (n < 1024 * 1024 * 1024) return `${n < 10 * 1024 * 1024 ? (n / 1048576).toFixed(1) : Math.round(n / 1048576)} MB`;
      return `${(n / 1073741824).toFixed(1)} GB`;
    },
  },

  addWorkspace: {
    title: 'Add a workspace',
    how: 'How',
    newFolder: 'A new folder',
    join: 'Join from an invite link',
    folder: 'An existing folder',
    newAbout: 'A new folder, saved as you work, with every version kept.',
    joinAbout: 'Paste the invite link someone gave you, or type the three words they read out.',
    folderAbout: 'A folder already on this computer. Its files stay as they are, and every version is kept from now on.',
    link: 'Invite link, or three words',
    linkPlaceholder: 'kuraa-invite:…  or  maple guitar sunset',
    name: 'Name',
    namePlaceholder: 'Field notes',
    progress: {
      pairing: 'Fetching the invite link from the computer showing the words…',
      waiting: 'Waiting for another workspace to finish being added…',
      looking: 'Looking for a computer the workspace is on…',
      lettingIn: 'Found one. Being let in…',
      copying: (from?: string) => (from ? `Copying the workspace from ${from}…` : 'Copying the workspace…'),
      opening: 'Opening it…',
      /** Making a new one: each step as it begins, so that what holds it up is seen (a server, or a site). */
      making: 'Making the folder…',
      syncing: 'Getting it ready to sync with your other devices…',
      server: (name: string) => `Handing it to ${name}…`,
      serverAbout: 'Your server is copying the workspace. That takes as long as its connection to this computer.',
      backup: (site: string) => `Making its backup repository on ${site}…`,
      /** Seconds a step has taken, once it is more than a few. */
      seconds: (n: number) => `${n} s`,
    },
    /**
     * How far a copy is, from git's word on it (`Receiving objects:  45% (450/1000), 12.30 MiB | 1.20 MiB/s`): its
     * percentage, with the size where it says one; the stage named where it is not the download itself. Null where it
     * says nothing of how far.
     */
    howFar: (said?: string): string | null => {
      const m = /^([A-Za-z ]+):\s+(\d+)%/.exec(said ?? '');
      if (!m) return null;
      const size = /([\d.]+ [KMG]iB)/.exec(said!)?.[1];
      const stage = m[1]!.trim().toLowerCase();
      if (stage === 'receiving objects') return size ? `${m[2]}%, ${size}` : `${m[2]}%`;
      return `${stage} ${m[2]}%`;
    },
    stillLooking: 'Still looking. The computer that made the link, or another with the workspace, needs Kuraa open.',
    slowNetwork: 'This network makes direct connections take a few tries, so this can take a minute or two.',
    needsName: 'Give the workspace a name.',
    needsLink: 'Paste the invite link (kuraa-invite:…), or type the three words.',
    creating: 'Creating…',
    joining: 'Joining…',
    create: 'Create',
    joinButton: 'Join',
    chooseFolder: 'Choose a folder…',
    /** Your servers, each a box under the name, ticked where new workspaces go to it (0442). */
    addServer: (name: string) => `Add “${name}”`,
    addServerAbout: 'Keeps the workspace while your devices are off. It can read everything in it.',
    /** Made, but a server ticked was not reached or refused (0442): said before the workspace opens. */
    serversFailed: 'The workspace is made, but not every server took it:',
    serverFailed: (name: string, why: string) => `${name}: ${why}`,
    serversRetry: 'Try again later, from Add a server… in Workspace settings.',
    /** A repository made for its backup (0466), a box under the name where a token for its site is kept. */
    backupAbout: (site: string) => `A private repository on ${site}, made for this workspace and named after it. Your computers keep it up to date.`,
    /** Made, but a repository ticked was not (0466): said before the workspace opens. */
    backupsFailed: 'The workspace is made, but not its backup:',
    backupFailed: (label: string, why: string) => `${label}: ${why}`,
    backupsRetry: 'Add one later from Settings › Components › Personal backup.',
    open: 'Open the workspace',
  },

  /** Your servers (0442, 0456): paired once, as their owner or an admin, they take your new workspaces with nothing typed on them. */
  yourServers: {
    legend: 'Your servers',
    about: 'Servers you own or administer. They can hold your workspaces, and read everything in them.',
    none: 'No servers yet.',
    newWorkspaces: 'New workspaces',
    newWorkspacesAbout: (name: string) => `Tick “Add ${name}” when you make a workspace`,
    remove: 'Remove…',
    removeAsk: (name: string, role: 'owner' | 'admin' | null) =>
      `Remove ${name} from your servers? Your devices can no longer hand it workspaces${role === 'owner' ? ', and it is left with no owner' : ''}. Workspaces it holds stay there until you take it out of each under Workspace settings › People.`,
    removed: (name: string, r: { left: boolean }) =>
      r.left ? `${name} is off your list.` : `${name} is off your list, but could not be reached to take you off it there.`,
    pair: 'Pair a server…',
    pairAbout: 'Run kuraa-host server pair on the server, or ask its owner for words, and type the three words. The first to pair becomes its owner.',
    words: 'Three words',
    wordsPlaceholder: 'maple guitar sunset',
    pairing: 'Pairing…',
    pairButton: 'Pair',
    paired: (name: string, role: 'owner' | 'admin') => (role === 'owner' ? `You are now the owner of ${name}.` : `You are now an admin of ${name}.`),
    /** Your role on a server (0451), beside its name; none (it said so, or it was paired before 0456): pair it again. */
    role: (role: 'owner' | 'admin' | null) => (role === 'owner' ? 'owner' : role === 'admin' ? 'admin' : 'not paired'),
    noRoleAbout: 'This server no longer counts you as its owner or an admin: pair it again to hand it workspaces.',
    releaseTitle: (version: string) => `It runs Kuraa ${version}`,
    /** Since your identity was recovered (0473 M9), until you look at its people. */
    recovered: 'look at its people',
    recoveredAbout: 'Your identity was recovered: whoever had its key before may have changed who runs this server. Open People… and take off anyone you do not know.',
    recoveredNoRole: 'Your identity was recovered, and this server no longer counts you: whoever had its key before may have taken you off. Whoever runs it can make you its owner again from its command line (kuraa-host server people, then server owner).',
    people: 'People…',
    peopleHide: 'Hide people',
    peopleAbout: 'Only the owner changes who is an admin.',
    peopleLoading: 'Asking the server…',
    owner: 'Owner',
    admin: 'Admin',
    noOwner: 'No owner.',
    you: '(you)',
    addAdmin: 'Add an admin…',
    adminWords: (code: string) => `Give them these words, to type under Settings › You › Your servers › Pair a server… within ten minutes: ${code}`,
    makeOwner: 'Make owner…',
    makeOwnerAsk: (name: string, server: string) => `Make ${name} the owner of ${server}? You stay an admin, and only they can then change who is an admin.`,
    madeOwner: (name: string) => `${name} is now the owner.`,
    removeAdmin: 'Remove…',
    removeAdminAsk: (name: string, server: string) => `Take ${name} off the admins of ${server}? They can no longer hand it workspaces as an admin.`,
    removedAdmin: (name: string) => `${name} is no longer an admin.`,
    /** Whether it is reached (0520): the dot beside its name, and its words. */
    checking: 'Checking whether it is reached…',
    reached: 'Reached just now',
    reachedRefused: (why: string) => `Reached just now. ${why}`,
    notReached: 'not reached',
    /** The tag beside a server not reached: what it says, and what clicking it does. */
    notReachedCheck: 'not reached · check again',
    /** That tag while it asks again, kept in its place. */
    checkingAgain: 'checking…',
    notReachedAbout: (why: string) => `${why.replace(/\.?$/, '.') || 'Not reached.'} Click to check again.`,
    /** Handed a workspace from its People, not in the list yet. */
    joining: (name: string) => `${name} is joining. It shows here once it has.`,
    /** In a browser signed in to a server (0539): the server it is on, beside its name. */
    thisServer: 'this server',
    /** How many other servers you paired (0539), their names sealed for your computers. */
    seatOthers: (n: number, here: boolean) =>
      n === 0 ? (here ? 'No other servers paired with you.' : 'No servers paired with you.')
      : n === 1 ? `${here ? 'One more server' : 'One server'} paired with you: its name is in the Kuraa app on your computers.`
      : `${here ? `${n} more servers` : `${n} servers`} paired with you: their names are in the Kuraa app on your computers.`,
    seatNotHere: 'Not available while signed in to a server: pairing, removing and handing servers your workspaces is done in the Kuraa app on one of your computers. Your servers are kept sealed in your settings, for your computers alone, so this server cannot read them.',
  },

  invite: {
    title: (workspace: string) => `Invite people to ${workspace}`,
    label: 'Invite people',
    about: 'Whoever joins can read and change everything in this workspace. Share links only with people you trust.',
    /** With Can only read chosen (0508). */
    aboutReading: 'Whoever joins can read everything in this workspace, and comment, but change nothing. Share links only with people you trust.',
    /** What whoever joins may do (0508): change everything, or only read. */
    whatTheyDo: 'What they can do',
    canChange: 'Read and change',
    onlyRead: 'Only read',
    /** Asked before the first link for someone who only reads, where everyone could change everything until then (0508). */
    readingFirst: 'From now on, only the people in this workspace now, and those you choose, can change it. Whoever joins by a link made before this one can only read, until you let them change things in Settings › Workspace › Permissions.',
    readingFirstOk: 'Make the link',
    /** Where the workspace's Default permission says who changes it in a way of its own (0508). */
    changersSet: 'Who can change this workspace is set by its Default permission, in Settings › Workspace › Permissions.',
    asAdmin: 'Invite as an Administrator',
    adminAbout: 'An administrator can do more than read and change everything: they invite people, remove people and their computers, and say who may change each file or folder. Only the owner makes or unmakes administrators.',
    turnsOn: ' Making one turns on syncing for this workspace.',
    forWhom: 'Who it is for',
    one: 'One person',
    anyone: 'Anyone with the link',
    expires: 'Expires',
    inA: (what: string) => `in ${what}`,
    day: 'a day',
    week: 'a week',
    never: 'never',
    oneAbout: 'The first person to use it joins; after that it lets no one else in.',
    anyoneAbout: 'Anyone with the link can join, until it expires or you revoke it.',
    until: (when: string) => `until ${when}`,
    noExpiry: 'with no expiry',
    /** The link made, for someone to join whenever they like (0515). */
    later: 'To join later: send them this link',
    laterAbout: (once: boolean, until: string) => `${once ? 'It lets one person in' : 'It lets in anyone who has it'}, ${until}. They paste it under Add a workspace… › Join from an invite link.`,
    howToUse: 'They add it under Add a workspace… › Join from an invite link.',
    made: 'Links made here',
    /** On the row that opens them: how many still let people in. */
    stillWork: (n: number) => (n === 0 ? 'none still work' : n === 1 ? '1 still works' : `${n} still work`),
    back: 'Back',
    sections: { active: 'Still working', used: 'Used', expired: 'Expired', revoked: 'Revoked' },
    forOne: 'For one person',
    forAnyone: 'For anyone with the link',
    notUsed: 'not used yet',
    usedBy: (name: string | undefined) => (name ? `used by ${name}` : 'used'),
    madeAt: (when: string) => `Made ${when}`,
    worksUntil: (when: string) => `, until ${when}`,
    worksAlways: ', no expiry',
    expiredAt: (when: string) => `, expired ${when}`,
    revoke: 'Revoke',
    making: 'Making…',
    make: 'Make the link',
    another: 'Make another',
    /** The same link as three words, shown as soon as it is made, for someone with Kuraa open now (0515). */
    now: 'To join right now: read them these words',
    wordsAbout: 'While both computers have Kuraa open, they type these words under Add a workspace… › Join from an invite link.',
    /** Once the words were stopped. */
    nowAbout: 'Three words to read out, for someone with Kuraa open now.',
    showWords: 'Show the words',
    /** The words used (0518): said in their place, then who was let in, once the link's record says. */
    handed: 'They have the link',
    handedAbout: 'Their computer is joining the workspace now: it is let in, then copies it.',
    handedIn: (name: string) => `${name} is in`,
    handedInAbout: 'Their computer was let in, and is copying the workspace. It opens there once copied.',
    moreWords: 'Words for someone else',
  },

  // Pairing words (0171): a line shown as three words for another computer to type, while both are online.
  pairing: {
    getting: 'Making a code…',
    waiting: (minutes: number) => `Waiting for the other computer… The code lasts ${minutes} minutes, and works once.`,
    paired: 'Done: the other computer has it.',
    expired: 'The code expired before it was used.',
    refused: 'Wrong words were typed too often, so this code no longer works. Make a new one.',
    cancelled: 'This code no longer works.',
    again: 'New code',
    stop: 'Stop',
  },

  // Confirming a change with the passkey, signed in on a server (0174, step 2).
  /** Your identity's line, asked for one act on a device that keeps its key nowhere (0454). */
  identityLine: {
    title: 'Paste your identity',
    about: 'Your identity’s key is not kept on this device, and this needs it. Paste your identity line (kuraa-id:…): it is used for this alone and kept nowhere.',
    label: 'Your identity line',
    placeholder: 'kuraa-id:…',
    use: 'Use it',
    /** Where a server keeps your identity (0611): its key lent for this act, by your account's password. */
    accountTitle: 'Your account’s password',
    accountAbout: (server: string, email: string) => `${server} keeps your identity, and this needs its key. Type the password of your account (${email}): ${server} lends the key to this device for this alone, and it is kept nowhere.`,
    vaultTitle: 'Your vault’s password',
    vaultAbout: (server: string, email: string) => `Your identity is in a vault on ${server}, and this needs its key. Type your vault’s password (${email}): it opens the vault on this device, for this alone, and the key is kept nowhere.`,
  },

  present: {
    title: 'Confirm with your passkey',
    about: 'Changes to who is in the workspace are signed with a key only your passkey unlocks.',
    confirm: 'Confirm with passkey',
  },

  devices: {
    alone: 'Only on this computer.',
    aloneHelp: 'Invite people to work on it with you, from their own computers.',
    invite: 'Invite people…',
    nobody: 'No one else has joined yet.',
    on: (person: string, device: string) => `${person} on ${device}`,
    separate: 'separate copy',
    separateTitle: 'A separate copy made from this workspace: its work does not come in on its own.',
    sameComputer: 'on this computer',
    sameComputerTitle: 'Another copy of this workspace on this computer. To stop it syncing, take it off the list where it is.',
    otherVersion: 'other version',
    otherVersionTitle: 'It runs another version of Kuraa; work done apart still comes together.',
    isOnline: 'online',
    isOffline: 'offline',
    newer: 'newer Kuraa',
    newerTitle: 'It runs a newer Kuraa: the two do not sync until this one is updated.',
    older: 'older Kuraa',
    olderTitle: 'It runs an older Kuraa: the two do not sync until it is updated.',
    releaseTitle: (version: string) => `Kuraa ${version}, as it said when it last connected`,
    ownReleaseTitle: (version: string) => `This computer runs Kuraa ${version}`,
    through: (via: string) => `online, through ${via}`,
    throughTitle: (via: string) => `Online, but not connected to this computer yet. Its work reaches you through ${via}.`,
    viaLan: 'online, on this network',
    viaLanTitle: 'Connected over the network you are both on, without the internet.',
    viaTcp: 'online, by its address',
    viaTcpTitle: 'Connected at the address it gave.',
    viaTunnel: 'online, through another device',
    viaTunnelTitle: 'Connected through another device of the workspace, as their networks block a direct connection.',
    lastSeen: (when: string) => `offline, last seen ${when}`,
    /** Whether it has this computer's latest work (0551): connected, as it says its branch; else when it last had. */
    synced: 'synced',
    syncedTitle: 'It has everything written on this computer.',
    syncing: 'syncing…',
    syncingTitle: 'It is taking in what was just written on this computer.',
    notSynced: (since: string) => `not synced since ${since}`,
    notSyncedTitle: 'It is connected, but has not taken in what was written on this computer since then.',
    lastSynced: (when: string) => `last synced ${when}`,
    lastSyncedTitle: 'When it last had everything written on this computer.',
    /** What a device can do (0368): its languages, where it runs them ("in a Podman container"). */
    runs: (languages: string, where: string) => `Runs ${languages} ${where}.`,
    /** The formats it renders to. */
    renders: (formats: string) => `Renders to ${formats}.`,
    offersTitle: 'What this device can do, as it said when it last connected.',
    network: {
      starting: '',
      open: '',
      router: '',
      hard: 'This network makes direct connections slow (a phone hotspot, or an office or campus network): connecting may take a minute.',
      unreachable: 'This computer cannot reach others over the internet now. Devices on the same network, and servers, still sync.',
    },
    tooLarge: 'This workspace’s permission history has grown too large to work out, so this device no longer takes changes to who is in it and what they may do. Everything here can still be edited.',
    removed: 'This device was removed from the workspace, so it no longer syncs. Everything up to then is still here. To rejoin, ask someone there for a new invite link.',
    /** Removed from another device of yours (0433): it comes back by signing in again. */
    removedComeBack: 'This device was removed from your workspaces on another of your devices. Everything here is still here. Sign in again to sync.',
    comeBack: 'Sign in again…',
    startAfresh: 'Start afresh…',
    startAfreshAbout: 'Or carry on with this copy as your own workspace, history and all.',
    startAfreshAsk: 'Start afresh with this copy as your own workspace? Everything here stays, and you become its owner. It never syncs with the old workspace again.',
    startAfreshButton: 'Start afresh',
    /** 0504: changes to who is in it and what they may do, not settled for long. */
    unsettled: (since: string) => `Changes to who is in this workspace and what they may do have not been settled since ${since}. They still count, but a late change from a device that was offline could still come before them.`,
    unsettledOwner: (since: string) => `Changes to who is in this workspace and what they may do have not been settled since ${since}. If the devices that settle them are gone for good, begin settling again from here.`,
    unsettledHelp: 'Changes to who is in a workspace and what they may do are put in one order that every device agrees on, and settled once most of the devices that settle them have it (servers, or else the owner’s devices). Once settled, a late change from a device that was offline can no longer come before them. Beginning again makes your devices the ones that settle, and carries everything over.',
    settleAgain: 'Begin settling again…',
    settleAgainAsk: 'Begin settling again? Every change so far is carried over, and from now on your devices and the workspace’s servers settle them.',
    settleAgainButton: 'Begin again',
    noContact: (since: string) => `No other device has connected since ${since}. They may all be offline, or this device may have been removed while it was offline.`,
    renameAsk: 'What should this device be called? Your other devices and everyone in your workspaces will see it.',
    rename: 'Rename this computer…',
    notAdmin: 'Only the workspace’s admins invite and remove people.',
    heldHere: 'Signed in on a server: people, roles, permissions and invitations are changed in the Kuraa app.',
    thisComputer: 'this computer',
    others: 'Not known to be anyone’s',
    renameShort: 'Rename…',
  },

  // A computer or server blocked (0111): its key, for good, from the person's or server's own view; said by what it does (0138).
  keys: {
    lost: 'Block…',
    lostTitle: 'Stop this computer syncing with this workspace, for good: for one lost, stolen or no longer used',
    blockButton: 'Block it',
    blockAsk: (who: string) => `Block ${who}? It stops syncing here for good, and can never rejoin, even by a new invite link. Whoever has it keeps their copy up to now. To take a person out and be able to invite them back, remove them instead.`,
    blockServerAsk: (name: string) => `Block the server ${name}’s access? Use this only if someone else may have its key: that key can never join this workspace again. Whoever has it may keep a copy of the workspace. Its other workspaces are not told.`,
    blockedNotRevoked: (name: string) => `${name} is blocked here, but not in your other workspaces, as your identity is not on this computer. Remove it from a computer that has it (Settings › You › Your devices).`,
  },

  // Servers (0099): always-on computers in the workspace as themselves, with no person.
  servers: {
    title: 'Servers',
    about: 'An always-on computer that keeps everyone’s work and passes it on while you are apart. It reads everything in the workspace, and changes nothing.',
    add: 'Add a server…',
    /** The Add a server… dialog (0507): your servers first, then a link for any other. */
    addTitle: 'Add a server',
    yoursNone: 'None paired with you yet. Pair one to add it here, and to any workspace after, with nothing typed on it.',
    yoursAllIn: 'Your servers are all in this workspace.',
    addYours: 'Add',
    byLink: 'Any other server',
    making: 'Making a link…',
    linkFor: 'An invite link for one server, for a week:',
    howToUse: 'On the server, run kuraa-host server join with this link.',
    copyLink: 'Copy link',
    copied: 'Copied',
    youAre: 'This computer is a server here.',
    remove: 'Remove…',
    removeAsk: (name: string) => `Remove the server ${name} from this workspace? It stops syncing and deletes its copy. You can invite it back later.`,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'It stops syncing here and deletes its copy; you can invite it back later.',
    holdsMine: 'Holds your latest work.',
    /** It lacks your latest work, for a moment only: on its way (0459). */
    takingMine: 'Taking in your latest work…',
    /** How it says it stands (0121): room on its disk, when it last took in work. */
    health: (free: string | null, last: string | null) => [free ? `${free} free on its disk` : null, last ? `last took in work at ${last}` : null].filter(Boolean).join('; ').replace(/^./, (c) => c.toUpperCase()) + '.',
    lowOnSpace: 'It has stopped taking in work: less than 1 GB is free on its disk. Make room there, or move it to a larger disk.',
    behind: (since: string) => `Has not taken in your latest work since ${since}. Check that the server is running and up to date.`,
    behindTag: 'behind',
    behindTitle: 'It has not taken in your latest work for a while: see its view',
    block: 'Block this server’s access…',
    blockAbout: 'Only if its key may be in someone else’s hands: that key can never sync with this workspace again.',
    blockButton: 'Block access',
    former: 'Removed servers',
    formerAbout: 'Block one only if its key may be in someone else’s hands.',
  },

  access: {
    /** Above each document, for someone who only reads the workspace (0508): the admins to ask. */
    onlyReading: (admins: string[]) => `You can read this workspace, and comment, but not change it.${admins.length === 1 ? ` Ask ${admins[0]} if you should.` : admins.length ? ` Ask an admin (${admins.join(', ')}) if you should.` : ''}`,
    readOnly: (by: string[]) => (by.length ? `Only ${list(by)} can change this document. You can read it.` : 'You cannot change this document. You can read it.'),
    notKept: (date: string) => `Your changes of ${date} were not kept: you could not change this document by then. They are in its history.`,
    show: 'Show them',
    dismiss: 'OK',
  },

  // A document linked to something outside the workspace (0191): the banner above it, kept short (0236), the rest
  // said on hovering.
  outsideLink: {
    /** What it is linked to, as its feature says (0329); from a feature written before it, the source's name alone. */
    to: (label: string | undefined, source: string) => label || `Linked to ${source}`,
    about: (about: string | undefined, source: string, both: boolean, pinned = false, from: string | null = null) => {
      const which = about || `Linked to ${source}`;
      // Imported from another workspace (0415): a copy as it was then, read only here; your comments on it go back
      // there (step 3) from a device that holds both workspaces.
      if (pinned) {
        const comments = from
          ? `Your comments on it also go to the document in ${from}; codings stay here.`
          : 'Your comments on it also go to the document it came from; codings stay here.';
        return `${which}. Read only here. ${comments}`;
      }
      const way = both
        ? `Kept in step both ways with ${source}.`
        : `It comes from your ${source}: read only here. Unlink it to edit it here.`;
      return `${which}. ${way}`;
    },
    readOnly: 'Read only',
    by: (name: string) => `Linked by ${name}`,
    show: 'Show it',
    inStep: (at: string) => {
      const d = new Date(at);
      const today = d.toDateString() === new Date().toDateString();
      return `In step ${today ? d.toLocaleTimeString([], { timeStyle: 'short' }) : d.toLocaleDateString([], { dateStyle: 'medium' })}`;
    },
    inStepTitle: (at: string) => `Last in step: ${dateTime(at)}`,
    waiting: 'Not in step yet',
    /** A copy as its source was at a time (0415: imported from another workspace). */
    asOf: (at: string) => `As of ${new Date(at).toLocaleDateString([], { dateStyle: 'medium' })}`,
    asOfTitle: (at: string) => `Taken as it was at ${dateTime(at)}`,
    importedBy: (name: string) => `Imported by ${name}`,
    /** An import changed in its workspace since (0415, step 2). */
    newer: (workspace: string, at: string | null) => (at ? `Changed in ${workspace} ${new Date(at).toLocaleDateString([], { dateStyle: 'medium' })}` : `Changed in ${workspace} since`),
    newerTitle: (workspace: string, path: string, may: boolean) =>
      `${path} in ${workspace} has changed since this copy was taken.${may ? '' : ' Someone who may change this copy can update it.'}`,
    update: 'Update',
    updating: 'Updating…',
    takeOver: 'Keep in step here',
    unlink: 'Unlink…',
    unlinkSure: (source: string) => `Unlink it? Both the document and ${source} stay; neither changes the other again.`,
    unlinkYes: 'Unlink',
    cancel: 'Cancel',
  },

  permissions: {
    menu: 'Permissions…',
    title: (name: string) => `Permissions for ${name}`,
    read: 'Who can read it',
    write: 'Who can change it',
    readOnlyRead: 'Only someone who can change this document says who reads it.',
    inherit: 'As its folder or the workspace says',
    anyone: 'anyone in the workspace',
    fromRule: (path: string, who: string[]) => `${list(who)}, by the rule for ${path === '' ? 'everything' : path}`,
    writeAbout: 'Everyone else sees it read only. Folders have permissions too (right-click one).',
    adminsSay: 'Only the workspace’s admins say who can change what.',
    admins: 'The workspace’s admins',
    you: ' (you)',
    chooseSomeone: 'Choose who can change it.',
    unchanged: 'Nothing changed.',
    titleFolder: (name: string) => `Permissions for the folder ${name}`,
    titleEverything: 'Permissions for everything in the workspace',
    folderReadAbout: 'Only those chosen, and the workspace’s owner, get this folder’s files on their devices. Whoever is added later gets them with their history; whoever is taken out keeps what they had.',
    asAbove: 'As the folder above says',
    readFromRule: (path: string, who: string[]) => `${list(who)}, as ${path} says`,
    anyoneChoice: 'Anyone in the workspace',
    cannotRead: (names: string[]) => `${list(names)} could change it but not read it: let them read it too, or leave them out.`,
    saved: 'Permissions saved.',
    everything: 'everything in the workspace',
  },



  readers: {
    title: (words: string) => `Who can read it: ${words}`,
    line: (words: string) => (words === 'Only you' ? 'Only you can read this document.' : `Only ${words.replace(/^You/, 'you')} can read this document.`),
    about: 'Only those chosen, and the workspace’s owner, get this file on their devices. Whoever is added later gets its history too; whoever is taken out keeps what they had.',
    everyone: 'Everyone in the workspace',
    onlyMe: 'Only you',
    /** Who reads everything in the workspace besides each file's readers (0110). */
    readsEverything: (youOwn: boolean) => (youOwn ? 'As the workspace’s owner, you read everything in it.' : 'The workspace’s owner reads everything in it.'),
    /** Where groups are among those who may be chosen (0110): a group's readers are its admins' to say. */
    groupsAbout: 'A group’s readers are whoever its admins put in it.',
    notYouAlone: 'Choose who reads it besides you. What is only yours belongs in a workspace of your own: the owner reads everything in this one.',
    locked: 'Who reads it is for whoever chose that, or the workspace’s owner, to change.',
    chosen: 'These people and groups:',
    save: 'Save',
    notShared: 'Invite someone first: permissions are for a shared workspace.',
    saved: (words: string) => (words ? `${words} can read it now.` : 'Everyone in the workspace can read it now.'),
  },

  rules: {
    title: 'Permissions',
    about: 'Who can read and change files and folders. Set them here, or from a file’s or folder’s Permissions… (right-click it). A file’s or folder’s own permissions count instead of those of the folders it is in, and the Default counts where none says otherwise.',
    change: 'Change…',
    private: 'A file or folder you cannot read',
    says: (read: string[] | null, write: string[] | null) => [read ? `read by ${list(read)}` : '', write ? `changed by ${list(write)}` : ''].filter(Boolean).join('; '),
    setFor: 'Set permissions…',
    none: 'No file or folder has permissions of its own.',
    anyone: 'Anyone in the workspace can change it.',
    everything: 'Default',
    by: (who: string[]) => list(who),
    admins: 'admins',
    path: 'File or folder',
    pathHint: 'Another file or folder: chapters/one.md, or chapters/',
    who: 'Who can change it',
    add: 'Add',
    remove: 'Remove',
    groups: 'Groups',
    groupsAbout: 'A group names several people at once. Its admins change who is in it.',
    noGroups: 'No groups yet.',
    newGroup: 'New group’s name, e.g. editors',
    newGroupWho: 'Its first admin',
    addTo: 'Add',
    member: 'member',
    admin: 'admin',
    takeOut: 'Take out',
    clashes: 'Changes that did not count',
    clashesAbout: 'Changes to who is in the workspace, and who may do what, are put in the same order on every device. A change counts only if whoever made it could still make it at its place in that order: one made while something else changed (a person taken out, a link revoked) may not have. Each says why.',
    clashesAboutAdmin: 'Changes to who is in the workspace, and who may do what, are put in the same order on every device. A change counts only if whoever made it could still make it at its place in that order: one made while something else changed (a person taken out, a link revoked) may not have. Each says why. Make it again to have it count now.',
    redo: 'Make it again',
    redoTitle: 'Make the change that did not count again, now.',
    /** Who can change the workspace (0508): everyone, or only those chosen; the rest read, and comment. */
    changers: 'Who can change things',
    changersAbout: 'Everyone in the workspace, or only the people you choose. The others can read everything and comment, but whatever they change reaches no one else. Admins can always change things.',
    everyone: 'Everyone',
    chosen: 'Only people you choose',
    canChange: 'Can change',
    readsOnly: 'Reads only',
    adminAlways: 'Admins can always change things.',
    chosenAbout: 'People who join from now on can only read, unless their invite says they can change things.',
    changersSet: 'Set by the Default permission below.',
    /** Asked before choosing (0508): no one's say changes yet. */
    toChosenAsk: 'Choose who can change this workspace? Everyone in it now still can, until you untick them. People who join from now on, by links made before too, can only read until you tick them.',
    toChosen: 'Choose',
    toEveryoneAsk: 'Let everyone in this workspace change everything in it, including those who only read now?',
    toEveryone: 'Let everyone',
    /** The group of those chosen, wherever it is named (0508), never by its own name. */
    changersWords: 'whoever can change the workspace',
    /** The Default permission's row, where it names those chosen. */
    everythingChosen: 'Changed by the people chosen above, and admins.',
  },

  people: {
    title: 'People',
    admin: 'admin',
    member: 'member',
    you: ' (you)',
    unknown: 'Someone not yet known here',
    /** Someone who changed their name lately (0292): what it was. */
    formerly: (name: string) => `formerly ${name}`,
    formerlyTitle: 'They changed their name lately; this is what it was.',
    /** The start of someone's identity ID, beside their name where another here has the same one (0292). */
    tagTitle: 'Someone else here has the same name: this tells them apart.',
    roleOf: (name: string) => `${name}’s role`,
    /** The choices in a person's role menu: the owner's hands the role over, so it asks first. */
    roleChoice: { member: 'Member', admin: 'Admin', owner: 'Owner…' } as Record<'member' | 'admin' | 'owner', string>,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'Their computers stop syncing here; you can invite them back. For a lost or stolen computer, use Lost or stolen… beside it instead.',
    memberTitle: 'Members read and change what the workspace’s permissions let them.',
    role: 'Role',
    server: 'server',
    computersOf: 'Computers',
    serverDevices: 'Its device here',
    noComputers: 'None known here yet.',
    gone: 'No longer in the workspace.',
    adminTitle: 'Admins invite people, take members out, and say who can read and change what.',
    owner: 'owner',
    ownerTitle: 'The owner is an admin who also makes and unmakes admins, and can give the role to someone else.',
    makeOwner: 'Transfer ownership',
    /** Handing over the workspace (0121): what goes with it, the servers named. */
    makeOwnerAsk: (name: string, servers: string[]) =>
      `Make ${name} the workspace’s owner? You give up the role: you stay an admin, but only ${name} will make and unmake admins` +
      (servers.length ? `, and add, remove and block its servers (${servers.join(', ')}), which keep running where they are` : ', and add and remove servers') +
      `. ${name} will read every space; you, only those whose readers include you.`,
    removeAsk: (who: string) => `Remove ${who} from this workspace? Their computers stop syncing; they keep their copy up to now. You can invite them back later.`,
    removals: 'Recent removals',
    removal: (kind: 'person' | 'computer' | 'server' | 'server-out', who: string, by: string | null) => (kind === 'person' ? `${who} removed` : kind === 'server-out' ? `The server ${who} removed` : kind === 'server' ? `The server ${who}’s access blocked` : `A computer of ${who}’s blocked`) + (by ? ` by ${by}` : ''),

    /** A removal's own view (0072): who has heard of it so far, and who not yet (it takes effect on a device as it does). */
    heardBy: (names: string[]) => (names.length ? `Heard of by ${list(names)}.` : 'Not heard of by anyone else yet.'),
    notHeardBy: (names: string[]) => `Not yet heard of by ${list(names)}.`,
    /** A removal's view, once it is no longer among the latest. */
    removalGone: 'No longer among the recent removals.',
    /** A person removed may be invited again (0111): said beside Invite people… in their removal's view. */
    inviteAgain: (who: string) => `${who} can come back if invited again.`,
  },

  /** A credential a component asks for (0298): a key, a pairing, a token, one row for each. */
  credentials: {
    yours: (what: string, credential: string) => `Your ${what} ${lowered(credential)}`,
    kept: (name: string) => `Added: ${name}.`,
    remove: (credential: string) => `Remove ${lowered(credential)}`,
    removeAsk: (what: string, credential: string) => `Remove your ${what} ${lowered(credential)} from this computer? What your workspaces already hold stays.`,
    add: 'Add',
    adding: 'Checking…',
    about: 'Kept on this computer only, never in a workspace. Others add their own.',
    /** In a seat on a server (0382, 0385): kept there, where whoever runs the server can read it. */
    aboutOnServer: 'Kept on this server for you only, never in a workspace. Whoever runs the server can read it. Others add their own.',
    notHere: 'Added on the computer running this host, while it is not open to the network.',
    /** In a browser signed in to a server (0539): one kept on your computers alone. */
    notOnServerShort: 'Not available while signed in to a server.',
    onComputers: 'Your computers share one.',
    notOnComputers: 'None of your computers shares one.',
    notOnServer: (feature: string) => `Not available while signed in to a server: it is kept sealed in your settings, for your computers alone, so this server cannot read it, and ${feature} here goes without it. Add or change it in the Kuraa app on one of your computers.`,
    shareNotHere: 'Kept for this server only. Sharing with your computers is not available while signed in to a server: use the Kuraa app on one of them.',
    shareNotHereBoth: 'Kept for this server only. Your computers share one of their own, sealed so this server cannot read it; sharing is not available while signed in to a server.',
    /** In a browser signed in to a server (0587): the one your computers share, opened here and kept for this server. */
    copy: 'Copy from your computers',
    copying: 'Copying…',
    copyAbout: 'Your computers share one: copy it here instead of adding it again.',
    copyAsk: (what: string, credential: string) => `Copy your ${what} ${lowered(credential)} from your computers to this server? It is kept here for this server only, where whoever runs the server can read it, as one you add here is. Your computers keep theirs.`,
    copyNone: 'Your computers’ one could not be opened in this browser: none of them has been on since you signed in here. Open the Kuraa app on one of them, then try again, or add one here.',
  },

  /** A key or a pairing on all your computers (0206). */
  sharing: {
    onAll: 'Use on all my computers',
    about: 'Your other computers use it too; only they can read it. Off, they forget it and this one keeps it.',
    allow: (label: string) => `Allow this ${label} pairing on all my computers`,
    allowAbout: (label: string) => `${label} may count each computer as a separate device, and refuse a pairing used on several.`,
  },

  /** Your identity in a server's control (0611): an account by an email address and a password, and Move… both ways. */
  serverAccount: {
    open: 'Sign in with an email address…',
    openAbout: 'On a server that keeps your identity for you',
    title: 'Sign in with an email address',
    about: 'A server that offers accounts keeps your identity for you, or a vault of yours it cannot open: you sign in on any device with your email address and a password. You can move your identity to a device of your own at any time.',
    server: 'Server',
    serverPlaceholder: 'kuraa.example.org',
    serverGo: 'Continue',
    email: 'Email address',
    password: 'Password',
    newPassword: 'New password',
    name: 'Your name',
    passwordAbout: (least: number) => `At least ${least} characters: a few words is easiest.`,
    domains: (domains: string[]) => `This server keeps accounts only for addresses at ${domains.join(', ')}.`,
    signIn: 'Sign in',
    make: 'Make an account',
    makeGo: 'Make it',
    forgot: 'Forgot your password?',
    toMake: 'No account yet? Make one',
    toSignIn: 'Have an account? Sign in',
    sendPasscode: 'Send a passcode',
    passcodeSent: (email: string) => `A passcode was sent to ${email}. Type it here; it works for ten minutes.`,
    passcode: 'Passcode',
    passcodePlaceholder: '8 digits',
    confirm: 'Continue',
    resetGo: 'Change it',
    signedIn: (server: string) => `Signed in. ${server} keeps your identity.`,
    made: (server: string) => `Your account is made. ${server} keeps your identity; sign in on your other devices with your email address and password.`,
    reset: 'Your password is changed. Sign in with it.',
    /** Under Your identity, where a server keeps it. */
    kept: (server: string, email: string) => `Your identity is kept by ${server}, for ${email}. Whoever runs it could act as you.`,
    moveIn: 'Move your identity to a server account…',
    moveInAbout: 'Sign in on any device with an email address and a password',
    moveInTitle: 'Move your identity to a server account',
    moveInExplain: 'The server keeps your identity from then on, or a vault of yours it cannot open, and you sign in on any device with your email address and a password. Your recovery key stays yours: with it, you can always take your identity back.',
    moveInGo: 'Move it there',
    movedIn: (server: string) => `Your identity is kept by ${server} now. Sign in on your other devices with your email address and password.`,
    moveOut: 'Keep your identity on this device instead…',
    moveOutAbout: 'Take it back from the server, which then deletes your account',
    moveOutTitle: 'Keep your identity on this device',
    moveOutExplain: (server: string) => `${server} gives this device your identity, which moves to a key made here; then it deletes your account. Nothing it kept can act as you after. Your other devices go on as they are.`,
    moveOutGo: 'Keep it here',
    movedOut: 'Your identity is kept on this device now. If you keep its line in a password manager, copy it again.',
    movedOutRecovery: 'Your identity is kept on this device now, with a new recovery key: save it somewhere safe (Your identity, below).',
    changeEmail: 'Change its address…',
    changeEmailTitle: 'Change your account’s address',
    changeEmailExplain: (server: string) => `The new address is proved by a passcode mailed to it; then your password. ${server} mails both addresses, and your other devices learn the new one as they next ask it for something.`,
    changeEmailGo: 'Change it',
    emailChanged: (email: string) => `Your account’s address is ${email} now. Sign in with it from now on.`,
    newEmail: 'New email address',
    leftOnServer: (server: string, why: string) => `${server} did not delete your account (${why}). Nothing it kept can act as you, but ask whoever runs it to delete it.`,
    // A vault the server cannot open (0620), chosen where an account is made or your identity moved to one.
    keptBy: 'Who can open it',
    byServer: 'The server',
    byServerAbout: 'A forgotten password is reset by a passcode mailed to you. Whoever runs the server could act as you.',
    byVault: 'Only you: a vault the server cannot open',
    byVaultAbout: 'Your password never leaves your devices, and opens the vault there. A forgotten password cannot be reset: your recovery key takes your identity back, so keep it safe.',
    madeVault: (server: string) => `Your identity is made, in a vault on ${server} that it cannot open. Save your recovery key (below): it is the way back if you forget your password.`,
    movedInVault: (server: string) => `Your identity is in a vault on ${server} now, which it cannot open. Sign in on your other devices with your email address and password.`,
    keptVault: (server: string, email: string) => `Your identity is in a vault on ${server}, for ${email}, which it cannot open: your password opens it on your devices.`,
    moveOutExplainVault: (server: string) => `Your password opens your vault here, and your identity moves to a key made here; then ${server} deletes the vault. Your other devices go on as they are.`,
    changePassword: 'Change its password…',
    changePasswordTitle: 'Change your vault’s password',
    changePasswordExplain: 'Your vault is opened here with the password it has, then sealed anew with the new one. The server never sees either.',
    currentPassword: 'Password now',
    changePasswordGo: 'Change it',
    passwordChanged: 'Your vault’s password is changed. Use it on all your devices from now on.',
    /** A vault's openings (0620), latest first: when, for what, and on which device where it said. */
    openedLately: 'Opened lately',
    openedLatelyAbout: 'Each opening is mailed to you too. One you did not make means someone has your password: take your identity back.',
    opened: (when: string, why: string, device?: string) => `${when.charAt(0).toUpperCase()}${when.slice(1)}, ${why}${device ? ` (${device})` : ''}`,
    openedFor: (why: string) =>
      ({ 'sign-in': 'to sign in', act: 'for something needing your identity’s key', move: 'to move your identity', password: 'to change its password', check: 'as it was made' } as Record<string, string>)[why] ?? why,
  },
  person: {
    notManagedHere: 'Your identity is managed only on the computer running this host, while it is not open to the network',
    markedHelp: 'What you save on this computer is marked as yours.',
    signing: 'This computer’s signing key, for you: ',
    signingAbout: '. It was made here and never leaves.',
    identity: 'Your identity ',
    identityAbout: ' vouches for your signing keys on each of your computers.',
    serverIntro: 'On the server’s sign-in page, choose “I use the Kuraa app”. Enter the server’s address and the code it shows.',
    serverAddress: 'The server’s address',
    serverAddressPlaceholder: 'https://kuraa.example.org',
    serverCode: 'Code',
    serverContinue: 'Continue',
    serverConfirm: (server: string, domain: string, you: string) => `${server} (${domain}) asks to sign you in there as ${you}.`,
    serverKey: 'Its key: ',
    serverRelease: (release: string, yours: string | null) => `It runs Kuraa ${release}${yours ? `; this app, ${yours}` : ''}.`,
    serverOlder: (release: string, yours: string) => `This server runs Kuraa ${release}, older than this app (${yours}). If signing in is refused, ask whoever runs it to update it.`,
    serverBrowser: (browser: string, minutes: number) => `The browser waiting: ${browser}, ${minutes < 1 ? 'just now' : minutes === 1 ? 'a minute ago' : `${minutes} minutes ago`}. Approve only a code you see in a browser you are using yourself, now: never one someone gave you. No one from Kuraa will ever ask you for these words.`,
    /** A browser's own key among your devices (0454): what it is, and on which server. */
    browserKeyName: (browser: string, server: string) => `${browser}, on ${server}`,
    aBrowser: 'A browser',
    serverTrust: 'Approve only a server you trust: whoever runs it could make changes in your name. You can block it any time.',
    serverByDevice: 'Your identity is kept on another of your devices, so this one approves the browser into your place on this server. It can sign in and write as you there; to change who reads what from it, approve it from the device keeping your identity.',
    serverApprove: 'Approve',
    serverApproved: 'Approved. Finish in your browser: make a passkey there, and you are signed in.',
    serverCancel: 'Cancel',
    signedInTo: (server: string, name: string) => `Signed in to ${server} as ${name}, from this browser.`,
    signedInAbout: 'Your workspaces here live on the server, which keeps a key that signs as you. Your passkeys sign you in.',
    signedInShared: 'Signed in as on a shared computer: nothing is kept in this browser, and you are signed out after 30 minutes unused. Unsent edits are lost if the page is closed.',
    yourSignIn: 'Your sign-in…',
    signOut: 'Sign out',
    back: (to: string) => `‹ ${to}`,
    toUseAnother: 'Your identity’s line, to keep in a password manager: pasted when a device without its key needs it, or to keep your identity on another device. Anyone with it can act as you.',
    recoverHeading: 'Recover with your recovery key',
    copy: 'Copy identity',
    showWords: 'Show as words',
    wordsAbout: 'Type these words on the device holding your identity (Settings › You › Add a device…), while this one stays open. No one from Kuraa will ever ask you for them.',
    showWordsHere: 'Show words',
    linePlaceholder: 'kuraa-id:…',
    lineLabel: 'Your identity, from another computer',
    import: 'Sign in',
    imported: (after: string) => `Your identity is here now. ${after}`,
    copied: 'Copied. Paste it on your other computer under Settings › You › Sign in here as you from another device. Send it privately: anyone with it can act as you.',
    nothing: 'Nothing to copy.',
    afterChangeHost: 'What you save from now on is marked as yours.',
    recoveryHere: 'Save your recovery key somewhere safe (a password manager, or printed). If this computer is lost or stolen, it gets your identity back.',
    copyRecovery: 'Copy recovery key',
    recoverySaved: 'I’ve saved it',
    recoveryCopied: 'Copied. Keep it somewhere safe, then choose I’ve saved it to remove it from this computer.',
    recoveryRemoved: 'Removed from this computer. Keep the copy you saved: it is the only one.',
    recoverPlaceholder: 'kuraa-recovery:…',
    recoverLabel: 'Your recovery key',
    recoverCheck: 'Next',
    recoverWhose: (name: string) => `This recovers ${name}’s identity. Keys still yours (untick any you do not recognise):`,
    recoverNoKeys: 'None of your other computers’ keys are known here: only this computer’s will be yours. Add your other devices again afterwards (Settings › You › Add a device…).',
    /** Keys the identity's key revoked, offered back (0454): whoever had that key may have done it. */
    recoverRevoked: 'Removed by your identity’s key before. If you did not remove one, whoever had the key may have: tick it to keep it yours.',
    recover: 'Recover',
    recovered: 'Your identity is recovered, and kept on this device. A new recovery key was made: save it.',
  },

  /** Settings › Components, components from elsewhere (0196, step 8): from packages, in the Components folder or named when the host starts. */
  elsewhere: {
    title: 'From elsewhere',
    about: 'Components from packages, not part of Kuraa. Each can read every document and act as you: add only what you trust.',
    folder: (path: string) => `The Components folder: ${path}`,
    named: 'This host has no Components folder: its components are named when it starts.',
    without: 'Started without components from elsewhere: none of these are in use until the app starts as usual.',
    none: 'None.',
    add: 'Add from a folder…',
    adding: 'Adding…',
    choose: 'Choose a component’s folder',
    remove: 'Remove',
    version: (v: string) => `version ${v}`,
    by: (who: string) => `by ${who}`,
    homepage: 'Its page',
    funding: 'Support it',
    brings: { feature: 'a feature', format: 'a format', theme: 'a theme', style: 'a style (full access)', language: 'languages', device: 'devices', block: 'block drawings', client: 'its part in the page' } as Record<string, string>,
    bringsList: (things: string[]) => `Brings ${things.join(', ')}.`,
    requiresList: (points: string[]) => `Requires ${points.join(', ')}.`,
    usesList: (points: string[]) => `Uses ${points.join(', ')} where there.`,
    providesList: (points: string[]) => `Offers ${points.join(', ')}.`,
    may: {
      'workspace.edit': 'change the workspace’s files',
      'workspace.header': 'change documents’ headers',
      'workspace.create': 'add files to the workspace',
      'workspace.move': 'move the workspace’s files',
      'workspace.delete': 'delete the workspace’s files',
      'workspace.live': 'open documents live, with every component’s part in them',
      'workspaces.styles': 'read the export styles of your other workspaces on this computer',
      'workspaces.read': 'read your workspaces on this device',
      'workspaces.edit': 'change files in your workspaces on this device',
  'you.styles': 'keep export styles as your own, offered in every workspace of yours',
      notify: 'tell you things',
      network: 'reach the internet',
    } as Record<string, string>,
    mayList: (things: string[]) => `May ${things.join(', ')}.`,
    runtimes: { node: 'computers', bare: 'phones' } as Record<string, string>,
    runsOn: (where: string[]) => `Runs on ${where.join(' and ')}.`,
    flag: 'Named when the host started.',
    notInUse: (why: string) => `Not in use: ${why}`,
    removed: 'Removed: in use until the app starts again.',
    added: (label: string) => `${label} added: the page loads again to use it.`,
  },
  components: {
    /** Settings › Components (decisions 0083, 0084, 0095): every component, by kind, with a column for each level it is switched at. */
    title: 'Components',
    component: 'Component',
    /** The columns: where a component is switched, and for whom; each kind has those it is switched at (0105). */
    levels: {
      /** The host's, to its owner. */
      thisComputer: 'This computer',
      thisComputerWho: 'every workspace',
      thisComputerAbout: 'On for every workspace on this computer. Applied as Settings closes.',
      /** The host's, to anyone else: shown, not switched. */
      host: 'Host',
      hostWho: 'everyone',
      hostAbout: 'On for everyone using this host. Only whoever runs it switches these.',
      workspace: 'Workspace',
      workspaceWho: 'everyone in it',
      workspaceAbout: 'On for everyone in the open workspace.',
      you: 'You',
      youWho: 'this browser',
      youAbout: 'On for you only, in every workspace, on this device. Nobody else sees a difference.',
      editing: 'Formatting',
      editingWho: 'as you type',
      editingAbout: 'Formatting as you type, on this device. Off, you edit the file’s text as written.',
      /** Where your settings follow you (0205), and where a kind of them is set differently on this device (0241). */
      youWhoKept: 'your devices',
      youWhoHere: 'this device',
      youAboutKept: 'On for you only, in every workspace, on all your devices. Nobody else sees a difference.',
      editingAboutKept: 'Formatting as you type, on all your devices. Off, you edit the file’s text as written.',
      notHere: 'Not switched at this level',
    },
    forLevel: (label: string, level: string) => `${label} · ${level}`,
    editorTitle: (label: string, about: string) => (about ? `${label}: ${about}` : label),
    noWorkspace: 'Open a workspace to switch components for it.',
    workspaceMayNot: 'Only someone who may change the workspace’s settings turns its features on and off.',
    onlyEditor: 'The only editor in use: documents would have nothing to open them. Turn another on first.',
    /** A feature the workspace has on that this host lacks (0201). */
    featureMissing: 'On for this workspace, but this host doesn’t have it: it does nothing here.',
    /** How a feature stands with others (0146): what it requires, adds to, and what builds on it. */
    needs: (labels: string[]) => `Needs ${list(labels)}.`,
    /** Its part for the page written for another version of the contract (0189): not used, where before nothing said so. */
    otherVersion: (written: string, speaks: string) => `Written for another version of Kuraa (${written}; this one is ${speaks}): not used until one of them is updated.`,
    waitsFor: (labels: string[]) => `Needs ${list(labels)}: off until ${labels.length === 1 ? 'it is' : 'they are'} on.`,
    /** What a feature needs of the device that this one does not offer (0369): it is not used here, on whatever tier. */
    lacks: (labels: string[]) => `Needs ${list(labels)}, which this device does not offer: not used here.`,
    /** What the shell refused of a feature (0417 §2): keys others have, a surface it cannot place. */
    refused: (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.:]$/.test(text) ? '' : '.'}`,
    addsTo: (labels: string[]) => `Adds to ${list(labels)}.`,
    builtOnBy: (labels: string[]) => `${list(labels)} ${labels.length === 1 ? 'adds' : 'add'} to this.`,
    passedOver: (point: string, version: number, owner: string | null, offered: number[]) =>
      owner
        ? `Written for version ${version} of ${owner}’s ${point.slice(point.indexOf('.') + 1)}, which this ${owner} does not offer (it offers ${list(offered.map(String))}): not used.`
        : `Adds to ${point}, which no component here offers: not used.`,
    featureSettingsFor: (workspace: string) => `For ${workspace}: everyone in it.`,
    featureSettingsYou: 'For you alone, on this device.',
    featureSettingsYouKept: 'For you alone, on every device of yours.',
    /** A component's page (0585, step 2): everything about it, each level it is switched at with who decides. */
    page: {
      open: (label: string) => `${label}: where it is on, and its settings`,
      partOf: 'Part of',
      withIt: 'With it',
      whereOn: 'Where it is on',
      settings: 'Settings',
      keys: 'Your keys',
      thisComputer: 'On this computer',
      noLevel: 'Nothing switches it: it is on wherever this host has it.',
      everyWorkspace: 'in every workspace',
      thisDevice: 'This device',
      thisDeviceWho: 'here only',
      setByWorkspace: (workspace: string) => `Set by whoever may change “${workspace}”’s settings.`,
      notInUse: 'Any settings it has show here once it is on.',
      deviceSettings: 'Its settings for this device are in Settings › Host.',
      toHost: 'Host ›',
      hostDecides: 'Which components this host has is decided by whoever runs it.',
    },
    /**
     * The list's tabs' lines (0592, step 3; tabs since 0614): whose each level's switches are. Needs attention, the
     * count at the head, pressed, shows only what keeps from working here.
     */
    parts: {
      deviceAbout: 'On or off for this device only: what it uses of the computer. Their settings for it are in Settings › Host.',
      workspaceAboutIn: (name: string) => `On for everyone in “${name}” or for nobody: what its documents carry and how they hang together. Set by whoever may change its settings.`,
      missing: 'On for the workspace, not on this host',
      attention: 'Needs attention',
      attentionAbout: 'Each of these keeps from working here, and says why.',
      attentionCount: (n: number) => `${n} need${n === 1 ? 's' : ''} attention`,
      showAll: 'Show all',
    },
    /** A tab for each level a feature is switched at (0614). */
    tabs: { you: 'You', workspace: 'Workspace', device: 'Device' },
    tabsLabel: 'Where each is switched',
    tabEmpty: 'Nothing here is switched at this level.',
    /** The one column under Needs attention: each row's switch at the level it is switched at. */
    onHead: 'On',
    onHeadWho: 'where it is switched',
    onHeadAbout: 'Each component’s switch where it is switched: for the open workspace, for you, or for this device. Its page shows every level.',
    /** The groups features are listed in (0585, step 4): their manifests' `category`, Other where one says none. */
    groups: {
      writing: 'Writing',
      organising: 'Organising',
      research: 'Research',
      code: 'Code and rendering',
      'reading-aloud': 'Reading aloud',
      'in-and-out': 'Bringing in and sending out',
      devices: 'Devices and copies',
      other: 'Other',
      system: 'The app itself',
    } as Record<FeatureCategory | 'other', string>,
    /** The app's own among a device's features (0610): the system's menus, touch and notifications. */
    systemOnDevice: 'The system',
    /** What the host holds that no component here gives, at the foot of All. */
    strayTools: 'Other downloads',
    /**
     * A kind of your choices the same on all your devices, or kept on this one (0486): a menu beside its heading in the
     * You tab.
     */
    deviceChoice: {
      default: 'Default',
      here: 'This device',
      items: { formats: 'Formatting as you type', features: 'Which features are on for you' } as Record<'formats' | 'features', string>,
      label: (what: string) => `${what}: Default or This device`,
      about: 'Default: the same on all your devices. This device: a change made here stays here. Set back to Default, this device takes your other devices’ choices.',
    },
    /** A person's feature (0417 §10): on for you in every workspace, and with none open; switched here, kept with your settings. */
    onForYou: (label: string) => `${label} · on for you`,
    /** What a feature contributes to running code (0427 §6), said on its page. */
    gives: {
      engine: (label: string, on: boolean) => `Runs ${label} code${on ? '' : ' (not on this host)'}.`,
      environment: (label: string, inUse: boolean) => `Where code runs: ${label}${inUse ? ', in use' : ''}`,
      renderer: (label: string) => `Renders documents: ${label}.`,
      tool: (label: string) => label,
    },
    /** Settings › Host (0417 §10): its features, on or off here, and their settings for it. */
    deviceFeatures: 'This device',
    deviceFeaturesAbout: 'On or off for this device only.',
    deviceKeptHub: 'Kept by this device, with its name.',
    deviceKeptBrowser: 'Kept in this browser.',
    deviceNone: 'No feature here is this device’s to switch.',
    deviceOn: (label: string) => `${label} · on for this device`,
    /**
     * The slots (0417 §7): what fills each where more than one feature offers to, chosen for the workspace (Settings ›
     * Workspace) or for this device (Settings › Host). Kuraa's own is used where none is chosen.
     */
    slots: {
      workspace: 'Which does it',
      workspaceAbout: 'Where several features offer to do the same, which one this workspace uses.',
      device: 'Which does it here',
      deviceAbout: 'Where several features offer to do the same, which one this device uses.',
      mayNot: 'Only someone who may change the workspace’s settings chooses these.',
      failed: (message: string) => `Could not choose it: ${message}`,
      names: {
        navigation: 'Navigation',
        popupMenus: 'Pop-up menus',
        search: 'Search',
        citing: 'Citing',
        openLink: 'Opening links',
        folderText: 'A folder’s text',
        compileFolder: 'Compiling a folder',
        draftText: 'A new document’s text',
        renderLinks: 'Links in a rendered document',
        sendBack: 'Sending comments back',
      } as Record<string, string>,
    },
    /** Each kind: its name, and one line saying what a component of that kind is. */
    kinds: {
      formats: 'Document formats',
      blocks: 'Blocks',
      features: 'Features',
    },
    kindAbout: {
      formats: 'The kinds of document the app opens and edits. Turn formatting as you type off to edit the file’s text as written.',
      blocks: 'Fenced blocks (```mermaid) shown as the diagram or chart they describe.',
    },
    credentialYours: (name: string) => `Added: ${name}.`,
    credentialNone: 'Not added yet.',
    onOf: (on: number, all: number) => `${on} of ${all} on`,
    /** Shown to whoever may not change the host's settings. */
    setBy: 'Whoever runs the host decides which components it has, and what it lets code do.',
    /** Shown to its owner. */
    ownerSets: 'Which components the host has is decided as it starts (--engine, --env and --component). Each workspace turns features on for itself.',
    notSandboxed: ' · not sandboxed',
    unavailable: (why: string) => `Not available: ${why}`,
    noEnvironment: 'No environment is loaded, so no code runs here.',
    files: (ext: string) => `${ext} files`,
    blockLanguages: (languages: string[]) => `${languages.map((l) => `\`\`\`${l}`).join(', ')} blocks`,
    /** A feature's block renderers, said in its row (0585). */
    draws: (languages: string[]) => `Draws ${languages.map((l) => `\`\`\`${l}`).join(', ')} blocks.`,
    toolsOff: 'Downloading tools is off in this host’s settings.',
    toolSize: (mb: string) => `About ${mb} to download.`,
    toolReady: (mb: string) => `Downloaded: ${mb} on this computer.`,
    toolParts: (n: number, label: string) => (n ? ` ${n.toLocaleString()} ${label} added since.` : ''),
    toolBusy: { downloading: 'Downloading…', adding: 'Adding…', removing: 'Removing…' } as Record<string, string>,
    download: 'Download',
    downloadTitle: (label: string, mb: string) => `Download ${label} (about ${mb}) to this computer`,
    remove: 'Remove',
    removeTitle: (label: string) => `Remove ${label} from this computer. Documents that need it are made without it until it is downloaded again.`,
    failed: (why: string) => `Did not work: ${why}`,
  },

  features: {
    /** Turned on or off for the workspace (Settings › Components, 0095). */
    turnedOn: (label: string) => `${label} is on for this workspace.`,
    turnedOff: (label: string) => `${label} is off for this workspace. What it made is kept.`,
    closePanel: (label: string) => `Close ${label}`,
    failed: (label: string, why: string) => `${label}: ${why}`,
    /** Keys refused (0417 §2: the one keyboard map), as Settings › Components says them. */
    keysRefused: (keys: string, label: string, by: string) => `${keys} does not do ${label}: ${by} has those keys.`,
  },

  code: {
    /** What runs the code, where no engine's own name is known. */
    engine: 'Code',
    cannotRun: 'Code cannot run here now.',
  },

  /** Blocks a renderer draws (0196 §8), with what it needs downloaded first (0475). */
  blocks: messages('core', {
    needs: message('{renderer} draws this once {what} is downloaded.', 'renderer', 'what'),
    noHost: 'Nothing can be downloaded here now.',
    unknownDownload: message('{renderer} needs {id}, which nothing here offers to download.', 'renderer', 'id'),
  }, 'blocks'),





  openFolder: {
    choose: 'Choose a workspace folder',
    // The same words as the desktop app's dialog (apps/tauri/src-tauri/src/strings.rs).
    useAsk: (name: string) => `Use ${quote(name)} as a workspace?`,
    useDetail: (items: number) =>
      `Kuraa keeps every version of the files in it${items ? `, starting with the ${items === 1 ? 'item' : `${items} items`} already there` : ''}. Other programs can go on using the folder.`,
    use: 'Use this folder',
    opened: (name: string) => `Opened ${quote(name)}.`,
  },

  /** Move to… (0312): a file or folder moved into a folder chosen from the workspace's. */
  moveTo: {
    title: (name: string) => `Move ${quote(name)} to`,
    /** The folder it is in now, not offered (the top level is shown by the workspace's name). */
    here: 'already here',
    filter: 'Find a folder',
    none: 'No folder by that name.',
    folders: 'Folders',
    /** Another of the host's workspaces to move it to (0393). */
    workspace: 'Workspace',
    thisWorkspace: (name: string) => `${name} (this one)`,
    loading: 'Reading its folders…',
    /** Said once it has gone to another workspace: where, and what it left behind. */
    moved: (name: string, workspace: string) => `Moved ${quote(name)} to ${workspace}.`,
    /** Several chosen together (0150): what the dialog calls them, and what is said once they have gone. */
    titleSeveral: (n: number) => `Move ${count(n, 'item', 'items')} to`,
    movedSeveral: (n: number, workspace: string) => `Moved ${count(n, 'item', 'items')} to ${workspace}.`,
    /** Two chosen together have one name, or the name is taken where they would go: none is moved. */
    nameTaken: (name: string) => `Nothing was moved: ${quote(name)} is there already, or two chosen are called that.`,
    linksLeft: (paths: string[]) => ` ${listOf(paths)} ${paths.length === 1 ? 'links' : 'link'} to it here, and now ${paths.length === 1 ? 'leads' : 'lead'} nowhere.`,
    othersStayed: (n: number) => ` Other people’s ${count(n, 'file', 'files')} beside it (their comments and marks) stayed here.`,
  },

  folderPicker: {
    up: 'Up',
    upTitle: (path: string) => `Up to ${path}`,
    home: 'Home',
    hidden: 'Show hidden folders',
    none: 'No folders in here.',
    choose: 'Choose this folder',
    folders: 'Folders',
    path: 'Folder',
    go: 'Go',
  },

  /** The document's ⋯ menu (decision 0065). */
  docMenu: {
    label: 'Document',
    title: 'This document’s views, versions and settings',
  },

  /** Settings › Acknowledgments (0267): what each of the core's projects does in Kuraa (acknowledgments.ts names, links and licenses them; a component's say their own). */
  acknowledgments: {
    groups: {
      editing: 'Writing and editing',
      together: 'Working together, and keeping versions',
      documents: 'Documents, search and reading aloud',
      fonts: 'Fonts',
      platform: 'Where Kuraa runs',
      programs: 'Programs Kuraa works with',
    },
    /** Beneath a group's heading, where it needs one. */
    groupNote: {
      programs: 'Not part of the app: each is used where it is installed. Some can be installed from Components.',
    } as { [group: string]: string },
    about: {
      vue: 'The app’s interface: every window, list and form.',
      reka: 'Menus, popovers and other controls that work from the keyboard and with a screen reader.',
      prosemirror: 'The document editor: the text, its structure and its marks.',
      codemirror: 'Editing code and plain text, highlighted by its Lezer parsers.',
      dragAndDrop: 'Dragging files, cards and outline items into place.',
      lucide: 'The icons a document can have, beside its title and in the sidebar.',
      pdfjs: 'Showing PDFs.',
      pdfLib: 'Making and changing PDF files, such as putting your name in the details of those you export.',
      plex: 'The fonts a document is written in: IBM Plex Mono, Serif and Sans, by Mike Abbink at IBM with Bold Monday.',
      atkinson: 'Atkinson Hyperlegible Mono and Next, a document’s fonts made to be told apart letter by letter, by the Braille Institute with Applied Design Works.',
      courierPrime: 'A document’s typewriter font, made for screenplays, by Alan Dague-Greene for Quote-Unquote Apps.',
      literata: 'A document’s font for long reading, made for Google Play Books by TypeTogether.',
      sourceSerif: 'Source Serif 4, a document’s font, by Frank Grießhammer at Adobe.',
      charis: 'A document’s font, after Matthew Carter’s Bitstream Charter, by SIL International.',
      newsreader: 'A document’s font, made for reading the news on screens, by Production Type.',
      inter: 'A document’s sans serif, by Rasmus Andersson.',
      dmMono: 'A document’s monospaced font, made for DeepMind by Colophon Foundry.',
      draftingMono:'A document’s typewriter font, after the lettering of technical drawings, by Indestructible Type.',
      recursive: 'A sans serif and a monospaced font in one, from linear to casual, by Arrow Type.',
      fontsource: 'The fonts above other than IBM Plex, Source Serif and Drafting Mono, in their parts by writing system.',
      yjs: 'Edits by several people at once, merged without conflicts; y-prosemirror brings them into the editor.',
      hocuspocus: 'Carrying those edits between the app and its host.',
      libgit2: 'Every version of every file, kept as git history, through es-git (MIT).',
      hyperswarm: 'Your devices and the people you work with finding each other and connecting directly, peer to peer.',
      libsodium: 'The encryption of those connections.',
      opaque: 'Pairing two computers by a short code of words, which cannot be guessed from what passes between them.',
      webauthn: 'Signing in to a server with a passkey.',
      unified: 'Reading Markdown.',
      tauri: 'The desktop app, around the system’s own web view.',
      node: 'Running the host, on a computer or a server.',
      bare: 'Running the host on a phone.',
      git: 'The git program, used beside libgit2 where it is installed.',
    },
    /** A project's licence, beside its name: what it is, said to a screen reader and on pointing at it. */
    licence: 'Licence',
  },

  /** The Settings window's sections (decision 0064): what each is, and who it applies to. */
  sections: {
    label: 'Settings',
    you: 'You',
    /** Beneath Host in the list, where the host is elsewhere (0485): how many of this device's features are on. */
    deviceAbout: (on: number, n: number) => `${on} of ${n} features on`,
    document: 'Document',
    workspace: 'Workspace',
    /** This device's features (0417 §10) and the host's settings, one section (0485). */
    host: 'Host',
    /** Each section's first line: who its settings apply to, and where they are kept (0169). */
    youScope: 'Applies to you alone. Kept on this device, not shared or synced.',
    youHelp: 'Your name and colour show beside what you type; your email credits you as a co-author.',
    /** Where your settings follow you (0205); a setting can still be set differently on one device (0241). */
    youScopeKept: 'Applies to you, on every device of yours.',
    youHelpKept: 'Your name and colour show beside what you type; your email credits you as a co-author. Changes here reach your other devices; to set one differently on this device, point at it.',
    /** Where your settings are only read, as the Kuraa app on that computer keeps them (0582: pnpm dev). */
    youScopeRead: 'Applies to you. Read as the Kuraa app on this computer keeps it; changes here stay in this browser.',
    youHelpRead: 'Your name and colour show beside what you type; your email credits you as a co-author. Your settings are read as the Kuraa app on this computer keeps them, and never changed from here: change one in the app for it to reach your other devices.',
    documentScope: (name: string) => `Applies to everyone who opens ${quote(name)}. Saved in the file.`,
    workspaceScope: (name: string) => `Applies to everyone in ${quote(name)}. Settings kept in the workspace.`,
    hostScope: 'Applies to this computer, whoever uses it, in every workspace on it.',
    hostElsewhere: 'This device’s features are changed here. The host’s settings apply to everyone using it; only whoever runs it can change them.',
    hostHelp: 'This device’s features (its menu bar, pop-up menus, taps and notifications) are on or off for this device only. The host is what keeps your workspaces, syncs them and runs code: in the Kuraa app, Kuraa on this computer; in a browser, the server it is signed in to.',
    /** Settings › Components (0095): every component, switched for the host, the workspace and you. */
    componentsScope: 'What the app can do, and where each part is on.',
    componentsElsewhere: 'What the app can do, and where each part is on.',
    /** Beneath Host in the list: whose it is. */
    thisComputer: 'This computer',
    elsewhere: 'Shown only',
    noDocument: 'Open a document to change its settings.',
    documentNone: 'This kind of document has no settings of its own.',
    noWorkspace: 'Open a workspace to change its settings.',
    /** At the foot of the list (0552): another workspace opened, Settings staying open on it. */
    switchWorkspace: 'Workspace',
    switchWorkspaceTitle: (key: string | null) => `Open another workspace, Settings staying open on it.${key ? ` Its key (${key} for the first) does the same.` : ''}`,
    name: 'Name',
    components: 'Components',
    /** Beneath Document in the list, with none open. */
    noDocumentOpen: 'No document open',
    /** Beneath Components in the list, and at the head of it (0585, step 3): how many are on for you, and how many need attention. */
    componentsOn: (on: number, attention: number) => `${on} on${attention ? ` · ${attention} need${attention === 1 ? 's' : ''} attention` : ''}`,
    /** Settings › Acknowledgments (0267): the open-source projects Kuraa is built on; nothing to set there. */
    acknowledgments: 'Acknowledgments',
    acknowledgmentsAbout: 'Open source',
    acknowledgmentsScope: 'Kuraa is built on the work of these open-source projects, with thanks to everyone who makes them.',
    acknowledgmentsHelp: 'The larger projects only, each used under the licence named beside it.',
    engines: 'Languages',
  },

  /** The Settings window (decision 0060): you, then this computer's host. */
  theme: messages('core', {
    legend: 'Theme',
    about: 'The app’s colours and fonts, in this browser, for you only. A theme cannot run anything, so any theme is safe to add.',
    label: 'Theme',
    own: 'Kuraa Default',
    /** The themes that come with Kuraa beside its own (0558): its document's face and sizes, the app's colours. */
    kuraaSans: 'Kuraa Sans',
    kuraaSansAbout: 'A document in Inter, a plain sans serif, neutral and modern.',
    kuraaDraft: 'Kuraa Draft',
    kuraaDraftAbout: 'A document in IBM Plex Mono, a typewriter’s face: it reads as a draft, and asks for writing, not polish.',
    /** Kuraa Default's (0567): its faces. */
    ownAbout: 'A document in Recursive, a little monospaced, its titles in Literata; the app in Inter.',
    yours: message('{label} (yours)', 'label'),
    hostGroup: 'Added to this host',
    yoursGroup: 'Yours, in this browser',
    remove: 'Remove this theme…',
    /** Asked before a theme of yours is removed (0560), as it cannot be undone. */
    removeAsk: message('Remove the theme “{label}”? This can’t be undone, though a copy saved as a file can be opened again with Open a theme file….', 'label'),
    removeOk: 'Remove theme',
    /** A save the theme editor makes after its theme is removed (as it is let go): not kept. */
    removed: 'it was removed',
    notAdded: message('That theme was not added: {problem}.', 'problem'),
    /** Beside Edit… (0566): a theme saved as a file, opened and added as one of yours. */
    fromFile: 'Open a theme file…',
    edit: 'Edit…',
    /** Edit…'s tooltip on a theme not one's own (0566): what it opens. */
    editNotYours: message('{label} can’t be changed: edit a theme of your own, based on it', 'label'),
    /** One of yours with colours that cannot be read yet (0559): kept as a draft, not in use. */
    draftNotInUse: (why: string) => `Its latest colours are kept as a draft, not in use until they can be read: ${why}. Edit… to change them.`,
    copyOf: message('{label} (copy)', 'label'),
    /** Light or dark, whatever the theme (0302). */
    scheme: 'Appearance',
    /** The button beside Edit… that drops the choice down (0302), saying which it is. */
    schemeButton: message('Appearance · {choice}', 'choice'),
    schemes: { light: 'Light', dark: 'Dark', system: 'System' },
  }, 'theme'),
  /** Settings › You › Your workspaces (0463, 0532): their order, which their keys follow. */
  workspaceKeys: messages('core', {
    legend: 'Your workspaces',
    /** The list to arrange, beneath the section's legend (0484). */
    order: 'Workspace order and keys',
    about: 'The order the workspaces menu lists your workspaces in. The first nine open by a key, by their place: the first with ⌘1, the second with ⌘2, and so on (Ctrl on Windows and Linux; ⌃⌘ in a browser on a Mac). The order follows you to your other devices.',
    intro: 'Drag a workspace to where it goes in the menu. The first is ⌘1, the second ⌘2, and so on. The order follows you to your other devices.',
    drag: 'Drag to change where it is in the menu',
    up: message('Move {name} up', 'name'),
    down: message('Move {name} down', 'name'),
    notHere: 'In this browser, workspaces have no keys: it keeps Ctrl with a number for its own tabs. The Kuraa app has them.',
  }, 'workspaceKeys'),
  /** Settings › You › Language (0269): the language of the app's words, for this person in this browser. */
  language: messages('core', {
    legend: 'Language',
    about: 'The language of the app’s words, in this browser, for you only. A language pack cannot run anything, but it can make the app say anything: add one only from someone you trust. Words it lacks are shown in English.',
    label: 'Language',
    builtIn: message('{label} (built in)', 'label'),
    yours: message('{label} (yours)', 'label'),
    add: 'Add a language pack from a file…',
    remove: 'Remove your pack for this language',
    notAdded: message('That language pack was not added: {problem}.', 'problem'),
    reloading: 'Opening the app again in this language…',
    coverage: message('{translated, number} of the {total, number} messages loaded here are translated; the rest are in English.', 'translated', 'total'),
    refused: message('{n, plural, one {One translation is not used} other {# translations are not used}}: the English is shown in its place.', 'n'),
    refusedItem: message('{component} › {key}: {problem}', 'component', 'key', 'problem'),
  }, 'language'),
  style: {
    legend: 'Style',
    about: 'Styles are CSS the host’s owner added. Unlike a theme, a style can change anything on the page, hide the app’s warnings and send what is shown elsewhere: choose one only from someone you trust.',
    label: 'Style',
    none: 'None',
    chosen: 'This style can change anything on the page, including the app’s warnings. Choose None if something looks wrong.',
    notHad: (why: string) => `That style could not be had: ${why}.`,
    hostLegend: 'Styles',
    hostOwner: 'You added these styles. Each can change anything on the page, hide the app’s warnings and send what is shown elsewhere. Each person chooses whether to show one, in Settings › You.',
    hostOthers: 'The host’s owner added these styles. Each can change anything on the page, hide the app’s warnings and send what is shown elsewhere. None is shown unless you choose it.',
  },
  preferences: {
    title: 'Settings',
    you: 'You',
    connection: 'Host',
    connectionAbout: 'The host this app works with, and its access code.',
    host: 'This computer’s host',
    network: 'Other computers',
    syncHint: 'Shared workspaces sync directly with the other computers they are on, and through a server where they have one.',
    advanced: 'Advanced',
    bootstrap: 'Starting points (address:port, one per line)',
    bootstrapHelp: 'Where to start finding other computers. Leave empty to use the public ones; a private network names its own.',
    relays: 'Relays (one key per line)',
    relaysHelp: 'For a workspace on only two computers that cannot connect directly (some office, campus and phone networks). A relay’s key comes from kuraa-host relay; it cannot read what it passes on.',
    /** Where its settings are not this page's to change, and the hub gives no reason. */
    notYours: 'Other computers, limits on running code, new workspaces and saving: set by whoever runs this host.',
    /** What a host lets code do, to anyone but its owner (0201). */
    allows: 'What this host allows',
    allowsRun: (where: string, sandboxed: boolean) => `Code in documents runs${where ? ` ${where}` : ''}${sandboxed ? '' : ', not sandboxed'}.`,
    allowsNoRun: 'Code in documents doesn’t run here.',
    allowsNetwork: 'A workspace may ask for the network while its code runs.',
    allowsNoNetwork: 'Code never gets the network.',
    allowsWrite: 'A workspace may ask to write to its own folder.',
    allowsNoWrite: 'Code reads its workspace’s files, and never writes them.',
    allowsInstalls: 'Packages and tools may be installed.',
    /** The longest a run may take here (0137), in minutes; null: none. */
    allowsLongestRun: (minutes: number | null) => (minutes === null ? 'A run may take as long as it takes.' : minutes === 60 ? 'A run may take an hour at most.' : `A run may take ${minutes % 60 === 0 ? `${minutes / 60} hours` : `${minutes} minutes`} at most.`),
    allowsNoInstalls: 'Nothing may be installed.',
    running: 'Running code',
    run: 'Run R code in documents',
    where: 'Where code runs',
    onlyOne: 'The only one available',
    noEnvironment: 'No environment to run code in is loaded.',
    runsIn: (label: string) => `Code runs ${label}.`,
    installs: 'Let documents install packages and download tools',
    installsHint: 'Installs use the network, apart from your documents; the code in them never gets it this way.',
    runFor: 'Run code for other devices',
    runForHint: 'Devices of the workspace that cannot run code (a phone, a computer without Podman) can ask this computer to run it, sandboxed, while it is on. Only documents their person may read.',
    runForNobody: 'No one',
    runForOwn: 'My other devices',
    runForMembers: 'Everyone in the workspace',
    renderFor: 'Render for other devices',
    renderForHint: 'Devices of the workspace that cannot render a document (to PDF, say) can ask this computer to, while it is on. Only documents their person may read.',
    renderWhereCodeRuns: 'Render Markdown where code runs',
    renderWhereCodeRunsHint: 'Use the pandoc in Podman, as R Markdown does, rather than the built-in one: slower to start, with LaTeX for every PDF a header asks for.',
    limits: 'Limits for each document’s code',
    memory: 'Memory',
    cpus: 'CPUs',
    disk: 'Disk',
    limitsHint: 'Sizes such as 4g or 512m. Empty: the default shown.',
    mayAsk: 'What a workspace may ask for',
    mayAskHelp: 'A workspace asks for these in its settings file.',
    allowWrite: 'Let code change files in its own workspace',
    allowWriteHint: 'Code could then rewrite or delete anything in the workspace. Your history keeps earlier versions.',
    allowNetwork: 'Let code use the network',
    allowNetworkHint: 'Code could then send what it can read anywhere.',
    images: 'Other base images for R (one per line)',
    imagesHelp: 'Images a workspace may name for running R, besides the default, which needs none listed.',
    dataDir: 'Packages and tools folder',
    dataDirHint: 'Where packages and tools are kept, for all workspaces. Choose an empty folder: what is installed is not moved, but installed again as needed.',
    workspaces: 'New workspaces',
    /** Battery and data (0389): what this device saves, when its system asks, always, or never. */
    batteryAndData: 'Battery and data',
    batteryAndDataHint: 'Saving battery, Kuraa syncs and looks for your devices less often. Saving data, it downloads no updates and fetches only what it needs. Your edits still sync as soon as they can. When the system asks: in Low Power Mode or battery saver, or on a costly network.',
    saveBattery: 'Save battery',
    saveData: 'Save data',
    saveWhenAsked: 'When the system asks',
    saveAlways: 'Always',
    saveNever: 'Never',
    /** What the device saves now, said under the choices. */
    savingNow: (battery: boolean, data: boolean) =>
      battery && data ? 'Saving battery and data now.' : battery ? 'Saving battery now.' : data ? 'Saving data now.' : 'Saving neither now.',
    savingFailed: (why: string) => `This could not be kept: ${why}`,
    saving: 'Saving',
    saveSeconds: 'Write to the file after a pause of (seconds)',
    versionSeconds: 'Save a version after a pause of (seconds)',
    gitProgram: 'Use the git program too',
    gitProgramHint: 'Where this computer has git installed, Kuraa also uses it for cloning, tidying old data, backups with your own sign-in, and signed versions. Off, Kuraa uses only its own git.',
    gitNoLibgit: 'Kuraa’s own git did not load here, so no workspace can open: see below for why.',
    gitInUse: (what: string) => `In use: ${what}.`,
    fromEnv: (name: string) => `Set by ${name} in the environment Kuraa started in.`,
    choose: 'Choose…',
    default: 'Default',
    /** Shown by Done once a host setting is changed. */
    applyOnClose: 'Applied when you close Settings.',
    applyOnCloseHelp: 'Your workspaces reopen, saving any edits first, and the page reloads.',
    couldNotSave: (why: string) => `Could not save: ${why}`,
    applying: 'Applying…',
    /** Closing was refused (a value not valid): closes, keeping nothing not saved yet. */
    discard: 'Discard changes',
    /** Closing was refused: the theme editor has changes it cannot keep (0557), and why. */
    themeUnsaved: (why: string) => `Your latest changes to the theme are not saved: ${why}. Change that, or discard them.`,
    fromFlag: (flag: string) => `Set by ${flag} on the command line.`,
    whereNew: 'Where new workspaces go',
    whereData: 'Where packages and tools are kept',
  },

  /** The core's own menu at the upper left, while no layout gives navigation (0087). */
  fallback: {
    title: 'Workspaces, files and settings',
    newFile: 'New file',
    filesEllipsis: 'Files…',
    files: 'Files',
    settings: 'Settings…',
    filter: 'Filter by name',
    nothing: 'No file has that name.',
    none: 'No files yet.',
  },

  workspaceSwitcher: {
    cannotOpen: ' (cannot open)',
    /**
     * Still opening (0103), or being copied here (0376, 0467) by its step: what its turning sync icon says when pointed
     * at (0562, in place of words after its name, 0534), so a copy that takes a while is seen to go on, or to wait for
     * your other device.
     */
    opening: 'Opening…',
    copyStep: (step: string, howFar: string | null) => {
      if (step === 'looking') return 'Finding your other device…';
      if (step === 'letting-in') return 'Connecting…';
      if (step === 'copying') return howFar ? `Downloading ${howFar}…` : 'Downloading…';
      return 'Opening…';
    },
    /** Its folder is kept by a cloud storage service (0103). */
    inCloud: (service: string) => ` (in ${service})`,
    add: 'Add a workspace…',
    /** In a browser signed in to a server (0467): opens Add a workspace, where your other devices are asked for theirs. */
    askYours: 'Workspaces on your other devices…',
    allSettings: 'Settings…',
    /**
     * A workspace of yours on another device and not here (0376): its name alone in grey italics (0496, in place of
     * 0464's "Copy … here from …"), this said when pointed at; chosen, it is downloaded here (asked first).
     */
    elsewhere: (on: string[], backups: string[] = []) => `Not on this device: on ${on.length ? either(on) : `your backup at ${backups[0] ?? ''}`}`,
    /** Its icon's words, where every computer of yours holding it is offline (0480, in place of 0461's line under them). */
    holdersOffline: (on: string[], ago: string | null) => `${list(on)} ${on.length > 1 ? 'are' : 'is'} offline${ago ? ` (last connected ${ago})` : ''}.`,
    /** Where none of your computers holding it answers, or none holds it, it comes from its backup (0445). */
    openHereAsk: (name: string, on: string[], backups: string[] = []) => {
      const what = `${quote(name)} is not on this device yet. It will be downloaded`;
      if (!on.length) return `${what} from your backup at ${backups[0] ?? ''}.`;
      const from = either(on);
      if (backups.length) return `${what} from ${from}, or from your backup at ${backups[0]} if ${on.length > 1 ? 'none of them is' : 'it is not'} on.`;
      return `${what} from ${from}, which must be on.`;
    },
    openHere: 'Download',
    copying: (name: string, from: string) => `Downloading ${quote(name)} from ${from}…`,
    /** The same, once the copy says how it is going: asking your devices (on a server, as you confirm), connecting, how far. */
    copyingStep: (name: string, from: string, step: string | null, howFar: string | null) => {
      if (step === 'looking') return `Downloading ${quote(name)}: finding ${from}… It needs Kuraa open.`;
      if (step === 'letting-in') return `Downloading ${quote(name)}: connecting to ${from}…`;
      if (step === 'copying') return `Downloading ${quote(name)} from ${from}${howFar ? `: ${howFar}` : '…'}`;
      if (step === 'opening') return `Opening ${quote(name)}…`;
      return `Downloading ${quote(name)} from ${from}…`;
    },
    copied: (name: string, backup?: string) => (backup
      ? `${quote(name)} is on this device now, copied from your backup at ${backup}.`
      : `${quote(name)} is on this device now, and syncs here.`),
  },

  /** What keeps a workspace from syncing as it should (0377): the light beside its name, and its row in the workspaces' menu. */
  syncTrouble: {
    online: (error: string) => `Personal backup: the last sync did not go through. ${error}${/[.!?…]$/.test(error) ? '' : '.'} It is tried again by itself.`,
    removed: 'This device was removed from the workspace, so it no longer syncs with the others.',
    newer: (device: string) => `${device} runs a newer Kuraa: the two do not sync until this one is updated.`,
    older: (device: string) => `${device} runs an older Kuraa: the two do not sync until it is updated.`,
    serverBehind: (server: string, since: string) => `The server ${server} has not taken in your work since ${since}.`,
    serverFull: (server: string) => `The server ${server} has stopped taking in work: its disk is nearly full.`,
    offline: 'This computer is offline: your work syncs once it is back online.',
    noServer: (since: string) => `No server or other device has connected since ${since}. This device may have been removed from the workspace while it was away.`,
    /** The light's words for what clicking it does. */
    more: 'Click to try again and see more.',
    /** A workspace not open: clicking its warning opens it. */
    open: 'Click to open it.',
  },

  errors: {
    unreachable: 'Cannot reach the host. Check your connection; nothing you typed is lost.',
    accessCode: 'The host did not accept your access code. Check it in Settings.',
    gitBusy: 'Another program is using this folder’s history just now. Try again in a moment.',
    gitOperation: 'Saving is paused while a git operation outside the app (a merge or rebase) is under way in this folder. Finish it there, then try again.',
    remoteAuth: 'The backup did not let Kuraa in. Over https, give Kuraa a token for its site (Settings › Components › Personal backup); over SSH, check your key.',
    remoteUnreachable: 'Cannot reach the backup. Check its address and your connection.',
    remoteMissing: 'There is no repository at the backup’s address. Check the address, and that the repository exists.',
    remoteAhead: 'The backup has work this computer does not have yet. Sync again to bring it in first.',
    permission: 'This computer did not allow the file to be written. Check the folder’s permissions.',
    diskFull: 'The disk is full. Free some space; your edits are kept meanwhile.',
    notFound: 'That file or folder is not there any more: it may have been moved or deleted elsewhere.',
    exists: 'Something with that name is already there. Choose another name.',
    encoding: 'This file is not saved as UTF-8 text, so the app cannot edit it without changing its characters. Save it as UTF-8 in another program to edit it here.',
    link: 'This is a link to somewhere else. The app does not open or follow links.',
    timeout: 'That took too long and was stopped. Try again.',
    notConfirmed: 'Nothing was done, as you did not confirm it was you. Try again, and confirm when your device asks (Touch ID or your password, say).',
    generic: 'Something went wrong.',
  },
} as const;

/** The connection's state, for people. */
export const connectionLabel = (state: string): string => {
  const c = S.connection;
  return ({ connecting: c.connecting, connected: c.connected, disconnected: c.disconnected, unauthorized: c.unauthorized, none: c.none } as Record<string, string>)[state] ?? state;
};
