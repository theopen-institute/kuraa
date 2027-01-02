// What can be done to the workspace's files (0087), whatever shows them: new files and folders, renaming, deleting and
// moving, undone and done again (0397); and the menus for a file, a folder or the top level (right-click, Shift+F10),
// and ＋. The core's, drawing no list of files: navigation views and layouts (and the menu at the upper left, with
// none) call these. Where something is made or moved, those showing files are told where (`reveal`), to open its
// folder. The dialogs these open (New file…, Rename…, Move to…) and the menus are drawn by FileActions.vue, from the
// state they are given here (`FileDialogs`).
//
// Takes the window's shared state (0635): the open document, the file list asked again and a file opened, the note and
// what went wrong. App.vue makes them (`useFileOps`) and gives them to it (`fileOps`), for navigation, the panes, the
// keys and new files to call: those of the workspace open, none while none is.
import { computed, effectScope, onScopeDispose, ref, shallowRef, watch, type ComputedRef, type EffectScope, type Ref, type ShallowRef } from 'vue';
import { buildTree, documentOfFiles, inAppFolder, placeName, type Folder, type TypeRegistry } from '@kuraa-writer/kernel';
import type { FeatureMenuItem, OpenIn, WayToOpen, WindowMenuItem } from '@kuraa-writer/page-kit';
import type { HostApi, TreeFile } from './api.js';
import type { Notice } from './types.js';
import { askConfirm, askConfirmChecked, askText } from './ask.js';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { FileUndo, togetherStep, UndoneInPart, type FileStep } from './fileUndo.js';
import { fileTypeChoices, type FileTypeChoice } from './tree.js';
import { createdStamp, noteFileName, pathForTitle, slugify } from './filenames.js';
import { S } from './strings.js';
import { showInLabel } from './openIn.js';
import { useShellState, type ShellState } from './shellState.js';
import { scopeKind, type WorkspaceScope } from './workspaceScope.js';
import type { ContextItem } from './ContextMenu.vue';

/** The host's other workspaces, which Move to… offers too (0393), and this one's name. */
export interface MoveElsewhere {
  workspace: string;
  workspaces: { id: string; name: string }[];
  /** Their files, to offer their folders. */
  files: (id: string) => Promise<{ path: string }[]>;
  /** A file or folder moved into a folder ('' the top) of one. */
  move: (from: string, to: string, folder: string) => Promise<{ path: string; left: string[]; stayed: string[]; notes?: string[] }>;
  /** Several chosen together (0150) moved so, each checked before any goes. */
  moveAll: (from: string[], to: string, folder: string) => Promise<{ paths: string[]; left: string[]; stayed: string[]; notes?: string[] }>;
}

/** What the file actions are given of the window beside the shared state: what they read, and whom they tell. */
export interface FileOpsOptions {
  /** The open workspace's host, its renames followed (renames.ts). */
  api: () => HostApi;
  /** The files shown. */
  files: () => TreeFile[];
  /**
   * The same as the host lists them, without the titles typed in open documents: what is followed as the list changes
   * (its paths, its folders), not made again for each character typed (0834).
   */
  listed: () => readonly TreeFile[];
  /** A file shown, by path, its title as typed. */
  fileOf: (path: string) => TreeFile | undefined;
  /** The files the panes show (0178, 0192), the open one among them: one is left once none shows it. */
  shown: () => readonly string[] | undefined;
  /** The document types this client opens; offered when creating a file. */
  registry: () => TypeRegistry;
  /** The workspace is shared with other people's devices: a folder's Permissions… is offered (0066, 0067), and New private file (0687). */
  shared: () => boolean | undefined;
  /** This person owns the workspace (0110): New private file says nothing first, as it is theirs alone (0687). */
  youOwn: () => boolean | undefined;
  /** This person is one of its admins: New private folder is offered (1111). */
  youAdmin: () => boolean | undefined;
  /** Sealed (0073, step 5): a private file is yours alone, unless the owner reads everything by the workspace's rule. */
  sealed: () => { ownerReads: boolean } | null | undefined;
  /** Not sealed, but its private files are (0938): New private file says the servers can't read it. */
  privateSealed: () => boolean | undefined;
  /** A folder that is one thing (0149: a document set), shown as its list: a folder is not moved into it, where nothing would show it. */
  isWhole?: (folder: string) => boolean;
  /** Open in… (0527): whether this device hands the file to another app, and doing it. */
  openIn?: { offers: (path: string) => boolean; open: (path: string) => void };
  /** What features add to a file's menu (0082), after its own items. */
  featureItems?: (path: string, together?: readonly string[]) => ContextItem[];
  /** Whether a folder is of a component's kind by the folder it is in (1149: inside a templates folder). */
  ofKind?: (folder: string) => boolean;
  /** What the navigation views add to ＋ (0087), after New file and New folder. */
  newItems?: () => FeatureMenuItem[];
  /** Folders' orders, as people arranged them (0093), by folder ('' the top). */
  orders: () => Record<string, string[]> | undefined;
  /** The name of a folder's own text among the names in it (0147): a document with documents in it is that folder. */
  folderText?: (folder: string, names: readonly string[]) => string | null;
  /** The extension New document makes one with in a folder, where a feature says (1143: its template's). */
  newExtension?: (folder: string) => string | null;
  /** The ways a file can be opened in the window as it is now (1016). */
  ways: () => WayToOpen[];
  /**
   * The host is on this computer and opens its files (`opensFiles`, 0301): a file, a folder or the workspace may be shown
   * in the Finder (File Explorer) (0768). Not on a server's, nor a phone's.
   */
  reveals: () => boolean | undefined;
  /** A folder's menu has the system's Paste (1154), in the desktop app, which draws it: told which folder's is opened. None: no Paste. */
  pasting?: () => ((folder: string) => void) | null;
  /** Whether you may make a file in a folder (0508, mayMake.ts): New file and New folder say so where you may not. */
  mayMakeIn?: (folder: string) => Promise<boolean>;
  /** A copy still waiting for its history (0846): why nothing may be made in it, said in place of the rules'. */
  waiting?: () => boolean;
  /** This workspace's name: Move to… calls its top level by it. */
  workspaceName: () => string | undefined;
  /** How the open workspace names its documents (0878): by title (0022), or by file (0877: made and renamed by the title as typed, which is the file's name). */
  naming?: () => 'title' | 'file';
  /** The host's other workspaces, which Move to… offers too (0393): none where it has no others. */
  elsewhere: () => MoveElsewhere | undefined;
  /**
   * The files and folders chosen together in navigation and shown together (0150; a folder's ending in `/`): a menu
   * asked for on one of them moves them all (Move to…).
   */
  chosen: () => string[] | null | undefined;
  /** Open this file and its Document settings. */
  documentSettings: (path: string) => void;
  /** A new document was made by New file: it opens with the cursor in its text (0303). */
  created: (path: string) => void;
  /** A new document opened with no file yet (0097): made when there is first something in it. */
  draft: (path: string) => void;
  /** This folder's permissions: who can read it, and who can change it (0066, 0067; a file's are in its settings, 0766). */
  permissions: (path: string) => void;
  /** Images from the computer to add to this folder ('' the top), chosen in the system's dialog (0209). */
  addFiles: (folder: string) => void;
  /** A place to show: made or moved there (its folder opened), or a folder renamed from `from`. */
  reveal: (path: string, from?: string) => void;
}

/** A menu open: at a point, for a file, a folder or the top level (''), or ＋'s. */
export interface FileMenu { x: number; y: number; path: string; plus?: boolean; may?: boolean; first?: WindowMenuItem[]; together?: readonly string[] }

/** What the dialogs and the menus are drawn from (FileActions.vue): each open while it is not null. */
export interface FileDialogs {
  /** The menu open (`may`: whether you may make a file in the folder, 0508: where not, nothing that would make one is offered). */
  menu: ShallowRef<FileMenu | null>;
  /** New file…, from a menu: the folder it is made in (its kind chosen, and a document's title or a file's name). */
  creating: Ref<string | null>;
  /** Rename…: a document's title and filename together, its kind. */
  renaming: Ref<TreeFile | null>;
  /** Move to… (0312): what is moved, while its folder is chosen. */
  moving: ShallowRef<{ from: string[]; name: string } | null>;
  /** Files… (1109): the document whose own files are shown. */
  ownFiles: Ref<string | null>;
  /** The kinds of file offered, the one New file makes, the paths taken, and a path's kind. */
  typeChoices: ComputedRef<FileTypeChoice[]>;
  newType: ComputedRef<string>;
  paths: ComputedRef<string[]>;
  typeOf: (p: string) => string | null;
  /** The workspace's folders, and those of another of the host's workspaces (0393); the others, and this one's name. */
  folders: ComputedRef<string[]>;
  /** Of those, the ones what is moved may not go into (isWhole). */
  notInto: ComputedRef<string[]>;
  foldersIn: (id: string) => Promise<string[]>;
  elsewhere: ComputedRef<MoveElsewhere | undefined>;
  workspaceName: ComputedRef<string | undefined>;
  /** The workspace's documents are named by their files (0878, 0877): made and renamed by the title as typed, which is the file's name. */
  namedByFile: ComputedRef<boolean>;
}

/**
 * The open workspace's documents given their name by hand, and the names new documents are being given (1000 R6): held by
 * its scope, so that a name given in one is never taken for another's file of the same path.
 */
const NAMES = scopeKind('the names given here', () => ({ byHand: new Set<string>(), naming: new Set<string>() }));

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
/** Files and folders (a folder's perhaps ending in `/`) without those in a folder among them, which go with it. */
export function outermost(paths: readonly string[]): string[] {
  const all = paths.map((p) => p.replace(/\/+$/, ''));
  return all.filter((p) => !all.some((f) => f !== p && p.startsWith(`${f}/`)));
}
/** More files than this deleted together are asked first (0989), as 0821 counts deletions made outside the app many. */
const MANY_AT_ONCE = 10;

/**
 * Every folder of the workspace the files are in (git keeps no empty one: a new folder holds a placeholder file), but
 * Kuraa's own (`.kuraa/`), as the tree shows them.
 */
function foldersOf(files: readonly { path: string }[]): string[] {
  const all = new Set<string>();
  for (const f of files) {
    for (let p = folderOf(f.path); p && !all.has(p); p = folderOf(p)) all.add(p);
  }
  return [...all].filter((p) => !inAppFolder(p));
}

/** The dialogs' state, none open. */
export function fileDialogs(o: FileOpsOptions): FileDialogs {
  const typeChoices = computed(() => fileTypeChoices(o.registry()));
  const moving: FileDialogs['moving'] = shallowRef(null);
  const folders = computed(() => foldersOf(o.listed()));
  return {
    menu: shallowRef(null),
    creating: ref(null),
    renaming: ref(null),
    moving,
    ownFiles: ref(null),
    typeChoices,
    /** The kind of document New file makes: the type that says it is (`defaultNew`), else the first offered. */
    newType: computed(() => (typeChoices.value.find((t) => t.isDefault) ?? typeChoices.value[0])?.id ?? ''),
    paths: computed(() => o.listed().map((f) => f.path)),
    typeOf: (p) => o.registry().resolve(p)?.id ?? null,
    folders,
    notInto: computed(() => (moving.value?.from.some((p) => folders.value.includes(p)) ? folders.value.filter((f) => o.isWhole?.(f)) : [])),
    foldersIn: async (id) => foldersOf(await o.elsewhere()!.files(id)),
    elsewhere: computed(() => o.elsewhere()),
    workspaceName: computed(() => o.workspaceName()),
    namedByFile: computed(() => o.naming?.() === 'file'),
  };
}

/** The file actions, and what the dialogs and menus answer with. */
export interface FileOperations {
  create(folder?: string, o?: { checked?: boolean }): Promise<string | null>;
  /** A document made by its title in `folder` (1108), or the one of that name there opened. Whether either was. */
  createNamed(typed: string, folder: string): Promise<boolean>;
  newFolder(inside?: string): Promise<void>;
  rename(path: string): void;
  renameInPlace(path: string, typed: string): Promise<string | null>;
  /** Files and folders copied into a folder of the workspace (1111): where each copy is. */
  copyInto(from: string[], folder: string): Promise<string[]>;
  remove(path: string): Promise<void>;
  /** Delete a row as the file view does (its Delete key): with the others chosen with it, where it is one (0989). */
  removeChosen(path: string): Promise<void>;
  /** A file or folder, or several (1118), moved into a folder, its order made `names` where they are given: undone as one. */
  moveAll(from: readonly string[], folder: string, names?: readonly string[]): Promise<boolean>;
  sortByName(folder: string): Promise<void>;
  /** The menu for a file, a folder or the top level; for those `together`, where a view says which of its own are chosen (1117). */
  fileMenu(path: string, at: { x: number; y: number }, together?: readonly string[]): Promise<void>;
  /** A file's fields were changed in its settings (0766): what they were, as YAML, kept to undo (1115). */
  fieldsSet(path: string, was: string | null): void;
  newMenu(at: HTMLElement, first?: WindowMenuItem[]): Promise<void>;
  /** Whether ＋'s menu is open (for its button's aria-expanded). */
  newMenuOpen: ComputedRef<boolean>;
  undo(redo?: boolean): boolean;
  /** The open menu's items. */
  menuList: ComputedRef<ContextItem[]>;
  /** The menu closed (`outside`: by a press elsewhere, which was). */
  menuClosed(outside?: Event): void;
  /** New file…'s dialog answered: the file to make. Whether it was made. */
  made(file: { path: string; type: string; title: string | null }): Promise<boolean>;
  /** Rename…'s dialog answered. */
  renamed(change: { to: string; title?: string }): Promise<void>;
  /** Move to…'s dialog answered: the folder ('' the top), in another workspace if one is named. */
  movedTo(folder: string, workspace?: string): void;
  /** Nothing more is said to the window: what is still on its way when the workspace closes is let go. */
  stop(): void;
}

/**
 * The file actions, drawing on `d` for their dialogs. Its watchers are the scope's it is made in. Once stopped, nothing
 * more is said to the window: an answer that comes after is let go of, as a component's events were once it was gone.
 */
export function fileOperations(o: FileOpsOptions, d: FileDialogs, state: ShellState): FileOperations {
  const { menu, creating, renaming, moving, ownFiles, typeChoices, newType, paths } = d;
  let live = true;
  /** One of the window's handlers, called while these are live. */
  const told = <A extends unknown[]>(f: (...a: A) => unknown) => (...a: A): void => {
    if (live) void f(...a);
  };
  const tell = {
    /** Something changed: refresh, and open this file afterwards (null: none; omitted: as is). */
    changed: told((selectPath?: string | null) => state.refreshTree(selectPath)),
    error: told((e: unknown) => state.fail(e)),
    /** Something to say in passing (0109: references a move left as they were). */
    notice: told((text: string) => (state.notice.value = { kind: 'warn', text })),
    /** A note to show as it is (0397: a delete, with Undo; what ⌘Z undid, with Redo). */
    say: told((notice: Notice) => (state.notice.value = notice)),
    documentSettings: told(o.documentSettings),
    /** Open this file one of the ways there are (1016). */
    open: told((path: string, how: OpenIn) => state.select(path, { in: how })),
    created: told(o.created),
    /** A file or folder about to be deleted, asked and not yet done: shown gone at once (workspaceTree's removedAtOnce). */
    removing: told((path: string) => state.removedAtOnce(path)),
    draft: told(o.draft),
    permissions: told(o.permissions),
    addFiles: told(o.addFiles),
    reveal: told(o.reveal),
  };
  const selected = () => state.path.value;

  /**
   * Refresh, opening `select` (if given) only while what was open when the action
   * began (`was`) still is: something opened meanwhile is not taken away.
   */
  const changed = (was: string | null, select?: string | null) => tell.changed(selected() === was ? select : undefined);

  /**
   * Do something to files, then refresh (opening `select`, if given); whether it was done, in the workspace it was asked
   * in while that is still the one open (1000 R6): answered after another was chosen, nothing more is done of it here,
   * nothing said, opened, or kept to undo on the next one's stack (its steps act on the host open when they are made).
   */
  async function act(fn: () => Promise<unknown>, select?: string | null): Promise<boolean> {
    const was = selected();
    const here = state.scope.value;
    try {
      const result = await fn();
      if (!here.isOpen()) return false;
      // A move whose references in others' documents were not this person's to write again (0109).
      const left = (result as { left?: unknown } | undefined)?.left;
      if (Array.isArray(left) && left.length) tell.notice(S.tree.referencesLeft(left as string[]));
      changed(was, select);
      return true;
    } catch (e) {
      if (here.isOpen()) tell.error(e);
      return false;
    }
  }
  /** `changed`, only while `here` is still the open workspace's scope: an answer come after another was chosen does nothing there. */
  const changedIn = (here: WorkspaceScope, was: string | null, select?: string | null) => {
    if (here.isOpen()) changed(was, select);
  };

  /** A file or folder as people know it: a document's title, else its name. */
  const labelOf = (p: string) => {
    const f = o.files().find((x) => x.path === p);
    return f?.title || f?.called || nameOf(p);
  };

  // Undo and redo of what is done here (0397): each action, once done, a step whose undoing does its opposite. ⌘Z where
  // no text is typed (App.vue's keys), and a delete's note, undo the last.
  const undoing = new FileUndo();
  /** Where something being done gives its step (FileUndo's during). */
  type Push = (step: FileStep) => void;
  // Another workspace, another stack: this one's steps would act on the wrong host.
  watch(o.api, () => {
    undoing.clear();
    if (state.notice.value?.holds) state.notice.value = null;
  });
  // Another workspace chosen: a menu or a dialog of the one left (its New file…, Rename…, Move to…) closed, and a menu
  // still being opened for it not opened, so that none is answered on the next one's files (1000 R6).
  watch(state.scope, () => {
    menuAsked++;
    menu.value = null;
    creating.value = null;
    renaming.value = null;
    moving.value = null;
    ownFiles.value = null;
  });

  type Orders = Map<string, string[] | null>;
  /** The orders of these folders ('' the top) as they are now: null where one is not arranged. */
  const ordersOf = (folders: string[]): Orders => new Map([...new Set(folders)].map((f) => [f, o.orders()?.[f] ? [...o.orders()![f]!] : null]));
  /** Folders' orders made again as they were (`was`), where they were arranged then or are `now`. */
  async function putOrders(api: HostApi, was: Orders, now: Orders): Promise<void> {
    for (const [folder, names] of was) if (names || now.get(folder)) await api.setOrder(folder, names ?? []);
  }
  /** The open file once `from` is `to`: itself, or inside a folder that is; as it is otherwise. */
  function following(from: string, to: string): string | null {
    const s = selected();
    return s === from ? to : s?.startsWith(`${from}/`) ? to + s.slice(from.length) : s;
  }
  /** Whether the open file is `path`, or inside it. */
  const isIn = (path: string) => selected() === path || !!selected()?.startsWith(`${path}/`);
  /** What a rename says: a move where its folder changed. */
  const renameSaid = (from: string, to: string) => (folderOf(from) === folderOf(to) ? S.fileUndo.rename(labelOf(from)) : S.fileUndo.move(labelOf(from)));

  /**
   * A rename or move done (`from` to `to`), undone by doing it the other way. `titles`: a document's title to give it
   * going back, and going forth again (where it was given one); `before`, the folders' orders as they were before it.
   */
  function renameStep(said: string, from: string, to: string, titles: [back?: string, forth?: string], before: Orders): FileStep {
    const api = o.api();
    return {
      said,
      back: async () => {
        const now = ordersOf([...before.keys()]);
        const was = selected();
        const here = state.scope.value;
        // Named by hand, as before: not named after its title again when it is left.
        byHand().add(from);
        try {
          await api.renameFile(to, from, titles[0]);
          await putOrders(api, before, now);
        } finally {
          changedIn(here, was, following(to, from));
        }
        return renameStep(said, to, from, [titles[1], titles[0]], now);
      },
    };
  }

  /** A folder's order changed (dragged into place, sorted by name), undone by making it as it was (`before`). */
  function orderStep(said: string, folder: string, before: Orders): FileStep {
    const api = o.api();
    return {
      said,
      back: async () => {
        const now = ordersOf([folder]);
        const here = state.scope.value;
        try {
          await putOrders(api, before, now);
        } finally {
          changedIn(here, selected());
        }
        return orderStep(said, folder, now);
      },
    };
  }

  /**
   * Several moved together (`step`), the folders' orders made as they were (`before`) once all of them are back, and as
   * they are now once all of them are moved again (1118): one at a time, each would leave its folder the order of those
   * there meanwhile.
   */
  function withOrders(step: FileStep, before: Orders): FileStep {
    const api = o.api();
    return {
      said: step.said,
      back: async () => {
        const now = ordersOf([...before.keys()]);
        const here = state.scope.value;
        try {
          const again = await step.back();
          return again && withOrders(again, now);
        } catch (e) {
          // In part: those that failed, tried again, have the orders of before to go back to; those done, of now.
          if (e instanceof UndoneInPart) throw new UndoneInPart(e.message, e.done && withOrders(e.done, now), withOrders(e.left, before), { cause: e });
          throw e;
        } finally {
          await putOrders(api, before, now);
          changedIn(here, selected());
        }
      },
    };
  }

  /** A file's fields changed (0766, 1115), undone by writing them as they were (`was`, as YAML; null for none). */
  function fieldsStep(path: string, was: string | null): FileStep {
    const api = o.api();
    const said = S.fileUndo.fields(labelOf(path));
    return {
      said,
      back: async () => {
        const here = state.scope.value;
        const now = (await api.fields(path)).text;
        await api.setFields(path, was, state.person());
        changedIn(here, selected());
        return fieldsStep(path, now);
      },
    };
  }

  /** A file or folder made (or put back), undone by deleting it; done again by putting it back. */
  function madeStep(said: string, path: string, folder: boolean): FileStep {
    const api = o.api();
    return {
      said,
      back: async () => {
        const was = selected();
        const gone = isIn(path);
        const here = state.scope.value;
        const r = await api.deleteFile(path);
        changedIn(here, was, gone ? null : undefined);
        return r.undo ? deletedStep(said, path, folder, r.undo) : null;
      },
    };
  }

  /** A file or folder deleted, undone by putting back what the host held of it (`undo`); done again by deleting it. */
  function deletedStep(said: string, path: string, folder: boolean, undo: string, api = o.api()): FileStep {
    return {
      said,
      back: async () => {
        const was = selected();
        const here = state.scope.value;
        await api.restoreDeleted(undo);
        // Shown where it is again; a file opened, as it was likely open when it went. Not a document's own (1109), which
        // no list shows.
        const own = documentOfFiles(path) !== null;
        if (here.isOpen() && !own) tell.reveal(folder ? `${path}/` : path);
        changedIn(here, was, folder || own ? undefined : path);
        return madeStep(said, path, folder);
      },
    };
  }

  /**
   * ⌘Z where no text is typed (0397): the last file action undone, or (`redo`) the last undone done again, and said,
   * with what does the opposite. Whether there was one.
   */
  function undo(redo = false): boolean {
    if (!undoing.can(redo)) return false;
    // Said in the workspace it was done in only (1000 R6): its stack is let go of as another is chosen.
    const here = state.scope.value;
    undoing.step(redo).then((r) => {
      if (!r || !here.isOpen()) return;
      const again = r.undone;
      tell.say({
        kind: 'info',
        text: (r.undone ? S.fileUndo.undone : S.fileUndo.redone)(r.said),
        fades: true,
        holds: true,
        actions: [{ label: again ? S.fileUndo.redo : S.fileUndo.undo, run: () => void undo(again), testid: again ? 'notice-redo' : 'notice-undo' }],
      });
    }, (e: unknown) => {
      if (here.isOpen()) tell.error(e);
    });
    return true;
  }

  /** The folder of the open file: where a new folder goes unless one is named. */
  const folderHere = () => {
    const s = selected();
    return s?.includes('/') ? s.slice(0, s.lastIndexOf('/') + 1) : '';
  };

  // New files: an untitled Markdown document, made at once and opened, its title
  // typed in the page. Its filename follows the title it is given (when it is
  // left), as long as it has the name it was made with: here or on another
  // device, in this window or before the app was last closed. Another kind of
  // file is a Rename… away (the dialog has the file's type).
  /**
   * A name New file gives (`untitled-`, the moment it was made since 0270, and five letters or digits, a number added if
   * taken), whatever the extension.
   */
  const madeName = new RegExp(`^${slugify(S.tree.untitledName)}-(?:\\d{8}t\\d{4}z-)?[a-z0-9]{5}(?:-\\d+)?\\.[^./]+$`);
  const named = (p: string) => madeName.test(p.slice(p.lastIndexOf('/') + 1));
  /** The document open, while it has a name New file gave it: its title as last seen, and the workspace it is in. */
  let open: { path: string; title: string | null; api: HostApi } | null = null;
  /** Documents given their name by hand (Rename…), in this window: kept as named, even a name New file would give. */
  const byHand = () => state.scope.value.of(NAMES).byHand;
  /**
   * New documents left before the file list had them with their title (left at once after typing it, the host not yet
   * having said so): named after it once the list has it, as if left then. A draft never written is never listed: let
   * go of after a while.
   */
  const waiting = new Map<string, { api: HostApi; at: number }>();
  const WAIT_MS = 2 * 60_000;
  /**
   * New documents no longer the one worked in, but still shown in another pane (0192): not left yet (a click into the
   * pane beside would otherwise rename one and open it again at its top), named once no pane shows them.
   */
  const aside = new Map<string, HostApi>();

  /** Five letters or digits, by chance (getRandomValues: there in pages served over plain http too). */
  const freshLetters = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => (b % 36).toString(36)).join('');

  /** Whether you may make a file in a folder (0508), as the menus offer what makes one there or not. */
  const mayOffer = async (folder: string): Promise<boolean> => !o.mayMakeIn || (await o.mayMakeIn(folder));

  /** Whether you may make a file in a folder (0508); where you may not, said, and nothing is made. */
  async function mayMake(folder: string): Promise<boolean> {
    if (await mayOffer(folder)) return true;
    tell.notice(o.waiting?.() ? S.tree.notYetMade : folder ? S.tree.mayNotMakeIn(nameOf(folder)) : S.tree.mayNotMake);
    return false;
  }

  /**
   * A new document: in `folder`, or at the top level (＋ asks for where the person
   * is: the folder shown, or the open file's, 0378). Named `untitled-` and a few
   * letters no file had before, never plain `untitled.md` again and again: a name
   * given back to a new file could meet the session another device still has of
   * the file that had it last. The moment it is made is in the name too (0270):
   * the title's placeholder and the sidebar show it until there is a title.
   * `checked`: whether you may make it there was asked already (the blank page).
   */
  async function create(folder = '', c: { checked?: boolean } = {}): Promise<string | null> {
    folder = folder.replace(/\/+$/, '');
    // Documents named by their files (0878, 0877): one is made by its title, as the notes app makes a note, since its
    // title is its file's name and it has no title line to be typed in; and no blank page (`checked`), which would be
    // a document with no name.
    if (o.naming?.() === 'file') {
      if (!c.checked) await newFile(folder);
      return null;
    }
    // Made and opened in the workspace it was asked in, while it is the one open once the host has said you may (1000 C1:
    // newFiles' drafts and documents made here).
    const here = state.scope.value;
    if (!c.checked && !(await mayMake(folder))) return null;
    if (!here.isOpen()) return null;
    const dir = folder ? `${folder}/` : '';
    // Of its folder's template's kind, where a format here offers it (1143); else the usual one.
    const extension = o.newExtension?.(folder)?.toLowerCase();
    const type = typeChoices.value.find((t) => t.titled && t.extension.toLowerCase() === extension) ?? typeChoices.value.find((t) => t.id === newType.value);
    if (!type) return null;
    const path = pathForTitle(`${S.tree.untitledName} ${createdStamp(new Date())} ${freshLetters()}`, type.extension, dir, paths.value);
    tell.reveal(path);
    tell.created(path);
    // Nothing written yet (0097): opened as a draft, its file made when there is first something in it.
    tell.draft(path);
    return path;
  }

  // A new document's title, while it is open; once it is left (shown in no pane), its filename is made from that title.
  // Followed from when it is opened, before the file list has it: left before the list has its title, it is named once
  // it does. The open one's title followed as it is typed; the others' as the list has them (0834: not the whole list
  // made again for each character).
  watch(() => [selected(), o.listed(), o.shown(), selected() ? o.fileOf(selected()!) : undefined] as const, ([selected, , shownNow, file]) => {
    const shown = new Set([...(shownNow ?? []), ...(selected ? [selected] : [])]);
    const left = open && open.path !== selected ? open : null;
    if (selected && (!file || 'title' in file) && named(selected) && !byHand().has(selected)) {
      open = open?.path === selected && open.api === o.api() ? open : { path: selected, title: null, api: o.api() };
      if (file) open.title = file.title ?? null;
    } else if (left || selected !== open?.path) open = null;
    if (left) {
      if (shown.has(left.path)) aside.set(left.path, left.api);
      else if (left.title && paths.value.includes(left.path)) void nameAfterTitle(left);
      else leftUntitled(left.path, left.api);
    }
    // Those still shown in another pane: followed again if worked in, left once no pane shows them.
    for (const [path, api] of aside) {
      if (path === selected || byHand().has(path) || api !== o.api()) aside.delete(path);
      else if (!shown.has(path)) {
        aside.delete(path);
        const listed = o.fileOf(path);
        const title = listed && 'title' in listed ? listed.title : null;
        if (title) void nameAfterTitle({ path, title, api });
        else leftUntitled(path, api);
      }
    }
    // Those left before the list had them with their title: named once it has, unless opened again (then followed as
    // open), renamed by hand, or of another workspace (named when left there).
    for (const [path, w] of waiting) {
      const listed = o.fileOf(path);
      const title = listed && 'title' in listed ? listed.title : null;
      if (path === selected || byHand().has(path) || w.api !== o.api() || Date.now() - w.at > WAIT_MS) waiting.delete(path);
      else if (title) {
        waiting.delete(path);
        void nameAfterTitle({ path, title, api: w.api });
      }
    }
  });

  /**
   * A new document left with no title the list knows of: named once the list has one (one typed just before it was left);
   * taken away, if it was made and nothing is written in it (0682: a title typed and taken away again, its text emptied),
   * as the host finds it, its live text too: it says when something is, and then it is kept.
   */
  function leftUntitled(path: string, api: HostApi) {
    waiting.set(path, { api, at: Date.now() });
    if (!paths.value.includes(path)) return;
    void api.deleteIfUnwritten(path).then((r) => {
      if (r.commit !== null) waiting.delete(path);
    }, () => undefined);
  }

  /**
   * The names new documents are being given, until the file list has them: two left about the same time with one title
   * (one waiting for the list, the other left just then) would otherwise both be given the first name free in a list
   * that has neither yet, and the second refused as taken, left untitled.
   */
  const naming = () => state.scope.value.of(NAMES).naming;

  async function nameAfterTitle(made: { path: string; title: string | null; api: HostApi }) {
    const { path, title } = made;
    // Left for another workspace: it keeps its name for now (this list is the other workspace's), until it is left there.
    if (!title || made.api !== o.api() || byHand().has(path)) return;
    const folder = path.slice(0, path.lastIndexOf('/') + 1);
    const name = path.slice(folder.length);
    const extension = name.slice(name.lastIndexOf('.'));
    const names = naming();
    for (const p of names) if (paths.value.includes(p)) names.delete(p);
    const to = pathForTitle(title, extension, folder, [...paths.value, ...names], path);
    if (to === path || !paths.value.includes(path)) return;
    names.add(to);
    // Left by someone who only reads it (0508): its name is for those who write it to give, and nothing is said.
    if (!(await mayOffer(folder.replace(/\/$/, ''))) || made.api !== o.api()) return void names.delete(to);
    if (!(await act(() => made.api.renameFile(path, to), selected()))) names.delete(to);
  }

  /** The place New document after… (1115) asked for, while its dialog is open: right after `name` in its folder. */
  let placeAfter: { folder: string; name: string } | null = null;

  // New file…, from a menu: the kind chosen, and a document's title or a file's name (NewFileDialog).
  async function newFile(folder: string, after: string | null = null) {
    if (!(await mayMake(folder))) return;
    placeAfter = after === null ? null : { folder, name: after };
    creating.value = folder ? `${folder}/` : '';
  }

  /** What is in a folder ('' the top), as the file list has it: its names in the order shown. */
  function namesIn(folder: string): string[] {
    let dir: Folder<TreeFile> | undefined = buildTree(o.files().filter((f) => !f.of), (f) => o.orders()?.[f] ?? null, o.folderText);
    for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
    return dir?.children.map((c) => c.name) ?? [];
  }

  /** New document after… (1115): one made beside a document, right after it. One with documents in it is its folder (0147), so after that. */
  function newAfter(path: string) {
    const folder = folderOf(path);
    const own = folder && !namesIn(folder).includes(nameOf(path));
    void newFile(own ? folderOf(folder) : folder, nameOf(own ? folder : path));
  }
  async function made(file: { path: string; type: string; title: string | null }): Promise<boolean> {
    creating.value = null;
    const type = o.registry().get(file.type);
    // Named or titled, it has something in it: written at once (a draft is for a document with nothing yet: 0097).
    // A document named by its file (0878, 0877): nothing written in it for its title.
    const titled = type?.header?.title;
    const content = file.title && titled && o.naming?.() !== 'file' ? titled.write('', file.title) : '';
    tell.reveal(file.path);
    const said = S.fileUndo.newFile(file.title || nameOf(file.path));
    const at = placeAfter?.folder === folderOf(file.path) ? placeAfter : null;
    const before = ordersOf(at ? [at.folder] : []);
    const api = o.api();
    if (!(await act(async () => {
      await api.createFile(file.path, content);
      if (!at) return;
      const names = namesIn(at.folder).filter((n) => n !== nameOf(file.path));
      await api.setOrder(at.folder, placeName(names, nameOf(file.path), names[names.indexOf(at.name) + 1] ?? null));
    }, file.path))) return false;
    const step = madeStep(said, file.path, false);
    undoing.push(at ? together(() => said, [step, orderStep(said, at.folder, before)]) : step);
    return true;
  }

  /**
   * A document made by its title (1108: Return in the search built in above the files, nothing found), in `folder`:
   * named after it as New file… names one, opened with the cursor in its text. One there by that name already (its case
   * aside), opened instead. Whether it is open.
   */
  async function createNamed(typed: string, folder: string): Promise<boolean> {
    const title = typed.replace(/\s+/g, ' ').trim();
    const type = typeChoices.value.find((t) => t.id === newType.value);
    if (!title || !type) return false;
    const dir = folder ? `${folder}/` : '';
    const path = o.naming?.() === 'file' ? dir + noteFileName(title, type.extension) : pathForTitle(title, type.extension, dir, paths.value);
    const there = paths.value.find((p) => p.toLowerCase() === path.toLowerCase());
    if (there) {
      state.select(there);
      return true;
    }
    const here = state.scope.value;
    if (!(await mayMake(folder)) || !here.isOpen()) return false;
    if (!(await made({ path, type: type.id, title }))) return false;
    if (here.isOpen()) tell.created(path);
    return true;
  }

  /** Whether New private file's (and folder's) notice was asked not to be shown again on this device (0687). */
  const PRIVATE_NOTICE_SEEN = 'kuraa.privateFileNoticeSeen';

  /**
   * What is private said before it is made (0687): anyone but the owner is told, until they ask not to be, that the owner
   * can still open it, and whether the servers can (0938). Sealed (0073, step 5), nothing is said where it is theirs
   * alone: only where the owner reads everything by its rule. Whether to go on.
   */
  async function toldOfPrivate(): Promise<boolean> {
    const store = browserStorage().local;
    const sealed = o.sealed();
    if (o.youOwn() || (sealed && !sealed.ownerReads) || store.get(PRIVATE_NOTICE_SEEN) === '1') return true;
    const said = await askConfirmChecked(sealed ? S.readers.privateNoticeOwnerReads : o.privateSealed() ? S.readers.privateNoticeEncrypted : S.readers.privateNotice, S.readers.privateCreate, S.readers.privateDontShow);
    if (said.yes && said.checked) store.set(PRIVATE_NOTICE_SEEN, '1');
    return said.yes;
  }

  /**
   * New private file (0687): a document of the default kind, in `folder`, made at once into a space its maker alone
   * reads (the host's `private`), so nothing of it, not even its name, reaches the others. Who reads it is said beside it
   * after, as always.
   */
  async function newPrivate(folder: string) {
    const here = state.scope.value;
    if (!(await mayMake(folder))) return;
    if (!(await toldOfPrivate())) return;
    const type = typeChoices.value.find((t) => t.id === newType.value);
    // Made in the workspace it was asked in, where it is still the one open once you have answered (1000 C1).
    if (!type || !here.isOpen()) return;
    const path = pathForTitle(`${S.tree.untitledName} ${createdStamp(new Date())} ${freshLetters()}`, type.extension, folder ? `${folder}/` : '', paths.value);
    tell.reveal(path);
    if (await act(() => o.api().createFile(path, '', { private: true }), path)) {
      undoing.push(madeStep(S.fileUndo.newFile(nameOf(path)), path, false));
      // Opened, with the cursor in it, in its own workspace only (1000 C1).
      if (here.isOpen()) tell.created(path);
    }
  }

  /** A new folder, its name asked; `private` (1111), what is made in it read by its maker alone, as New private file's is. */
  async function newFolder(inside?: string, made: { private?: boolean } = {}) {
    const at = inside?.replace(/\/+$/, '');
    const base = at !== undefined ? (at ? `${at}/` : '') : folderHere();
    const here = state.scope.value;
    if (!(await mayMake(base.replace(/\/+$/, '')))) return;
    if (made.private && !(await toldOfPrivate())) return;
    const path = (await askText(made.private ? S.tree.newPrivateFolder : S.tree.newFolder, `${base}new-folder`, S.common.create))?.trim().replace(/\/+$/, '');
    // Answered where it was asked only (1000 R6): not made in another workspace chosen meanwhile.
    if (!path || !here.isOpen()) return;
    tell.reveal(`${path}/`);
    if (await act(() => o.api().createFolder(path, made), selected())) undoing.push(madeStep(S.fileUndo.newFolder(nameOf(path)), path, true));
  }

  // Renaming: a document's title and filename together; any other file's name (or path).
  async function renameFile(from: string) {
    const file = o.files().find((f) => f.path === from);
    // A file of a kind kuraa opens: its title (for a document), its name, and its kind.
    if (file?.type && typeChoices.value.some((t) => t.id === file.type)) {
      renaming.value = file;
      return;
    }
    const here = state.scope.value;
    const to = (await askText(S.tree.renameTo, from, S.common.rename))?.trim();
    if (!to || to === from || !here.isOpen()) return;
    const said = renameSaid(from, to);
    const before = ordersOf([folderOf(from), folderOf(to)]);
    if (await act(() => o.api().renameFile(from, to), selected() === from ? to : selected())) undoing.push(renameStep(said, from, to, [], before));
  }

  async function renamed(change: { to: string; title?: string }) {
    const file = renaming.value!;
    renaming.value = null;
    // Named by hand: no longer named after its title when it is left.
    byHand().add(change.to);
    if (open?.path === file.path) open = null;
    const title = change.title !== undefined && change.title !== file.title ? change.title : undefined;
    if (change.to === file.path && title === undefined) return;
    const said = renameSaid(file.path, change.to);
    const before = ordersOf([folderOf(file.path), folderOf(change.to)]);
    const back = title !== undefined ? (file.title ?? undefined) : undefined;
    if (await act(() => o.api().renameFile(file.path, change.to, title), selected() === file.path ? change.to : selected())) {
      // A title given where there was none: no title to give back, so only a change of name is undone.
      if (change.to !== file.path || back !== undefined) undoing.push(renameStep(said, file.path, change.to, [back, title], before));
    }
  }

  /**
   * A file named in its row (double-click, 0310): a document's title, its filename following it where it followed the
   * title before (or is still the name New file gave it); any other file's name, in the folder it is in. Its path then;
   * null where it cannot be, the error shown.
   */
  async function renameInPlace(path: string, typed: string): Promise<string | null> {
    const file = o.files().find((f) => f.path === path);
    if (!file) return null;
    const folder = path.slice(0, path.lastIndexOf('/') + 1);
    const name = path.slice(folder.length);
    const type = file.type ? typeChoices.value.find((t) => t.id === file.type) : undefined;
    const fail = (text: string) => {
      tell.error(new Error(text));
      return null;
    };
    const renamed = async (to: string, title?: string) => {
      const said = renameSaid(path, to);
      const before = ordersOf([folder.replace(/\/$/, '')]);
      const back = title !== undefined ? (file.title ?? undefined) : undefined;
      if (!(await act(() => o.api().renameFile(path, to, title), selected() === path ? to : selected()))) return null;
      if (to !== path || back !== undefined) undoing.push(renameStep(said, path, to, [back, title], before));
      return to;
    };
    if (type?.titled && o.naming?.() === 'file') {
      // Named by its file (0878, 0877): its title is its file's name, as the notes app renames a note.
      const title = typed.replace(/\s+/g, ' ').trim();
      if (!title) return fail(S.rename.needsTitle);
      const to = folder + noteFileName(title, name.slice(name.lastIndexOf('.')));
      if (to === path) return path;
      if (paths.value.some((p) => p !== path && p.toLowerCase() === to.toLowerCase())) return fail(S.rename.exists(to));
      byHand().add(to);
      if (open?.path === path) open = null;
      return renamed(to);
    }
    if (type?.titled) {
      const title = typed.replace(/\s+/g, ' ').trim();
      if (!title) return fail(S.rename.needsTitle);
      if (title === file.title) return path;
      const extension = name.slice(name.lastIndexOf('.'));
      const follows = named(path) || (!!file.title && pathForTitle(file.title, extension, folder, paths.value, path) === path);
      const to = follows ? pathForTitle(title, extension, folder, paths.value, path) : path;
      byHand().add(to);
      if (open?.path === path) open = null;
      return renamed(to, title);
    }
    const n = typed.trim();
    if (!n) return fail(S.rename.needsName);
    if (n.includes('/')) return fail(S.rename.noSlash);
    const to = folder + n;
    if (to === path) return path;
    if (paths.value.some((p) => p !== path && p.toLowerCase() === to.toLowerCase())) return fail(S.rename.exists(to));
    return renamed(to);
  }

  /** Rename (or move, if the path's folder changes) a folder with everything in it. */
  async function renameFolder(from: string) {
    const here = state.scope.value;
    const to = (await askText(S.tree.renameFolderTo, from, S.common.rename))?.trim().replace(/\/+$/, '');
    if (!to || to === from || !here.isOpen()) return;
    // The open file follows if it is inside.
    const was = selected();
    const follow = was?.startsWith(`${from}/`) ? to + was.slice(from.length) : was;
    const said = renameSaid(from, to);
    const before = ordersOf([folderOf(from), folderOf(to)]);
    try {
      await o.api().renameFile(from, to);
      if (!here.isOpen()) return;
      tell.reveal(`${to}/`, `${from}/`);
      changed(was, follow);
      undoing.push(renameStep(said, from, to, [], before));
    } catch (e) {
      if (here.isOpen()) tell.error(e);
    }
  }

  /** Rename a file, or a folder (its path ending in `/`). */
  function rename(path: string) {
    if (path.endsWith('/')) void renameFolder(path.replace(/\/+$/, ''));
    else void renameFile(path);
  }

  /** Delete a file, at once (0397): not asked first, but said, with Undo, as ⌘Z undoes it too. */
  async function remove(path: string) {
    if (path.endsWith('/')) return removeFolder(path.replace(/\/+$/, ''));
    await deleted(path, labelOf(path), false);
  }

  /**
   * Delete a folder and what is in it (others' own files in it stay, theirs: the host's), asked first: it may hold much.
   * The open file goes if it was in it.
   */
  async function removeFolder(folder: string) {
    const inside = o.files().filter((f) => f.path.startsWith(`${folder}/`)).length;
    const here = state.scope.value;
    if (await askConfirm(S.tree.deleteFolderAsk(nameOf(folder), inside), S.common.delete, true) && here.isOpen()) await deleted(folder, nameOf(folder), true);
  }

  /**
   * Several chosen together deleted (0989): those inside a folder chosen go with it, not on their own. Asked once where a
   * folder is among them or they are many (as 0821 counts many); else at once, as one file is. Each deleted as one is,
   * in turn; one that fails stops the rest, those deleted staying so. Said once, and undone together.
   */
  async function removeAll(paths: string[]) {
    const outer = outermost(paths);
    if (outer.length === 1) return remove(paths.find((p) => p.replace(/\/+$/, '') === outer[0])!);
    const folders = new Set(outer.filter((p) => paths.includes(`${p}/`) || o.files().some((f) => f.path.startsWith(`${p}/`))));
    const files = outer.reduce((n, p) => n + (folders.has(p) ? o.files().filter((f) => f.path.startsWith(`${p}/`)).length : 1), 0);
    const here = state.scope.value;
    if ((folders.size || files > MANY_AT_ONCE) && !(await askConfirm(S.tree.deleteSeveralAsk(outer.length, files), S.common.delete, true))) return;
    // Each deleted in the workspace it was asked in, though another is chosen meanwhile; said, and kept to undo, only
    // while it is still the one open (1000 R6).
    if (!here.isOpen()) return;
    const api = o.api();
    const was = selected();
    const gone = outer.some(isIn);
    const steps: FileStep[] = [];
    let done = 0;
    let failed = false;
    for (const path of outer) {
      if (here.isOpen()) tell.removing(path);
      try {
        const held = (await api.deleteFile(path)).undo;
        done++;
        if (held) steps.push(deletedStep(S.fileUndo.delete(nameOf(path)), path, folders.has(path), held, api));
      } catch (e) {
        if (here.isOpen()) tell.error(e);
        failed = true;
        break;
      }
    }
    if (!here.isOpen()) return;
    changed(was, gone ? null : undefined);
    if (failed) tell.changed();
    if (!done) return;
    const step = steps.length ? together(S.fileUndo.deleteSeveral, steps) : null;
    if (step) undoing.push(step);
    if (failed) return;
    tell.say({
      kind: 'info',
      text: S.fileUndo.deletedSeveral(done),
      ...(step ? {
        fades: true,
        holds: true,
        actions: [{ label: S.fileUndo.undo, run: () => void (undoing.isLast(step) && undo()), testid: 'notice-undo' }],
      } : {}),
    });
  }

  /** The file view's Delete (its key): the rows chosen with it, where it is one of them (0989); else that row. */
  async function removeChosen(path: string) {
    const together = chosenWith(path);
    return together ? removeAll(together) : remove(path);
  }

  /** Delete a file or folder, and say so, with Undo where the host held what it took (0397). */
  async function deleted(path: string, name: string, folder: boolean): Promise<void> {
    const was = selected();
    const gone = isIn(path);
    const here = state.scope.value;
    let held: string | null | undefined;
    // Gone from the list at once, while the host deletes it (a large folder takes a while); back where that fails.
    tell.removing(path);
    try {
      held = (await o.api().deleteFile(path)).undo;
    } catch (e) {
      if (!here.isOpen()) return;
      tell.error(e);
      tell.changed();
      return;
    }
    // Answered after another workspace was chosen: deleted there, nothing said or kept to undo here (1000 R6).
    if (!here.isOpen()) return;
    changed(was, gone ? null : undefined);
    // Not held (the repository's folder on another disk): gone, as before undo, and only in the history now.
    if (!held) return tell.say({ kind: 'info', text: S.fileUndo.deleted(name) });
    const step = deletedStep(S.fileUndo.delete(name), path, folder, held);
    undoing.push(step);
    tell.say({
      kind: 'info',
      text: S.fileUndo.deleted(name),
      fades: true,
      holds: true,
      // That delete's, while it is still the last thing done: after another, ⌘Z goes through them in turn.
      actions: [{ label: S.fileUndo.undo, run: () => void (undoing.isLast(step) && undo()), testid: 'notice-undo' }],
    });
  }

  /**
   * Put a file or folder in a folder ('' the top) at a place (0093): moved
   * there if it is elsewhere, and the folder's order made `names`. Whether it was.
   */
  async function place(from: string, folder: string, names: string[], push: Push): Promise<boolean> {
    from = from.replace(/\/+$/, '');
    folder = folder.replace(/\/+$/, '');
    const moving = folderOf(from) !== folder;
    if (moving && !canMove(from, folder)) return false;
    const to = `${folder ? `${folder}/` : ''}${nameOf(from)}`;
    const was = selected();
    const follow = was === from ? to : was?.startsWith(`${from}/`) ? to + was.slice(from.length) : was;
    if (moving && folder) tell.reveal(`${folder}/`);
    const said = moving ? renameSaid(from, to) : S.fileUndo.arrange(folder && nameOf(folder));
    const before = ordersOf([folderOf(from), folder]);
    // Both asked of the workspace it was asked in; what follows done only while it is still the one open (1000 R6).
    const api = o.api();
    const here = state.scope.value;
    let moved = false;
    try {
      if (moving) {
        await api.renameFile(from, to);
        moved = true;
      }
      await api.setOrder(folder, names);
      if (!here.isOpen()) return false;
      changed(was, follow);
      push(moving ? renameStep(said, from, to, [], before) : orderStep(said, folder, before));
      return true;
    } catch (e) {
      if (!here.isOpen()) return false;
      if (moved) {
        changed(was, follow);
        push(renameStep(said, from, to, [], before));
      }
      tell.error(e);
      return false;
    }
  }

  /** A folder's order forgotten (0093): by name again. */
  async function sortByName(folder: string) {
    folder = folder.replace(/\/+$/, '');
    const before = ordersOf([folder]);
    if (await act(() => o.api().setOrder(folder, []), selected())) undoing.push(orderStep(S.fileUndo.arrange(folder && nameOf(folder)), folder, before));
  }

  /** Whether a file or folder may be moved into a folder ('' the top): not into itself, nor where it is. */
  const canMove = (from: string, folder: string) => !!from && from !== folder && !folder.startsWith(`${from}/`) && folderOf(from) !== folder;

  /** Move to… (0312): its dialog asked for, for one file or folder. */
  function moveTo(from: string) {
    moving.value = { from: [from], name: labelOf(from) };
  }
  /** Move to… for several chosen together (0150): those inside a folder chosen go with it, not on their own. */
  function moveAllTo(from: string[]) {
    const outer = outermost(from);
    if (outer.length === 1) return moveTo(outer[0]!);
    moving.value = { from: outer, name: '' };
  }
  function movedTo(folder: string, workspace?: string) {
    const { from, name } = moving.value!;
    moving.value = null;
    if (!workspace) void moveAll(from, folder);
    else if (from.length > 1) void moveAllAcross(from, workspace, folder);
    else void moveAcross(from[0]!, name, workspace, folder);
  }

  /**
   * The rows chosen together (0150) that a menu asked for on `path` (a folder's ending in `/`) is for: all of them, where
   * it is one of two or more; else none, and the menu is that row's alone. Chosen in navigation, or in the view the menu
   * was asked for in, where that says so (1117).
   */
  function chosenWith(path: string, chosen: readonly string[] | null | undefined = o.chosen()): string[] | null {
    return chosen && chosen.length > 1 && chosen.includes(path) ? [...chosen] : null;
  }

  /**
   * Several chosen together moved into another of the host's workspaces (0393): each checked there before any goes, so
   * one refused (a name taken there) moves none. Said as one is.
   */
  async function moveAllAcross(from: string[], id: string, folder: string): Promise<void> {
    const elsewhere = o.elsewhere();
    if (!elsewhere) return;
    const was = selected();
    const went = from.some((f) => was === f || !!was?.startsWith(`${f}/`));
    const here = state.scope.value;
    try {
      const r = await elsewhere.moveAll(from, id, folder);
      if (!here.isOpen()) return;
      const where = elsewhere.workspaces.find((w) => w.id === id)?.name ?? '';
      tell.notice(S.moveTo.movedSeveral(r.paths.length, where) + (r.left.length ? S.moveTo.linksLeft(r.left) : '') + (r.stayed.length ? S.moveTo.othersStayed(r.stayed.length) : '') + arrived(r.notes));
      changed(was, went ? null : undefined);
    } catch (e) {
      if (!here.isOpen()) return;
      tell.error(e);
      // Cut off part way, some may have gone: the list as it is now.
      changed(was);
    }
  }

  /** Steps done together (several deleted or moved at once), undone together (fileUndo.ts). */
  const together = (say: (n: number) => string, steps: FileStep[]) => togetherStep(say, steps, S.fileUndo.notUndone);

  /**
   * Several chosen together moved into a folder ('' the top) of this workspace, as each would be (a rename): refused
   * before any is moved where two have one name, or a name is taken there; those already there stay, unless the folder is
   * given an order they are in too (`names`, 1118: dropped between its rows). Undone together. Whether all of it was done.
   */
  const moveAll = (from: readonly string[], folder: string, names?: readonly string[]) => undoing.during((push) => moveEach(from, folder, names, push));
  async function moveEach(from: readonly string[], folder: string, names: readonly string[] | undefined, push: Push): Promise<boolean> {
    folder = folder.replace(/\/+$/, '');
    if (from.length === 1) return names ? place(from[0]!, folder, [...names], push) : move(from[0]!, folder, push);
    const going = from.filter((f) => canMove(f, folder));
    if (!going.length) return names && from.length ? place(from[0]!, folder, [...names], push) : false;
    const to = (f: string) => `${folder ? `${folder}/` : ''}${nameOf(f)}`;
    const taken = (p: string) => paths.value.some((q) => q.toLowerCase() === p.toLowerCase() || q.toLowerCase().startsWith(`${p.toLowerCase()}/`));
    const given = new Set<string>();
    for (const f of going) {
      const dest = to(f).toLowerCase();
      if (given.has(dest) || taken(dest)) {
        tell.error(new Error(S.moveTo.nameTaken(nameOf(f))));
        return false;
      }
      given.add(dest);
    }
    if (folder) tell.reveal(`${folder}/`);
    const was = selected();
    let follow = was;
    const before = ordersOf([...going.map(folderOf), folder]);
    const done: FileStep[] = [];
    const left: string[] = [];
    let all = false;
    // Each moved in the workspace it was asked in, though another is chosen meanwhile; said, and kept to undo, only while
    // it is still the one open (1000 R6).
    const api = o.api();
    const here = state.scope.value;
    try {
      for (const f of going) {
        // References in others' documents not this person's to write again (0109), as for one.
        const r = (await api.renameFile(f, to(f))) as { left?: unknown } | undefined;
        if (Array.isArray(r?.left)) left.push(...(r.left as string[]));
        if (follow === f || follow?.startsWith(`${f}/`)) follow = to(f) + follow.slice(f.length);
        done.push(renameStep(renameSaid(f, to(f)), f, to(f), [], new Map()));
      }
      if (names) await api.setOrder(folder, [...names]);
      all = true;
    } catch (e) {
      if (here.isOpen()) tell.error(e);
    }
    if (!here.isOpen()) return false;
    if (left.length) tell.notice(S.tree.referencesLeft([...new Set(left)]));
    changed(was, follow);
    if (done.length) push(withOrders(done.length === 1 ? done[0]! : together(S.fileUndo.moveSeveral, done), before));
    return all;
  }

  /** What the components of the workspace moved into did as it arrived (0798: codes brought), each a sentence after the note. */
  const arrived = (notes: string[] | undefined) => (notes ?? []).map((n) => ` ${n}`).join('');

  /**
   * Move a file or folder into a folder of another of the host's workspaces (0393): said where it went, and what it left
   * behind here (documents linking to it, others' files beside it). The open file, if it went, is open here no more.
   */
  async function moveAcross(from: string, name: string, id: string, folder: string): Promise<void> {
    const elsewhere = o.elsewhere();
    if (!elsewhere) return;
    const was = selected();
    const went = was === from || !!was?.startsWith(`${from}/`);
    const here = state.scope.value;
    try {
      const r = await elsewhere.move(from, id, folder);
      if (!here.isOpen()) return;
      const where = elsewhere.workspaces.find((w) => w.id === id)?.name ?? '';
      // Said in passing, and fading, when nothing was left behind; kept until dismissed when something was.
      const behind = (r.left.length ? S.moveTo.linksLeft(r.left) : '') + (r.stayed.length ? S.moveTo.othersStayed(r.stayed.length) : '');
      tell.say({ kind: behind ? 'warn' : 'info', text: S.moveTo.moved(name, where) + behind + arrived(r.notes) });
      changed(was, went ? null : undefined);
    } catch (e) {
      if (here.isOpen()) tell.error(e);
    }
  }

  /** Move a file or folder into a folder ('' for the top): a rename, saved as everything is. */
  async function move(from: string, folder: string, push: Push): Promise<boolean> {
    from = from.replace(/\/+$/, '');
    folder = folder.replace(/\/+$/, '');
    if (!canMove(from, folder)) return false;
    const to = `${folder ? `${folder}/` : ''}${from.slice(from.lastIndexOf('/') + 1)}`;
    // The open file follows: itself moved, or inside a folder that moved.
    const was = selected();
    const follow = was === from ? to : was?.startsWith(`${from}/`) ? to + was.slice(from.length) : was;
    if (folder) tell.reveal(`${folder}/`);
    const said = renameSaid(from, to);
    const before = ordersOf([folderOf(from), folder]);
    if (!(await act(() => o.api().renameFile(from, to), follow))) return false;
    push(renameStep(said, from, to, [], before));
    return true;
  }

  /**
   * Files and folders copied into a folder ('' the top) of this workspace (1111), shown there, what is open left open:
   * where each copy is; none where they could not be, once that is said. Undone together.
   */
  async function copyInto(from: string[], folder: string): Promise<string[]> {
    folder = folder.replace(/\/+$/, '');
    const here = state.scope.value;
    if (!from.length || !(await mayMake(folder)) || !here.isOpen()) return [];
    try {
      const { copies } = await o.api().copyFiles(from, folder);
      if (!here.isOpen()) return [];
      const steps = copies.map((c) => madeStep(S.fileUndo.copy(nameOf(c.path)), c.path, c.folder));
      changed(selected());
      for (const c of copies) tell.reveal(c.folder ? `${c.path}/` : c.path);
      undoing.push(steps.length === 1 ? steps[0]! : together(S.fileUndo.copySeveral, steps));
      return copies.map((c) => c.path);
    } catch (e) {
      if (here.isOpen()) tell.error(e);
      return [];
    }
  }

  /** A file, a folder or the workspace ('') shown in this computer's file manager (0768). */
  function reveal(path: string) {
    o.api().reveal(path).catch((e: unknown) => tell.error(e));
  }

  // The menus: a file has what is done to that file (opening it is a click); a
  // folder or the top level, what goes in it. ＋ is the top level's, with what the
  // views add.
  function menuItems(path: string, plus = false, may = true, chosen?: readonly string[]): ContextItem[] {
    const kind = path === '' ? 'top' : path.endsWith('/') ? 'folder' : 'file';
    const together = chosenWith(path, chosen);
    if (kind === 'file') {
      const file = o.files().find((f) => f.path === path);
      // In groups (0192): where to open it; what features do with it as a thing in the tree (New document inside, Merge
      // with next, …); renaming and deleting it; its settings.
      const groups: ContextItem[][] = [
        // The ways that fit the window now (1016): a tab of its own (⌘-click), a pane beside (⌥-click), a window, a
        // peek over the page (0490); opening it here is a click.
        file?.type ? o.ways().filter((w) => w.in !== 'here').map((w) => ({ label: w.menu, run: () => tell.open(path, w.in), testid: `context:open-${w.in === 'tab' ? 'in-tab' : w.in === 'beside' ? 'to-side' : w.in}` })) : [],
        // Where it is on this computer (0768): a file there already, not a new document with nothing in it yet (0097).
        o.reveals() && file ? [{ label: showInLabel(), run: () => reveal(path), testid: 'context:reveal' }] : [],
        file && o.openIn?.offers(path) ? [{ label: S.openIn.menu, run: () => o.openIn!.open(path), testid: 'context:open-in' }] : [],
        [
          // Right after it in its folder (1115); not where the newest are listed first (1108), which have no order of their own.
          ...(file?.type && !together && state.workspace.value?.parameters?.order !== 'newest' ? [{ label: S.tree.newAfter, run: () => newAfter(path), testid: 'context:new-after' }] : []),
          ...(o.featureItems?.(path, together ?? undefined) ?? []).map((item) => ({ ...item })),
        ],
        [
          { label: S.common.renameEllipsis, run: () => void renameFile(path), testid: 'context:rename' },
          // On a row chosen with others (0150): all of them.
          together
            ? { label: S.tree.moveSeveralTo(together.length), run: () => moveAllTo(together), testid: 'context:move-to' }
            : { label: S.tree.moveTo, run: () => moveTo(path), testid: 'context:move-to' },
          together
            ? { label: S.tree.deleteSeveral(together.length), run: () => void removeAll(together), danger: true, testid: 'context:delete' }
            : { label: S.common.delete, run: () => void remove(path), danger: true, testid: 'context:delete' },
        ],
        [
          // Every file's settings (0766): its fields, wherever it keeps them (a header, an Office file's properties, beside
          // it), and in a shared workspace its permissions, said there with Change… (0646, 0691): not a menu item of their own.
          { label: S.tree.documentSettings, run: () => tell.documentSettings(path), testid: 'context:document-settings' },
        ],
      ];
      return groups.filter((g) => g.length).flatMap((g, n) => g.map((item, i) => ({ ...item, divided: n > 0 && i === 0 })));
    }
    const folder = path.replace(/\/+$/, '');
    const where = kind === 'folder' ? S.tree.inFolder(folder.slice(folder.lastIndexOf('/') + 1)) : '';
    // What components add to this folder's menu (the top level's as the folder `/`), made once: a component's item that
    // adds files from the device (0571: Import…) takes the place of the core's Add files….
    const featured = o.featureItems?.(kind === 'folder' ? `${folder}/` : '/') ?? [];
    const addsFiles = featured.some((i) => i.addsFiles);
    return [
      // Where you may make a file (0508): from a menu, its kind chosen first (the dialog: a title, or a file's name); ＋
      // itself and a folder's ＋ make a document at once (0097). Each asks again as it is chosen, the rules perhaps changed.
      ...(may ? [
        { label: S.tree.newFileMenu(where), run: () => void newFile(folder), testid: 'context:new-file' },
        // Read by you alone (0687), where others share the workspace.
        ...(o.shared() ? [{ label: S.tree.newPrivateMenu(where), run: () => void newPrivate(folder), testid: 'context:new-private-file' }] : []),
        { label: S.tree.newFolderMenu(where), run: () => void newFolder(folder), testid: 'context:new-folder' },
        ...(o.shared() && o.youAdmin() ? [{ label: S.tree.newPrivateFolderMenu(where), run: () => void newFolder(folder, { private: true }), testid: 'context:new-private-folder' }] : []),
        // Files of their own (0209, 0297), as a drop on the folder adds them: where no component's item does it (0571).
        ...(addsFiles ? [] : [{ label: S.tree.addFilesMenu(where), run: () => tell.addFiles(folder), testid: 'context:add-files' }]),
        // Files copied in the Finder (0482, 1154): the system's own Paste, which the page is told of as of any.
        ...(kind === 'folder' && o.pasting?.() ? [{ label: S.tree.paste, run: () => undefined, edit: 'paste' as const, keys: 'Mod-v', testid: 'context:paste' }] : []),
      ] : []),
      // Arranged by hand (0093): back to by name. Not in ＋, which is for making.
      ...(!plus && o.orders()?.[folder] ? [{ label: S.tree.sortByName, run: () => void sortByName(folder), testid: 'context:sort-by-name' }] : []),
      // Where it is on this computer (0768): the folder, or the workspace's own. Not in ＋, which is for making.
      ...(o.reveals() && !plus ? [{ label: showInLabel(), run: () => reveal(folder), testid: kind === 'folder' ? 'context:reveal-folder' : 'context:reveal-workspace' }] : []),
      ...(kind === 'folder' ? [
        ...(o.shared() ? [{ label: S.permissions.menu, run: () => tell.permissions(`${folder}/`), testid: 'context:folder-permissions' }] : []),
        { label: S.common.renameEllipsis, run: () => void renameFolder(folder), testid: 'context:rename-folder' },
        together
          ? { label: S.tree.moveSeveralTo(together.length), run: () => moveAllTo(together), testid: 'context:move-folder-to' }
          : { label: S.tree.moveTo, run: () => moveTo(folder), testid: 'context:move-folder-to' },
        together
          ? { label: S.tree.deleteSeveralEllipsis(together.length), run: () => void removeAll(together), danger: true, testid: 'context:delete-folder' }
          : { label: S.common.deleteEllipsis, run: () => void removeFolder(folder), danger: true, testid: 'context:delete-folder' },
        // What features add to a folder's menu (its path ending in /: 0088's Make a manuscript): what kind of folder it
        // is first (0608), then the rest.
        ...kinds(featured, folder),
        ...grouped(featured.filter((i) => !i.folderKind)),
      ] : []),
    ];
  }

  /** The menu last asked for: one asked for after it, while it waits to hear whether you may make a file, wins. */
  let menuAsked = 0;
  /**
   * The menu for a file, a folder (ending in `/`) or the top level (''), at a point: a folder's or the top's once it is
   * known whether you may make a file there (0508; kept a while, so at once after the first).
   */
  async function fileMenu(path: string, at: { x: number; y: number }, together?: readonly string[]) {
    const asked = ++menuAsked;
    const may = path === '' || path.endsWith('/') ? await mayOffer(path.replace(/\/+$/, '')) : true;
    if (asked !== menuAsked) return;
    menu.value = { x: at.x, y: at.y, path, may, ...(together ? { together } : {}) };
    // Nothing left to offer (the top level, for one who only reads): no empty menu.
    if (!menuList.value.length) menu.value = null;
    else if (may && path.endsWith('/')) o.pasting?.()?.(path.replace(/\/+$/, ''));
  }

  /**
   * The open menu's items, made again as what they come from changes while it is open: a menu opened as the page opens,
   * before the host has said which components are on, gains theirs (Import…) when it has.
   */
  const menuList = computed((): ContextItem[] => {
    const m = menu.value;
    if (!m) return [];
    // ＋'s: what the views add too (Settings is in the strip, 0186).
    // Navigation's items first (0568: its views), apart from the core's.
    if (m.plus) {
      const first = (m.first ?? []).map((i): ContextItem => ({ label: i.label, run: i.run, checked: i.checked, disabled: i.disabled, divided: i.divided, testid: i.testid }));
      const own = [...menuItems('', true, m.may), ...topItems()];
      return [...first, ...own.map((i, n) => (n === 0 && first.length ? { ...i, divided: true } : i))];
    }
    // The top level's: what the views add to ＋ too (0097: ＋ itself makes a document at once), and what features add for it (as the folder `/`: 0116).
    return [...menuItems(m.path, false, m.may, m.together), ...(m.path === '' ? topItems() : [])];
  });

  /**
   * Components' items in a folder's menu, after the core's: those that make something first (0571: Create document set…,
   * Create Kuraa Khaani…, New from template…), then the rest (Import…, Export…), each group under a divider.
   */
  function grouped(items: readonly ContextItem[]): ContextItem[] {
    const making = items.filter((i) => i.makes);
    const rest = items.filter((i) => !i.makes);
    return [making, rest].flatMap((g) => g.map((item, i) => ({ ...item, divided: i === 0 })));
  }

  /**
   * Components' items that make a folder one of a kind (0608: a document set, a templates folder, a Khaani project) or an
   * ordinary one again, under a divider of their own: a folder of a kind already offered only its way back (each kind it
   * is, should two have taken it), one of a kind by the folder it is in nothing (1149), an ordinary one every kind.
   */
  function kinds(items: readonly ContextItem[], folder: string): ContextItem[] {
    const unmake = items.filter((i) => i.folderKind === 'unmake');
    const shown = unmake.length || o.ofKind?.(folder) ? unmake : items.filter((i) => i.folderKind === 'make');
    return shown.map((item, i) => ({ ...item, divided: i === 0 }));
  }

  /** What views add to ＋ and features add for the top level (as the folder `/`: Import…, Export…), after the core's. */
  function topItems(): ContextItem[] {
    const views = (o.newItems?.() ?? []).map((i): ContextItem => ({ label: i.label, run: i.run, testid: i.testid, divided: false }));
    return [...views.map((i, n) => ({ ...i, divided: n === 0 })), ...grouped(o.featureItems?.('/') ?? [])];
  }

  /** ＋'s menu (decision 0086; ▾ beside it, 0156): the top level's, a new file or folder, and what the views add, under the button. Settings is not in it (0186): the layout has its own button for it. */
  let plusAt: HTMLElement | null = null;
  /** ＋'s menu was just closed by pressing ＋ itself: the click that follows only closed it. */
  let closedByPlus = false;
  async function newMenu(at: HTMLElement, first?: WindowMenuItem[]) {
    if (closedByPlus) {
      closedByPlus = false;
      return;
    }
    plusAt = at;
    const asked = ++menuAsked;
    const may = await mayOffer('');
    const box = at.getBoundingClientRect();
    if (asked === menuAsked) menu.value = { x: box.left, y: box.bottom + 2, path: '', plus: true, may, first };
  }
  function menuClosed(outside?: Event) {
    closedByPlus = !!menu.value?.plus && !!outside && !!plusAt?.contains(outside.target as Node);
    menu.value = null;
  }
  /** Whether ＋'s menu is open (for its button's aria-expanded). */
  const newMenuOpen = computed(() => !!menu.value?.plus);

  return {
    create,
    createNamed,
    newFolder,
    rename,
    renameInPlace,
    copyInto,
    remove,
    removeChosen,
    moveAll,
    sortByName,
    fileMenu,
    fieldsSet: (path, was) => undoing.push(fieldsStep(path, was)),
    newMenu,
    newMenuOpen,
    undo,
    menuList,
    menuClosed,
    made,
    renamed,
    movedTo,
    stop: () => (live = false),
  };
}

/** The file actions as the window has them (`useFileOps`): those of the workspace open, none while none is. */
export interface FileOps extends Omit<FileOperations, 'stop'> {
  /** Whether there are file actions now: a workspace is open, and its page drawn. */
  live: Readonly<Ref<boolean>>;
  /** What the dialogs and the menus are drawn from (FileActions.vue). */
  dialogs: FileDialogs;
}

/**
 * The window's file actions (App.vue's), given to the shared state (`fileOps`): made as a workspace opens, once its page
 * is drawn, and let go of as it closes, with what they kept (undo, new documents followed) and their dialogs; what is
 * still on its way then said to nobody. While none is open, each does nothing, answering null or false where it answers.
 */
export function useFileOps(o: FileOpsOptions): FileOps {
  const state = useShellState();
  const d = fileDialogs(o);
  const now = shallowRef<FileOperations | null>(null);
  let scope: EffectScope | null = null;
  function end() {
    now.value?.stop();
    scope?.stop();
    scope = null;
    now.value = null;
    d.menu.value = null;
    d.creating.value = null;
    d.renaming.value = null;
    d.moving.value = null;
    d.ownFiles.value = null;
  }
  // As the workspace's page is drawn (after it opens), as they were made by the component it drew; let go of before.
  watch(state.ready, (ready) => {
    if (ready && !now.value) {
      scope = effectScope(true);
      now.value = scope.run(() => fileOperations(o, d, state))!;
    }
  }, { immediate: true, flush: 'post' });
  watch(state.ready, (ready) => {
    if (!ready) end();
  });
  onScopeDispose(end);
  const ops: FileOps = {
    live: computed(() => !!now.value),
    dialogs: d,
    create: (folder, c) => now.value?.create(folder, c) ?? Promise.resolve(null),
    createNamed: (typed, folder) => now.value?.createNamed(typed, folder) ?? Promise.resolve(false),
    newFolder: (inside) => now.value?.newFolder(inside) ?? Promise.resolve(),
    rename: (path) => now.value?.rename(path),
    renameInPlace: (path, typed) => now.value?.renameInPlace(path, typed) ?? Promise.resolve(null),
    copyInto: (from, folder) => now.value?.copyInto(from, folder) ?? Promise.resolve([]),
    remove: (path) => now.value?.remove(path) ?? Promise.resolve(),
    removeChosen: (path) => now.value?.removeChosen(path) ?? Promise.resolve(),
    moveAll: (from, folder, names) => now.value?.moveAll(from, folder, names) ?? Promise.resolve(false),
    sortByName: (folder) => now.value?.sortByName(folder) ?? Promise.resolve(),
    fieldsSet: (path, was) => now.value?.fieldsSet(path, was),
    fileMenu: (path, at, together) => now.value?.fileMenu(path, at, together) ?? Promise.resolve(),
    newMenu: (at, first) => now.value?.newMenu(at, first) ?? Promise.resolve(),
    newMenuOpen: computed(() => !!now.value?.newMenuOpen.value),
    undo: (redo) => now.value?.undo(redo) ?? false,
    menuList: computed(() => now.value?.menuList.value ?? []),
    menuClosed: (outside) => now.value?.menuClosed(outside),
    made: (file) => now.value?.made(file) ?? Promise.resolve(false),
    renamed: (change) => now.value?.renamed(change) ?? Promise.resolve(),
    movedTo: (folder, workspace) => now.value?.movedTo(folder, workspace),
  };
  state.give({ fileOps: () => ops });
  return ops;
}
