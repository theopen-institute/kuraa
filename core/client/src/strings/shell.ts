// The client's words for the window itself (0044): the connection and its banners, the core's commands, panes and
// peeks, links from other apps, the app's own notes, saving, the menus and Help, and errors as people read them.
// Each section made with `messages('core', …, '<section>')` (0269), so a language pack may give its plain strings;
// strings.ts puts them together as `S`.
import { messages } from '@kuraa-writer/language-kit';
import { count, list, quote } from './wording.js';

export const shellStrings = {
  /** The connection to the host: the light beside the workspace's name, and the document's menu. */
  connection: messages('core', {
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
  }, 'connection'),

  /** The banners at the top of the page while the connection is lost. */
  offline: messages('core', {
    title: 'Connection lost.',
    kept: 'Your changes are kept and will be sent when the connection returns.',
    unsent: (n: number) => (n ? `${count(n, 'change', 'changes')} not yet sent.` : 'Nothing is waiting to be sent.'),
    retry: 'Try again now',
    rejectedManaged: 'The app lost its connection to your workspaces.',
    reconnect: 'Reconnect',
    rejected: 'The host did not accept your access code.',
    changeCode: 'Change the access code…',
  }, 'offline'),

  /** A window or dialog loaded when first shown (0910) that could not be: the connection, or Kuraa updated meanwhile. */
  later: messages('core', {
    failed: 'This could not be loaded.',
    reload: 'Reload the page',
  }, 'later'),

  /** The core's commands as Go to file lists them after `>` (0192). */
  commands: messages('core', {
    documentGroup: 'The open document',
    newDocument: 'New document',
    /** File › Add a workspace… in the desktop app: the dialog's three ways (a new folder, an existing one, joined). */
    addWorkspace: 'Add a workspace…',
    /** The workspaces in the desktop app's Go and in Go to file (0909): each listed by its name, under this. */
    workspaces: 'Workspaces',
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
  }, 'commands'),

  /** The main area's panes and their tabs (0178). */
  panes: messages('core', {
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
    /** A file's tab before the file list has come (0853), what it is not known yet: said, not left blank. */
    opening: 'Opening…',
    chosen: (n: number) => `${n.toLocaleString()} chosen`,
    /** A new document's tab, before it has a title or a file (0097). */
    untitled: 'New document',
  }, 'panes'),

  /** A peek over the page (0490): a document opened without leaving where you are. */
  peek: messages('core', {
    label: 'Peek',
    close: 'Close',
    openAsPage: 'Open as a page',
    openBeside: 'Open in a pane beside',
    toCenter: 'Show in the middle',
    toSide: 'Show at the side',
    /** A file's menu, a link's (0490). */
    inSide: 'Open in a side peek',
    inCenter: 'Open in a centre peek',
  }, 'peek'),

  /** Links to Kuraa from other apps (0391, step 2: appLinks.ts). */
  links: messages('core', {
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
    noAsk: 'A server’s page sent you back, but nothing here is waiting for it now: start again in Kuraa.',
    noWorkspace: (name: string) => `A link from another app names a workspace that is not here: ${name}.`,
    theirs: (name: string | null) => `That is ${name ? `${name}’s` : 'someone else’s'}, who is signed in on this device too: it is not opened in yours.`,
    noneOpen: 'A link from another app names no workspace, and none is open.',
    noDocument: (path: string) => `A link from another app names a document that is not here: ${path}.`,
    noCommand: (id: string) => `A link from another app names a command there is not here: ${id}.`,
    failed: (why: string) => `A link from another app could not be followed: ${why}`,
    allowed: 'Links from other apps may make and add to documents without asking',
    allowedHint: 'Shortcuts and scripts open kuraa: links; so may any web page. Opening a document or Settings is never asked about; running a command always is.',
    /** The open document's link copied (0502). */
    copied: (doc: string) => `A link to “${doc}” is on the clipboard: other apps open it in Kuraa.`,
    notCopied: 'The link could not be put on the clipboard.',
  }, 'links'),

  app: messages('core', {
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
    /** Every workspace here was last opened by a newer Kuraa (0644): what is said in place of an empty list. */
    newerTitle: 'Update Kuraa to open your workspaces',
    newerSaid: 'Your workspaces were last opened by a newer Kuraa. Update this one to open them: nothing in them is lost.',
    /** Workspaces here that cannot be opened, none of them for a newer Kuraa: each with why. */
    cannotOpenTitle: 'Your workspaces cannot be opened',
    cannotOpenOne: (name: string, why: string) => `${name}: ${why}`,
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
    /** A workspace whose folder is gone (0700 step 3): where it was, if this person may know. */
    whereGone: (name: string, path?: string, trash = true) =>
      `Where did ${quote(name)} go? Its folder is no longer ${path ? `at ${path}` : 'where it was'}. If you moved it, find it and it opens from there. If you deleted it, take it off this list: its history ${trash ? 'goes to the Trash' : 'is kept 30 days, then deleted'}.`,
    findIt: 'Find it…',
    removeGone: 'Take it off the list',
    /** `onlyHere` (0545): this device holds work no other has, said before its folder may go; `trash`: it has a Trash for it. */
    removeWorkspace: (name: string, path?: string, onlyHere = false, trash = true) =>
      `Remove this device from ${quote(name)}? This device stops syncing it. The folder stays${path ? ` (${path})` : ''} unless you tick below, you stay in the workspace, and no one is told. To leave it, use Leave this workspace.${onlyHere ? (trash ? ' No other device has all of its work yet: if its folder goes to the Trash, the Trash holds the only copy.' : ' No other device has all of its work yet: if its folder goes, the only copy is deleted after 30 days.') : ''}`,
    stopUsing: 'Remove this device',
    /** The box under Remove this device… (0545), on a device with a Trash. */
    removeFolderToo: 'Also move its folder to the Trash',
    /** The same box on a device with none (a phone): Kuraa keeps the folder thirty days itself. */
    removeFolderKept: 'Also remove its folder (kept 30 days, then deleted)',
    /** Delete this workspace… (0545), asked once it may be. */
    deleteWorkspace: (name: string) =>
      `Delete ${quote(name)}? It is taken off all your computers, and each moves its folder to the Trash as it hears (where a device has no Trash, Kuraa keeps it 30 days). Your personal backups of it are kept. No one else is in it.`,
    delete: 'Delete',
    /** Where a workspace's folder went (0545). */
    folderInTrash: (name: string) => `The folder of ${quote(name)} is in the Trash.`,
    /** No Trash took it (none on a phone, say): kept by Kuraa, where the app keeps its own files, not a path to show. */
    folderKept: (name: string) => `The folder of ${quote(name)} is kept for 30 days, then deleted: it could not go to a Trash on this device.`,
    /** A workspace whose folder a cloud storage service keeps (0103). */
    inCloud: (name: string, service: string) => `${quote(name)} is in a folder ${service} syncs, which slows it down and can damage its history. Move it out.`,
    /** A copy that holds none of the workspace's history yet (0846). */
    awaitingHistory: (name: string) => `${quote(name)} is still being copied from its other devices. You can write in it once its history has come, as soon as one of them is online.`,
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
  }, 'app'),

  /** Saving, as the host reports it (decision 0037). */
  saving: messages('core', {
    paused: 'Saving is paused',
    failing: 'Saving is not working just now',
    ok: 'Saving again: everything is saved.',
    retrying: 'Kuraa keeps trying. Your edits are kept in the meantime.',
  }, 'saving'),

  /** Files deleted outside the app, many at once, held until the person says whether they go for everyone (0821). */
  heldDeletions: messages('core', {
    title: (n: number) => `${count(n, 'file', 'files')} deleted outside Kuraa.`,
    body: 'They are not deleted for anyone else yet, in case it was a mistake (a folder emptied by another program, say).',
    delete: 'Delete for everyone',
    restore: 'Put them back',
    which: (paths: string[]) => (paths.length > 12 ? `${paths.slice(0, 12).join('\n')}\n…and ${paths.length - 12} more` : paths.join('\n')),
  }, 'heldDeletions'),

  /** This device's copy of the history damaged, and not mended (0826). */
  historyDamaged: messages('core', {
    title: 'This computer’s copy of the workspace’s history is damaged.',
    body: 'Kuraa could not mend it from your other devices. Your files are as they were, and your other devices and online copies keep the history whole; keep one of them reachable, and Kuraa tries again each day.',
  }, 'historyDamaged'),

  /** Many files deleted on another device, put away on this one (0822). */
  deletedElsewhere: messages('core', {
    title: (n: number, by: string[]) => (by.length ? `${list(by)} deleted ${count(n, 'file', 'files')}.` : `${count(n, 'file was', 'files were')} deleted on another device.`),
    trash: 'They are in the Trash on this computer, if you need them back.',
    kept: (days: number) => `Kuraa keeps them on this computer for ${days} days, if you need them back.`,
    ok: 'OK',
    putBack: 'Put them back for everyone',
    putBackTitle: 'Bring them back as they were before they were deleted, on every device: those you may change',
  }, 'deletedElsewhere'),

  menu: messages('core', {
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
    removeWorkspaceTitle: 'Stop syncing it on this device; the folder stays unless you choose to move it to the Trash',
    removeWorkspaceAbout: 'This device only: it stops syncing. The folder stays, or goes to the Trash if you tick so. You stay in the workspace.',
    /** For a workspace you are alone in (0545). */
    deleteWorkspace: 'Delete this workspace…',
    deleteWorkspaceTitle: 'Delete it on all your computers; their folders go to the Trash',
    deleteWorkspaceAbout: 'For a workspace no one else is in: taken off all your computers, each folder moved to the Trash. Your personal backups of it are kept.',
    /** Leave this workspace… chosen by its owner when no one else is in it (0545): no one to hand it to. */
    leaveAlone: (name: string) => `No one else is in ${quote(name)}, so there is no one to leave it to. To be rid of it, use Delete this workspace…`,
    /** Founding the workspace again in the place of an owner who lost their identity (0688). */
    /** 0753: beside Claim ownership…, what it is. */
    claimAbout: 'For when the owner lost their identity key, or the workspace needs a new owner. Claiming ownership starts a new beginning of this workspace with you its owner: your copy goes its own way, with its files and history. Everyone else stays where they are unless they choose to move their copy over to yours, by an invite link from you; their places are offered back as they join. The dialog takes you through it step by step.',
    leaveWorkspace: 'Leave this workspace…',
    leaveTitle: 'Take yourself out of this workspace; everyone in it is told',
    leaveAbout: 'You are taken out, on all your computers, and everyone is told. You keep your copy; someone can invite you back.',
    /** Leave this workspace… chosen by its owner, who may not leave (0230): why, and what to do (0484). */
    leaveOwner: (name: string) => `You are the owner of ${quote(name)}, so you can’t leave it yet. First make someone else the owner: choose them in the list above, then Transfer ownership. Then you can leave.`,
    leave: 'Leave',
    leaveAsk: (name: string) => `Leave ${quote(name)}? Your computers stop syncing it, and everyone is told. You keep your copy, and someone can invite you back.`,
    help: 'Markdown and shortcuts',
    helpTitle: (key: string) => `Everything you can type, and the keys (${key})`,
  }, 'menu'),

  help: messages('core', {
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
  }, 'help'),

  /** The document's ⋯ menu (decision 0065). */
  docMenu: messages('core', {
    label: 'Document',
    title: 'This document’s views, versions and settings',
  }, 'docMenu'),

  /** The core's own menu at the upper left, while no layout gives navigation (0087). */
  fallback: messages('core', {
    title: 'Workspaces, files and settings',
    newFile: 'New file',
    filesEllipsis: 'Files…',
    files: 'Files',
    settings: 'Settings…',
    filter: 'Filter by name',
    nothing: 'No file has that name.',
    none: 'No files yet.',
  }, 'fallback'),

  errors: messages('core', {
    unreachable: 'Cannot reach the host. Check your connection; nothing you typed is lost.',
    accessCode: 'The host did not accept your access code. Check it in Settings.',
    gitBusy: 'Another program is using this folder’s history just now. Try again in a moment.',
    versionNotSaved: 'The version was not saved: the document could not be committed just now. Your edits are kept; try again in a moment.',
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
    /** Data a newer Kuraa wrote (0644): nothing is damaged, this Kuraa is older. */
    newerData: 'This was last opened by a newer Kuraa. Update this one to open it: nothing is lost.',
    generic: 'Something went wrong.',
  }, 'errors'),
};
