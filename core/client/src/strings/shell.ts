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
    askOther: (host: string) => `Connect to ${host}? This browser has not used it before. Connect only if you trust it.`,
    connect: 'Connect',
  }, 'connection'),

  /**
   * Said before the page's code runs, and by an app's own pages as it opens and closes (1155: firstWords.ts). Plain
   * strings, as those pages put them in by themselves; each page has the same in English (apps/web/index.html,
   * apps/tauri/pages and ios/pages).
   */
  openings: messages('core', {
    starting: 'Starting Kuraa…',
    opening: 'Opening your workspaces…',
    slow: 'Still starting. Your files are safe. Help › Show Log File says what Kuraa is waiting for.',
    closing: 'Closing Kuraa',
    restarting: 'Restarting Kuraa',
    saving: 'Saving your work…',
    saved: 'Your work is saved. Syncing the latest to your other devices and online copies…',
    quitNow: 'Quit Now',
    restartNow: 'Restart Now',
    nothingLost: 'Nothing is lost by quitting now.',
    workspaces: 'Your workspaces',
    workspace: 'A workspace',
    savingOne: 'Saving…',
    sendingAll: 'Sending its last changes to its online copies and the devices connected now…',
    sendingOnline: 'Sending its last changes to its online copies…',
    sendingDevices: 'Sending its last changes to the devices connected now…',
    finishing: 'Finishing…',
    done: 'Done',
  }, 'openings'),

  /** The banners at the top of the page while the connection is lost. */
  offline: messages('core', {
    title: 'Connection lost.',
    kept: 'Your changes are kept.',
    unsent: (n: number) => `${count(n, 'change', 'changes')} to send.`,
    retry: 'Try again now',
    rejectedManaged: 'Kuraa lost its connection to your workspaces.',
    reconnect: 'Reconnect',
    rejected: 'Your access code was not accepted.',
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
    /** Among the tabs of the pane worked in, and the panes (0993). */
    nextTab: 'Next tab',
    previousTab: 'Previous tab',
    nextPane: 'Next pane',
    previousPane: 'Previous pane',
    /** By direction (1117); on the shortcuts sheet, the four sides in a line. */
    goToPane: (side: 'left' | 'right' | 'up' | 'down') => `Go to the pane ${{ left: 'on the left', right: 'on the right', up: 'above', down: 'below' }[side]}`,
    movePane: (side: 'left' | 'right' | 'up' | 'down') => `Move this pane ${side}`,
    moveTab: (step: -1 | 1) => `Move this tab ${step < 0 ? 'left' : 'right'}`,
    goToPaneAt: 'Go to the pane on that side',
    movePaneTo: 'Move this pane that way',
    /** Navigation's column (0168), whichever surface is in it (the sidebar, or another: 0424). */
    showNavigation: 'Show navigation',
    hideNavigation: 'Hide navigation',
    source: 'Show the source',
    text: 'Show the text',
    /** The formatting bar over the text, on a computer (0396). */
    showFormatBar: 'Show the formatting bar',
    hideFormatBar: 'Hide the formatting bar',
    /** A `kuraa://open` link to the open document, for other apps (0502). */
    copyLink: 'Copy Kuraa link',
    settings: 'Settings',
    /** The shortcuts sheet, opened to change them (0526). */
    changeShortcuts: 'Change shortcuts…',
    notifications: 'Notifications',
  }, 'commands'),

  /** The main area's panes and their tabs (0178). */
  panes: messages('core', {
    divider: 'Resize the panes',
    dividerTip: 'Drag to resize. Double-click to make them equal.',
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
    gripTip: 'Drag to move. Click for its menu.',
    /** A pane's ×, while there are several (0192). */
    closePane: 'Close this pane',
    /** A split asked for where a pane would be too small to use (0489). */
    noRoom: 'No room for another pane. Make the window larger, or close a pane.',
    /** Where one pane is seen at a time (0343): the tabs' ＋, a file's menu; the other pane shown. */
    newTab: 'Open in a new tab',
    /** ＋ in a pane's tabs (0352): a new document in a new tab; held (or right-clicked), a document to open in one. */
    newDocumentTab: 'New document in a new tab',
    newDocumentTabTitle: 'New document. Hold or right-click to open one.',
    /** A file's menu, and ⌥-click (0192). */
    openToSide: 'Open beside',
    /** A new tab: ⌘-click (0192), said where it is not plain. */
    back: 'Back',
    forward: 'Forward',
    history: 'Back and forward in this tab',
    empty: 'Nothing open. Drag a file here.',
    /** A file's tab before the file list has come (0853), what it is not known yet: said, not left blank. */
    opening: 'Opening…',
    /** A document still being made (1016), as it is said to a screen reader; its title alone is drawn. */
    making: (title: string) => `Making ${title}…`,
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
    width: 'Width of the peek',
    /** A file's menu, a link's (0490). */
    inSide: 'Open in a side peek',
    inCenter: 'Open in a centre peek',
  }, 'peek'),

  /** The ways a document can be opened (1016, waysToOpen.ts), as places; as things to do, where nothing above says it. */
  ways: messages('core', {
    page: 'Page',
    tab: 'New tab',
    beside: 'New pane',
    window: 'New window',
    sidePeek: 'Side peek',
    centerPeek: 'Centre peek',
    peek: 'Peek',
    openInWindow: 'Open in a new window',
    openInPeek: 'Open in a peek',
  }, 'ways'),

  /** Links to Kuraa from other apps (0391, step 2: appLinks.ts). */
  links: messages('core', {
    untitled: 'Untitled',
    make: 'Make it',
    add: 'Add it',
    run: 'Run it',
    askNew: (title: string, ws: string) => `Another app wants to make a new document, “${title}”, in ${ws || 'this workspace'}.`,
    askAdd: (text: string, doc: string, ws: string) => `Another app wants to add this to “${doc}” in ${ws || 'this workspace'}:\n\n${text}`,
    askCommand: (label: string, ws: string) => `Another app wants to run “${label}” in ${ws || 'this workspace'}.`,
    dontAsk: 'Don’t ask again on this device',
    added: (doc: string) => `Added to “${doc}”.`,
    notUnderstood: 'That link could not be read.',
    noAsk: 'Nothing here is waiting for that page. Start again in Kuraa.',
    noWorkspace: (name: string) => `That link’s workspace is not here: ${name}.`,
    theirs: (name: string | null) => `That is ${name ? `${name}’s` : 'someone else’s'}, who is signed in here too. It was not opened.`,
    noneOpen: 'That link names no workspace, and none is open.',
    noDocument: (path: string) => `That link’s document is not here: ${path}.`,
    noCommand: (id: string) => `That link’s command is not here: ${id}.`,
    failed: (why: string) => `That link could not be opened: ${why}`,
    allowed: 'Links from other apps can make and add to documents without asking',
    allowedHint: 'Any web page can open these links. Running a command is always asked about.',
    /** The open document's link copied (0502). */
    copied: (doc: string) => `Link to “${doc}” copied.`,
    notCopied: 'The link could not be copied.',
  }, 'links'),

  app: messages('core', {
    title: 'Kuraa',
    /** Above a document in a set (0167) or in another document (0574): the folders and documents it is in, to go back to. */
    documentCrumbs: 'Where it is',
    updateReady: (version: string) => `Kuraa ${version} is ready. It installs when Kuraa next starts.`,
    restartToUpdate: 'Restart now',
    /**
     * An update held, as it would leave servers behind (0293): each server once, by its name, with the workspaces it
     * holds here (0937): "the server kuraa.example.org (Notes and Book)".
     */
    updateHeld: (version: string, servers: { server: string; workspace: string; release: string | null }[]) => {
      const by = new Map<string, string[]>();
      for (const s of servers) if (!by.get(s.server)?.includes(s.workspace)) by.set(s.server, [...(by.get(s.server) ?? []), s.workspace]);
      const named = list([...by].map(([server, ws]) => `${server} (${list(ws)})`));
      return by.size > 1
        ? `Kuraa ${version} can’t sync with the servers ${named}: they run an older Kuraa and don’t update themselves. Update the servers first, or those workspaces stop syncing with them. Kuraa updates anyway in a week.`
        : `Kuraa ${version} can’t sync with the server ${named}: it runs an older Kuraa and doesn’t update itself. Update the server first, or ${[...by.values()][0]!.length > 1 ? 'those workspaces stop' : 'that workspace stops'} syncing with it. Kuraa updates anyway in a week.`;
    },
    updateAnyway: 'Update anyway',
    /** In an update held for a server you own (0953): its view opened, where Update… is (0951). */
    updateServer: (server: string) => `Update ${server}…`,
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
    workspaceIs: 'Make a workspace, or join one with an invite link.',
    noneOpen: 'No workspace here can be opened now.',
    /** Every workspace here was last opened by a newer Kuraa (0644): what is said in place of an empty list. */
    newerTitle: 'Update Kuraa to open your workspaces',
    newerSaid: 'A newer Kuraa last opened your workspaces. Update this one to open them. Nothing is lost.',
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
    updateReadySignTip: (version: string) => `Kuraa ${version} is ready. Restart to install it.`,
    updateHeldSign: 'Update waiting',
    updateHeldSignTip: (version: string) => `Kuraa ${version} is waiting for your servers to update`,
    /** What waits, and how many more with it (1114 §1): "Update ready +2". */
    waitingAndMore: (first: string, more: number) => `${first} +${more}`,
    /** After the bar's urgent thing, how many more are urgent (1114 §3). */
    /** The host gives a newer page than this one (1158). */
    newerPage: 'Kuraa was updated. Load the page again for the new version.',
    andMore: (n: number) => `and ${n} more`,
    /** Something of another workspace, said in this one's window (1114 §2): its name before it. */
    inWorkspace: (workspace: string, what: string) => `${workspace}: ${what}`,
    /** On the note in the corner for something new (1114 §4): its document, or the list where several are new. */
    notificationOpen: 'Open',
    /** Nothing waits, and something is new (1114 §1). */
    notificationsNew: (n: number) => `${n} new`,
    /** Navigation's button, while something waits or is new and navigation is put away (1114 §1). */
    showNavigationWaiting: 'Show navigation: something waits for you',
    /** Who else has the open document open, in the window's row (0514). */
    hereNow: (names: string[]) => `Here now: ${names.join(', ')}`,
    /** Over their names, listed at a phone's width (1000 C2). */
    hereNowHeading: 'Here now',
    /** Whose window this is, where several people are signed in on this computer (0479), in its row (0514). */
    whoseWindow: (name: string) => `${name}’s window: Settings`,
    /** The same, in place of the document's ⋯ (0568), its menu. */
    whoseWindowMenu: (name: string) => `${name}’s window: document menu`,
    /** The page alone (0120) left, on a touch screen, where there is no Escape key (0349). */
    leavePageAlone: 'Done',
    leavePageAloneLabel: 'Show everything again',
    /** The edge of navigation's column (0186), dragged to make it wider or narrower. */
    navigationWidth: 'Width of navigation',
    inspectorWidth: 'Width of the inspector',
    widthTip: 'Drag to resize. Double-click to reset.',
    cannotOpenFolder: 'Folders cannot be opened here.',
    versionMismatch: (label: string) => `This app and the host are on different versions, and read ${label} documents differently. Update the older one before editing.`,
    versionMismatchDetails: (label: string, mine: number, theirs: number) => `${label}: version ${mine} here, ${theirs} on the host.`,
    /** A document's tab with no surface in use that opens it (0423 §2, step 4): the editor turned off, say. */
    noEditor: (label: string) => `No editor in use opens ${label} documents here.`,
    noEditorVersion: 'No editor in use shows past versions of this document here.',
    noEditorSettings: 'Choose an editor in Settings',
    cannotOpenWorkspace: (name: string, why: string) => `${name} cannot be opened: ${why}`,
    removeBroken: (name: string, why: string) => `${quote(name)} cannot be opened: ${why}. Remove it from the list?`,
    /** A workspace whose folder is gone (0700 step 3): where it was, if this person may know. */
    whereGone: (name: string, path?: string, trash = true) =>
      `The folder of ${quote(name)} is no longer ${path ? `at ${path}` : 'where it was'}. If you moved it, find it. If not, take it off the list, and its history ${trash ? 'goes to the Trash' : 'is deleted after 30 days'}.`,
    findIt: 'Find it…',
    removeGone: 'Take it off the list',
    /** A workspace whose folder another computer took, its history here (1000 B8); then asked once more, saying what it does. */
    takenElsewhere: (name: string) => `The folder of ${quote(name)} was opened with Kuraa on another computer. Your history of it is still here.`,
    takeBack: 'Take it back…',
    takeBackSure: (name: string) =>
      `Take back ${quote(name)}? The other computer’s Kuraa loses its link to this folder, and keeps its own history of it. To work on both, share the workspace with it.`,
    takeBackNow: 'Take it back',
    /** `onlyHere` (0545): this device holds work no other has, said before its folder may go; `trash`: it has a Trash for it. */
    removeWorkspace: (name: string, onlyHere = false, trash = true) =>
      `Remove this device from ${quote(name)}? It stops syncing here. You stay in the workspace.${onlyHere ? (trash ? ' No other device has all of its work yet. If its folder goes too, the Trash has the only copy.' : ' No other device has all of its work yet. If its folder goes too, the only copy is deleted after 30 days.') : ''}`,
    stopUsing: 'Remove this device',
    /** The box under Remove this device… (0545), on a device with a Trash. */
    removeFolderToo: 'Also move its folder to the Trash',
    /** The same box on a device with none (a phone): Kuraa keeps the folder thirty days itself. */
    removeFolderKept: 'Also remove its folder (deleted after 30 days)',
    /** Delete this workspace… (0545), asked once it may be. */
    deleteWorkspace: (name: string) =>
      `Delete ${quote(name)}? It is deleted on all your devices, and its folders go to the Trash. Your personal backups of it stay.`,
    delete: 'Delete',
    /** Where a workspace's folder went (0545). */
    folderInTrash: (name: string) => `The folder of ${quote(name)} is in the Trash.`,
    /** No Trash took it (none on a phone, say): kept by Kuraa, where the app keeps its own files, not a path to show. */
    folderKept: (name: string) => `The folder of ${quote(name)} is kept for 30 days, then deleted.`,
    /** A workspace whose folder a cloud storage service keeps (0103). */
    inCloud: (name: string, service: string) => `${quote(name)} is in a ${service} folder, which can damage its history. Move it out.`,
    /** A copy that holds none of the workspace's history yet (0846). */
    awaitingHistory: (name: string) => `${quote(name)} is still being copied. You can write in it once another of its devices is online.`,
    /** A workspace this server carries sealed and can never read (0757, 0961). */
    sealedHere: (name: string) => `${quote(name)} is end-to-end encrypted: this server can’t read it. Open it on a member’s own device.`,
    moveOutOfCloud: 'Move it…',
    moveAsk: (name: string, service: string, from: string | undefined, into: string) => `Move ${quote(name)}${from ? ` from ${from}` : ''} into ${into}?`,
    move: 'Move',
    moving: (name: string) => `Moving ${quote(name)}… This can take a few minutes.`,
    moved: (name: string, path?: string) => (path ? `Moved ${quote(name)} to ${path}.` : `Moved ${quote(name)}.`),
    joined: (name: string) => `Joined ${quote(name)}.`,
    made: (name: string) => `Made ${quote(name)}.`,
    /** Duplicate… (0914): the copy made and opened. */
    duplicated: (name: string) => `Made ${quote(name)}. It syncs with no one yet.`,
    /** The same, everyone's place kept (1074). */
    forked: (name: string) => `Made ${quote(name)}. No one else is in it until you invite them.`,
    duplicating: (name: string) => `Copying ${quote(name)}…`,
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

  /** Changes of yours that were not kept (1084), over the page; and their files, in its dialog. */
  notKept: messages('core', {
    title: (n: number) => `Your changes to ${count(n, 'file', 'files')} were not kept.`,
    see: 'See them…',
    heading: 'Changes not kept',
    save: 'Save a copy…',
  }, 'notKept'),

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
    /** The menu's foot: what was typed here has reached the host (it keeps it, and writes it to the file). */
    allSaved: 'All changes saved',
    saving: 'Saving…',
    /** Not connected, with changes made here waiting: kept in this window, sent when it reconnects. */
    notSaved: (n: number) => `${count(n, 'change', 'changes')} not saved yet`,
    /** The latest version in the history, this session. */
    lastVersion: (t: string) => `Last version ${t}`,
    versionDetails: (hash: string) => `Latest version: ${hash}`,
    renameWorkspace: 'Rename workspace…',
    renameWorkspaceTitle: 'Renames it for everyone',
    /** Duplicate… (0914): its folder copied beside it, the copy a workspace of your own. */
    duplicateWorkspace: 'Duplicate…',
    /** `others`: some files are for others alone. */
    duplicateAsk: (name: string, others: boolean) => `Duplicate ${quote(name)}? The copy is a new workspace of your own, with its files and history${others ? ', except the files you can’t read' : ''}. It doesn’t sync with this one.`,
    duplicateButton: 'Duplicate',
    /** The box for a fork made beside (1070, 1074), where the workspace is shared. */
    duplicatePlaces: 'Keep everyone’s place in the copy, for when you invite them to it',
    /** A copy that would lack past versions no device can give now (1074): `why`, the host's words for it; the files, a few by name. */
    copyWithoutAsk: (why: string, files: string[]) => `${why} If no device has them any more, you can copy without them. ${files.length > 6 ? `They are of ${files.slice(0, 5).join(', ')} and ${files.length - 5} other files.` : `They are of ${list(files)}.`}`,
    copyWithout: 'Copy without them',
    removeWorkspace: 'Remove this device from this workspace…',
    /** For a workspace you are alone in (0545). */
    deleteWorkspace: 'Delete this workspace…',
    /** Leave this workspace… chosen by its owner when no one else is in it (0545): no one to hand it to. */
    leaveAlone: (name: string) => `No one else is in ${quote(name)}. Use Delete this workspace… instead.`,
    /** Founding the workspace again in the place of an owner who lost their identity (0688). */
    leaveWorkspace: 'Leave this workspace…',
    /** Leave this workspace… chosen by its owner, who may not leave (0230): why, and what to do (0484). */
    leaveOwner: (name: string) => `You own ${quote(name)}. Transfer ownership to someone else first, then leave.`,
    leave: 'Leave',
    leaveAsk: (name: string) => `Leave ${quote(name)}? Everyone in it is told. You keep your copy.`,
    help: 'Markdown and shortcuts',
  }, 'menu'),

  help: messages('core', {
    title: 'Markdown and shortcuts',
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
    back: 'Back',
    forward: 'Forward',
    /** One of the first nine workspaces, by its key (0532). */
    openWorkspace: (name: string) => `Open ${name}`,
    /** Its key is its place in the workspaces' order (0532), arranged in Settings › You, not here. */
    workspaceNote: 'by its place in the workspaces menu',
    /** A tab of the pane worked in by its place (0993), 9 its last. */
    tabAt: 'A tab by its place',
    tabAtNote: '9 is the last',
    menu: 'Settings',
    /** ⌥⌘, (0483: Settings at You, as ⌘, opens it), the one Safari lets the page have (0526). */
    preferences: 'Settings (another key)',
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
    changeAbout: 'Click a shortcut, then press its new keys. Backspace clears it.',
    pressKeys: 'Press keys…',
    noKeys: 'None',
    changeKeys: (does: string, keys: string) => `Change the shortcut for ${does}, now ${keys}`,
    giveKeys: (does: string) => `Give ${does} a shortcut`,
    fixed: 'Cannot be changed',
    backTo: (keys: string) => `Back to ${keys}`,
    backToNone: 'Back to none',
    resetAll: 'Put every shortcut back',
    resetAllSure: 'Click again to put them all back',
    notAShortcut: (keys: string, mod: string) => `Hold ${mod} with ${keys}.`,
    browserKeeps: (keys: string) => `The browser uses ${keys} itself. It works in the desktop app.`,
    appKeeps: (keys: string) => `${keys} is used for editing or the menus.`,
    workspaceKeeps: (keys: string) => `${keys} opens a workspace.`,
    fixedOwner: (keys: string, does: string) => `${keys} is “${does}”, which cannot be changed.`,
    taken: (keys: string, theirs: string, ours: string) => `${keys} is “${theirs}”. Use it for “${ours}” instead?`,
    takeIt: 'Use it here',
    keepIt: 'Keep it there',
  }, 'help'),

  /** The document's ⋯ menu (decision 0065). */
  docMenu: messages('core', {
    label: 'Document',
    title: 'Document menu',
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
    unreachable: 'Cannot reach the host. Nothing you typed is lost.',
    accessCode: 'Your access code was not accepted. Check it in Settings.',
    gitBusy: 'Another program is using this folder. Try again in a moment.',
    versionNotSaved: 'The version was not saved. Your edits are kept. Try again in a moment.',
    gitOperation: 'Saving is paused while a merge or rebase is under way in this folder. Finish it, then try again.',
    remoteAuth: 'The backup refused Kuraa. Check its token, or your SSH key.',
    remoteUnreachable: 'Cannot reach the backup. Check its address and your connection.',
    remoteMissing: 'No repository at the backup’s address. Check the address.',
    remoteAhead: 'The backup has newer work. Sync again first.',
    permission: 'The file could not be written. Check the folder’s permissions.',
    diskFull: 'The disk is full. Free some space. Your edits are kept.',
    notFound: 'That file or folder is gone. It may have been moved or deleted.',
    exists: 'That name is taken. Choose another.',
    encoding: 'This file is not UTF-8 text. Save it as UTF-8 in another program to edit it here.',
    link: 'This is a link to somewhere else. Kuraa does not follow links.',
    timeout: 'That took too long. Try again.',
    notConfirmed: 'Nothing was done, as you did not confirm it was you. Try again.',
    /** Data a newer Kuraa wrote (0644): nothing is damaged, this Kuraa is older. */
    newerData: 'A newer Kuraa last opened this. Update this one to open it. Nothing is lost.',
    generic: 'Something went wrong.',
  }, 'errors'),
};
