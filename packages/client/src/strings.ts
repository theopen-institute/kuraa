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
import type { FeatureCategory } from '@kuraa-writer/feature-kit';
import { count, either, list, lowered, quote } from './strings/wording.js';
import { filesStrings } from './strings/files.js';
import { workspacesStrings } from './strings/workspaces.js';
import { identityStrings } from './strings/identity.js';

export { count, listOf, plural } from './strings/wording.js';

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
  ...filesStrings,
  ...workspacesStrings,
  ...identityStrings,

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
