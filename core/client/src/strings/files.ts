// The client's words for documents and files (0044): the editor, versions, the file tree and its undo, new files,
// renaming, opening elsewhere and in other apps, files and images added, moving, folders chosen, code and the blocks
// it draws, and a document linked outside the workspace. Each section made with `messages('core', …, '<section>')`
// (0269), so a language pack may give its plain strings; strings.ts puts them together as `S`.
import { message, messages } from '@kuraa-writer/language-kit';
import { keyLabel, touchOnly } from '../keys.js';
import { count, dateTime, listOf, quote } from './wording.js';

/** ⌘Z (Ctrl+Z) after "you can undo it", as a key to press; on a touch screen none, undone by its Undo instead (0349). */
const undoKeys = (): string => (touchOnly() ? '' : ` (${keyLabel('Mod-z')})`);

export const filesStrings = {
  editor: messages('core', {
    /** A component asked for a document's editor that is none (0148). */
    cannotEmbed: (path: string) => `${path} is not a document that opens here.`,
    onItsWay: (name: string) => `On its way: ${name}`,
    noLinkTarget: (href: string) => `${href} is not a file in this workspace.`,
    /** A link's file shared with fewer people, not this person (0960). */
    notYours: 'Not available to you.',
    outsideMerged: 'A change made outside Kuraa was merged into this document.',
    outsideApplied: 'This document was changed outside Kuraa.',
    outsideRestored: 'This document was deleted, but had unsaved edits, so it was saved again.',
    outsideConflict: (name: string) => `This file was also changed outside Kuraa. That version is beside it, as ${name}.`,
    joinedOther: 'Joined the people editing this on another device.',
    /** Who made each side of edits carried into a joined room, should they clash: these edits, and the room's. */
    yourEdits: 'Your edits',
    joinedSide: 'Another device',
  }, 'editor'),

  versions: messages('core', {
    restorePaused: (why: string) => `${why} Restore the version once it is done.`,
    restoreAsk: (date: string) => `Restore the version of ${date}? You can undo it${undoKeys()}.`,
    /** Of a file shown as it is (a PDF, a Word file), which has no undo of its own. */
    restoreFileAsk: (date: string) => `Restore the version of ${date}? The file as it is now stays in its history.`,
    restore: 'Restore',
    restoreThis: 'Restore this version…',
    readOnly: '· read only',
    back: 'Back to live',
    cannotRestore: 'The document cannot be changed now, so nothing was restored.',
    restored: (date: string) => `Restored the version of ${date}.`,
    useOutsideAsk: (name: string) => `Use ${name} as the document? You can undo it${undoKeys()}.`,
    useOutside: 'Use this version',
    usedOutside: 'The document is now the outside version.',
    date: dateTime,
  }, 'versions'),

  tree: messages('core', {
    label: 'Files',
    /** New file or New folder where you may not make one (0508). */
    mayNotMake: 'You can read this workspace, but not add to it.',
    /** A copy still waiting for its history (0846): nothing made in it until that has come. */
    notYetMade: 'This workspace is still being copied. You can add to it once that is done.',
    mayNotMakeIn: (folder: string) => `You can’t add files to ${folder}.`,
    newFile: 'New file',
    referencesLeft: (paths: string[]) => `Moved. ${listOf(paths)} still ${paths.length === 1 ? 'links' : 'link'} to the old place.`,
    newFileMenu: (where: string) => `New file${where}…`,
    /** On a document (1115): one made right after it in its folder. */
    newAfter: 'New document after…',
    /** A document read by its maker alone (0687), made at once. */
    newPrivateMenu: (where: string) => `New private file${where}`,
    /** The space below the files, with none yet: its menu has a new file or folder. */
    space: 'New file or folder…',
    newFolderMenu: (where: string) => `New folder${where}…`,
    /** A folder read by its maker alone (1111): its name asked, and its item in a menu. */
    newPrivateFolder: 'New private folder',
    newPrivateFolderMenu: (where: string) => `New private folder${where}…`,
    addFilesMenu: (where: string) => `Add files${where}…`,
    /** A folder's menu, in the desktop app (1154): the system's own Paste, of files copied in the Finder. */
    paste: 'Paste',
    /** Moved into a folder chosen from a list (0312): as a drag does, for a finger or the keyboard. */
    moveTo: 'Move to…',
    /** Beside the pointer, while several are dragged at once (1118). */
    dragged: (n: number) => count(n, 'item', 'items'),
    /** On a row chosen with others (0150): all of them moved. */
    moveSeveralTo: (n: number) => `Move ${count(n, 'item', 'items')} to…`,
    /** On a row chosen with others (0989): all of them deleted. */
    deleteSeveral: (n: number) => `Delete ${count(n, 'item', 'items')}`,
    deleteSeveralEllipsis: (n: number) => `Delete ${count(n, 'item', 'items')}…`,
    /** Asked once, where a folder is among them or they are many (0989). */
    deleteSeveralAsk: (n: number, files: number) =>
      `Delete ${count(n, 'item', 'items')}${files > n ? `, ${count(files, 'file', 'files')} in all` : ''}? They are deleted for everyone. You can undo it${undoKeys()}.`,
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
      `Delete the folder ${quote(name)}${files ? ` and ${count(files, 'file', 'files')} in it` : ''}? It is deleted for everyone. You can undo it${undoKeys()}.`,
    conflicts: (n: number) => count(n, 'conflict', 'conflicts'),
    untitled: (path: string) => `${path}: no title yet`,
  }, 'tree'),

  /** File actions undone and redone (0397): what each was, as the note after ⌘Z says it. */
  fileUndo: messages('core', {
    undo: 'Undo',
    redo: 'Redo',
    /** The note after a delete, with Undo. */
    deleted: (name: string) => `Deleted ${quote(name)}.`,
    delete: (name: string) => `delete ${quote(name)}`,
    rename: (name: string) => `rename ${quote(name)}`,
    move: (name: string) => `move ${quote(name)}`,
    /** Several chosen together moved at once (0150). */
    moveSeveral: (n: number) => `move ${count(n, 'item', 'items')}`,
    /** Several chosen together deleted at once (0989): the note, and the step. */
    deletedSeveral: (n: number) => `Deleted ${count(n, 'item', 'items')}.`,
    deleteSeveral: (n: number) => `delete ${count(n, 'item', 'items')}`,
    copy: (name: string) => `copy ${quote(name)}`,
    copySeveral: (n: number) => `copy ${count(n, 'item', 'items')}`,
    arrange: (folder: string) => (folder ? `arrange ${quote(folder)}` : 'arrange the top level'),
    newFolder: (name: string) => `new folder ${quote(name)}`,
    newFile: (name: string) => `new file ${quote(name)}`,
    fields: (name: string) => `change the fields of ${quote(name)}`,
    undone: (said: string) => `Undone: ${said}.`,
    redone: (said: string) => `Redone: ${said}.`,
    /** Several undone together, some not (1000 A15): which, and why the first failed; Undo tries them again. */
    notUndone: (said: string[], why: string) => `Not undone: ${said.join(', ')}. ${why}`,
  }, 'fileUndo'),

  /** A document's own files (0109, 1109), from its ⋯ menu. */
  ownFiles: messages('core', {
    menu: 'Files…',
    title: (name: string) => `Files in ${quote(name)}`,
    open: 'Open',
    remove: (name: string) => `Remove ${name}`,
    none: 'No files.',
  }, 'ownFiles'),

  newFile: messages('core', {
    title: 'New file',
    type: 'File type',
    titleLabel: 'Title',
    titlePlaceholder: 'Field notes from the harbour',
    savedAs: 'Saved as',
    name: 'Name',
    needsTitle: 'A document needs a title.',
    needsName: 'A file needs a name.',
    exists: (p: string) => `${p} already exists.`,
  }, 'newFile'),

  rename: messages('core', {
    title: 'Rename',
    type: 'File type',
    titleLabel: 'Title',
    filename: 'Filename',
    stays: 'The filename stays as it is.',
    match: 'Match the title',
    needsTitle: 'A document needs a title.',
    noSlash: 'A filename cannot contain “/”.',
    needsName: 'A file needs a name.',
    exists: (p: string) => `${p} already exists.`,
  }, 'rename'),

  /** A file of a kind Kuraa does not open, in its pane (0301): one button. */
  openElsewhere: messages('core', {
    open: 'Open',
    openTip: (name: string) => `Open ${name} in its default app`,
    showIn: (where: string | null) => (where ? `Show in ${where}` : 'Show in its folder'),
    runsTip: (name: string) => `${name} is a program, so Kuraa only shows where it is.`,
    download: 'Download',
    downloadTip: (name: string) => `Download ${name}`,
    /** Offered to this device's other apps (0369: an iPhone's Open In…). */
    openIn: 'Open In…',
    openInTip: (name: string) => `Open ${name} in another app`,
  }, 'openElsewhere'),

  /** Open in… (0527): the file open in front of you handed to another app, as it is. */
  openIn: messages('core', {
    menu: 'Open in…',
    title: (name: string) => `Open “${name}” in`,
    finding: 'Finding apps…',
    apps: 'Apps',
    /** Beside the app the computer opens this kind in. */
    default: 'Default',
    inDefault: 'Open in its default app',
    /** Windows' own Open with dialog. */
    chooser: 'Choose another app…',
    /** An app the computer does not list for this kind (1131), and the search over those installed. */
    other: 'Other app…',
    search: 'Search apps',
    none: 'No app by that name.',
    failed: (why: string) => `Could not open it in another app: ${why}`,
  }, 'openIn'),

  addFiles: messages('core', {
    /** Files dropped, added or pasted where you may not make one (0508). */
    mayNot: (folder: string) => (folder ? `You can’t add files to ${folder}.` : 'You can read this workspace, but not add to it.'),
    tooLarge: 'it is larger than 50 MB.',
    tooMany: (most: number) => `More than ${most.toLocaleString()} files at once. Copy the folder into the workspace’s folder instead.`,
    title: (n: number) => (n === 1 ? 'Add a large file' : `Add ${n.toLocaleString()} files`),
    add: (n: number) => (n === 1 ? 'Add file' : `Add ${n.toLocaleString()} files`),
    more: (n: number) => `and ${n.toLocaleString()} more`,
    unreadable: 'it could not be read. Use Import… for a folder.',
    /** Pasted or dropped in a document's text (1111), after "Could not add Notes:". */
    notReadHere: 'it could not be read. Add a folder to the file list instead.',
    /** A dropped folder's name taken by a folder there (1111): the two merged, or both kept. */
    folderThere: (names: string[]) => (names.length === 1
      ? `There is a folder named ${quote(names[0]!)} here already. Merge them, or keep both? Merging replaces no files.`
      : `${names.length} of these folders are here already. Merge them, or keep both? Merging replaces no files.`),
    merge: 'Merge',
    keepBoth: 'Keep both',
    failed: (name: string, why: string) => `${name} was not added: ${why}`,
    /** Many files being added (0853): how far it has come, and then that it is done. */
    adding: (done: number, of: number) => (done ? `Adding files: ${done.toLocaleString()} of ${of.toLocaleString()}…` : `Adding ${of.toLocaleString()} files…`),
    added: (n: number) => (n === 1 ? 'Added 1 file.' : `Added ${n.toLocaleString()} files.`),
    /** The very file added was there already (0678): kept once, and shown in the file list. */
    already: (paths: string[]) => (paths.length === 1
      ? `${paths[0]} is already in the workspace.`
      : `${paths.length.toLocaleString()} of these are already in the workspace.`),
  }, 'addFiles'),

  images: messages('core', {
    title: (n: number) => (n === 1 ? 'Add an image' : `Add ${n} images`),
    add: (n: number) => (n === 1 ? 'Add image' : `Add ${n} images`),
    size: 'Size',
    full: (w: number, h: number) => (w && h ? `Full size, ${w} × ${h}` : 'Full size'),
    smaller: (w: number, h: number) => `${w} × ${h}`,
    choiceSize: (bytes: string | null) => (bytes === null ? '…' : bytes),
    alt: 'Description (alt text)',
    working: 'Getting it ready…',
    removed: (details: string[]) => `Removed from the file: ${listOf(details)}.`,
    detail: {
      location: 'where it was taken',
      camera: 'the camera and its settings',
      date: 'when it was taken',
      author: 'who made it',
      description: 'descriptions and comments',
      thumbnail: 'a small copy of the original',
      appended: 'more pictures or video stored after it',
      software: 'the software that made it',
      other: 'other hidden details',
    } as Record<string, string>,
    notImage: 'Not an image Kuraa can add. Use PNG, JPEG, GIF, WebP or SVG.',
    noCleaner: 'Images cannot be added here.',
    unreadable: 'This image could not be read.',
    tooLarge: 'Larger than 20 MB.',
    sourceTooLarge: (max: string) => `Larger than ${max}.`,
    adds: (bytes: string) => `Adds ${bytes} to the workspace.`,
    history: (bytes: string) => `Its history is ${bytes} on this computer now.`,
    forGood: 'Everyone downloads it, and it stays in the history for good.',
    large: 'That is large. A smaller size is usually plenty.',
    largeFile: 'That is large. A smaller size is usually plenty.',
    forGoodFiles: 'Everyone downloads it, and it stays in the history for good.',
    sizes: (before: string, after: string) => `${before} → ${after}`,
    /** A number of bytes, as people read them. */
    bytes: (n: number): string => {
      if (n < 1024) return `${n} bytes`;
      if (n < 1024 * 1024) return `${n < 10 * 1024 ? (n / 1024).toFixed(1) : Math.round(n / 1024)} KB`;
      if (n < 1024 * 1024 * 1024) return `${n < 10 * 1024 * 1024 ? (n / 1048576).toFixed(1) : Math.round(n / 1048576)} MB`;
      return `${(n / 1073741824).toFixed(1)} GB`;
    },
  }, 'images'),

  /** Move to… (0312): a file or folder moved into a folder chosen from the workspace's. */
  moveTo: messages('core', {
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
    nameTaken: (name: string) => `Nothing was moved. ${quote(name)} is already there, or two of these have that name.`,
    linksLeft: (paths: string[]) => ` Links to it in ${listOf(paths)} are now broken.`,
    othersStayed: (n: number) => ` Other people’s ${count(n, 'file', 'files')} for it stayed here.`,
  }, 'moveTo'),

  folderPicker: messages('core', {
    up: 'Up',
    upTitle: (path: string) => `Up to ${path}`,
    home: 'Home',
    hidden: 'Show hidden folders',
    none: 'No folders in here.',
    choose: 'Choose this folder',
    folders: 'Folders',
    path: 'Folder',
    go: 'Go',
  }, 'folderPicker'),

  /** Blocks a renderer draws (0196 §8), with what it needs downloaded first (0475). */
  blocks: messages('core', {
    needs: message('{renderer} draws this once {what} is downloaded.', 'renderer', 'what'),
    noHost: 'Nothing can be downloaded here now.',
    unknownDownload: message('{renderer} needs {id}, which cannot be downloaded here.', 'renderer', 'id'),
  }, 'blocks'),

  // A document linked to something outside the workspace (0191): the banner above it, kept short (0236), the rest
  // said on hovering.
  outsideLink: messages('core', {
    /** What it is linked to, as its feature says (0329); from a feature written before it, the source's name alone. */
    to: (label: string | undefined, source: string) => label || `Linked to ${source}`,
    about: (about: string | undefined, source: string, both: boolean, pinned = false, from: string | null = null) => {
      const which = about || `Linked to ${source}`;
      // Imported from another workspace (0415): a copy as it was then, read only here; your comments on it go back
      // there (step 3) from a device that holds both workspaces.
      if (pinned) return `${which}. Read only. Your comments also go to ${from ? `the document in ${from}` : 'the document it came from'}.`;
      return `${which}. ${both ? `Kept in sync with ${source}.` : `From your ${source}. Read only. Unlink it to edit it here.`}`;
    },
    readOnly: 'Read only',
    by: (name: string) => `Linked by ${name}`,
    show: 'Show it',
    inStep: (at: string) => {
      const d = new Date(at);
      const today = d.toDateString() === new Date().toDateString();
      return `Synced ${today ? d.toLocaleTimeString([], { timeStyle: 'short' }) : d.toLocaleDateString([], { dateStyle: 'medium' })}`;
    },
    inStepTitle: (at: string) => `Last synced: ${dateTime(at)}`,
    waiting: 'Not synced yet',
    /** A copy as its source was at a time (0415: imported from another workspace). */
    asOf: (at: string) => `As of ${new Date(at).toLocaleDateString([], { dateStyle: 'medium' })}`,
    asOfTitle: (at: string) => `As it was at ${dateTime(at)}`,
    importedBy: (name: string) => `Imported by ${name}`,
    /** An import changed in its workspace since (0415, step 2). */
    newer: (workspace: string, at: string | null) => (at ? `Changed in ${workspace} ${new Date(at).toLocaleDateString([], { dateStyle: 'medium' })}` : `Changed in ${workspace} since`),
    newerTitle: (workspace: string, path: string, may: boolean) =>
      `${path} in ${workspace} has changed since.${may ? '' : ' Someone who can change this copy can update it.'}`,
    update: 'Update',
    updating: 'Updating…',
    takeOver: 'Keep in sync here',
    unlink: 'Unlink…',
    unlinkSure: (source: string) => `Unlink it from ${source}? Both stay, and no longer change each other.`,
    unlinkYes: 'Unlink',
    cancel: 'Cancel',
  }, 'outsideLink'),
};
