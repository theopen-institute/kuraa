// New files from the page (App.vue's): a new document at once, with no file until something is written in it (0097),
// a blank one where nothing is open, the cursor in its text (0303); and files dropped on the file list or chosen by a
// folder's Add files…, added as files of their own (0209, 0297).
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { ShownType } from '@kuraa-writer/kernel';
import { askChoice } from './ask.js';
import { ASK_BYTES, chooseImages, confirmFiles } from './chooseImages.js';
import { fileOf } from './webPlatform.js';
import type { Shell } from './shell.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import type { Notice } from './types.js';
import { scopeKind } from './workspaceScope.js';

/**
 * The new documents of the open workspace (1000 R6): those with no file yet (drafts), those of them asked for, and those
 * made in this page, held by its scope.
 */
const MADE = scopeKind('the new documents made here', () => ({
  drafts: shallowRef(new Set<string>()),
  asked: shallowRef(new Set<string>()),
  here: shallowRef(new Set<string>()),
}));

/** The most a file added to a folder may be (0297), as the host has it: said here before it is sent. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Files added as they are come to this many (or to ASK_BYTES): asked about first (0301, FilesDialog). */
const ASK_FILES = 100;
/** The most files one drop adds (a folder's of thousands is more likely a mistake, or one for Import…). */
const MAX_FILES = 2000;
/** What one request to the host carries at most: a commit's worth (the host takes a little more than a largest file). */
const LOT_BYTES = 40 * 1024 * 1024;
const LOT_FILES = 200;
/** Added files come to this many, or to ASK_BYTES: how far it has come is said as it goes (0853). */
const PROGRESS_FILES = 20;

/**
 * The window's shared state (0635) gives the rest: the host, its files, whether the workspace is open and whether your
 * settings are being edited, the open document, the note, you; the file list asked again and a file opened, late-bound.
 */
export interface NewFilesContext {
  shell: Shell;
  /** What else the active pane shows: a folder in a view, a component's page. */
  mainView: Readonly<Ref<unknown>>;
  mainPage: Readonly<Ref<unknown>>;
  /** The folder shown in the active pane's folder view, if one is. */
  shownFolder: () => string | undefined;
  /** Whether the active pane's file may not be changed by this person (0066): a new document is not made beside it. */
  readOnly: () => boolean;
  /** The shown types on: the one that cleans an image's kind removes its details before it is added (0630). */
  shownTypes: () => readonly ShownType[];
  /** Whether you may make a file in a folder (0508, mayMake.ts): no blank page, and no files added, where you may not. */
  mayMakeIn?: (folder: string) => Promise<boolean>;
  /** A file shown where it is in the file list (navigation's reveal): one dropped that was there already (0678). */
  reveal?: (path: string) => void;
}

/** Gives the window's shared state the new documents with no file yet (drafts). */
export function useNewFiles(ctx: NewFilesContext) {
  const state = useShellState();
  const { api, path, notice, files, ready, editingSettings, person } = state;

  /** A new document, to open with the cursor at the start of its text (0303). */
  const textFocus = ref<string | null>(null);
  /** The open workspace's new documents (1000 R6), by path: none of them another's file of the same path. */
  const made = () => state.scope.value.of(MADE);
  /** Documents made in this page (＋, New file…): this person's to write in before the host has said who may. */
  const madeHere = computed(() => made().here.value);
  function created(p: string) {
    const m = made();
    m.here.value = new Set([...m.here.value, p]);
    textFocus.value = p;
  }

  /**
   * New documents with no file yet (0097), by path: open in the editor, their
   * room empty, their file made by the host when there is first something in
   * them. One left untouched is never written. Gone from here once the file list
   * has the file.
   */
  const drafts = computed(() => made().drafts.value);
  /**
   * The drafts asked for (＋, ⌘N, a folder's New file, the tabs' ＋: 0378), as against the blank page shown where nothing
   * is open: these have a row in the file tree while a pane shows them, so it is seen where they will be.
   */
  const askedDrafts = computed(() => made().asked.value);
  /** Set while the blank page is being made: `create` opens its draft at once, before it returns. */
  let makingBlank = false;
  /** A new document opened (0097), in place of what the active pane shows (0192), the way back kept. */
  function openDraft(p: string, how?: { in: 'tab'; group?: string }) {
    const m = made();
    m.drafts.value = new Set([...m.drafts.value, p]);
    if (!makingBlank) m.asked.value = new Set([...m.asked.value, p]);
    state.select(p, how);
  }
  watch(files, (list) => {
    const m = made();
    if (!m.drafts.value.size) return;
    const listed = new Set(list.map((f) => f.path));
    const left = [...m.drafts.value].filter((p) => !listed.has(p));
    if (left.length !== m.drafts.value.size) {
      m.drafts.value = new Set(left);
      m.asked.value = new Set([...m.asked.value].filter((p) => m.drafts.value.has(p)));
    }
  });
  /**
   * Where ＋ makes a new document (0378): where you are. The folder shown in the active pane's folder view; else the
   * folder of the file it shows, unless that file may not be changed here (its folder likely not either); else the top
   * level (''). ＋'s tooltip names it, and the new document's row is drawn there at once.
   */
  const newDocumentFolder = computed(() => {
    const shown = ctx.shownFolder();
    if (shown !== undefined) return shown.replace(/\/+$/, '');
    const p = path.value;
    if (!p || ctx.readOnly()) return '';
    return p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
  });
  /** ＋ (0097): a new document at once, where you are (0378); the cursor in its text (0303). */
  function newDocument() {
    void state.fileOps().create(newDocumentFolder.value);
  }
  /**
   * A blank page at the top, a new document with no file until something is written in it (0097): no row of its own.
   * None where you may not make a file there (0508: someone who only reads): nothing is open instead.
   */
  async function makeBlank(still: () => boolean = () => true) {
    const here = state.scope.value;
    if (ctx.mayMakeIn && !(await ctx.mayMakeIn(''))) return;
    // Asked of the host first: made only if it is still wanted, in the workspace it was asked of (1000 C1).
    if (!still() || !here.isOpen()) return;
    makingBlank = true;
    try {
      void state.fileOps().create('', { checked: true });
    } finally {
      makingBlank = false;
    }
  }
  /** Nothing open: a blank page. */
  function blankPage() {
    if (path.value && drafts.value.has(path.value)) return;
    void makeBlank();
  }
  /** A document still being made, shown by its title (1016): the pane is not empty, though it has no file yet. */
  const making = computed(() => state.panes.tabOf(state.layout.value.active)?.kind === 'making');
  const nothingOpen = () => ready.value && !path.value && !making.value && !ctx.mainView.value && !ctx.mainPage.value && state.fileOps().live.value && !editingSettings.value;
  watch([ready, path, making, ctx.mainView, ctx.mainPage, state.fileOps().live], () => {
    if (nothingOpen()) void makeBlank(nothingOpen);
  });

  /** An image the dialog can draw, by its type or its name: one to ask about there (which says if it cannot be added). */
  const isDrawn = (f: File) => (f.type.startsWith('image/') ? /^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(f.type) : /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name));
  /** An image of any kind. */
  const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif|heic|heif|tiff?|bmp)$/i.test(f.name);
  /**
   * Files dropped on the file list from the computer (a dropped folder's too, each at its path in it: `paths`), or
   * chosen by a folder's Add files… (0209, 0297, 0301), added to the folder as files of their own, and the first of
   * them (as they came) that the app opens opened.
   *
   * - **Images on their own** are asked about as images pasted into a document are (0108: their size, what is removed
   *   from them, what they add to the workspace; no description, which only a document keeps).
   * - **Any other file, an image no browser here draws (1147: a HEIC photo, a TIFF), and a dropped folder's images**, are added as they are (images cleaned by the host), whether
   *   the app opens their kind or not (Import… is for making documents of other things); asked about first where they
   *   are large or many (FilesDialog), and sent a good many at once, each lot one commit.
   * - **A dropped folder** keeps its name where the folder has none like it; where it has, it is asked whether to merge
   *   the two (1111: the host numbers a file whose name is taken, writing over none) or keep both, the one dropped then
   *   numbered (`Notes 2`). Its files go under it as they were in it, and its empty folders (`emptyFolders`) made as folders, a dropped folder with
   *   nothing in it too.
   */
  async function addFiles(folder: string, dropped: File[], paths?: string[], emptyFolders: string[] = []): Promise<string[]> {
    // Where you may not make a file (0508), nothing is sent: no one else would keep it.
    if (ctx.mayMakeIn && !(await ctx.mayMakeIn(folder))) {
      notice.value = { kind: 'warn', text: S.addFiles.mayNot(folder ? folder.slice(folder.lastIndexOf('/') + 1) : '') };
      return [];
    }
    const asked = api.value;
    const items = dropped.map((file, i) => ({ file, path: paths?.[i] || file.name, i }));
    const empties = emptyFolders.map((path) => ({ path }));
    // A dropped folder's name taken where it goes: the next number free, as the host numbers a file's.
    const under = folder ? `${folder}/` : '';
    const there = new Set(files.value.filter((f) => f.path.startsWith(under)).map((f) => f.path.slice(under.length).split('/')[0]!.toLowerCase()));
    const tops = new Map<string, string>();
    /** The folders there now, by their paths in lowercase: one merged into keeps its own capitals. */
    const known = new Map<string, string>();
    for (const f of files.value) {
      if (!f.path.startsWith(under)) continue;
      const p = f.path.slice(under.length);
      for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) known.set(p.slice(0, i).toLowerCase(), p.slice(0, i));
    }
    // A file's path names its folder first, where it has one; an empty folder's path is all folder.
    const ofFolders = [...items.filter((x) => x.path.includes('/')), ...empties];
    const topOf = (p: string) => p.split('/')[0]!;
    const clash: string[] = [];
    for (const top of new Set(ofFolders.map((x) => topOf(x.path)))) {
      const into = known.get(top.toLowerCase());
      if (into && (!ctx.mayMakeIn || (await ctx.mayMakeIn(`${under}${into}`)))) clash.push(top);
    }
    const answer = clash.length ? await askChoice(S.addFiles.folderThere(clash), S.addFiles.keepBoth, S.addFiles.merge) : 'ok';
    if (!answer || asked !== api.value) return [];
    const merged = new Set(answer === 'other' ? clash : []);
    /** A folder's path under the folders there, each as it is named there. */
    const asThere = (p: string) => p.split('/').reduce((at, name) => {
      const next = at ? `${at}/${name}` : name;
      return known.get(next.toLowerCase()) ?? next;
    }, '');
    for (const x of ofFolders) {
      const top = topOf(x.path);
      const cut = top.length;
      if (merged.has(top)) {
        const at = 'file' in x ? x.path.lastIndexOf('/') : x.path.length;
        x.path = asThere(x.path.slice(0, at)) + x.path.slice(at);
        continue;
      }
      if (!tops.has(top)) {
        const join = !top.includes(' ') && top.includes('-') ? '-' : ' ';
        let name = top;
        for (let n = 2; there.has(name.toLowerCase()); n++) name = `${top}${join}${n}`;
        there.add(name.toLowerCase());
        tops.set(top, name);
      }
      x.path = `${tops.get(top)}${x.path.slice(cut)}`;
    }

    const added: { i: number; path: string }[] = [];
    const failed: string[] = [];
    // The very files there already (the host keeps one of each, 0301): said, not taken for nothing done (0678).
    const already: string[] = [];
    const said = (path: string, why: string) => failed.push(S.addFiles.failed(path, why));
    const tell = () => {
      if (failed.length) notice.value = { kind: 'warn', text: [...failed, ...(already.length ? [S.addFiles.already(already)] : [])].join(' ') };
      else if (already.length) notice.value = { kind: 'info', text: S.addFiles.already(already) };
    };
    const images = items.filter((x) => !x.path.includes('/') && isDrawn(x.file));
    const asIs: typeof items = [];
    for (const x of items) {
      if (images.includes(x)) continue;
      // Too large, said before it is sent (an image's limit is the host's to say).
      if (x.file.size > MAX_FILE_BYTES && !isImageFile(x.file)) said(x.path, S.addFiles.tooLarge);
      else asIs.push(x);
    }
    if (asIs.length + empties.length > MAX_FILES) {
      notice.value = { kind: 'warn', text: S.addFiles.tooMany(MAX_FILES) };
      return [];
    }
    const storage = () => asked.storage().then((r) => r.history, () => null);
    // Large, or many: asked about first; not added, nothing of the drop is.
    const total = asIs.reduce((n, x) => n + x.file.size, 0);
    if ((total >= ASK_BYTES || asIs.length >= ASK_FILES) && !(await confirmFiles(asIs.map((x) => ({ path: x.path, size: x.file.size })), storage))) {
      tell();
      return [];
    }
    // Many, or large: how far it has come said as it goes (0853), as each lot is read, sent and kept; a drop of a large
    // folder seemed to do nothing for a while. Replaced by what came of it once done.
    const saysProgress = asIs.length >= PROGRESS_FILES || total >= ASK_BYTES;
    let progress: Notice | null = null;
    const progressed = (done: number) => {
      if (saysProgress) notice.value = progress = { kind: 'info', text: S.addFiles.adding(done, asIs.length) };
    };
    progressed(0);
    // Sent a lot at a time: one commit each. The empty folders go with the first (on their own, where no file is sent).
    const folders = empties.map((x) => x.path).filter((p) => !known.has(p.toLowerCase()));
    for (let at = 0; at < asIs.length || folders.length;) {
      const lot: { i: number; path: string; file: Blob }[] = [];
      let size = 0;
      for (; at < asIs.length && lot.length < LOT_FILES && (!lot.length || size + asIs[at]!.file.size <= LOT_BYTES); at++) {
        const x = asIs[at]!;
        // A folder dropped where it could not be walked comes as a file that cannot be read.
        const bytes = await x.file.arrayBuffer().catch(() => null);
        if (!bytes) {
          said(x.path, S.addFiles.unreadable);
          continue;
        }
        lot.push({ i: x.i, path: x.path, file: new Blob([bytes]) });
        size += bytes.byteLength;
      }
      const these = folders.splice(0, Math.max(0, LOT_FILES - lot.length));
      if (!lot.length && !these.length) continue;
      try {
        const done = await asked.addFolderFiles(folder, lot, person(), these);
        // Each added (or there already) by the path it was sent with; the rest left out, said.
        for (const f of done.added) {
          added.push({ i: lot.find((x) => x.path === f.from)?.i ?? items.length, path: f.path });
          if (f.existed) already.push(f.path);
        }
        for (const f of done.skipped) said(f.path, f.why);
      } catch (e) {
        for (const f of [...lot, ...these.map((path) => ({ path }))]) said(f.path, e instanceof Error ? e.message : String(e));
      }
      if (asked !== api.value) return added.map((a) => a.path);
      progressed(at);
    }
    const chosen = images.length ? await chooseImages(images.map((x) => ({ file: x.file, name: x.file.name, alt: '' })), ctx.shownTypes(), storage, { described: false }) : null;
    if (asked !== api.value) return added.map((a) => a.path);
    for (const im of chosen ?? []) {
      try {
        const one = await asked.addFolderImage(folder, im.name, im.file, person());
        added.push({ i: images.find((x) => x.file.name === im.name)?.i ?? items.length, path: one.path });
        if (one.existed) already.push(one.path);
      } catch (e) {
        said(im.name, e instanceof Error ? e.message : String(e));
      }
    }
    // In the order they came (images were added last).
    const added1 = added.sort((a, b) => a.i - b.i).map((a) => a.path);
    if (asked !== api.value) return added1;
    if (added1.length) await state.refreshTree();
    const opened = added1.find((p) => files.value.find((f) => f.path === p)?.type);
    if (opened) state.select(opened);
    // One there already that the app does not open: shown in the file list, where it is.
    else if (already.length) ctx.reveal?.(already[0]!);
    // The progress said ends in what came of it: added, or what was not (tell), which then replaces it.
    if (progress && notice.value === progress) notice.value = added1.length ? { kind: 'info', text: S.addFiles.added(added1.length) } : null;
    tell();
    return added1;
  }

  /** Files chosen in the system's dialog, from a folder's menu (Add files…): added to it as dropped ones are. */
  /** Files added from the device (0297), chosen with the system's picker (0369). */
  async function pickFiles(folder: string) {
    const picked = (await ctx.shell.platform?.get('pick')?.files({ multiple: true })) ?? [];
    if (picked.length) await addFiles(folder, await Promise.all(picked.map(fileOf)));
  }

  state.give({ drafts: () => drafts.value });
  return { textFocus, madeHere, created, drafts, askedDrafts, openDraft, newDocumentFolder, newDocument, blankPage, addFiles, pickFiles };
}
