// New files from the page (App.vue's): a new document at once, with no file until something is written in it (0097),
// a blank one where nothing is open, the cursor in its title; and images dropped on the file list or chosen by a
// folder's Add images…, added as files of their own (0209).
import { ref, useTemplateRef, watch, type Ref } from 'vue';
import type { HostApi, TreeFile } from './api.js';
import { chooseImages } from './chooseImages.js';
import type FileActions from './FileActions.vue';
import { APP_KEYS, DESKTOP_NEW_DOCUMENT } from './keys.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import type { Notice } from './types.js';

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

  /** A new document, to open with the cursor in its title. */
  const titleFocus = ref<string | null>(null);
  /** Documents made in this page (＋, New file…): this person's to write in before the host has said who may. */
  const madeHere = ref(new Set<string>());
  function created(p: string) {
    madeHere.value = new Set([...madeHere.value, p]);
    titleFocus.value = p;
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
  /** ＋ (0097): a new document at once, in the folder shown, else at the top; the cursor in its title. */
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
   * Files dropped on the file list from the computer, or chosen by a folder's Add images… (0209): the images asked about as images pasted into a document
   * are (0108: their size, what is removed from them, what they add to the workspace; no description, which only a
   * document keeps), then added to the folder as files of their own, one after another, and the first opened. What is
   * not an image is said, and left: Import brings in documents.
   */
  async function addFiles(folder: string, dropped: File[]): Promise<string[]> {
    const images = dropped.filter(isImageFile);
    const others = dropped.filter((f) => !isImageFile(f)).map((f) => f.name);
    if (others.length) notice.value = { kind: 'warn', text: S.addFiles.notImages(others) };
    if (!images.length) return [];
    const asked = api.value;
    const chosen = await chooseImages(images.map((f) => ({ file: f, name: f.name, alt: '' })), () => asked.storage().then((r) => r.history, () => null), { described: false });
    if (!chosen?.length || asked !== api.value) return [];
    const added: string[] = [];
    const failed: string[] = [];
    for (const im of chosen) {
      try {
        added.push((await asked.addFolderImage(folder, im.name, im.file, ctx.person())).path);
      } catch (e) {
        failed.push(S.addFiles.failed(im.name, e instanceof Error ? e.message : String(e)));
      }
    }
    if (asked !== api.value) return added;
    if (added.length) await ctx.refreshTree();
    if (added[0]) ctx.select(added[0]);
    if (failed.length) notice.value = { kind: 'warn', text: failed.join(' ') };
    return added;
  }

  /** Images chosen in the system's dialog, from a folder's menu (Add images…): added to it as dropped ones are. */
  const imagesPicker = useTemplateRef<HTMLInputElement>('imagesPicker');
  let imagesFolder = '';
  function pickImages(folder: string) {
    const input = imagesPicker.value;
    if (!input) return;
    imagesFolder = folder;
    input.value = '';
    input.click();
  }
  function imagesPicked() {
    const files = [...(imagesPicker.value?.files ?? [])];
    if (files.length) void addFiles(imagesFolder, files);
  }

  return { titleFocus, madeHere, created, drafts, openDraft, newDocumentKeys, newDocument, blankPage, addFiles, pickImages, imagesPicked };
}
