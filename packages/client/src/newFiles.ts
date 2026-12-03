// New files from the page (App.vue's): a new document at once, with no file until something is written in it (0097),
// a blank one where nothing is open, the cursor in its text (0303); and files dropped on the file list or chosen by a
// folder's Add files…, added as files of their own (0209, 0297).
import { ref, useTemplateRef, watch, type Ref } from 'vue';
import type { HostApi, TreeFile } from './api.js';
import { chooseImages } from './chooseImages.js';
import type FileActions from './FileActions.vue';
import { APP_KEYS, DESKTOP_NEW_DOCUMENT } from './keys.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import type { Notice } from './types.js';

/** The most a file added to a folder may be (0297), as the host has it: said here before it is sent. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;

export interface NewFilesContext {
  api: Readonly<Ref<HostApi>>;
  shell: Shell;
  files: Readonly<Ref<TreeFile[]>>;
  /** Whether the workspace is open, and whether the person's settings are being edited. */
  ready: Readonly<Ref<boolean>>;
  editingSettings: Readonly<Ref<boolean>>;
  /** What the active pane shows: a document, a folder in a view, a component's page. */
  path: Readonly<Ref<string | null>>;
  mainView: Readonly<Ref<unknown>>;
  mainPage: Readonly<Ref<unknown>>;
  /** What can be done to files (0087), once it is drawn. */
  fileActions: () => InstanceType<typeof FileActions> | null;
  /** The folder shown in the active pane's folder view, if one is. */
  shownFolder: () => string | undefined;
  select: (p: string) => void;
  refreshTree: () => Promise<void>;
  notice: Ref<Notice | null>;
  person: () => { name: string; email: string; color?: string };
}

export function useNewFiles(ctx: NewFilesContext) {
  const { api, path, notice } = ctx;

  /** A new document, to open with the cursor at the start of its text (0303). */
  const textFocus = ref<string | null>(null);
  /** Documents made in this page (＋, New file…): this person's to write in before the host has said who may. */
  const madeHere = ref(new Set<string>());
  function created(p: string) {
    madeHere.value = new Set([...madeHere.value, p]);
    textFocus.value = p;
  }

  /**
   * New documents with no file yet (0097), by path: open in the editor, their
   * room empty, their file made by the host when there is first something in
   * them. One left untouched is never written. Gone from here once the file list
   * has the file.
   */
  const drafts = ref(new Set<string>());
  /** A new document opened (0097), in place of what the active pane shows (0192), the way back kept. */
  function openDraft(p: string) {
    drafts.value = new Set([...drafts.value, p]);
    ctx.select(p);
  }
  watch(ctx.files, (list) => {
    if (!drafts.value.size) return;
    const made = new Set(list.map((f) => f.path));
    const left = [...drafts.value].filter((p) => !made.has(p));
    if (left.length !== drafts.value.size) drafts.value = new Set(left);
  });
  /** The keys for a new document (0156), the first the one to show: the desktop app's ⌘N (its File menu's), and ⌥⌘N, a browser's. */
  const newDocumentKeys = ctx.shell.onNewDocument ? [DESKTOP_NEW_DOCUMENT, APP_KEYS.newDocument] : [APP_KEYS.newDocument];
  /** ＋ (0097): a new document at once, in the folder shown, else at the top; the cursor in its text (0303). */
  function newDocument() {
    void ctx.fileActions()?.create(ctx.shownFolder() ?? '');
  }
  /** Nothing open: a blank page, a new document with no file until something is written in it (0097). */
  function blankPage() {
    if (path.value && drafts.value.has(path.value)) return;
    void ctx.fileActions()?.create('');
  }
  watch([ctx.ready, path, ctx.mainView, ctx.mainPage, ctx.fileActions], () => {
    if (ctx.ready.value && !path.value && !ctx.mainView.value && !ctx.mainPage.value && ctx.fileActions() && !ctx.editingSettings.value) {
      void ctx.fileActions()!.create('');
    }
  });

  /** An image, by its type or its name: one to ask about in the dialog (which says if it cannot be added). */
  const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif|heic|heif|tiff?|bmp)$/i.test(f.name);
  /**
   * Files dropped on the file list from the computer, or chosen by a folder's Add files… (0209, 0297), added to the
   * folder as files of their own, one after another, and the first of them (as they came) that the app opens opened. Images are asked about as
   * images pasted into a document are (0108: their size, what is removed from them, what they add to the workspace;
   * no description, which only a document keeps); any other file is added as it is, whether the app opens its kind or
   * not (Import… is for making documents of other things). A folder dropped is said, and left.
   */
  async function addFiles(folder: string, dropped: File[]): Promise<string[]> {
    const asked = api.value;
    const added: { name: string; path: string }[] = [];
    const failed: string[] = [];
    const add = async (name: string, file: Blob, how: (folder: string, name: string, file: Blob, by: { name: string; email: string }) => Promise<{ path: string }>) => {
      try {
        added.push({ name, path: (await how.call(asked, folder, name, file, ctx.person())).path });
      } catch (e) {
        failed.push(S.addFiles.failed(name, e instanceof Error ? e.message : String(e)));
      }
    };
    // Other files first, as they are: nothing to ask about them.
    for (const f of dropped.filter((f) => !isImageFile(f))) {
      if (f.size > MAX_FILE_BYTES) {
        failed.push(S.addFiles.failed(f.name, S.addFiles.tooLarge));
        continue;
      }
      // A folder dropped comes as a file that cannot be read.
      const bytes = await f.arrayBuffer().catch(() => null);
      if (!bytes) failed.push(S.addFiles.failed(f.name, S.addFiles.unreadable));
      else await add(f.name, new Blob([bytes]), asked.addFolderFile);
      if (asked !== api.value) return added.map((a) => a.path);
    }
    const images = dropped.filter(isImageFile);
    const chosen = images.length
      ? await chooseImages(images.map((f) => ({ file: f, name: f.name, alt: '' })), () => asked.storage().then((r) => r.history, () => null), { described: false })
      : null;
    if (asked !== api.value) return added.map((a) => a.path);
    for (const im of chosen ?? []) await add(im.name, im.file, asked.addFolderImage);
    // In the order they came (images were added last).
    const order = (a: { name: string }) => dropped.findIndex((f) => f.name === a.name);
    const paths = added.sort((a, b) => order(a) - order(b)).map((a) => a.path);
    if (asked !== api.value) return paths;
    if (paths.length) await ctx.refreshTree();
    const opened = paths.find((p) => ctx.files.value.find((f) => f.path === p)?.type);
    if (opened) ctx.select(opened);
    if (failed.length) notice.value = { kind: 'warn', text: failed.join(' ') };
    return paths;
  }

  /** Files chosen in the system's dialog, from a folder's menu (Add files…): added to it as dropped ones are. */
  const filesPicker = useTemplateRef<HTMLInputElement>('filesPicker');
  let pickedFolder = '';
  function pickFiles(folder: string) {
    const input = filesPicker.value;
    if (!input) return;
    pickedFolder = folder;
    input.value = '';
    input.click();
  }
  function filesPicked() {
    const files = [...(filesPicker.value?.files ?? [])];
    if (files.length) void addFiles(pickedFolder, files);
  }

  return { textFocus, madeHere, created, drafts, openDraft, newDocumentKeys, newDocument, blankPage, addFiles, pickFiles, filesPicked };
}
