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
    /** Edit › Undo and Redo (0398): the text's where it is typed, else the files' (0397). */
    undo: 'Undo',
    redo: 'Redo',
    openBeside: 'Open a pane beside',
    closeBeside: 'Close the pane beside',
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
    nextConflict: 'Next conflict',
    settings: 'Settings',
  },

  /** The main area's panes and their tabs (0178). */
  panes: {
    divider: 'Share between the panes',
    dividerTip: 'Drag to share the room between the panes; double-click for equal shares',
    tabs: 'Open in this pane',
    close: (name: string) => `Close ${name}`,
    closeTab: 'Close',
    closeOthers: 'Close the others',
    /** A tab's menu (0192): what it shows, again in a pane beside; or, where there are two, moved to the other. */
    openBeside: 'Open beside',
    /** A pane's ×, while there are two (0192). */
    closePane: 'Close this pane',
    moveBeside: 'Move to the other side',
    /** Where one pane is seen at a time (0343): the tabs' ＋, a file's menu; the other pane shown. */
    newTab: 'Open in a new tab',
    /** ＋ in a pane's tabs (0352): a new document in a new tab; held (or right-clicked), a document to open in one. */
    newDocumentTab: 'New document in a new tab',
    newDocumentTabTitle: 'New document in a new tab (hold, or right-click, to open a document in one)',
    /** The button at the right of the tabs (0192). */
    beside: 'Open beside: what this pane shows, again to its right',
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
    noneOpen: 'A link from another app names no workspace, and none is open.',
    noDocument: (path: string) => `A link from another app names a document that is not here: ${path}.`,
    noCommand: (id: string) => `A link from another app names a command there is not here: ${id}.`,
    failed: (why: string) => `A link from another app could not be followed: ${why}`,
    allowed: 'Links from other apps may make and add to documents, and run commands, without asking',
    allowedHint: 'Shortcuts and scripts open kuraa: links; so may any web page. Opening a document is never asked about.',
  },
  app: {
    title: 'Kuraa',
    /** Above a document in a set (0167): the folders it is in, to go back to. */
    documentCrumbs: 'The folders it is in',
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
    workspaceIs: 'A workspace is a folder of documents, with every version kept. Make a new one, or join one someone shared with you with their invite link.',
    noneOpen: 'None of this host’s workspaces can be opened now.',
    addWorkspace: 'Add a workspace…',
    openFolder: 'Open a folder…',
    /** The quiet button where navigation was, while it is hidden (0168): the sidebar, or another surface (0424). */
    showNavigation: 'Show navigation',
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
    removeWorkspace: (name: string, path?: string) => `Remove this device from ${quote(name)}? This computer stops syncing it and takes it off its workspaces. Nothing is deleted: the folder stays as it is${path ? ` (${path})` : ''}, and you can add it again. No one else is told, and you stay in the workspace; they see this computer as offline. To leave the workspace, use Leave this workspace instead.`,
    stopUsing: 'Remove this device',
    /** A workspace whose folder a cloud storage service keeps (0103). */
    inCloud: (name: string, service: string) => `${quote(name)} is in a folder ${service} keeps in sync. Workspaces there can take minutes to open and to sync, and ${service} can damage their history. Move it out to keep it safe and quick.`,
    moveOutOfCloud: 'Move it…',
    moveAsk: (name: string, service: string, from: string | undefined, into: string) => `Move ${quote(name)} out of ${service}, into ${into}? It moves${from ? ` from ${from}` : ''}, and its devices go on finding it. R packages its code uses are installed again the next time it runs.`,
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
    restoreAsk: (date: string) => `Make the document read as it did on ${date}? Everyone editing it will see the change, and you can undo it (${keyLabel('Mod-z')}) like any edit.`,
    restore: 'Restore',
    cannotRestore: 'The document cannot be changed here now, so the version was not restored.',
    restored: (date: string) => `Restored the version of ${date}.`,
    useOutsideAsk: (name: string) => `Make the document read as the copy saved as ${name}? Everyone editing it will see the change, and you can undo it (${keyLabel('Mod-z')}) like any edit.`,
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
    conflicts: (n: number) => `${count(n, 'conflict', 'conflicts')} kept in the text, each side’s words`,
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
    removeWorkspaceTitle: 'This computer stops syncing this workspace and takes it off its list; the folder stays, and no one else is told',
    removeWorkspaceAbout: 'This computer only: it stops syncing, and the folder stays. You stay in the workspace.',
    leaveWorkspace: 'Leave this workspace…',
    leaveTitle: 'Take yourself out of this workspace; everyone in it is told',
    leaveAbout: 'You are taken out, on all your computers, and everyone is told. You keep your copy; someone can invite you back.',
    /** Beside Leave this workspace…, greyed out for the owner (0230): why, and what to do. */
    leaveOwner: 'Make someone else the owner first',
    leaveOwnerTitle: 'You are the owner: to leave, first make someone else the owner (open them under People)',
    leave: 'Leave',
    leaveAsk: (name: string) => `Leave ${quote(name)}? You are taken out of the workspace: your computers stop syncing with everyone here, and everyone is told. You keep your copy of everything up to now, and someone in it can invite you back.`,
    help: 'Markdown and shortcuts',
    helpTitle: (key: string) => `Everything you can type, and the keys (${key})`,
  },

  /** This device's name (0332): asked when Kuraa first starts here, and in Settings › You. */
  device: {
    label: 'This device',
    about: 'What your other devices, and everyone in your workspaces, call this one.',
    /** A suggestion: your first name and the device's kind. */
    suggestion: (first: string, kind: string) => `${first}’s ${kind}`,
    kinds: { iphone: 'iPhone', ipad: 'iPad', phone: 'phone', tablet: 'tablet', mac: 'Mac', pc: 'PC', computer: 'computer' },
    /** The suggestion, offered in Settings › You while the device keeps the computer's name. */
    take: (name: string) => `Call it “${name}”`,
    failed: (why: string) => `This device could not be named: ${why}`,
  },

  /** Your keys in Settings › You (0433): who you are, on which devices, and the acts that change that. */
  account: {
    signedIn: (name: string, device: string | null) => (device ? `Signed in as ${name} on ${device}.` : `Signed in as ${name}.`),
    noIdentity: 'Set your name in Settings › You, and what you save here is marked as yours.',
    recoveryHere: 'Your recovery key is on this device only.',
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
    moved: (name: string) => `Your identity is kept on ${name} now. If you keep its line in a password manager, copy it again from there: the old line no longer works.`,
    keepHereInstead: 'Keep your identity on this device…',
    keepHereAbout: 'Type these three words on the device keeping your identity now, in Settings › You › Move your identity…. Your identity is then kept here, with a key made here.',
    keptHereNow: 'Your identity is kept on this device now. If you keep its line in a password manager, copy it again: the old line no longer works.',
    onlyAsk: 'Your identity may also be kept on other devices of yours, copied there before. Keep it only on this device: it moves to a key made here, and your other devices go on as devices vouched for.',
    keepOnly: 'Keep it only here',
    keptOnly: 'Your identity is kept only on this device now. If you keep its line in a password manager, copy it again: the old line no longer works.',
    // 0453, M4: not on this device, and never said to be saved (from before Kuraa asked, or lost as it was written).
    recoveryMissing: 'Your recovery key is not on this device, and Kuraa was never told it is saved elsewhere. If you have it, say so; if not, a lost device cannot be recovered from.',
    recoveryHaveIt: 'I have it saved',
    saveRecovery: 'Save it…',
    devices: 'Your devices',
    devicesAbout: 'Each device where you use Kuraa as yourself.',
    thisDevice: 'this device',
    unnamed: (key: string) => `A device of yours (${key})`,
    seen: (ago: string) => `seen ${ago}`,
    seat: 'browser on a server',
    remove: 'Remove…',
    removeTitle: (name: string) => `Stop ${name} syncing your workspaces`,
    add: 'Add a device…',
    addTitle: 'Use Kuraa as yourself on another computer or phone, or in a browser on a server',
    /** What kind of device, chosen in Add a device…: the steps differ (0435). */
    addKind: 'Where you will use Kuraa',
    addDevice: 'Another computer or phone',
    addDeviceAbout: 'It shows three words; you type them here, and this device vouches for it. Your identity stays here.',
    /** Adding a device (0454): the words it shows, typed on the device holding your identity. */
    addDeviceWords: 'On the new device, choose Sign in from another device: it shows three words. Type them here while it stays open. Only words shown on a device you are holding: no one from Kuraa will ever ask you for them.',
    addDeviceLabel: 'The words your new device shows',
    addDevicePlaceholder: 'three words',
    addDeviceGo: 'Add',
    added: (name: string) => `${name} is one of your devices now. Your identity stays on this one.`,
    addBrowser: 'A browser, on a server',
    addBrowserAbout: 'The server’s sign-in page shows four words, typed here. The server keeps a key of its own for you, never your identity.',
    lost: 'Lost a device, or someone has your identity?',
    lostAbout: 'Recovering makes your identity’s key new. What the old one signs from now on is no one’s, so a device that may be in someone else’s hands is shut out, even though it holds your identity. Afterwards every other device of yours signs in again, and a new recovery key is made, to save.',
    signInHere: 'Sign in here as you from another device',
    signInHereAbout: 'Show three words here and type them on the device holding your identity (Settings › You › Add a device…), so this one counts as you too. Or paste your identity line, to keep your identity on this device.',
    replaceAsk: (name: string) => `This replaces ${name} on this device with the identity you give. What ${name} signed stays theirs, but this device no longer works as ${name}. To let someone else use Kuraa here, sign out instead: they sign in from Who is using Kuraa?.`,
    replace: 'Replace it',
    keys: 'Keys',
    /** A device whose key your identity revoked, from another device of yours: it comes back by signing in again. */
    removedHere: 'This device was removed from your workspaces, from another device of yours, so it no longer syncs them. Sign in again to use them here.',
    again: 'Sign in again',
    againAbout: 'Show three words here and type them on the device holding your identity (Settings › You › Add a device…); or paste your identity line or your recovery key.',
    againPlaceholder: 'kuraa-id:…  or kuraa-recovery:…',
    againLabel: 'Your identity, from another device, or your recovery key',
    againDone: 'Signed in again: this device has a new key, and your workspaces sync here again.',
    /** Removing one of your devices (0433): one dialog, from Account and from a workspace's People. */
    removeAsk: (name: string, seen: string | null) => (seen ? `Remove ${name} (seen ${seen})?` : `Remove ${name}?`),
    removeWhat: 'It stops syncing all your workspaces, and what it signs from now on is not yours. It keeps the copies it has. It can come back by signing in again on it, with the words another device of yours shows or your recovery key.',
    recentlySeen: (ago: string) => `It was in use ${ago}. Is it really gone?`,
    elsewhere: 'This device is lost or stolen. Block it from accessing your workspaces in the future.',
    elsewhereWarning: 'Warning: this alone does not shut it out for good.',
    elsewhereWhat: 'Each workspace it is in gets a new secret, so it can no longer find the others. But it still holds your identity, so whoever has it can sign in as you again. Recover your identity next, with your recovery key (Settings › You › Lost a device, or someone has your identity?): only then is it blocked for good.',
    /** Lost or stolen, where your identity is on this device (0435): blocked, then your identity recovered at once. */
    recoverWhat: (name: string) => `Each workspace it is in gets a new secret, so it can no longer find the others. Your identity is then recovered: it gets a new key, so the copy of it on ${name} counts for nothing. Whoever recovers your identity first keeps it, so do it now.`,
    recoverKeyHere: 'Your recovery key is on this device, and is used.',
    recoverKeyAsk: 'Paste the recovery key you saved when you made your identity.',
    recoverKeyLabel: 'Your recovery key',
    recoverNoKey: (name: string) => `Warning: without your recovery key, nothing can stop whoever has ${name} from acting as you. It is blocked from your workspaces only until they sign in as you again.`,
    keepAsk: 'Your other devices stay yours, and keep syncing. Untick one you also doubt: it stops counting as you, and signs in again to come back.',
    blockRecover: (name: string) => `Block ${name} and recover my identity`,
    blockOnly: (name: string) => `Block ${name} only`,
    recoverAgain: 'Recover my identity',
    recovering: 'Recovering…',
    recoverNotYours: 'That recovery key is another identity’s.',
    blockedNotRecovered: (name: string, why: string) => `${name} is blocked, but your identity was not recovered: ${why}`,
    recoveredTitle: (name: string) => `${name} is blocked, and your identity recovered`,
    recoveredWhat: 'Your identity has a new key: what the old one signs from now on is no one’s. A new recovery key was made on this device. Save it somewhere safe, away from your devices.',
    recoveredOthers: (names: string[]) => `${list(names)} ${names.length > 1 ? 'keep' : 'keeps'} syncing, as ${names.length > 1 ? 'devices' : 'a device'} of yours: your identity is kept on this one now.`,
    /** The list a recovery ends with (0454): the credentials the lost device had. */
    lostCredentials: 'The lost device had the credentials your devices share. Kuraa cannot revoke them: change each where it was made.',
    /** What to do about one credential (its name as kept: `features.references-zotero/key`, `online/github.com`), and whose account it reaches. */
    credentialAdvice: (name: string, account: string | null) => {
      const who = account ? ` (${account})` : '';
      const [folder = '', id = ''] = name.split('/');
      const feature = folder.replace(/^features\./, '');
      if (feature === 'device-remarkable') return `reMarkable${who}: on my.remarkable.com, remove the device Kuraa paired, then pair it again in Devices.`;
      if (feature === 'references-zotero') return `Zotero${who}: on zotero.org, Settings › Security, delete the API key Kuraa uses, and enter a new one.`;
      if (folder === 'online') return `Your backup on ${id}${who}: revoke the token you gave Kuraa there, and give a new one.`;
      if (feature === 'voice-cloud') return `${id}${who}: delete the API key Kuraa uses in your account there, and enter a new one.`;
      return `${id ? `${feature} (${id})` : feature}${who}: change it where it was made, and enter the new one in Kuraa.`;
    },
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
    whoIsAbout: 'Choose yourself to go on where you left off on this device.',
    switching: (name: string) => `Signing in as ${name}…`,
    /** Settings › You. */
    signOut: 'Sign out…',
    signOutTitle: 'Sign out of Kuraa on this device, so someone else can use it',
    signOutAsk: 'Sign out of this device?',
    signOutAbout: 'Kuraa stops syncing your workspaces on this device until you sign in again. Anyone using this device can sign back in as you, by choosing your name.',
    signOutComputer: 'Your workspaces stay where they are, and anyone using this computer can open their folders.',
    signOutPhone: 'Your workspaces stay on this device, out of the Files app’s sight until you sign in again.',
    remove: 'Remove my workspaces from this device',
    removeAbout: 'Their folders are deleted here, once their newest work is on another of your devices or a server.',
    onlyHere: (names: string[]) => `${list(names)} ${names.length === 1 ? 'has' : 'have'} work no other device of yours has yet. Removing ${names.length === 1 ? 'it' : 'them'} now loses that work.`,
    keepAndSignOut: 'Keep them and sign out',
    removeAnyway: 'Remove them anyway',
    signOutButton: 'Sign out',
    signingOut: 'Signing out…',
    failed: (why: string) => `Could not sign out: ${why}`,
    /** Deleting your keys as you sign out (step 3): warned of, never refused. */
    deleteKeys: 'Delete my keys from this device',
    deleteKeysWarning: 'Your identity and its keys are deleted from this device, and this device’s key is revoked. To sign in here again you will need Kuraa on another device (Settings › You › Add a device…), or your recovery key.',
    noOtherDevice: 'No other device of yours is known to this one: to sign in again, here or anywhere, you will need your recovery key.',
    recoveryOnlyHere: 'Your recovery key is on this device only, and is deleted with the rest: save it somewhere safe first.',
    lastCopy: 'This is the only device with your identity, and your recovery key is not saved anywhere else. If you delete your keys, no one can sign in as you again, here or anywhere.',
    credentialsLost: (names: string[]) => `Kept on this device alone, and lost with your keys: ${list(names)}. Those your other devices share come back when you sign in again.`,
    showRecovery: 'Show my recovery key',
    recoveryLabel: 'Your recovery key',
    recoverySaved: 'I have saved it',
    deleteAnywayAsk: 'Delete your keys anyway?',
    deleteAnywayAbout: 'Your work stays yours in your workspaces, but no one can sign in as you again, here or anywhere, or do anything as you in them.',
    deleteAnyway: 'Delete them anyway',
    /** Signing in again where your keys were deleted. */
    signInAs: (name: string) => `Sign in as ${name}`,
    signInAsAbout: (name: string) => `${name}’s keys were deleted from this device when they signed out. Type the three words Kuraa shows on another device of ${name}’s (Settings › You › Add a device… › Show as words), or paste ${name}’s identity line or recovery key.`,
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
  },

  settings: {
    title: 'Settings',
    welcome: 'Welcome to Kuraa',
    welcomeQuestion: 'What should we call you?',
    welcomeAbout: 'Your name and colour show beside what you type; your email credits you as a co-author of what you save.',
    name: 'Your name',
    /** Your name changed in Settings, before it is saved (0292). */
    nameChangeAbout: 'Everyone in your workspaces will see the new name; for a while, People shows the one before beside it.',
    changeName: 'Change name',
    email: 'Email, for co-author credit',
    colour: 'Cursor colour',
    /**
     * A setting of yours set differently on this device (0201, step 2), where your settings follow you (0205): offered
     * beside the setting as it is pointed at, and once set, said beneath it with a way back (0241).
     */
    setHere: 'Set differently on this device',
    setHereAbout: 'A change to it here then stays here; your other devices keep what they have.',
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
    haveKuraaAbout: 'Sign in here as you, with three words from it: your name and settings come with you.',
    signInQuestion: 'Sign in from your other device',
    signInAbout: 'On the device holding your identity, open Settings › You › Add a device… and type the three words shown here, while this stays open.',
    /** Pasting the identity line instead (0454): it is then held on this device. */
    signInPaste: 'Or paste your identity line',
    signingIn: 'Signing in…',
    signInNone: 'Nothing arrived that signs you in. Try again with new words.',
    newHere: 'I am new to Kuraa',
    signedInAs: (name: string) => `Signed in as ${name}`,
    bringing: 'Bringing your settings from your other device…',
    broughtAbout: 'Your name, email and colour are the ones from your other devices, and change there too when you change them here.',
    /** Your workspaces on your other devices, offered as the welcome signs you in (0387). */
    yoursLegend: 'Your workspaces',
    yoursAbout: 'Tick those to copy to this device. Each is copied from a device of yours that holds it, or where none is on, from your backup of it, and syncs here from then on.',
    yoursOn: (on: string[], backups: string[] = []) => (on.length ? `on ${list(on)}` : `in your backup at ${backups[0] ?? ''}`),
    /** The same list in Settings › You, each with its own Copy here… (0376). */
    yoursHereAbout: 'Workspaces you are in that your other devices or your backups hold and this one does not. Copy one here and it is copied from a device of yours that holds it, or where none is on, from your backup of it, and syncs here from then on.',
    yoursNone: 'Every workspace your devices hold is on this one too.',
    yoursCopy: 'Copy here…',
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
    beside: 'A pane beside, opened or closed',
    back: 'Back, to what this tab showed before',
    forward: 'Forward again',
    /** A workspace given a key (0394). */
    openWorkspace: (name: string) => `Open ${name}`,
    menu: 'Settings',
    menuNote: 'for the open document',
    preferences: 'Settings, where you left them',
    help: 'This list',
    undo: 'Undo',
    redo: 'Redo',
    /** Where no text is typed, ⌘Z undoes a change to files (0397). */
    undoNote: 'in text; elsewhere, the last change to files',
  },

  editor: {
    /** A component asked for a document's editor that is none (0148). */
    cannotEmbed: (path: string) => `${path} is not a document that opens here.`,
    noLinkTarget: (href: string) => `${href} is not a file in this workspace, so there is nothing here to open.`,
    outsideMerged: 'A change made outside the app was combined with this document.',
    outsideApplied: 'A change made outside the app is now in this document.',
    outsideConflict: (name: string) => `Someone changed this file outside the app while it was being edited here. Their version was kept beside it, as ${name}; the document here is unchanged.`,
    joinedOther: 'Joined the people editing this on another device.',
    /** Who made each side of edits carried into a joined room, should they clash: these edits, and the room's. */
    yourEdits: 'Your edits',
    joinedSide: 'Another device',
    outputsFailed: 'Could not load the outputs of the code chunks.',
  },

  tree: {
    label: 'Files',
    newFile: 'New file',
    newFileIn: (name: string) => `New file in ${name}`,
    referencesLeft: (paths: string[]) => `Moved. ${listOf(paths)} ${paths.length === 1 ? 'still points' : 'still point'} to the old place: ${paths.length === 1 ? 'it is' : 'they are'} not yours to change.`,
    newFolderIn: (name: string) => `New folder in ${name}`,
    newFileMenu: (where: string) => `New file${where}…`,
    /** The space below the files, with none yet: its menu has a new file or folder. */
    space: 'New file or folder…',
    newFolderMenu: (where: string) => `New folder${where}…`,
    addFilesMenu: (where: string) => `Add files${where}…`,
    /** Moved into a folder chosen from a list (0312): as a drag does, for a finger or the keyboard. */
    moveTo: 'Move to…',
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
      `Delete the folder ${quote(name)}${files ? ` and ${count(files, 'file', 'files')} in it` : ''}? It goes for everyone; you can undo it (${keyLabel('Mod-z')}) for a while, and it stays in the workspace’s history.`,
    conflicts: (n: number) => count(n, 'conflict', 'conflicts'),
    conflictsTitle: (n: number) => `${count(n, 'passage was', 'passages were')} changed both here and elsewhere: both versions are in the document, to choose between. Click to go to the first`,
    noType: (path: string) => `${path}: Kuraa does not open this kind of file. You can rename, move or delete it.`,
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
    runsTip: (name: string) => `${name} would run as a program if opened, so Kuraa only shows where it is: it came into the workspace from someone’s device.`,
    download: 'Download',
    downloadTip: (name: string) => `Download ${name}: Kuraa does not show this kind of file`,
    /** Offered to this device's other apps (0369: an iPhone's Open In…). */
    openIn: 'Open In…',
    openInTip: (name: string) => `Open ${name} in another app on this device: Kuraa does not show this kind of file`,
  },

  addFiles: {
    tooLarge: 'it is larger than 50 MB, the most a file added to a folder may be.',
    tooMany: (most: number) => `Nothing was added: that is more than ${most.toLocaleString()} files, the most added at once. Copy a folder that large into the workspace’s folder on your computer instead.`,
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
    unreadable: 'This image could not be read: its file may be damaged.',
    tooLarge: 'Larger than 20 MB, the most an image may be, at every size.',
    sourceTooLarge: (max: string) => `Larger than ${max}: too large to add, or to make smaller here.`,
    adds: (bytes: string) => `Adds ${bytes} to the workspace.`,
    history: (bytes: string) => `Its history is ${bytes} on this computer now.`,
    forGood: 'Everyone in the workspace downloads what is added, and it stays in the workspace’s history even if it is taken out of the document later.',
    large: 'That is large for a document: a smaller size is usually plenty.',
    largeFile: 'That is large: unless it is to be seen at its full size, a smaller size is usually plenty.',
    forGoodFiles: 'Everyone in the workspace downloads what is added, and it stays in the workspace’s history even if it is deleted later.',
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
    newAbout: 'A folder of its own. What you write in it is saved as you work, with every version kept. Whoever you invite sees it by the name you give it.',
    joinAbout: 'Paste the invite link someone gave you, or type the three words they read out. Your copy syncs with everyone else’s: what you do reaches them, and what they do reaches you. It keeps the name it has for everyone.',
    folderAbout: 'A folder already on this computer, as it is. Every version of its files is kept from now on, inside the folder, and other programs can go on using it.',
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
    },
    stillLooking: 'Still looking. The computer that made the link, or another the workspace is on, needs to have Kuraa open.',
    slowNetwork: 'This network makes direct connections take a few tries, so this can take a minute or two.',
    needsName: 'Give the workspace a name.',
    needsLink: 'Paste the invite link someone gave you (it starts with kuraa-invite:), or type the three words they read out.',
    creating: 'Creating…',
    joining: 'Joining…',
    create: 'Create',
    joinButton: 'Join',
    chooseFolder: 'Choose a folder…',
    /** Your servers, each a box under the name, ticked where new workspaces go to it (0442). */
    addServer: (name: string) => `Add “${name}”`,
    addServerAbout: 'A server of yours keeps the workspace while your devices are off, and your browsers signed in to it see it there. It reads everything in it.',
    /** Made, but a server ticked was not reached or refused (0442): said before the workspace opens. */
    serversFailed: 'The workspace is made, but not every server took it:',
    serverFailed: (name: string, why: string) => `${name}: ${why}`,
    serversRetry: 'Try again later from Workspace settings › People › Servers.',
    open: 'Open the workspace',
  },

  /** Your servers (0442, 0456): paired once, as their owner or an admin, they take your new workspaces with nothing typed on them. */
  yourServers: {
    legend: 'Your servers',
    about: 'Servers you are paired with, as their owner or an admin. Any device of yours can hand them a workspace, ticked under its name as you make it, or from Workspace settings › People. A server reads everything in each workspace it holds.',
    none: 'No servers yet.',
    newWorkspaces: 'New workspaces',
    newWorkspacesAbout: (name: string) => `Tick “Add ${name}” when you make a workspace`,
    remove: 'Remove…',
    removeAsk: (name: string, role: 'owner' | 'admin' | null) =>
      `Remove ${name} from your servers? Your devices can no longer hand it workspaces${role === 'owner' ? ', and it is left with no owner: its admins stay, and whoever runs it changes the rest from its command line' : ''}. The workspaces it holds stay there: take it out of each under Workspace settings › People.`,
    removed: (name: string, r: { left: boolean }) =>
      r.left ? `${name} is off your list.` : `${name} is off your list, but was not reached to take you off it there: its owner can, or kuraa-host server unadmin on it.`,
    pair: 'Pair a server…',
    pairAbout: 'On the server, run kuraa-host server pair: whoever pairs first becomes its owner, and later ones admins. Or ask its owner for words. Type the three words.',
    words: 'Three words',
    wordsPlaceholder: 'maple guitar sunset',
    pairing: 'Pairing…',
    pairButton: 'Pair',
    paired: (name: string, role: 'owner' | 'admin') => (role === 'owner' ? `You are now the owner of ${name}.` : `You are now an admin of ${name}.`),
    /** Your role on a server (0451), beside its name; none (it said so, or it was paired before 0456): pair it again. */
    role: (role: 'owner' | 'admin' | null) => (role === 'owner' ? 'owner' : role === 'admin' ? 'admin' : 'not paired'),
    noRoleAbout: 'This server no longer counts you as its owner or an admin: pair it again to hand it workspaces.',
    people: 'People…',
    peopleHide: 'Hide people',
    peopleAbout: 'Its owner and admins can hand it workspaces from any of their devices. Only the owner changes who is an admin.',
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
    /** Handed a workspace from its People, not in the list yet. */
    joining: (name: string) => `${name} is joining. It shows here once it has.`,
  },

  invite: {
    title: (workspace: string) => `Invite people to ${workspace}`,
    label: 'Invite people',
    about: 'Whoever joins gets a copy of this workspace that syncs with yours: they can read and change everything. Share a link only with people you trust with that.',
    asAdmin: 'They can invite and remove people too (an admin)',
    adminAbout: 'An admin has the same say as you: they can invite others, make them admins, and remove anyone.',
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
    anyoneAbout: 'Anyone with the link can join, as often as it is used, until it expires or you revoke it.',
    anyDevice: 'Any of the workspace’s devices that is running can let them in.',
    until: (when: string) => `until ${when}`,
    noExpiry: 'with no expiry',
    linkFor: (once: boolean, until: string) => (once ? `The link, for one person, ${until}` : `The link, for anyone with it, ${until}`),
    howToUse: 'They add it in kuraa: Add a workspace…, then Join from an invite link.',
    made: 'Links made here',
    linkRow: (once: boolean, made: string) => `${once ? 'For one person' : 'For anyone'}, made ${made}, `,
    used: 'used',
    revoked: 'revoked',
    expired: 'expired',
    noExpiryShort: 'no expiry',
    revoke: 'Revoke',
    making: 'Making…',
    make: 'Make the link',
    another: 'Make another',
    showWords: 'Show as words',
    wordsAbout: 'Or read these words out, or let them be typed in, while both computers have Kuraa open. They add them in Add a workspace…, under Join from an invite link.',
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
  },

  present: {
    title: 'Confirm with your passkey',
    about: 'Changes to who is in the workspace and who reads what are signed by a key of yours that only your passkey unlocks, here in your browser. The server cannot make them for you.',
    confirm: 'Confirm with passkey',
  },

  devices: {
    alone: 'Only on this computer.',
    aloneHelp: 'Invite people to work on it with you, from their own computers.',
    invite: 'Invite people…',
    youAreOn: (name: string) => `You are on ${name}.`,
    nobody: 'No one else has joined yet.',
    on: (person: string, device: string) => `${person} on ${device}`,
    separate: 'separate copy',
    separateTitle: 'A separate copy made from this workspace: its work does not come in on its own.',
    sameComputer: 'on this computer',
    sameComputerTitle: 'Another copy of this workspace on this computer. It signs with this computer’s key, so it cannot be removed from here: that would block this computer too. To stop it syncing, take it off the list where it is; if its folder is gone, it does no harm.',
    otherVersion: 'other version',
    otherVersionTitle: 'It runs another version of Kuraa, which combines work differently. Work done apart still comes together: one of the two combines it, and the other takes the result.',
    isOnline: 'online',
    isOffline: 'offline',
    newer: 'newer Kuraa',
    newerTitle: 'It runs a newer version of Kuraa, and the two do not sync until this one is updated. The desktop app updates itself: restart it when it says an update is ready.',
    older: 'older Kuraa',
    olderTitle: 'It runs an older version of Kuraa, and the two do not sync until it is updated. Restarting Kuraa there updates it.',
    releaseTitle: (version: string) => `Kuraa ${version}, as it said when it last connected`,
    ownReleaseTitle: (version: string) => `This computer runs Kuraa ${version}`,
    through: (via: string) => `online, through ${via}`,
    throughTitle: (via: string) => `Online, but not connected to this computer yet. Its saved work reaches you through ${via}; if the two computers cannot connect directly, they connect through ${via} in a few seconds.`,
    viaLan: 'online, on this network',
    viaLanTitle: 'Connected over the network you are both on, without the internet.',
    viaTcp: 'online, by its address',
    viaTcpTitle: 'Connected to it at the address it gave (a server), for networks that block the usual way of connecting.',
    viaTunnel: 'online, through another device',
    viaTunnelTitle: 'The two computers cannot connect directly (their networks are in the way), so they connect through another device of the workspace, which passes on what it cannot read.',
    lastSeen: (when: string) => `offline, last seen ${when}`,
    /** What a device can do (0368): its languages, where it runs them ("in a Podman container"). */
    runs: (languages: string, where: string) => `Runs ${languages} ${where}.`,
    /** The formats it renders to. */
    renders: (formats: string) => `Renders to ${formats}.`,
    offersTitle: 'What this device can do, as it said when it last connected. Another device can do for you what yours cannot, once it offers to.',
    network: {
      starting: '',
      open: '',
      router: '',
      hard: 'This computer’s network makes direct connections slow (a phone hotspot, or an office or campus network): connecting may take a minute, or go through another device.',
      unreachable: 'This computer cannot reach other computers over the internet now (no network, or one that blocks how Kuraa connects). Devices on the same network, and servers that take connections at an address, still sync.',
    },
    tooLarge: 'This workspace’s history of permissions has become too large to work out: someone in it made far more changes than people do. This device has stopped taking changes to who is in the workspace and what they may do, and work that depends on them. Everything here is still here, and can still be edited.',
    removed: 'This device was removed from the workspace, so it no longer syncs with the others. Everything here up to then is still here. To work with them again, ask someone there for a new invite link.',
    /** Removed from another device of yours (0433): it comes back by signing in again. */
    removedComeBack: 'This device was removed from your workspaces, from another device of yours, so it no longer syncs. Everything here is still here. Sign in again to sync it with the others.',
    comeBack: 'Sign in again…',
    startAfresh: 'Start afresh…',
    startAfreshAbout: 'Or go on with this copy as a workspace of your own, you its owner: everything here stays, history and all, and you can invite people to it. If this computer was blocked, or no one is left there to invite you back, this is the way on.',
    startAfreshAsk: 'Start afresh with this copy, as a workspace of your own? Everything here stays, history and all, and you become its owner, with no one else in it until you invite them. It never syncs with the workspace it was again: the devices there keep this one out.',
    startAfreshButton: 'Start afresh',
    noContact: (since: string) => `No other device has connected since ${since}. They may all be offline, or this device may have been removed from the workspace while it was offline (it is not told then): someone on another device can tell you.`,
    renameAsk: 'What should this device be called? Your other devices and everyone in your workspaces will see it.',
    rename: 'Rename this computer…',
    notAdmin: 'Only the workspace’s admins invite and remove people.',
    heldHere: 'Signed in on a server, which keeps the key that signs for you here: who is in the workspace, their roles, who reads and changes what, and invitations are changed in the Kuraa app.',
    thisComputer: 'this computer',
    others: 'Not known to be anyone’s',
    renameShort: 'Rename…',
  },

  // A computer or server blocked (0111): its key, for good, from the person's or server's own view; said by what it does (0138).
  keys: {
    lost: 'Block…',
    lostTitle: 'Stop this computer syncing with this workspace, for good: for one lost, stolen or no longer used',
    blockButton: 'Block it',
    blockAsk: (who: string) => `Block ${who}? It stops syncing with everyone here, for good: it can never join this workspace again, not even by a new invite link, and what it signs from now on counts for nothing here. Whoever has it keeps their copy of everything up to now. To take a person out and be able to invite them back, remove them instead.`,
    blockServerAsk: (name: string) => `Block the server ${name}’s access? Use this only if someone else may have its key. That key can never join this workspace again, by any link. The server deletes its copy of the workspace once it hears, if it is working as it should: someone who has its key may keep one. To bring the server back, it needs a new key, and to join each of its workspaces again with it. Its other workspaces are not told: their owners block it there too.`,
    blockedNotRevoked: (name: string) => `${name} is blocked here. Its key is not revoked in your other workspaces: your identity is not on this computer. Remove it from a computer that has it (Settings › You › Your devices).`,
  },

  // Servers (0099): always-on computers in the workspace as themselves, with no person.
  servers: {
    title: 'Servers',
    about: 'A server is a computer that is always on, working for the workspace’s owner: it keeps everyone’s work and passes it on while you are apart. Like the owner, it reads everything in the workspace; it changes nothing.',
    add: 'Add a server…',
    linkFor: 'An invite link for one server, for a week:',
    howToUse: 'On the server, run kuraa-host server join with this link (from the repository: pnpm server join). It joins as a server, not as anyone.',
    copy: 'Copy',
    copied: 'Copied',
    done: 'Done',
    youAre: 'This computer is a server here: it keeps and passes on the workspace’s work, and changes nothing.',
    remove: 'Remove…',
    removeAsk: (name: string) => `Remove the server ${name} from this workspace? It stops syncing with everyone here, and deletes its copy of the workspace as soon as it hears. You can invite it back later with Add a server…; it then copies the workspace again.`,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'It stops syncing here and deletes its copy; you can invite it back later.',
    holdsMine: 'Holds your latest work.',
    /** How it says it stands (0121): room on its disk, when it last took in work. */
    health: (free: string | null, last: string | null) => [free ? `${free} free on its disk` : null, last ? `last took in work at ${last}` : null].filter(Boolean).join('; ').replace(/^./, (c) => c.toUpperCase()) + '.',
    lowOnSpace: 'It has stopped taking in work: less than 1 GB is free on its disk. Make room there, or move it to a larger disk.',
    behind: (since: string) => `Has not taken in your latest work since ${since}. Your work reaches others directly where it can; if this goes on, see that the server runs, and is up to date.`,
    behindTag: 'behind',
    behindTitle: 'It has not taken in your latest work for a while: see its view',
    block: 'Block this server’s access…',
    blockAbout: 'Only if its key may be in someone else’s hands: that key can never sync with this workspace again, and a server with a new key is added as a new one.',
    blockButton: 'Block access',
    former: 'Removed servers',
    formerAbout: 'Servers taken out of this workspace. Block one only if its key may now be in someone else’s hands.',
    onlyOwner: 'Only the workspace’s owner adds and removes servers.',
  },

  access: {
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
          ? `Your comments on it go to the document in ${from} too, as yours there; codings stay here.`
          : 'Your comments on it go to the document it is from too, from a device of yours that holds both workspaces; codings stay here.';
        return `${which}. Read only here. ${comments}`;
      }
      const way = both
        ? `Kept in step both ways: what changes here goes to ${source}, and what changes there comes here.`
        : `It comes from your ${source}: read only here. Unlink it to edit it here, as the workspace’s own.`;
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
      `${path} in ${workspace} has changed since this copy was taken. ${may ? 'Update takes it again, as it is there now, for everyone here.' : 'Someone who may change this copy can update it.'}`,
    update: 'Update',
    updating: 'Updating…',
    takeOver: 'Keep in step here',
    unlink: 'Unlink…',
    unlinkSure: (source: string) => `Unlink it? The document stays, as the workspace’s own, and so does what is in ${source}; neither changes the other again.`,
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
    writeAbout: 'Anyone else sees it read only. Folders have permissions too (right-click one); all of them are listed in Workspace settings.',
    adminsSay: 'Only the workspace’s admins say who can change what.',
    admins: 'The workspace’s admins',
    you: ' (you)',
    chooseSomeone: 'Choose who can change it.',
    writeSaved: 'Who can change it is saved.',
    unchanged: 'Nothing changed.',
    writersTitle: (words: string) => `Who can change it: ${words}`,
    titleFolder: (name: string) => `Permissions for the folder ${name}`,
    titleEverything: 'Permissions for everything in the workspace',
    folderReadAbout: 'Who reads what is in this folder: new files made in it, and those in it that read as it says. Only those chosen get them on their devices, and the workspace’s owner. Changing who reads it later moves nothing: whoever is added gets its files and their history; whoever is taken out keeps what they had, and gets nothing new.',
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
    about: 'Only the people chosen, and the workspace’s owner, get this file on their devices; no one else’s device is sent it. Once it has readers of its own, whoever is added later gets its history too; whoever is taken out keeps what they had.',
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
    notShared: 'Who reads what is for a workspace you share with other people: invite someone first.',
    saved: (words: string) => (words ? `${words} can read it now.` : 'Everyone in the workspace can read it now.'),
  },

  rules: {
    title: 'Permissions',
    about: 'Who can read and who can change files and folders. Each says its own, or follows the folder it is in: set them from a file’s or folder’s Permissions… (right-click it), or here. Anyone else sees what they cannot change read only.',
    change: 'Change…',
    private: 'A file or folder you cannot read',
    says: (read: string[] | null, write: string[] | null) => [read ? `read by ${list(read)}` : '', write ? `changed by ${list(write)}` : ''].filter(Boolean).join('; '),
    setFor: 'Set permissions…',
    none: 'No file or folder has permissions of its own.',
    anyone: 'Anyone in the workspace can change it.',
    everything: 'Everything',
    by: (who: string[]) => list(who),
    admins: 'admins',
    path: 'File or folder',
    pathHint: 'Another file or folder: chapters/one.md, or chapters/',
    who: 'Who can change it',
    add: 'Add',
    remove: 'Remove',
    groups: 'Groups',
    groupsAbout: 'Groups name several people at once, in rules. Admins of a group can change who is in it.',
    noGroups: 'No groups yet.',
    newGroup: 'New group’s name, e.g. editors',
    newGroupWho: 'Its first admin',
    addTo: 'Add',
    member: 'member',
    admin: 'admin',
    takeOut: 'Take out',
    clashes: 'Changes made at the same time',
    clashesAbout: 'Two changes made at the same time, before either had heard of the other, that could not both count: the one that gives less counted. Nothing was settled for you silently: each is here.',
    clashesAboutAdmin: 'Two changes made at the same time, before either had heard of the other, that could not both count: the one that gives less counted. Make the other again to have it count after both.',
    redo: 'Make it again',
    redoTitle: 'Make the change that did not count again, now, as yours: it comes after both.',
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
    tagTitle: 'Someone else here goes by the same name: this, the start of their identity’s ID, tells them apart.',
    roleOf: (name: string) => `${name}’s role`,
    /** The choices in a person's role menu: the owner's hands the role over, so it asks first. */
    roleChoice: { member: 'Member', admin: 'Admin', owner: 'Owner…' } as Record<'member' | 'admin' | 'owner', string>,
    removeFromWorkspace: 'Remove from workspace…',
    removeAbout: 'Their computers stop syncing here; you can invite them back later. For a lost or stolen computer, use Lost or stolen… beside it instead: they stay in.',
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
    removeAsk: (who: string) => `Remove ${who} from this workspace? Their computers stop syncing with everyone here; they keep their copy of everything up to now. You can invite them back later.`,
    removals: 'Recent removals',
    removalsAbout: 'A removal counts at once on each device that has it. Until the others have it too, a device that has not heard of it may still sync with whoever was removed.',
    removal: (kind: 'person' | 'computer' | 'server' | 'server-out', who: string, by: string | null) => (kind === 'person' ? `${who} removed` : kind === 'server-out' ? `The server ${who} removed` : kind === 'server' ? `The server ${who}’s access blocked` : `A computer of ${who}’s blocked`) + (by ? ` by ${by}` : ''),

    confirmed: (names: string[]) => (names.length ? `confirmed by ${list(names)}` : 'not confirmed by anyone else yet'),
  },

  /** A credential a component asks for (0298): a key, a pairing, a token, one row for each. */
  credentials: {
    yours: (what: string, credential: string) => `Your ${what} ${lowered(credential)}`,
    kept: (name: string) => `Added: ${name}.`,
    remove: (credential: string) => `Remove ${lowered(credential)}`,
    removeAsk: (what: string, credential: string) => `Remove your ${what} ${lowered(credential)} from this computer? What was kept with it here goes too. What your workspaces already hold stays.`,
    add: 'Add',
    adding: 'Checking…',
    about: 'Kept on this computer alone, with your settings: never in a workspace, and never shown again. Others add their own.',
    /** In a seat on a server (0382, 0385): kept there, where whoever runs the server can read it. */
    aboutOnServer: 'Kept on this server, for you alone: never in a workspace, and never shown again. Whoever runs the server can read it, as they can your workspaces there. Others add their own.',
    notHere: 'Added on the computer running this host, while it is not open to the network.',
  },

  /** A key or a pairing on all your computers (0206). */
  sharing: {
    onAll: 'Use on all my computers',
    about: 'On unless you turn it off: sealed in your settings for your own computers alone, which use it without asking, so a workspace you copy onto one of them backs up from the start. A server that keeps a copy of your settings cannot read it. Off, your other computers forget it; this one keeps it.',
    allow: (label: string) => `Allow this ${label} pairing on all my computers`,
    allowAbout: (label: string) => `${label} may count each computer as a device of your account, and refuse a pairing used on several: off until you allow it, to try.`,
  },
  pairedDevices: {
    writes: 'Change it from Kuraa',
    writesAbout: (label: string) => `Draw and erase on your ${label}’s notebooks and PDFs, make folders on it, and move things to its trash, from the Devices view: only what you change there is changed, and what you move to the trash is never deleted for good: take it out again on your ${label}. Off, Kuraa changes nothing on your ${label} but adding to its own folder.`,
    removeElsewhere: (label: string) => `Kuraa stays among the devices connected to your ${label} account until you remove it there too.`,
    sendTo: (label: string) => `Send to ${label}`,
    sendToTitle: (label: string) => `Render the document as a PDF, and send it to your ${label}`,
    sending: (label: string) => `Sending to ${label}…`,
    sent: (label: string, name: string, folder: string) => `Sent to your ${label}: ${name}, in ${folder}.`,
  },

  person: {
    markedHelp: 'What you save on this computer is marked as yours.',
    signing: 'This computer’s signing key, for you: ',
    signingAbout: '. It was made here, never leaves, and signs what you save here.',
    identity: 'Your identity ',
    identityAbout: ' vouches for your signing keys, so your work counts as yours from each of your computers.',
    serverIntro: 'On the server’s sign-in page, choose “I use the Kuraa app”. Enter the server’s address and the code it shows.',
    serverAddress: 'The server’s address',
    serverAddressPlaceholder: 'https://kuraa.example.org',
    serverCode: 'Code',
    serverContinue: 'Continue',
    serverConfirm: (server: string, domain: string, you: string) => `${server} (${domain}) asks to sign you in there as ${you}.`,
    serverKey: 'Its key: ',
    serverRelease: (release: string, yours: string | null) => `It runs Kuraa ${release}${yours ? `; this app, ${yours}` : ''}.`,
    serverOlder: (release: string, yours: string) => `This server runs Kuraa ${release}, older than this app (${yours}). If signing in is refused, ask whoever runs it to update it (kuraa-host update), then start again.`,
    serverBrowser: (browser: string, minutes: number) => `The browser waiting: ${browser}, ${minutes < 1 ? 'just now' : minutes === 1 ? 'a minute ago' : `${minutes} minutes ago`}. Approve only a browser you are holding right now: never a code someone gave you. No one from Kuraa will ever ask you for these words.`,
    /** A browser's own key among your devices (0454): what it is, and on which server. */
    browserKeyName: (browser: string, server: string) => `${browser}, on ${server}`,
    aBrowser: 'A browser',
    serverTrust: 'Approve only a server you trust. It keeps a key that signs as you there, so whoever runs it could make changes in your name. You can block it any time under your computers.',
    serverApprove: 'Approve',
    serverApproved: 'Approved. Finish in your browser: make a passkey there, and you are signed in.',
    serverCancel: 'Cancel',
    signedInTo: (server: string, name: string) => `Signed in to ${server} as ${name}, from this browser.`,
    signedInAbout: 'Your workspaces here are a computer of yours on the server. It keeps a key that signs as you, and your passkeys sign you in.',
    signedInShared: 'Signed in as on a shared computer: nothing of yours is kept in this browser, and you are signed out after 30 minutes unused. Edits not yet sent are lost if the page is closed.',
    yourSignIn: 'Your sign-in…',
    signOut: 'Sign out',
    back: (to: string) => `‹ ${to}`,
    toUseAnother: 'Your identity’s line, to keep in a password manager: pasted when a device without its key needs it, or to hold your identity on another device. Keep it to yourself: anyone with it can act as you.',
    recoverHeading: 'Recover with your recovery key',
    copy: 'Copy identity',
    showWords: 'Show as words',
    wordsAbout: 'Type these words on the device holding your identity, in Settings › You › Add a device…, while this one stays open. No one from Kuraa will ever ask you for them.',
    showWordsHere: 'Show words',
    linePlaceholder: 'kuraa-id:…',
    lineLabel: 'Your identity, from another computer',
    import: 'Sign in',
    imported: (after: string) => `Your identity is here now. ${after}`,
    copied: 'Copied. Paste it on your other computer, in Settings › You › Sign in here as you from another device. Anyone with it can act as you: send it privately.',
    nothing: 'Nothing to copy.',
    afterChangeHost: 'What you save from now on is marked as yours.',
    recoveryHere: 'Save your recovery key somewhere safe (a password manager, or printed). If this computer is lost or stolen, it gets your identity back, and what was signed as you from then on stops counting.',
    copyRecovery: 'Copy recovery key',
    recoverySaved: 'I’ve saved it',
    recoveryCopied: 'Copied. Keep it somewhere safe, then choose I’ve saved it: it is removed from this computer, so whoever takes this computer cannot take it too.',
    recoveryRemoved: 'Removed from this computer. Keep the copy you saved: it is the only one.',
    recoverPlaceholder: 'kuraa-recovery:…',
    recoverLabel: 'Your recovery key',
    recoverCheck: 'Next',
    recoverWhose: (name: string) => `This recovers ${name}’s identity. Keys still yours (untick any you do not recognise):`,
    recoverNoKeys: 'Your workspaces here know of none of your other computers’ keys: only this computer’s will be yours. Add your other devices again afterwards (Settings › You › Add a device…).',
    /** Keys the identity's key revoked, offered back (0454): whoever had that key may have done it. */
    recoverRevoked: 'Removed by your identity’s key before. If you did not remove one, whoever had the key may have: tick it to keep it yours.',
    recover: 'Recover',
    recovered: 'Your identity is recovered: what the old key signs from now on is no one’s. A new recovery key was made: save it. Copy your identity to your other computers again.',
  },

  /** Settings › Components, components from elsewhere (0196, step 8): from packages, in the Components folder or named when the host starts. */
  elsewhere: {
    title: 'From elsewhere',
    about: 'Components from packages, not part of Kuraa: those in the Components folder, loaded as the app starts, and any named when it was started. Each can read every document and act as you: add only what you trust.',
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
      thisComputerAbout: 'On for every workspace on this computer, and anyone you let use it. Applied as Settings closes.',
      /** The host's, to anyone else: shown, not switched. */
      host: 'Host',
      hostWho: 'everyone',
      hostAbout: 'On for everyone using this host, and every workspace on it. Only whoever runs it switches these.',
      workspace: 'Workspace',
      workspaceWho: 'everyone in it',
      workspaceAbout: 'On for everyone in the open workspace, wherever they open it. Saved in the workspace at once.',
      you: 'You',
      youWho: 'this browser',
      youAbout: 'Shown for you alone, on this device. Hidden, it still works for everyone else.',
      editing: 'Formatting',
      editingWho: 'as you type',
      editingAbout: 'Formatting as you type, for you alone, on this device. Off, you edit the file’s text as written.',
      /** Where your settings follow you (0205), and where a kind of them is set differently on this device (0241). */
      youWhoKept: 'your devices',
      youWhoHere: 'this device',
      youAboutKept: 'Shown for you alone, on every device of yours. Hidden, it still works for everyone else.',
      editingAboutKept: 'Formatting as you type, for you alone, on every device of yours. Off, you edit the file’s text as written.',
      notHere: 'Not switched at this level',
    },
    forLevel: (label: string, level: string) => `${label} · ${level}`,
    editorTitle: (label: string, about: string) => (about ? `${label}: ${about}` : label),
    noWorkspace: 'Open a workspace to switch components for it.',
    workspaceMayNot: 'Only someone who may change the workspace’s settings turns its features on and off.',
    onlyEditor: 'The only editor in use: documents would have nothing to open them. Turn another on first.',
    shownWhenOn: 'Shown or hidden for you once it is on for this workspace.',
    /** A feature the workspace has on that this host lacks (0201). */
    featureMissing: 'On for this workspace, but this host doesn’t have it: it does nothing here.',
    /** How a feature stands with others (0146): what it requires, adds to, and what builds on it. */
    needs: (labels: string[]) => `Needs ${list(labels)}.`,
    /** Its part for the page written for another version of the contract (0189): not used, where before nothing said so. */
    otherVersion: (written: string, speaks: string) => `Its part for this page was written for version ${written} of Kuraa’s components, and this Kuraa speaks version ${speaks}: it is not used here until one of the two is updated.`,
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
    kindsLabel: 'Kinds of component',
    /** The tabs (0201, step 1b): who decides. */
    tiersLabel: 'Who decides',
    tiers: { host: 'Host', workspace: 'Workspace', you: 'You' } as Record<'host' | 'workspace' | 'you', string>,
    tierAbout: {
      host: 'What this host has, and what it lets code do: for everyone using it, in every workspace on it.',
      workspace: 'What the open workspace uses: for everyone in it, wherever they open it.',
      you: 'How it works for you alone.',
    } as Record<'host' | 'workspace' | 'you', string>,
    tierHostOwner: 'What this host has, and what it lets code do, for everyone using it and every workspace on it. Only you, its owner, change it.',
    tierHostOther: 'What this host has, and what it lets code do, for everyone using it. Only whoever runs it changes it.',
    tierWorkspace: (name: string) => `What “${name}” uses, for everyone in it. Saved in the workspace at once.`,
    tierYou: 'How it works for you alone.',
    tierEmpty: 'Nothing is decided here.',
    /** A feature yours to show only once the workspace has it on. */
    offForWorkspace: 'Off for this workspace: shown for you once it is on there.',
    /** A person's feature (0417 §10): on for you in every workspace, and with none open; switched here, kept with your settings. */
    forYou: 'On for you in every workspace, and with none open.',
    onForYou: (label: string) => `${label} · on for you`,
    /** Where a feature is switched (0417 §10), said in the Host tab beside one not switched for a workspace. */
    scopeNote: { person: 'Switched on for each person, in the You tab.', device: 'Switched on for each device, in Settings › This device.' } as Record<'person' | 'device', string>,
    /** The host's features by where each is switched (0427), a heading over each. */
    scopes: { workspace: 'For a workspace', person: 'For each person', device: 'For each device' } as Record<'workspace' | 'person' | 'device', string>,
    /** What a feature contributes to running code (0427 §6), said in its row where the host lists it. */
    gives: {
      engine: (label: string, on: boolean) => `Runs ${label} code${on ? '' : ' (not on this host)'}.`,
      environment: (label: string, inUse: boolean) => `Where code runs: ${label}${inUse ? ', in use' : ''}`,
      renderer: (label: string) => `Renders documents: ${label}.`,
      tool: (label: string) => label,
    },
    /** Settings › This device (0417 §10): its features, on or off here, and their settings for it. */
    deviceFeatures: 'Features',
    deviceFeaturesAbout: 'On or off for this device alone: another computer or phone of yours has its own.',
    deviceKeptHub: 'Kept by this device, with its name.',
    deviceKeptBrowser: 'Kept in this browser.',
    deviceNone: 'No feature here is this device’s to switch.',
    deviceOn: (label: string) => `${label} · on for this device`,
    /**
     * The slots (0417 §7): what fills each where more than one feature offers to, chosen for the workspace (Settings ›
     * Workspace) or for this device (Settings › This device). Kuraa's own is used where none is chosen.
     */
    slots: {
      workspace: 'Which does it',
      workspaceAbout: 'Where more than one feature offers to do the same, which one does it in this workspace, for everyone in it.',
      device: 'Which does it here',
      deviceAbout: 'Where more than one feature offers to do the same, which one does it on this device.',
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
      formats: 'The kinds of document the app opens and edits: every one this host has. Formatting as you type is yours: off, you edit the file’s text as written.',
      blocks: 'Blocks in documents shown as what they describe, a diagram or a chart, by the language their fence names (```mermaid). Drawn in the app from the block’s text, and kept for exports; nothing is added to the document.',
      features: 'What workspaces, people and devices can do beyond writing, each said under where it is switched: a workspace turns on those it uses, keeping what they make in files beside the documents; you, yours; each device, its own, among them the languages code runs in, where it runs, and the tools it downloads when needed, kept once on this computer.',
    },
    credentialYours: (name: string) => `Added: ${name}.`,
    credentialNone: 'Not added yet.',
    /** A feature's credential (0417's credentials step), opened from its row in You: 'Your access key'. */
    featureKey: (label: string) => `Your ${lowered(label)}`,
    onOf: (on: number, all: number) => `${on} of ${all} on`,
    /** Shown to whoever may not change the host's settings. */
    setBy: 'Whoever runs the host decides which components it has, and what it lets code do, in Settings on that computer or with flags as it starts (--engine, --env and --component).',
    /** Shown to its owner. */
    ownerSets: 'Which components the host has is decided as it starts (--engine, --env and --component). Every format and feature it has is available; each workspace turns features on for itself.',
    notSandboxed: ' · not sandboxed',
    unavailable: (why: string) => `Not available: ${why}`,
    noEnvironment: 'No environment is loaded, so no code runs here.',
    files: (ext: string) => `${ext} files`,
    blockLanguages: (languages: string[]) => `${languages.map((l) => `\`\`\`${l}`).join(', ')} blocks`,
    syncSettings: 'Settings…',
    toolsOff: 'Downloading tools is turned off in this host’s settings (Let documents install packages and download tools).',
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
    copyTitle: 'Copy all of this code',
    deleteTitle: 'Delete this block (Undo brings it back)',
    drawingTitle: 'Click to change what it draws, or to delete it',
    drawingUnreadable: 'What was drawn could not be shown.',
    language: 'language',
    editAtom: (what: string) => `Edit ${what}`,
    doubleClick: 'Double-click to edit',
  },





  openFolder: {
    choose: 'Choose a workspace folder',
    // The same words as the desktop app's dialog (apps/tauri/src-tauri/src/strings.rs).
    useAsk: (name: string) => `Use ${quote(name)} as a workspace?`,
    useDetail: (items: number) =>
      `Kuraa keeps every version of the files in it${items ? `, starting with the ${items === 1 ? 'item' : `${items} items`} already there` : ''}. The history is kept inside the folder (as git does), and the folder stays usable by other programs.`,
    use: 'Use this folder',
    opened: (name: string) => `Opened ${quote(name)}.`,
  },

  /** Move to… (0312): a file or folder moved into a folder chosen from the workspace's. */
  moveTo: {
    title: (name: string) => `Move ${quote(name)} to`,
    top: 'The top level',
    here: 'where it is',
    filter: 'Find a folder',
    none: 'No folder by that name.',
    folders: 'Folders',
    /** Another of the host's workspaces to move it to (0393). */
    workspace: 'Workspace',
    thisWorkspace: (name: string) => `${name} (this one)`,
    loading: 'Reading its folders…',
    /** Said once it has gone to another workspace: where, and what it left behind. */
    moved: (name: string, workspace: string) => `Moved ${quote(name)} to ${workspace}.`,
    linksLeft: (paths: string[]) => ` ${listOf(paths)} ${paths.length === 1 ? 'links' : 'link'} to it here, and now ${paths.length === 1 ? 'leads' : 'lead'} nowhere.`,
    othersStayed: (n: number) => ` Other people’s ${count(n, 'file', 'files')} beside it (their comments and marks) stayed here: they are theirs to move.`,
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
    title: 'This document: its views and versions, writing in it, its code, and its settings',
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
      programs: 'Not part of the app: each is used where it is installed, on the computer running the host. Some can be installed from Components.',
    } as { [group: string]: string },
    about: {
      vue: 'The app’s interface: every window, list and form.',
      reka: 'Menus, popovers and other controls that work from the keyboard and with a screen reader.',
      prosemirror: 'The document editor: the text, its structure and its marks.',
      codemirror: 'Editing code and plain text, highlighted by its Lezer parsers.',
      dragAndDrop: 'Dragging files, cards and outline items into place.',
      lucide: 'The icons a document can have, beside its title and in the sidebar.',
      emojiPicker: 'Choosing an emoji for a document’s icon.',
      pdfjs: 'Showing PDFs.',
      pdfLib: 'Making and changing PDF files, such as those sent to a reMarkable.',
      plex: 'The fonts a document is written in: IBM Plex Mono, Serif and Sans, by Mike Abbink at IBM with Bold Monday.',
      atkinson: 'Atkinson Hyperlegible Mono and Next, a document’s fonts made to be told apart letter by letter, by the Braille Institute with Applied Design Works.',
      courierPrime: 'A document’s typewriter font, made for screenplays, by Alan Dague-Greene for Quote-Unquote Apps.',
      literata: 'A document’s font for long reading, made for Google Play Books by TypeTogether.',
      sourceSerif: 'Source Serif 4, a document’s font, by Frank Grießhammer at Adobe.',
      charis: 'A document’s font, after Matthew Carter’s Bitstream Charter, by SIL International.',
      newsreader: 'A document’s font, made for reading the news on screens, by Production Type.',
      inter: 'A document’s sans serif, by Rasmus Andersson.',
      fontsource: 'The fonts above other than IBM Plex and Source Serif, in their parts by writing system.',
      yjs: 'Edits by several people at once, merged without conflicts; y-prosemirror brings them into the editor.',
      hocuspocus: 'Carrying those edits between the app and its host.',
      libgit2: 'Every version of every file, kept as git history, through es-git (MIT).',
      hyperswarm: 'Your devices and the people you work with finding each other and connecting directly, peer to peer.',
      libsodium: 'The encryption of those connections.',
      opaque: 'Pairing two computers by a short code of words, which cannot be guessed from what passes between them.',
      webauthn: 'Signing in to a server with a passkey.',
      unified: 'Reading Markdown.',
      franc: 'Telling which language a text is in, so that search suits it.',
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
    /** Settings › This device (0417 §10): the features switched on for this device, and their settings. */
    device: 'This device',
    deviceScope: 'Applies to this device alone, whoever uses it. Kept on this device.',
    deviceHelp: 'Features that are about the device itself: its menu bar, its pop-up menus, its taps and its notifications. Each is on or off here alone: another computer or phone of yours has its own. In a browser on a server, the browser is the device.',
    /** Beneath This device in the list: how many of its features are on. */
    deviceAbout: (on: number, n: number) => `${on} of ${n} features on`,
    document: 'Document',
    workspace: 'Workspace',
    host: 'Host',
    /** Each section's first line: who its settings apply to, and where they are kept (0169). */
    youScope: 'Applies to you alone. Kept on this device, not shared or synced.',
    youHelp: 'Your name and colour show beside what you type; your email credits you as a co-author of what you save.',
    /** Where your settings follow you (0205); a setting can still be set differently on one device (0241). */
    youScopeKept: 'Applies to you, on every device of yours.',
    youHelpKept: 'Your name and colour show beside what you type; your email credits you as a co-author of what you save. A change here reaches your other devices. Your email, formatting as you type and the features you hid can be set differently on one device: point at the setting. Your theme is chosen on each device.',
    documentScope: (name: string) => `Applies to everyone who opens ${quote(name)}. Saved in the file.`,
    workspaceScope: (name: string) => `Applies to everyone in ${quote(name)}. Settings kept in the workspace.`,
    hostScope: 'Applies to everyone using this host, in every workspace on it.',
    hostElsewhere: 'Applies to everyone using this host. Only whoever runs it can change it.',
    /** Settings › Components (0095): every component, switched for the host, the workspace and you. */
    componentsScope: 'What the app can do, and where each part is on.',
    componentsElsewhere: 'What the app can do, and where each part is on.',
    /** Beneath Host in the list: whose it is. */
    thisComputer: 'This computer',
    elsewhere: 'Shown only',
    noDocument: 'Open a document to change its settings.',
    documentNone: 'This kind of document has no settings of its own.',
    noWorkspace: 'Open a workspace to change its settings.',
    name: 'Name',
    components: 'Components',
    /** Beneath Document in the list, with none open. */
    noDocumentOpen: 'No document open',
    /** Beneath Components in the list: how many are available at the highest level you switch them at (0095). */
    componentsAvailable: (n: number, level: 'host' | 'workspace' | 'you') =>
      `${n} available · ${level === 'host' ? 'This computer' : level === 'workspace' ? 'Workspace' : 'You'}`,
    /** Settings › Acknowledgments (0267): the open-source projects Kuraa is built on; nothing to set there. */
    acknowledgments: 'Acknowledgments',
    acknowledgmentsAbout: 'Open source',
    acknowledgmentsScope: 'Kuraa is built on the work of these open-source projects, with thanks to everyone who makes them.',
    acknowledgmentsHelp: 'The larger projects only, by what each does in Kuraa. Each is used under the licence named beside it; its link says more. Many smaller libraries are used too.',
    engines: 'Languages',
  },

  /** The Settings window (decision 0060): you, then this computer's host. */
  theme: messages('core', {
    legend: 'Theme',
    about: 'The colours and fonts of the app, in this browser, for you alone. A theme is colours and font names only, so any theme is safe to add: it cannot run anything, and one that would make text or warnings hard to read is refused.',
    label: 'Theme',
    own: 'Kuraa’s own',
    yours: message('{label} (yours)', 'label'),
    hostGroup: 'Added to this host',
    yoursGroup: 'Yours, in this browser',
    add: 'Add a theme from a file…',
    remove: 'Remove this theme',
    notAdded: message('That theme was not added: {problem}.', 'problem'),
    newTheme: 'New theme…',
    newLabel: 'My theme',
    edit: 'Edit…',
    editCopy: 'Edit a copy…',
    copyOf: message('{label} (copy)', 'label'),
    /** Light or dark, whatever the theme (0302). */
    scheme: 'Appearance',
    schemes: { light: 'Light', dark: 'Dark', system: 'As the system has it' },
  }, 'theme'),
  /** Settings › You › Workspace keys (0394): a key that opens a workspace, none until given. */
  workspaceKeys: messages('core', {
    legend: 'Workspace keys',
    about: 'A key that opens a workspace, as choosing it from the workspaces’ menu does. None until you give one: a number from 1 to 9, with ⌘ in the Kuraa app (Ctrl on Windows and Linux), with ⌃⌘ in a browser on a Mac. Kept with your settings, so a workspace has its number on each of your computers that holds it.',
    none: 'None',
    notHere: 'In this browser, workspaces have no keys: it keeps Ctrl with a number for its own tabs. The Kuraa app has them.',
    elsewhere: message('{key}: a workspace not on this device', 'key'),
    free: 'Free it',
  }, 'workspaceKeys'),
  /** Settings › You › Language (0269): the language of the app's words, for this person in this browser. */
  language: messages('core', {
    legend: 'Language',
    about: 'The language of the app’s words, in this browser, for you alone. Kuraa’s own words are English; a language pack gives them in another. A pack is words only, so it cannot run anything, but it can make the app’s words say anything: add one only from someone you trust. Words a pack does not give are shown in English.',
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
    about: 'Styles are CSS the host’s owner added. Unlike a theme, a style is not checked: it can change anything on the page, hide the app’s warnings and send what is shown elsewhere, so choose one only from someone you trust. It may also look wrong after Kuraa is updated.',
    label: 'Style',
    none: 'None',
    chosen: 'This style can change anything on the page, including the app’s warnings. Choose None if something looks wrong.',
    notHad: (why: string) => `That style could not be had: ${why}.`,
    hostLegend: 'Styles',
    hostOwner: 'You added these styles. Each is CSS with full access: it can change anything on the page, hide the app’s warnings and send what is shown elsewhere. Each person using this host chooses whether to show one, in Settings › You.',
    hostOthers: 'The host’s owner added these styles. Each is CSS with full access: it can change anything on the page, hide the app’s warnings and send what is shown elsewhere. None is shown unless you choose it, in Settings › You.',
  },
  preferences: {
    title: 'Settings',
    you: 'You',
    connection: 'Host',
    connectionAbout: 'The host this app works with, and the access code it lets you in with. Used when you close Settings.',
    host: 'This computer’s host',
    network: 'Other computers',
    syncHint: 'A workspace you invited people to, or joined from an invite link, syncs with the other computers it is on: edits and history go directly between them, and through a server where it has one.',
    advanced: 'Advanced',
    bootstrap: 'Starting points (address:port, one per line)',
    bootstrapHelp: 'Where to start finding other computers. Leave empty to use the public ones; a private network names its own.',
    relays: 'Relays (one key per line)',
    relaysHelp: 'For computers that cannot connect to each other directly (some office, campus and phone networks). The other computers of a workspace relay for each other already; name one here when a workspace is on only two. Whoever runs one gets its key from kuraa-host relay. A relay passes on what it cannot read.',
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
    runForHint: 'A device of the workspace that cannot run a document’s code (a phone, a computer without Podman) can ask this computer to run it, in its sandbox, when this one is on. Always sandboxed, and only documents that device’s person may read.',
    runForNobody: 'No one',
    runForOwn: 'My other devices',
    runForMembers: 'Everyone in the workspace',
    renderFor: 'Render for other devices',
    renderForHint: 'A device of the workspace that cannot render a document to a format (to PDF, say) can ask this computer to, when this one is on: documents that run no code, and only documents that device’s person may read. Those that run code are rendered only for the devices this computer runs code for.',
    renderWhereCodeRuns: 'Render Markdown where code runs',
    renderWhereCodeRunsHint: 'With the pandoc in Podman, as R Markdown is, rather than the one built in: slower to start, the same as R Markdown’s, and LaTeX for every PDF a header asks it for.',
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
    dataDirHint: 'Where packages and tools are kept, shared by all workspaces. Moving it does not take what is already installed: packages are installed again as documents need them. Choose an empty folder.',
    workspaces: 'New workspaces',
    /** Battery and data (0389): what this device saves, when its system asks, always, or never. */
    batteryAndData: 'Battery and data',
    batteryAndDataHint: 'Saving battery, Kuraa does less on its own: it looks for your other devices and syncs online copies less often, and opens nothing ahead of time. Saving data, it downloads no updates and fetches nothing it does not need now. Your edits still reach your other devices as soon as they can. When the system asks means Low Power Mode or battery saver, and a costly network such as a phone’s hotspot, or Low Data Mode.',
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
    gitProgramHint: 'Kuraa keeps versions with a git of its own. Where this computer has the git program, Kuraa also uses it for what it does better: letting git clone a workspace from here, tidying away old data, online copies that use your own sign-in, and signed versions. Turned off, Kuraa uses its own git alone, as on a phone, and those wait until it can do them itself.',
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
    /** Still opening (0103): it can be chosen, and opens when ready. */
    opening: ' (opening…)',
    /** Its folder is kept by a cloud storage service (0103). */
    inCloud: (service: string) => ` (in ${service})`,
    add: 'Add a workspace…',
    allSettings: 'Settings…',
    /** A workspace of yours on another computer and not here (0376): chosen, it is copied here (asked first). */
    elsewhere: (name: string, on: string[], backups: string[] = []) => `Open ${quote(name)} here… (${on.length ? `on ${list(on)}` : `in your backup at ${backups[0] ?? ''}`})`,
    /** Where none of your computers holding it answers, or none holds it, it comes from its backup (0445). */
    openHereAsk: (name: string, on: string[], backups: string[] = []) => {
      if (!on.length) return `Copy ${quote(name)} to this computer from your backup at ${backups[0] ?? ''}? It syncs here from then on, and with your other computers whenever one is on.`;
      const from = on.length < 2 ? on.join('') : `${on.slice(0, -1).join(', ')} or ${on.at(-1)}`;
      if (backups.length) return `Copy ${quote(name)} to this computer? It is copied from ${from}, or if ${on.length > 1 ? 'none of them is' : 'it is not'} on, from your backup at ${backups[0]}, and syncs here from then on.`;
      return `Copy ${quote(name)} to this computer? It is copied from ${from}${on.length > 1 ? ', one of which' : ', which'} must be on, and syncs here from then on.`;
    },
    openHere: 'Copy here',
    copying: (name: string, from: string) => `Copying ${quote(name)} from ${from}…`,
    copied: (name: string, backup?: string) => (backup
      ? `${quote(name)} is on this computer now, copied from your backup at ${backup}: it syncs here, and with your other computers whenever one is on.`
      : `${quote(name)} is on this computer now, and syncs here.`),
  },

  /** What keeps a workspace from syncing as it should (0377): the light beside its name, and its row in the workspaces' menu. */
  syncTrouble: {
    online: (error: string) => `Personal backup: the last sync did not go through (${error}). It is tried again by itself.`,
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
    remoteAuth: 'The backup did not accept your sign-in. Check your SSH key or git sign-in for it.',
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
    generic: 'Something went wrong.',
  },
} as const;

/** The connection's state, for people. */
export const connectionLabel = (state: string): string => {
  const c = S.connection;
  return ({ connecting: c.connecting, connected: c.connected, disconnected: c.disconnected, unauthorized: c.unauthorized, none: c.none } as Record<string, string>)[state] ?? state;
};
