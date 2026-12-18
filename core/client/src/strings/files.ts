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
    noLinkTarget: (href: string) => `${href} is not a file in this workspace, so there is nothing here to open.`,
    outsideMerged: 'A change made outside the app was combined with this document.',
    outsideApplied: 'A change made outside the app is now in this document.',
    outsideConflict: (name: string) => `This file was changed outside the app while being edited here. That version was kept beside it, as ${name}.`,
    joinedOther: 'Joined the people editing this on another device.',
    /** Who made each side of edits carried into a joined room, should they clash: these edits, and the room's. */
    yourEdits: 'Your edits',
    joinedSide: 'Another device',
    outputsFailed: 'Could not load the outputs of the code chunks.',
  }, 'editor'),

  versions: messages('core', {
    restorePaused: (why: string) => `${why} Restore the version once it is done.`,
    restoreAsk: (date: string) => `Make the document read as it did on ${date}? You can undo it${undoKeys()}.`,
    restore: 'Restore',
    cannotRestore: 'The document cannot be changed here now, so the version was not restored.',
    restored: (date: string) => `Restored the version of ${date}.`,
    useOutsideAsk: (name: string) => `Make the document read as ${name}? You can undo it${undoKeys()}.`,
    useOutside: 'Use this version',
    usedOutside: 'The document now reads as the outside edit.',
    date: dateTime,
  }, 'versions'),

  tree: messages('core', {
    label: 'Files',
    /** New file or New folder where you may not make one (0508). */
    mayNotMake: 'You can read this workspace, but not add to it.',
    /** A copy still waiting for its history (0846): nothing made in it until that has come. */
    notYetMade: 'This workspace is still being copied. You can add to it once its history has come.',
    mayNotMakeIn: (folder: string) => `You can’t add files to ${folder}.`,
    newFile: 'New file',
    referencesLeft: (paths: string[]) => `Moved. ${listOf(paths)} ${paths.length === 1 ? 'still points' : 'still point'} to the old place: ${paths.length === 1 ? 'it is' : 'they are'} not yours to change.`,
    newFileMenu: (where: string) => `New file${where}…`,
    /** A document read by its maker alone (0687), made at once. */
    newPrivateMenu: (where: string) => `New private file${where}`,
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
      `Delete the folder ${quote(name)}${files ? ` and ${count(files, 'file', 'files')} in it` : ''}? It goes for everyone; you can undo it${undoKeys()}.`,
    conflicts: (n: number) => count(n, 'conflict', 'conflicts'),
    untitled: (path: string) => `${path}: no title yet (Rename… or Document settings… gives it one)`,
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
    arrange: (folder: string) => (folder ? `arrange ${quote(folder)}` : 'arrange the top level'),
    newFolder: (name: string) => `new folder ${quote(name)}`,
    newFile: (name: string) => `new file ${quote(name)}`,
    undone: (said: string) => `Undone: ${said}.`,
    redone: (said: string) => `Redone: ${said}.`,
  }, 'fileUndo'),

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
    stays: 'The filename stays as it is when the title changes.',
    match: 'Match the title',
    needsTitle: 'A document needs a title.',
    noSlash: 'A filename cannot contain “/”. Drag the file onto a folder to put it there.',
    needsName: 'The file needs a name.',
    exists: (p: string) => `${p} already exists.`,
  }, 'rename'),

  /** A file of a kind Kuraa does not open, in its pane (0301): one button. */
  openElsewhere: messages('core', {
    open: 'Open',
    openTip: (name: string) => `Open ${name} in the app your computer uses for its kind`,
    showIn: (where: string | null) => (where ? `Show in ${where}` : 'Show in its folder'),
    runsTip: (name: string) => `${name} would run as a program if opened, so Kuraa only shows where it is.`,
    download: 'Download',
    downloadTip: (name: string) => `Download ${name}: Kuraa does not show this kind of file`,
    /** Offered to this device's other apps (0369: an iPhone's Open In…). */
    openIn: 'Open In…',
    openInTip: (name: string) => `Open ${name} in another app on this device: Kuraa does not show this kind of file`,
  }, 'openElsewhere'),

  /** Open in… (0527): the file open in front of you handed to another app, as it is. */
  openIn: messages('core', {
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
  }, 'openIn'),

  addFiles: messages('core', {
    /** Files dropped, added or pasted where you may not make one (0508). */
    mayNot: (folder: string) => (folder ? `Nothing was added: you can’t add files to ${folder}.` : 'Nothing was added: you can read this workspace, but not add to it.'),
    tooLarge: 'it is larger than 50 MB.',
    tooMany: (most: number) => `Nothing was added: more than ${most.toLocaleString()} files at once. Copy a folder that large into the workspace’s folder instead.`,
    title: (n: number) => (n === 1 ? 'Add a large file' : `Add ${n.toLocaleString()} files`),
    add: (n: number) => (n === 1 ? 'Add file' : `Add ${n.toLocaleString()} files`),
    more: (n: number) => `and ${n.toLocaleString()} more`,
    unreadable: 'it could not be read. A folder is not added by a drop: Import… brings one in.',
    failed: (name: string, why: string) => `${name} was not added: ${why}`,
    /** Many files being added (0853): how far it has come, and then that it is done. */
    adding: (done: number, of: number) => (done ? `Adding files: ${done.toLocaleString()} of ${of.toLocaleString()}…` : `Adding ${of.toLocaleString()} files…`),
    added: (n: number) => (n === 1 ? 'Added 1 file.' : `Added ${n.toLocaleString()} files.`),
    /** The very file added was there already (0678): kept once, and shown in the file list. */
    already: (paths: string[]) => (paths.length === 1
      ? `${paths[0]} is in the workspace already, the same file: it was not added again.`
      : `${paths.length.toLocaleString()} of these are in the workspace already, the same files: they were not added again.`),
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
    nameTaken: (name: string) => `Nothing was moved: ${quote(name)} is there already, or two chosen are called that.`,
    linksLeft: (paths: string[]) => ` ${listOf(paths)} ${paths.length === 1 ? 'links' : 'link'} to it here, and now ${paths.length === 1 ? 'leads' : 'lead'} nowhere.`,
    othersStayed: (n: number) => ` Other people’s ${count(n, 'file', 'files')} beside it (their comments and marks) stayed here.`,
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

  code: messages('core', {
    /** What runs the code, where no engine's own name is known. */
    engine: 'Code',
    cannotRun: 'Code cannot run here now.',
  }, 'code'),

  /** Blocks a renderer draws (0196 §8), with what it needs downloaded first (0475). */
  blocks: messages('core', {
    needs: message('{renderer} draws this once {what} is downloaded.', 'renderer', 'what'),
    noHost: 'Nothing can be downloaded here now.',
    unknownDownload: message('{renderer} needs {id}, which nothing here offers to download.', 'renderer', 'id'),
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
  }, 'outsideLink'),
};
