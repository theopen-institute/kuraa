<script setup lang="ts">
// The live editor for one file: a ProseMirror view bound to the file's room, the
// format's editor module, chunk running, and the editable Source view. The
// header (for formats with one) is edited in Document settings, through the view
// this exposes.
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { documentIcon, iconValue, ICON_FIELD, sourceMapOf, type DocumentType } from '@kuraa/kernel';
import { browserStorage, FILE_DRAG, type FeatureAtCursor, type FeatureMenuEntry, type FeatureMenuItem, type FeatureState, type Json, type MarginItem } from '@kuraa/feature-kit/client';
import type { BoundCommand } from './commands.js';
import { connectRoom, type RoomConnection, type RoomMessage } from '@kuraa/session/client';
import { type Command, EditorState, Selection, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap } from 'prosemirror-commands';
import { DELIBERATE_EDIT, type FormatEditor, type Spelling } from '@kuraa/editor-kit';
import type { HostApi, RunInfo } from './api.js';
import type { Settings } from './settings.js';
import type { EditorStatus } from './types.js';
import { editorContext, historyKeys, nodeViewsFor } from './editing.js';
import { SourceEditor } from './SourceEditor.js';
import { linesPlugins } from './lines.js';
import { ChunkRunner, collectChunks } from './runs.js';
import { carryOver } from './carry.js';
import { holdTyping, typeHeld, type HeldKey } from './heldKeys.js';
import { defaultBlock } from './blocks.js';
import { locateMatch, replaceWithText, selectionFor, type MatchTarget } from './docActions.js';
import FormatBar from './FormatBar.vue';
import ReadOnlyDoc from './ReadOnlyDoc.vue';
import { editableChanged } from './nodeviews.js';
import { dialogOpen } from './focus.js';
import type { FormatBarItem, FormatCommands, ImageToAdd, WorkspaceFiles } from '@kuraa/editor-kit';
import { workspaceFiles } from './workspaceFiles.js';
import { chooseImages } from './chooseImages.js';
import { placeholderPlugin } from './placeholder.js';
import { isMac, keyLabel } from './keys.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';
import UnderTitle from './UnderTitle.vue';
import OverTitle from './OverTitle.vue';
import { marginLayout, type ActiveFeature } from './features.js';
import { providersFor } from './shellPoints.js';
import { openRoomFeatures, type RoomFeatureEditor } from './roomFeatures.js';
import { readOnlyGuard } from './readOnly.js';
import { editorLayer } from './editorLayer.js';
import { detectLanguage, languageAttributes, languageTag } from './docLanguage.js';

const props = defineProps<{
  api: HostApi;
  settings: Settings;
  path: string;
  /** A new document with no file yet (0097): its room opens empty, its file made when there is first something in it. */
  draft?: boolean;
  type: DocumentType;
  /** Show the file's markdown source (editable) instead of the rich view. */
  showSource: boolean;
  /** What the host runs, and where; null if it runs nothing. */
  run: RunInfo | null;
  /** What the type does in the editor (cues, keys, behaviour), if it has an editor module. */
  formatEditor?: FormatEditor;
  /** Go to the document's first conflict once it is open (its conflict count was clicked). */
  jumpToConflict?: boolean;
  /** Put the cursor at the start of the document's text once it is open (a new document: 0303), below its title. */
  focusText?: boolean;
  /** This person may not change the document (0066): shown, not editable (others' edits still arrive live). */
  readOnly?: boolean;
  /** Features on (0082): what each adds to the document (plugins, the margin, actions on a selection). */
  features?: ActiveFeature[];
  /**
   * The host has said which features are on (featureHost's `known`). Until then the document is not opened, for a few
   * seconds at most (FEATURES_WAIT_MS): opened before, it was opened again as they came, and what the person did in
   * between (a click, Enter) was put back where they had been. Unset: known.
   */
  featuresKnown?: boolean;
  /** Features' `editor` commands with keys (0091): bound here, done by each one's FeatureEditor. */
  featureCommands?: BoundCommand[];
  /** A feature's menu entries as items to draw (commands named by their label and keys). */
  featureItems?: (feature: string, entries: FeatureMenuEntry[]) => FeatureMenuItem[];
  /** The shell's spell checker, for the format's own menus (a table's), where it has one. */
  spelling?: Spelling;
  /**
   * What was typed in this file's room under the name it had before it was renamed or moved, and the
   * host never had (0136): made again here as the document opens, as for a room replaced (carry.ts).
   */
  carried?: CarriedEdits | null;
  /**
   * Drawn inside a component's view, one of several (0148: `mountEditor`): no scrolling of its own, the
   * page's padding the view's; ⌘F finds in it only while it has the focus.
   */
  embedded?: boolean;
  /** The formatting bar over the text on a computer (0396): shown, while the person has it so. */
  formatBar?: boolean;
  /**
   * In the active pane (0178), where there are several: ⌘F finds in it. False: one of the other panes', which finds
   * only while it has the focus. Absent: the only one.
   */
  active?: boolean;
  /** Where the person was in it when it was last shown here (0178: a tab shown again, or the page loaded again): put back once it is open. */
  place?: Place | null;
  /** The tab it is shown in (0178), told with its place: as it goes, its pane may show another tab already. */
  tab?: string | null;
}>();
const emit = defineEmits<{
  status: [status: EditorStatus];
  committed: [];
  /** The document's title as it is now, for a type with titles (null: none). */
  title: [title: string | null];
  /** Its icon (0413) as its header has it now, as written; null for none. */
  icon: [icon: string | null];
  /** How many conflicts the document keeps now, for a type that counts them. */
  conflicts: [count: number];
  /** Files changed under everyone (work from another device came in). */
  filesChanged: [];
  /** The file was renamed (to this path) or deleted (null), here or on another device: its room is closed. */
  gone: [to: string | null];
  /** As this editor goes, its file renamed or moved to `to`: what was typed here that the host never had, for the editor of the file there (0136). */
  carry: [to: string, edits: CarriedEdits];
  /** What was given as `carried` is taken up, once: not to be given to an editor of this file again. */
  carryTaken: [];
  /** A link ⌘-clicked: its address as written (a web address, or a path relative to this file). */
  openLink: [href: string];
  /** A file of the workspace to open, by its path (0209: an image the document shows). */
  openFile: [path: string];
  /** A tool (TeX) is being downloaded, changed or removed: whoever shows tools asks again. */
  toolsChanged: [];
  /** It went to the first conflict, as asked. */
  jumped: [];
  /** It put the cursor at the start of the text, as asked. */
  textFocused: [];
  /** Someone changed the file outside the app as it was edited here: their version is kept beside it, at this path. */
  outsideConflict: [savedAs: string];
  /** A feature's host half told its client halves something (0082). */
  featureMessage: [feature: string, message: Json, path: string | null];
  /** Where the person is in it (0178): as it is scrolled, and as it goes, for it to be put back when shown again. */
  /** Where the person is in it, which document and in which tab (0192: a tab may show another by the time it is told, and its pane another tab). */
  place: [place: Place, path: string, tab: string | null];
}>();

const mount = useTemplateRef<HTMLDivElement>('mount');
const sourceMount = useTemplateRef<HTMLDivElement>('sourceMount');
// ProseMirror's view: held as is, never made reactive.
const view = shallowRef<EditorView | null>(null);
const error = shallowRef<unknown>(null);
const loading = ref(true);
/** While the room connects: the file as it is on disk, shown as it will look (read-only), so there is something to read at once. */
const preview = shallowRef<string | null>(null);
/** Opening has taken long enough, with nothing to show, to say so. */
const slow = ref(false);
/** How long opening may take, showing nothing, before "Opening…" is said. */
const SLOW_MS = 250;
/** Goes up with every change to the document: Document settings tells by it that the header changed meanwhile. */
const docVersion = ref(0);
/** Goes up with every transaction: the find bar and the outline follow the document by it. */
const tick = ref(0);
let source: SourceEditor | null = null;
/** What features do in this document (0082), with each one's state in the room (null where the room keeps none for it). */
let featureEditors: RoomFeatureEditor[] = [];
/** Goes up when a feature asks to be drawn again, or its state in the room changes. */
const featureTick = ref(0);
/** Goes up when the editor gains or loses the focus: what features offer beside a selection is drawn again (and only that). */
const focusTick = ref(0);
/** The features at work in the open document, with their state in the room (said on the page, for tests and for reading it). */
const featuresHere = ref('');
/**
 * The line under the title (0375): features' parts, drawn here (UnderTitle) and put under the title by the format's
 * editor, which draws the title. One for as long as this document is shown, moved as the title is drawn anew.
 */
const underTitle = document.createElement('div');
underTitle.className = 'under-title';
underTitle.dataset.testid = 'under-title';
/**
 * The row above the title (0413: the document's icon; what features offer there), drawn here (OverTitle) and put
 * above the title by the format's editor, as the line under it is. The band over the page (0414) is OverTitle's too.
 */
const overTitle = document.createElement('div');
overTitle.className = 'over-title';
overTitle.dataset.testid = 'over-title';
/** The workspace's files as the open document reaches them, for what is drawn over its title (0414: an image kept beside it). */
const pageFiles = shallowRef<WorkspaceFiles | null>(null);
/** Images added over the title (0414: header art uploaded) through the dialog for images (0108), as the text's are. */
const pickImages = (images: ImageToAdd[]) => chooseImages(images, () => props.api.storage().then((r) => r.history, () => null));
/** Commands the format offers by name (insert a table, the next conflict). */
let commands: FormatCommands = {};
/** The formatting bar's (0315): the format's buttons, and the document's undo and redo. */
const bar = shallowRef<{ items: FormatBarItem[]; undo: Command; redo: Command } | null>(null);
/** A touch screen (its pointer a finger): the formatting bar is shown there alone (0008 has none on a keyboard). */
const coarse = ref(false);
/** The text touched since it last had the focus: the keyboard up (focus the page gives, opening a document, raises none). */
const touchedText = ref(false);
const coarseQuery = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;
const coarseChanged = () => (coarse.value = !!coarseQuery?.matches);
coarseChanged();
coarseQuery?.addEventListener('change', coarseChanged);
onBeforeUnmount(() => coarseQuery?.removeEventListener('change', coarseChanged));
let connection: RoomConnection | null = null;

const fresh = (): EditorStatus => ({ connection: 'connecting', peers: [], room: null, unsynced: 0, lastFlushAt: null, lastCommitAt: null, lastCommit: null, notice: null, saving: null, runner: null });
let status = fresh();
const update = (patch: Partial<EditorStatus>) => {
  status = { ...status, ...patch };
  emit('status', status);
};

/** What the file is called, in messages: its name. */
const name = computed(() => props.path.slice(props.path.lastIndexOf('/') + 1));
const user = computed(() => ({ name: props.settings.name, email: props.settings.email, color: props.settings.color }));
// What the host runs, told to the open document's runner when it changes, not on every workspace refresh.
// Code runs here, or another device would run it for this one (0368).
const runKey = computed(() => (props.run?.enabled || props.run?.runsFor?.length ? JSON.stringify(props.run) : ''));
const NO_RUN: RunInfo = { enabled: false, engines: [], allowInstalls: false, environment: null };
const runInfo = (): RunInfo => (runKey.value ? (JSON.parse(runKey.value) as RunInfo) : NO_RUN);
/** The open document's runner, told what the host runs now. */
let runInfoChanged: ((info: RunInfo) => void) | null = null;

/**
 * Where a point in the editor's empty space (the padding below or above the
 * text, or the margins beside it) is in the document: the end of the text below
 * it, the start above it, and the nearest point on the line beside it.
 */
function blankPos(v: EditorView, x: number, y: number): number {
  const { doc } = v.state;
  const box = v.dom.getBoundingClientRect();
  if (y >= box.bottom) return Selection.atEnd(doc).head;
  if (y <= box.top) return Selection.atStart(doc).head;
  const hit = v.posAtCoords({ left: Math.min(Math.max(x, box.left + 1), box.right - 1), top: y });
  return hit ? TextSelection.near(doc.resolve(hit.pos)).head : Selection.atEnd(doc).head;
}

/**
 * A click in the editor's empty space lands outside ProseMirror's element. Put
 * the cursor where it would be expected (blankPos; in a new paragraph if the
 * document ends with a code block or the like and the click is below it), and,
 * as in the text, a drag from there selects up to wherever it goes, and
 * Shift-click selects from the cursor to there.
 */
function onBlankMouseDown(e: MouseEvent) {
  const v = view.value;
  if (!v || e.button !== 0 || v.dom.contains(e.target as Node)) return;
  // The band over the title (0414) is its parts': a press there is theirs (a cover dragged), not the text's. So is one in
  // a dialog opened from over the title (the icon picker: 0413), which is inside this scroller though drawn over the page:
  // taken, it kept the dialog's fields (the emoji search) from ever having the focus.
  if ((e.target as Element).closest?.('.over-title-band, dialog')) return;
  e.preventDefault();
  const { doc } = v.state;
  if (e.shiftKey) {
    // From the cursor as the page has it: a move just made (Home, a click) may not be in the editor's state yet.
    let { anchor } = v.state.selection;
    const live = document.getSelection();
    if (live?.anchorNode && v.dom.contains(live.anchorNode)) {
      try {
        anchor = v.posAtDOM(live.anchorNode, live.anchorOffset);
      } catch { /* not a place in the document: the state's */ }
    }
    v.focus();
    v.dispatch(v.state.tr.setSelection(TextSelection.between(doc.resolve(anchor), doc.resolve(blankPos(v, e.clientX, e.clientY)))));
    followDrag(v, e.currentTarget as HTMLElement, anchor);
    return;
  }
  const block = defaultBlock(v.state.schema);
  // In a document that may not be changed, nothing is added to type in (0136).
  if (v.editable && e.clientY >= v.dom.getBoundingClientRect().bottom) {
    // The end of the document's text, wherever it is (the last paragraph, or the
    // last footnote). Only if that is not somewhere to type (inside a code block,
    // or after a rule) is an empty paragraph added; left empty, it writes nothing.
    const end = Selection.atEnd(doc);
    const textEnd = end instanceof TextSelection && end.$head.parent.inlineContent && !end.$head.parent.type.spec.code;
    if (!textEnd && block && !props.type.editor?.layout) {
      v.focus();
      const tr = v.state.tr.insert(doc.content.size, block.create());
      v.dispatch(tr.setSelection(TextSelection.create(tr.doc, doc.content.size + 1)).scrollIntoView());
      return;
    }
  }
  const at = blankPos(v, e.clientX, e.clientY);
  // Focus first, so a cursor inside a code block can hand focus on to its CodeMirror.
  v.focus();
  v.dispatch(v.state.tr.setSelection(TextSelection.near(doc.resolve(at))).scrollIntoView());
  followDrag(v, e.currentTarget as HTMLElement, v.state.selection.anchor);
}

/**
 * Until the button is let go: select from `anchor` to wherever the pointer is,
 * in the text or its empty space, scrolling when it goes above or below the
 * editor's scroll area.
 */
function followDrag(v: EditorView, scroller: HTMLElement, anchor: number) {
  const move = (m: MouseEvent) => {
    if (v.isDestroyed || !(m.buttons & 1)) return up();
    const r = scroller.getBoundingClientRect();
    if (m.clientY < r.top) scroller.scrollTop -= r.top - m.clientY;
    else if (m.clientY > r.bottom) scroller.scrollTop += m.clientY - r.bottom;
    const { doc } = v.state;
    const head = blankPos(v, m.clientX, Math.min(Math.max(m.clientY, r.top + 1), r.bottom - 1));
    const from = doc.resolve(Math.min(anchor, doc.content.size));
    v.dispatch(v.state.tr.setSelection(TextSelection.between(from, doc.resolve(head))));
  };
  const up = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
}

let lastTitle: string | null | undefined;
let lastIcon: string | null | undefined;
/** Whether a change to the first block could change the title: it is (or was) the header, if the format says which block that is. */
function touchesHeader(before: EditorView['state']['doc'], after: EditorView['state']['doc']) {
  const node = props.formatEditor?.header?.node;
  return !node || before.firstChild?.type.name === node || after.firstChild?.type.name === node;
}
/** The header read, once its text is had: the title reported, the language it declares shown (or the words' told). */
function reportTitle(doc: EditorView['state']['doc'], force = false) {
  const titles = props.type.title;
  const header = props.type.header;
  if (!titles && !header) return languageLater(force ? 0 : DETECT_AFTER);
  const text = props.type.serialize(doc);
  const fields = header?.read(text);
  declaredLanguage = header ? languageTag(fields?.lang) : null;
  // Its icon (0413), for the file list ahead of the host's: as the title is.
  if (titles) {
    const shown = documentIcon(fields?.[ICON_FIELD]);
    const icon = shown ? iconValue(shown) : null;
    if (force || icon !== lastIcon) {
      lastIcon = icon;
      emit('icon', icon);
    }
  }
  if (declaredLanguage) showLanguage(declaredLanguage);
  else languageLater(force ? 0 : DETECT_AFTER);
  if (!titles) return;
  const title = titles.read(text);
  if (!force && title === lastTitle) return;
  lastTitle = title;
  emit('title', title);
}

// A document's language (0274, step 3): its header's `lang`, else the language its words are in, else unknown. The
// editor's `lang` (hyphenation, spell checking, line breaking in it) and `dir` (right to left where it is written so).
let declaredLanguage: string | null = null;
let shownLanguage: string | null = null;
let languageTimer: ReturnType<typeof setTimeout> | undefined;
/** How long after the words change they are looked at again, where the header declares no language. */
const DETECT_AFTER = 2000;
function showLanguage(tag: string | null) {
  if (tag === shownLanguage) return;
  shownLanguage = tag;
  // The editor's attributes read again (editorAttributes).
  if (view.value && !view.value.isDestroyed) view.value.setProps({});
}
/** The words' language told a moment from now, where the header declares none: the text after the header. */
function languageLater(ms: number) {
  clearTimeout(languageTimer);
  if (declaredLanguage || props.type.editor?.layout) return;
  languageTimer = setTimeout(() => {
    const shown = view.value;
    if (!shown || shown.isDestroyed || declaredLanguage) return;
    const doc = shown.state.doc;
    const header = props.formatEditor?.header?.node;
    const from = header && doc.firstChild?.type.name === header ? doc.firstChild.nodeSize : 0;
    void detectLanguage(doc.textBetween(from, Math.min(doc.content.size, from + 4000), ' ', ' ')).then((tag) => {
      if (shown === view.value && !declaredLanguage) showLanguage(tag);
    });
  }, ms);
}
/** The prose editor's attributes: its language and direction (null: unknown, its direction told by its text). */
function editorAttributes(): Record<string, string> {
  return { class: 'prose', spellcheck: 'true', 'data-testid': 'editor', ...languageAttributes(shownLanguage) };
}

let lastConflicts = -1;
let conflictTimer: ReturnType<typeof setTimeout> | undefined;
/** Count the document's conflicts again, a moment after it changes. */
function reportConflicts(doc: EditorView['state']['doc'], now = false) {
  const count = props.type.conflicts;
  if (!count) return;
  clearTimeout(conflictTimer);
  const run = () => {
    const n = count(props.type.serialize(doc));
    if (n === lastConflicts) return;
    lastConflicts = n;
    emit('conflicts', n);
  };
  if (now) run();
  else conflictTimer = setTimeout(run, 300);
}

/** Edits made in a room that was replaced before the host had them: carried into the next (carry.ts). */
type Carried = { base: EditorView['state']['doc']; ours: EditorView['state']['doc'] };
/** The same, from the room of a file since renamed or moved, for the editor of the file where it went: with its document type's id. */
export type CarriedEdits = Carried & { type: string };

/**
 * Where the person was in a document that is opened again under them (the workspace's features
 * changed, one was seeded, the room was replaced): the selection, as its places in the document,
 * whether the text or the title had the focus, and how far it was scrolled. The document is
 * the same one, so they are put back once it is shown again (0136: it opened at the top, with
 * no cursor, and what was typed next went nowhere).
 */
export interface Place {
  selection: unknown;
  focus: 'text' | 'title' | null;
  /** The caret in the title, as characters from its start. */
  title: [number, number] | null;
  scroll: number;
}
const titleOf = () => mount.value?.querySelector<HTMLElement>('.doc-title[contenteditable="true"]') ?? null;
function placeNow(): Place | null {
  const v = view.value;
  if (!v || v.isDestroyed) return null;
  const active = document.activeElement;
  const title = titleOf();
  let focus: Place['focus'] = null;
  let caret: Place['title'] = null;
  if (title && active && title.contains(active)) {
    focus = 'title';
    const s = window.getSelection();
    const upTo = (node: Node | null, offset: number) => {
      if (!node || !title.contains(node)) return null;
      const r = document.createRange();
      r.selectNodeContents(title);
      r.setEnd(node, offset);
      return r.toString().length;
    };
    const [a, h] = [upTo(s?.anchorNode ?? null, s?.anchorOffset ?? 0), upTo(s?.focusNode ?? null, s?.focusOffset ?? 0)];
    if (a !== null && h !== null) caret = [a, h];
  } else if (active && v.dom.contains(active)) focus = 'text';
  return { selection: v.state.selection.toJSON(), focus, title: caret, scroll: scroller.value?.scrollTop ?? 0 };
}
function restorePlace(v: EditorView, place: Place) {
  try {
    v.dispatch(v.state.tr.setSelection(Selection.fromJSON(v.state.doc, place.selection)));
  } catch { /* the document is shorter now, or the place is no longer one: the selection it opened with */ }
  // The focus goes back only if nothing else has taken it meanwhile (a dialog, a panel's field).
  const active = document.activeElement;
  // Shown by a click on its tab, it has the focus, where it was (as in other editors with tabs): the tab took the focus
  // as it was clicked, so the place told as the document went says none, and a selection without the focus is not
  // drawn. Not when the tabs are gone through by the keyboard: it stays there. Told by the pointer's press on the tab
  // (TabStrip's data-pointed), not :focus-visible, which Firefox does not give focus a script moves (reka-ui's arrows).
  const tabClicked = !!active && active.getAttribute('role') === 'tab' && active.hasAttribute('data-pointed')
    && !!mount.value && active.closest('[data-group]') === mount.value.closest('[data-group]');
  const free = !dialogOpen() && (!active || active === document.body || tabClicked || !!mount.value?.contains(active));
  const focus = place.focus ?? (tabClicked ? 'text' : null);
  if (free && focus === 'title') {
    const title = titleOf();
    if (title) {
      title.focus();
      if (place.title) {
        const find = (n: number): [Node, number] => {
          const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
          let left = n;
          let last: Node | null = null;
          for (let t = walker.nextNode(); t; t = walker.nextNode()) {
            const len = t.textContent?.length ?? 0;
            if (left <= len) return [t, left];
            left -= len;
            last = t;
          }
          return last ? [last, last.textContent?.length ?? 0] : [title, 0];
        };
        const [a, h] = [find(place.title[0]), find(place.title[1])];
        window.getSelection()?.setBaseAndExtent(a[0], a[1], h[0], h[1]);
      }
    } else v.focus();
  } else if (free && focus === 'text') v.focus();
  if (scroller.value) scroller.value.scrollTop = place.scroll;
  // Again once the formatting bar over the text is back (0396): drawn as the editor is, a moment after this, it makes
  // the text's box shorter and its top lower; set before it, a place near the end was clamped short of where it was.
  void nextTick(() => {
    if (scroller.value && view.value === v) scroller.value.scrollTop = place.scroll;
  });
}

/**
 * Connect to the file's room and build the editor. Returns how to undo it. `place`: where the person was in it, opened
 * again; `held`: the keys they typed meanwhile (0307), typed into it once it is there.
 */
function open(carried: Carried | null = null, place: Place | null = null, held: (() => HeldKey[]) | null = null): () => void {
  const { api, path, type, formatEditor } = props;
  const token = props.settings.token;
  let cancelled = false;
  let pmView: EditorView | null = null;
  let disposeFiles = () => {};
  let disposeFeatures = () => {};
  loading.value = true;
  error.value = null;
  view.value = null;
  preview.value = null;
  slow.value = false;
  wentTo = null;
  status = fresh();
  emit('status', status);
  const slowTimer = setTimeout(() => (slow.value = true), SLOW_MS);
  // The file from disk, apart from the room (which can wait behind the host's other work): shown until the room is ready.
  // A draft (0097) has no file yet: nothing to read. Nor is the file shown for a document opened again where the
  // person was: it is the page they were on a moment ago, and the file may not have their last words yet.
  if (!props.draft && !place) api.fileText(path).then((text) => {
    if (!cancelled && loading.value) preview.value = text;
  }, () => undefined);

  const hints = type.editor?.nodeViews ?? {};
  const runnable = Object.values(hints).some((h) => h.kind === 'code' && h.run);
  // A runner whenever the document may have code to run, though what the host runs is not known yet (the
  // workspace's answer can come after the document opens) or runs nothing: told when that changes, it shows
  // its chunks as they then stand. Opening the document again for it would lose what is being typed (0134).
  const runner = runnable ? markRaw(new ChunkRunner(api, path, runInfo(), () => user.value)) : null;
  let runnerShown = false;
  let runnerLoaded = false;
  let chunkTimer: ReturnType<typeof setTimeout> | undefined;
  // News from a connection already closed (its last status, as it goes) is not this one's.
  const report = (patch: Partial<EditorStatus>) => {
    if (!cancelled) update(patch);
  };
  /**
   * Code runs here, or another device would run it for this one (0368): the session in the document's menu, and the
   * outputs kept with the document shown. Else neither.
   */
  const showRunner = () => {
    if (!runner || !runnerShown || cancelled) return;
    const on = runner.info.enabled || !!runner.info.runsFor?.length;
    update({ runner: on ? runner : null });
    if (on && !runnerLoaded) {
      runnerLoaded = true;
      runner.load().catch(() => report({ notice: { kind: 'warn', text: S.editor.outputsFailed } }));
    }
  };
  const toldRunInfo = runner
    ? (info: RunInfo) => {
        runner.setInfo(info);
        showRunner();
      }
    : null;
  runInfoChanged = toldRunInfo;

  (async () => {
    const room = await api.room(path, props.draft);
    if (cancelled) return;
    update({ room, lastFlushAt: room.lastFlushAt, lastCommitAt: room.lastCommitAt, lastCommit: room.lastCommit });
    const conn = connectRoom({
      url: api.collabUrl,
      room: room.room,
      cacheKey: `${api.baseUrl}|${room.branch}|${path}`,
      // Cached for whoever is signed in here, and not at all on a shared computer (0173).
      storage: (() => {
        const s = browserStorage();
        return { get: (k: string) => s.local.get(k), set: (k: string, v: string) => s.local.set(k, v), database: (r: string) => s.database(r) };
      })(),
      token,
      user: user.value,
      onStatus: (s) => {
        report({ connection: s });
        // Refused: perhaps the room was replaced while this was away from it (a laptop asleep), and the
        // host knows only the new one. Then moved to it, with the edits made meanwhile, as when told so.
        if (s === 'unauthorized') {
          void api.room(path, props.draft).then((now) => {
            if (!cancelled && now.room !== room.room) void replaced(null);
          }, () => undefined);
        }
      },
      onPeers: (peers) => report({ peers }),
      onUnsynced: (n) => report({ unsynced: n }),
      onMessage: (m: RoomMessage) => {
        if (cancelled) return;
        runner?.receive(m);
        if (m.type === 'flushed') update({ lastFlushAt: m.at });
        else if (m.type === 'committed') {
          update({ lastCommitAt: m.at, lastCommit: m.commit });
          emit('committed');
        } else if (m.type === 'outside-change') update({ notice: { kind: 'info', text: m.merged ? S.editor.outsideMerged : S.editor.outsideApplied } });
        else if (m.type === 'conflict') emit('outsideConflict', m.savedAs);
        else if (m.type === 'reseeded') {
          // The room was replaced (joined with another device's): move to the new one.
          update({ notice: { kind: 'info', text: m.why ?? S.editor.joinedOther } });
          setTimeout(() => void replaced(m.why ?? null), 50);
        } else if (m.type === 'files-changed') emit('filesChanged');
        // Closed for good: the app opens where it went, if anywhere (which lets go of this room).
        else if (m.type === 'gone') {
          wentTo = m.to;
          emit('gone', m.to);
        }
        else if (m.type === 'tools') emit('toolsChanged');
        // A device paired here synced (0181): what shows its marks asks again.
        else if (m.type === 'feature') emit('featureMessage', m.feature, m.message, m.path);
        else if (m.type === 'save-status') {
          // Paused or failing stays in a banner until it is over (App.vue); then a note says so.
          savePaused = m.state === 'paused' ? m.message : null;
          const was = status.saving;
          update(m.state === 'ok' ? { saving: null, ...(was ? { notice: { kind: 'info', text: m.message } } : {}) } : { saving: { state: m.state, message: m.message } });
        }
      },
    });
    connection = conn;
    /**
     * Move to the room that replaced this one. A branch switched (`why`): the old room stays, on its
     * branch, and edits on their way still reach it. Otherwise (another device's room taken in its
     * place, or the room started again): the old one is gone, and the edits the host did not have are
     * carried into the new one; nothing opens the old one again, so its cache here goes.
     */
    let moving = false;
    const replaced = async (why: string | null) => {
      // Not if the editor was closed or moved on meanwhile: that would open a room nobody closes.
      if (cancelled || moving) return;
      moving = true;
      if (why) await conn.settled(2000);
      const carry = why ? null : conn.unsent(type.schema);
      if (!why) conn.forget();
      if (!cancelled) reopen(carry);
    };
    await conn.ready;
    if (cancelled) {
      conn.destroy();
      return;
    }
    // Or the edits an earlier room held here when the page was closed or loaded again, which the host
    // never had (0136: made offline, the host having let go of that room meanwhile).
    const before = carried ?? (await conn.left(type.schema));
    if (cancelled) {
      conn.destroy();
      return;
    }
    if (before) {
      // Before the editor shows it: the edits the room this one replaced never had, made again here.
      const doc = carryOver(type, before.base, before.ours, conn.snapshot(type.schema), [{ by: user.value.name || S.editor.yourEdits }, { by: S.editor.joinedSide }]);
      if (doc) conn.apply(doc);
    }
    conn.settle();
    // Undoing is a change too, made to the room's text (and so not stopped by the guard below): none while read-only.
    const unlessReadOnly = (c: Command): Command => (state, dispatch, v) => !props.readOnly && c(state, dispatch, v);
    const history = { undo: unlessReadOnly(conn.undo), redo: unlessReadOnly(conn.redo) };
    const layout = type.editor?.layout;
    // A source file gets line editing; anything else gets its format's editor
    // module (cues, keys, behaviour), then undo/redo and ProseMirror's base keys.
    const files = workspaceFiles(api, path, () => user.value);
    pageFiles.value = files;
    disposeFiles = () => {
      if (pageFiles.value === files) pageFiles.value = null;
      files.dispose();
    };
    const notify = (text: string, kind: 'info' | 'warn' = 'info') => report({ notice: { kind, text } });
    // Images pasted or dropped are added through the dialog (0108), told how large the workspace's history is.
    const storage = () => api.storage().then((r) => r.history, () => null);
    // Citing (0177), as the first provider of it in use gives it (0298: the Library's; 0417 §7); none, and nothing is cited.
    const references = providersFor(props.features ?? [], 'citing')[0]?.given.citing();
    const ctx = editorContext(type, { history, isRemote: conn.isRemote, language: () => shownLanguage, path, files, ...(references ? { references } : {}), notify, spelling: props.spelling, chooseImages: (images) => chooseImages(images, storage), openFile: (p) => emit('openFile', p), ...(props.embedded ? {} : { underTitle, overTitle }) });
    commands = formatEditor?.commands?.(ctx) ?? {};
    // A format's buttons, a component's perhaps: one that fails gives none, and the bar has undo and redo still.
    let barItems: FormatBarItem[] = [];
    try {
      barItems = layout ? [] : (formatEditor?.bar?.(ctx) ?? []);
    } catch (e) {
      console.error(`[kuraa] the format ${type.id} could not say its formatting bar's buttons`, e);
    }
    bar.value = markRaw({ items: barItems, ...history });
    // Features (0082): each given the room's state for it, and their plugins, each guarded (roomFeatures.ts).
    const opened = openRoomFeatures({
      features: props.features ?? [],
      conn,
      type,
      path,
      api,
      readOnly: !!props.readOnly,
      cancelled: () => cancelled,
      reopen: () => reopen(),
      redraw: () => void featureTick.value++,
      openLink: (href) => emit('openLink', href),
      format: commands,
    });
    featureEditors = opened.editors;
    featuresHere.value = featureEditors.filter((f) => f.state).map((f) => f.id).join(' ');
    disposeFeatures = () => {
      featuresHere.value = '';
      opened.stop();
      featureEditors = [];
    };
    const featurePlugins = opened.plugins();
    // Their commands' keys (0091), bound here once, done by the feature's editor in this document.
    const commandKeys = Object.fromEntries((props.featureCommands ?? [])
      .filter((c) => featureEditors.some((f) => f.id === c.feature && f.editor.commands?.[c.id]))
      .map((c) => [c.keys!, (_state: EditorState, _dispatch?: unknown, v?: EditorView) => !!v && runFeatureCommand(c.feature, c.id, v)]));
    const featureKeys = Object.keys(commandKeys).length ? keymap(commandKeys) : null;
    if (featureKeys) featurePlugins.push(featureKeys);
    // A feature's plugins come after the format's, before the client's generic ones.
    const plugins = layout?.kind === 'lines'
      ? [...featurePlugins, ...linesPlugins(type.schema, layout, path, history)]
      : [...(formatEditor?.plugins?.(ctx) ?? []), ...featurePlugins, historyKeys(history), keymap(baseKeymap), placeholderPlugin(S.help.placeholder, formatEditor?.header?.node)];
    // Read-only as one rule (0066): no change made on this page reaches the document while the person may not change it.
    const guard = readOnlyGuard(() => !!props.readOnly, conn.isRemote);
    const state = EditorState.create({ schema: type.schema, plugins: [...conn.plugins(), guard, ...plugins] });
    // A document's language is its own: none until its header or its words say (0274).
    declaredLanguage = null;
    shownLanguage = null;
    pmView = new EditorView(mount.value!, {
      state,
      editable: () => !props.readOnly,
      nodeViews: nodeViewsFor(type, ctx, formatEditor, { runner, keepDrawing: props.draft ? null : (d) => api.keepDrawing(d) }),
      // A document that may not be changed takes the focus (a reader comments on a passage of it, 0082): only then is a
      // selection in it the view's, and what features offer beside it shown.
      attributes: () => ({
        ...(layout ? { class: 'lines-doc', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'data-testid': 'editor' } : editorAttributes()),
        ...(props.readOnly ? { tabindex: '0' } : {}),
      }),
      // ⌘-click (Ctrl-click elsewhere) on a link opens it; a plain click puts the cursor in it, to edit it, and shows
      // where it goes beside it, with Open (0250; the links component's since 0316).
      handleDOMEvents: {
        // What features offer beside a selection shows only while the editor has the focus (drawn again, nothing else).
        focus: () => {
          focusTick.value++;
          return false;
        },
        blur: () => {
          touchedText.value = false;
          focusTick.value++;
          return false;
        },
        // A finger in the text (0315): what raises a touch screen's keyboard, which focus given by the page does not.
        touchstart: () => {
          touchedText.value = true;
          return false;
        },
        // Keys reach a view that may not be changed only here: the features' commands (⌥⌘M, Comment) are still theirs.
        keydown: (v, e) => !v.editable && !!featureKeys?.props.handleKeyDown?.call(featureKeys, v, e),
        pointerdown: (_v, e) => {
          if (e.pointerType !== 'mouse') touchedText.value = true;
          return false;
        },
        click: (v, e) => {
          const a = (e.target as Element | null)?.closest?.('a[href]');
          const href = a?.getAttribute('href');
          // In a document that may not be changed there is no cursor to put in the link, and a plain click would be
          // the browser's, leaving the app for the link (0136): it opens the link, as ⌘-click does.
          if (v.editable && (!(isMac() ? e.metaKey : e.ctrlKey) || e.button !== 0)) return false;
          if (!href || e.button !== 0) return false;
          e.preventDefault();
          emit('openLink', href);
          return true;
        },
      },
      // y-prosemirror dispatches while the view is still being constructed, so use `this`, not `pmView`.
      dispatchTransaction(this: EditorView, tr) {
        // And after it is gone: the editor left with the cursor in it (another file, a folder's view), its cursor taken
        // out of awareness on blur sends a meta transaction a tick later, which y-prosemirror 1 does not hold back (its
        // binding's `isDestroyed` is never set). A view taken down has nothing to draw it in.
        if (this.isDestroyed) return;
        this.updateState(this.state.apply(tr));
        tick.value++;
        source?.documentChanged(tr); // the source view follows the live document
        if (tr.docChanged) docVersion.value++;
        // The title is in the header, the first block: read it again when that changes.
        if (tr.docChanged && tr.doc.firstChild !== tr.before.firstChild && touchesHeader(tr.before, tr.doc)) reportTitle(tr.doc);
        // The words' language, where the header declares none, looked at again once they have changed.
        else if (tr.docChanged && !declaredLanguage && !layout) languageLater(DETECT_AFTER);
        if (tr.docChanged) reportConflicts(tr.doc);
        if (runner && tr.docChanged) {
          clearTimeout(chunkTimer);
          // By the time this runs, construction is over and pmView is set.
          chunkTimer = setTimeout(() => {
            if (!pmView || pmView.isDestroyed) return;
            runner.setChunks(collectChunks(pmView.state.doc, hints));
          }, 150);
        }
      },
    });
    if (runner) {
      runner.setChunks(collectChunks(pmView.state.doc, hints));
      runnerShown = true;
      showRunner();
    }
    // The live editor is shown (in place of the preview) before anything is told it is ready:
    // what follows (go to a conflict, a search match, the title) scrolls and focuses it.
    loading.value = false;
    preview.value = null;
    clearTimeout(slowTimer);
    await nextTick();
    if (cancelled) return;
    view.value = markRaw(pmView);
    // Features' parts over this editor (0313), each in an element of its own, stopped with the features.
    if (!props.showSource) drawOvers(pmView);
    const withoutOvers = disposeFeatures;
    disposeFeatures = () => {
      stopOvers();
      withoutOvers();
    };
    // A language the header declared while the document loaded, before the view was shown: in its attributes now.
    if (shownLanguage) pmView.setProps({});
    // Opened again under the person, else where they were when it was last shown (a tab: 0178), once.
    const back = place ?? firstPlace;
    firstPlace = null;
    if (back) restorePlace(pmView, back);
    if (held) typeHeld(pmView, held());
    // The title and conflicts are read from the whole document: after it is on the screen.
    const shown = pmView;
    requestAnimationFrame(() => setTimeout(() => {
      if (cancelled || shown.isDestroyed) return;
      reportTitle(shown.state.doc, true);
      reportConflicts(shown.state.doc, true);
    }, 0));
  })().catch((err: unknown) => {
    held?.();
    if (!cancelled) {
      error.value = err;
      loading.value = false;
      preview.value = null;
    }
  });

  return () => {
    held?.();
    disposeFiles();
    disposeFeatures();
    margin.value = [];
    selectionBar.value = null;
    cancelled = true;
    if (runInfoChanged === toldRunInfo) runInfoChanged = null;
    clearTimeout(slowTimer);
    clearTimeout(chunkTimer);
    clearTimeout(conflictTimer);
    clearTimeout(languageTimer);
    pmView?.destroy();
    connection?.destroy();
    connection = null;
  };
}

let close: (() => void) | null = null;
/** Open the same document again (its room replaced, a feature seeded), the person where they were in it (0136). */
function reopen(carried: Carried | null = null) {
  const place = placeNow();
  // What the person types while it opens again (the editor gone for a moment) goes into it once it is there (0307).
  const held = place?.focus ? holdTyping(() => mount.value) : null;
  close?.();
  close = open(carried, place, held);
}
/** Where the host said this room's file went, when it closed the room (`gone`: renamed or moved there). */
let wentTo: string | null = null;
/**
 * This document is left, its file renamed or moved and its room here closed: what was typed here that
 * the host never had is given to the app, for the editor of the file where it went (`carried`), and
 * this room's cache is let go of (nothing opens it again). Done as the editor goes, not when the room
 * is told, so it holds what was typed up to then (0136).
 */
function handOver() {
  const conn = connection;
  if (!conn || !wentTo) return;
  const unsent = conn.unsent(props.type.schema);
  conn.forget();
  if (unsent) emit('carry', wentTo, { type: props.type.id, ...unsent });
}
/** Where the person was when it was last shown (0178), put back as it first opens. */
let firstPlace: Place | null = props.place ?? null;
/** Where the person is, told as it is scrolled (a moment after) and as it goes, for the tab to keep (0178). */
let placeTimer: ReturnType<typeof setTimeout> | undefined;
function tellPlace() {
  clearTimeout(placeTimer);
  const p = placeNow();
  if (p) emit('place', p, props.path, props.tab ?? null);
}
/** Where the person is, told now (as its file is renamed: 0178); not while it is still opening, as it goes. */
function tellPlaceNow() {
  if (!firstPlace) tellPlace();
}
function onScrolled() {
  clearTimeout(placeTimer);
  placeTimer = setTimeout(tellPlace, 250);
}
onMounted(() => scroller.value?.addEventListener('scroll', onScrolled, { passive: true }));

// A file dragged from the file list and dropped on the text with ⌥ held: put in the document as its format says (0209:
// an image shown there). Taken around the text, not on it: a document dropped so is the links component's, on the text
// itself (0182), and only the innermost place that takes a drop acts. Without ⌥ the pane opens it (0178).
/** The command putting in the file a drag carries, at `at`; null where none would (not a file, or nothing here for it). */
function fileInsert(data: Record<string | symbol, unknown>, at?: number) {
  if (data.kind !== FILE_DRAG || typeof data.path !== 'string' || data.path.endsWith('/') || data.path === props.path) return null;
  const v = view.value;
  if (!v || v.isDestroyed || !v.editable || props.showSource) return null;
  return commands.insertFile?.(data.path, at) ?? null;
}
let stopFileDrops: (() => void) | null = null;
onMounted(() => {
  if (!mount.value) return;
  stopFileDrops = dropTargetForElements({
    element: mount.value,
    canDrop: ({ source, input }) => input.altKey && fileInsert(source.data) !== null,
    getDropEffect: () => 'link',
    onDrop: ({ source, location }) => {
      const v = view.value;
      if (!v) return;
      const at = v.posAtCoords({ left: location.current.input.clientX, top: location.current.input.clientY });
      const insert = fileInsert(source.data, at?.pos);
      if (insert?.(v.state, v.dispatch, v)) v.focus();
    },
  });
});
onBeforeUnmount(() => stopFileDrops?.());
onBeforeUnmount(() => {
  scroller.value?.removeEventListener('scroll', onScrolled);
  // Not while it is still opening: it has no place of its own yet, and the one it was given stays.
  tellPlaceNow();
  clearTimeout(placeTimer);
});
/** How long a document waits for the host to say which features are on before it opens without them (0341). */
const FEATURES_WAIT_MS = 3000;
let featuresWait: (() => void) | null = null;
onMounted(() => {
  // Of the same kind of file only: a document renamed into another kind (notes.md to notes.txt) is read differently.
  const given = props.carried && props.carried.type === props.type.id ? { base: props.carried.base, ours: props.carried.ours } : null;
  if (props.carried) emit('carryTaken');
  if (props.featuresKnown !== false) {
    close = open(given);
    return;
  }
  // Opened once, with its features: not without them and again as they come (0341).
  const start = () => {
    featuresWait?.();
    featuresWait = null;
    close = open(given);
  };
  const timer = setTimeout(start, FEATURES_WAIT_MS);
  const stop = watch(() => props.featuresKnown, (known) => known && start());
  featuresWait = () => {
    clearTimeout(timer);
    stop();
  };
});
// The features on that do something in a document, by id: one turned on or off opens the document again, with it
// or without it. One that does nothing here (a layout, a view of the files) leaves the open document alone (0136).
const featureKey = computed(() => (props.features ?? []).filter((f) => f.feature.editor).map((f) => f.feature.id).join(' '));
watch([() => props.api, () => props.path, () => props.type, () => props.settings.token, () => props.formatEditor, featureKey], (now, was) => {
  // Not opened yet (waiting for its features): it opens with what there is then.
  if (featuresWait) return;
  // Another document: opened afresh. The same one (its features, its format's editing, or the access code changed): where the person was.
  if (now[0] === was[0] && now[1] === was[1] && now[2] === was[2]) reopen();
  else {
    close?.();
    close = open();
  }
});
watch(runKey, () => runInfoChanged?.(runInfo()));
onBeforeUnmount(() => {
  featuresWait?.();
  featuresWait = null;
  handOver();
  close?.();
  close = null;
});

// What other panels ask of the live document (docActions.ts): a search match to
// show (once the document is open), a past version to restore, its text now.
let pendingReveal: MatchTarget | null = null;
/** Why saving is paused (git is busy outside the app), from the host; null if it is not. */
let savePaused: string | null = null;
function applyReveal() {
  const v = view.value;
  if (!v || v.isDestroyed || !pendingReveal) return;
  const range = locateMatch(props.type, v.state.doc, pendingReveal);
  pendingReveal = null;
  if (!range) return;
  v.focus();
  v.dispatch(v.state.tr.setSelection(selectionFor(v.state.doc, range)).scrollIntoView());
}
watch(view, applyReveal, { flush: 'post' });
// A range of the file's text to show selected, once the document is open (a feature's openFile: 0082).
let pendingRange: { from: number; to: number } | null = null;
function applyRange() {
  const v = view.value;
  if (!v || v.isDestroyed || !pendingRange) return;
  const at = pendingRange;
  pendingRange = null;
  const { doc } = v.state;
  const map = sourceMapOf(props.type, doc, props.type.parse(props.type.serialize(doc)));
  const from = Math.min(map.toDoc(at.from), doc.content.size);
  const to = Math.max(from, Math.min(map.toDoc(at.to, -1), doc.content.size));
  v.focus();
  v.dispatch(v.state.tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))).scrollIntoView());
}
watch(view, applyRange, { flush: 'post' });
const documentActions = {
  reveal(target: MatchTarget) {
    pendingReveal = target;
    applyReveal();
  },
  /** Show a range of the file's text selected (offsets in its text), once the document is open. */
  revealText(at: { from: number; to: number }) {
    pendingRange = at;
    applyRange();
  },
  /** Make the document read as `text`, as this person's edit (undoable). False if it is not open. */
  replaceText(text: string): boolean {
    const v = view.value;
    if (!v || v.isDestroyed) return false;
    const tr = replaceWithText(v.state, props.type, text);
    // A past version restored is the whole of it, its header too: an edit made on purpose, which the header lets through.
    if (tr) v.dispatch(tr.setMeta(DELIBERATE_EDIT, true).scrollIntoView());
    return true;
  },
  /** Why saving is paused, if it is: a past version is not restored meanwhile. */
  savePaused: (): string | null => savePaused,
  text: (): string | null => (view.value && !view.value.isDestroyed ? props.type.serialize(view.value.state.doc) : null),
  /** Connect again now (Try again, while offline). */
  reconnect: () => connection?.reconnect(),
};

watch(user, (u) => connection?.setUser(u));

// What features put beside the text (0082): marks in the margin, at their lines,
// kept clear of each other, and what can be done with the selection, beside it.
const scroller = useTemplateRef<HTMLDivElement>('scroller');
const overs = useTemplateRef<HTMLDivElement>('overs');
/** How to stop what each feature draws over this editor (FeatureEditor.over: 0313), while it is drawn. */
let overStops: (() => void)[] = [];
/**
 * Each feature's part over the editor, in an element of its own, and the layer for the surfaces that go over an editor
 * (0417 §2: find's bar, opened by its id over this one): over the rich view only.
 */
function drawOvers(v: EditorView) {
  stopOvers();
  if (overs.value) overStops.push(editorLayer(v, overs.value).stop);
  overStops.push(...featureEditors.filter((f) => f.editor.over).map((f) => {
    const el = document.createElement('div');
    el.dataset.feature = f.id;
    overs.value?.append(el);
    let stop = () => {};
    try {
      stop = f.editor.over!(el, v);
    } catch (e) {
      console.error(`[kuraa] the feature ${f.id} could not draw over the editor`, e);
    }
    return () => {
      try {
        stop();
      } catch (e) {
        console.error(`[kuraa] the feature ${f.id} could not stop what it drew over the editor`, e);
      }
      el.remove();
    };
  }));
}
function stopOvers() {
  for (const s of overStops.splice(0)) s();
}
const margin = shallowRef<(MarginItem & { at: number; left: number; room: number })[]>([]);
/** A mark's width in the margin (style.css's .feature-mark.feature-icon). */
const MARK_WIDTH = 26;
/** Tags in the margin (codes, say): the text moves left to make room for them, where there is room to. */
const marginTags = computed(() => margin.value.some((m) => m.kind === 'tag'));
function runMark(m: MarginItem, e: MouseEvent) {
  m.run?.(e.currentTarget as HTMLElement);
}
const selectionBar = shallowRef<{ top: number; left: number; items: FeatureMenuItem[] } | null>(null);
function drawFeatures() {
  const v = view.value;
  const box = scroller.value;
  if (!v || v.isDestroyed || !box || !featureEditors.length || props.showSource) {
    // (Only when there was something: most documents have no feature at work, and type on undisturbed.)
    if (margin.value.length) margin.value = [];
    if (selectionBar.value) selectionBar.value = null;
    return;
  }
  const outer = box.getBoundingClientRect();
  const at = (y: number) => y - outer.top + box.scrollTop;
  const mountEl = mount.value!;
  const inner = mountEl.getBoundingClientRect();
  const left = inner.right - outer.left + box.scrollLeft - parseFloat(getComputedStyle(mountEl).paddingRight || '0') + 6;
  const items: (MarginItem & { top: number })[] = [];
  for (const f of featureEditors) {
    let list: MarginItem[] = [];
    try {
      list = f.editor.margin?.(v) ?? [];
    } catch (e) {
      console.error(`[kuraa] the feature ${f.id} could not draw its margin`, e);
    }
    for (const item of list) {
      if (item.pos < 0 || item.pos > v.state.doc.content.size) continue;
      items.push({ ...item, top: at(v.coordsAtPos(item.pos).top) });
    }
  }
  // A tag is as wide as the room to the right of the text, at most. Where there is little (a phone's width, 0343: the
  // text's right padding is all the margin there is), a mark is kept inside the pane, never past its edge, which would
  // have the whole document scroll sideways.
  // (On a touch screen a mark is a finger's width, 0318, whatever it draws.)
  const right = box.clientWidth + box.scrollLeft - 2;
  const least = coarse.value ? 44 : MARK_WIDTH;
  const room = Math.max(least, right - left - 12);
  margin.value = marginLayout(items).map((m) => ({ ...m, left: Math.max(0, Math.min(left, right - (m.kind === 'tag' ? room : least))), room }));
  const sel = v.state.selection;
  // (A document you may not change, too: what is yours to say about it, features offer where they have your state.) Only while
  // the editor has the focus: typing elsewhere (a feature's panel), the selection stays, but what to do with it is done.
  const actions = sel.empty || !v.hasFocus() ? [] : featureEditors.flatMap((f) => {
    try {
      const entries = f.editor.selectionActions?.(v) ?? [];
      return props.featureItems ? props.featureItems(f.id, entries) : entries.filter((e): e is FeatureMenuItem => !('command' in e));
    } catch (e) {
      console.error(`[kuraa] the feature ${f.id} could not say what to do with the selection`, e);
      return [];
    }
  });
  if (!actions.length) {
    selectionBar.value = null;
    return;
  }
  const end = v.coordsAtPos(sel.to);
  selectionBar.value = { top: at(end.bottom) + 6, left: Math.max(8, end.left - outer.left + box.scrollLeft - 12), items: actions };
}
watch([tick, featureTick, focusTick, view, () => props.showSource], drawFeatures, { flush: 'post' });

// The formatting bar (0315): on a touch screen, while the text is edited (touched, so the keyboard is up), where it may
// be changed. A part of a page of several (a composition's, 0148) has its bar at the foot of the pane it is in, not at
// its own, which is somewhere in what the pane scrolls (0342): the pane's foot is the window's, above the keyboard.
// (Found as the text takes the focus: a component's view may have drawn the editor before it put it in the page.)
const paneFoot = computed(() => {
  void focusTick.value;
  return props.embedded ? (mount.value?.closest<HTMLElement>('.pane-body') ?? null) : null;
});
const barShown = computed(() => {
  void focusTick.value;
  const v = view.value;
  if (props.embedded && !paneFoot.value) return false;
  return coarse.value && touchedText.value && !!bar.value && !!v && !v.isDestroyed && !props.readOnly && !props.showSource && v.hasFocus();
});

// The formatting bar over the text, on a computer (0396): while the person has it shown, where the document may be
// changed, in the rich view, for a format that gives buttons (a source file gives none). In the pane's top band, over
// the editor (its `.format-bar-place`), so what features float over the text's top (Find, the Outline) is under it. On a
// touch screen the bar is at the foot (above). A part of a page of several has none yet.
const barPlace = computed(() => {
  void view.value;
  return props.embedded ? null : (mount.value?.closest('.centre-stack')?.querySelector<HTMLElement>(':scope > .format-bar-place') ?? null);
});
const topBarShown = computed(() => {
  const v = view.value;
  return !!props.formatBar && !coarse.value && !!barPlace.value && !!bar.value && bar.value.items.length > 0 && !!v && !v.isDestroyed && !props.readOnly && !props.showSource;
});

// What a feature shows beside the cursor (0316: the links component's bubble, where the link the cursor is in goes,
// with Open and Edit): the first to offer, only while the editor has the focus and the document may be changed.
const atCursor = shallowRef<(FeatureAtCursor & { top: number; left: number; above: boolean }) | null>(null);
function drawAtCursor() {
  const v = view.value;
  const box = scroller.value;
  let offer: FeatureAtCursor | null = null;
  if (v && box && !v.isDestroyed && !props.readOnly && !props.showSource && v.hasFocus()) {
    for (const f of featureEditors) {
      try {
        offer = f.editor.atCursor?.(v) ?? null;
      } catch (e) {
        console.error(`[kuraa] the feature ${f.id} could not say what is at the cursor`, e);
      }
      if (offer) break;
    }
  }
  if (!offer || !box || !v || offer.pos < 0 || offer.pos > v.state.doc.content.size) {
    if (atCursor.value) atCursor.value = null;
    return;
  }
  const outer = box.getBoundingClientRect();
  const c = v.coordsAtPos(offer.pos);
  // Over the line where what features offer with the selection is under it (a document's link selected whole); not
  // where they are in the formatting bar (0343).
  const above = !!selectionBar.value && !barShown.value;
  atCursor.value = {
    ...offer,
    top: (above ? c.top - 6 : c.bottom + 6) - outer.top + box.scrollTop,
    left: Math.max(8, c.left - outer.left + box.scrollLeft - 12),
    above,
  };
}
watch([tick, featureTick, focusTick, view, () => props.showSource, () => props.readOnly, selectionBar, barShown], drawAtCursor, { flush: 'post' });
/**
 * What is drawn beside the text (the selection's actions, what is at the cursor) kept inside the pane (0343): placed at
 * the selection's end, it would reach past a narrow pane's edge, and the whole document scroll sideways.
 */
function keepInside() {
  const box = scroller.value;
  if (!box) return;
  const edge = box.clientWidth + box.scrollLeft - 8;
  for (const el of box.querySelectorAll<HTMLElement>(':scope > .selection-actions, :scope > .at-cursor')) {
    const over = el.offsetLeft + el.offsetWidth - edge;
    if (over > 0) el.style.left = `${Math.max(box.scrollLeft + 8, el.offsetLeft - over)}px`;
  }
}
watch([selectionBar, atCursor, barShown], keepInside, { flush: 'post' });
// How the features stand changed (their settings, say): drawn again with it.
watch(() => props.features, () => featureTick.value++);
let resizeObserver: ResizeObserver | null = null;
onMounted(() => {
  if (typeof ResizeObserver === 'undefined' || !scroller.value) return;
  resizeObserver = new ResizeObserver(() => featureTick.value++);
  resizeObserver.observe(scroller.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());
/** A feature's state in the open document's room, for its panels (null if it keeps none here). */
const featureState = (id: string): FeatureState | null => featureEditors.find((f) => f.id === id)?.state ?? null;

/** Run a command the format offers by name; false if it has none, or it did not apply. */
function command(name: Exclude<keyof FormatCommands, 'insertFile'>): boolean {
  const v = view.value;
  const c = commands[name];
  if (!v || !c || props.showSource) return false;
  // What changes the document is not done to one that may not be changed (0136); going to a conflict is.
  if (!v.editable && name !== 'nextConflict') return false;
  v.focus();
  return c(v.state, v.dispatch, v);
}
// Features' parts over the editor (0313) are the rich view's: stopped as the Source view is shown, drawn again as it goes.
watch(() => props.showSource, (s) => {
  const v = view.value;
  if (s) stopOvers();
  else if (v && !v.isDestroyed) drawOvers(v);
});

// Asked to show the first conflict (its count in the file list was clicked).
watch([() => props.jumpToConflict, view], ([jump, v]) => {
  if (!jump || !v) return;
  const next = commands.nextConflict;
  if (next) {
    v.dispatch(v.state.tr.setSelection(Selection.atStart(v.state.doc)));
    next(v.state, v.dispatch, v);
    v.focus();
  }
  emit('jumped');
}, { immediate: true });

// Asked to start in the text (a new document, 0303), once it is open: unless the person has gone elsewhere
// meanwhile (a dialog opened, a field typed in, while the document was still opening), whose typing
// would then go into the document (0139). At the start of the text: a format with a header keeps the
// cursor out of it, so the start is below the title (and a template's header).
let textAskedFrom: Element | null = null;
watch([() => props.focusText, view], async ([want, v]) => {
  if (!want) {
    textAskedFrom = null;
    return;
  }
  textAskedFrom ??= document.activeElement;
  if (!v) return;
  await nextTick();
  const now = document.activeElement;
  const elsewhere = !!now && now !== document.body && now !== textAskedFrom && !mount.value?.contains(now);
  textAskedFrom = null;
  if (!elsewhere && !v.isDestroyed) {
    v.focus();
    v.dispatch(v.state.tr.setSelection(Selection.atStart(v.state.doc)).scrollIntoView());
  }
  emit('textFocused');
}, { immediate: true });

/** Do a feature's `editor` command in this document (0091): true if it did. */
function runFeatureCommand(feature: string, id: string, v: EditorView | null = view.value): boolean {
  const f = featureEditors.find((x) => x.id === feature);
  const run = f?.editor.commands?.[id];
  if (!run || !v || v.isDestroyed) return false;
  try {
    return run(v);
  } catch (e) {
    console.error(`[kuraa] the feature ${feature} could not do ${id}`, e);
    return false;
  }
}

defineExpose({ command, view, docVersion, featureState, featureTick, tick, runFeatureCommand, tellPlace: tellPlaceNow, ...documentActions });

// Becoming read-only, or editable again (the workspace's rules changed): the view asks `editable` again. A feature
// given the document (told whether it is read-only as it opened it) opens it again, told anew, where the person was.
watch(() => props.readOnly, () => {
  const v = view.value;
  if (!v) return;
  if (featureEditors.length) return reopen();
  v.setProps({});
  // Its code blocks are editors of their own, asked nothing by that (0136).
  editableChanged(v);
  source?.setReadOnly(!!props.readOnly);
});

// The editable Source view, while it is shown. It starts from the file as it is
// on disk, so blocks nobody has touched show exactly as written.
watch([() => props.showSource, view], ([showSource, v], _prev, onCleanup) => {
  if (!showSource || !v) return;
  const { api, path, type } = props;
  let cancelled = false;
  (props.draft ? Promise.resolve('') : api.fileText(path).catch(() => '')).then((onDisk) => {
    if (cancelled || !sourceMount.value || v.isDestroyed) return;
    const initial = type.serialize(v.state.doc, onDisk ? type.parse(onDisk) : undefined);
    source = new SourceEditor(sourceMount.value, v, type, initial, !!props.readOnly, shownLanguage, props.formatEditor?.source?.() ?? null);
    source.focus();
  });
  onCleanup(() => {
    cancelled = true;
    source?.destroy();
    source = null;
  });
}, { flush: 'post' });
</script>

<template>
  <div :class="['editor-pane', { 'editor-embedded': embedded }]">
    <ErrorBanner v-if="error" :error="error" :lead="S.editor.couldNotOpen(name)" />
    <div v-if="loading && !error && preview === null && slow" class="loading">{{ S.editor.opening(name) }}</div>
    <div v-if="loading && !error && preview !== null" class="editor-scroll editor-preview" aria-busy="true" data-testid="editor-preview">
      <ReadOnlyDoc :text="preview" :type="type" :path="path" :format-editor="formatEditor" />
    </div>
    <!-- Features' parts of the line under the title (0375), in the element the format's editor puts there. -->
    <Teleport v-if="view && !embedded" :to="underTitle">
      <UnderTitle :features="features ?? []" :path="path" :view="() => view" :header-spec="formatEditor?.header ?? null" :read-only="!!readOnly" :tick="docVersion" />
    </Teleport>
    <!-- Features' own parts over this editor's top right (find's bar: 0313), each its element. -->
    <div v-show="view && !showSource" ref="overs" class="feature-editor-overs" />
    <!-- Features' panels over the document's top left (the Outline: 0089), over the rich view only. -->
    <slot v-if="view && !showSource && !type.editor?.layout" name="over" />
    <div v-show="!showSource && !(loading && preview !== null)" ref="scroller" :class="['editor-scroll', { 'margin-tags': marginTags, 'margin-marks': margin.length > 0 }]" :data-features="featuresHere || undefined" @mousedown="onBlankMouseDown">
      <!-- Over the title (0413, 0414): features' band across the page, and the row above the title (the icon), in the element the format's editor puts there. -->
      <OverTitle v-if="view && !embedded && !type.editor?.layout && formatEditor?.header?.fieldsOf" :features="features ?? []" :path="path" :view="() => view" :header-spec="formatEditor?.header ?? null" :read-only="!!readOnly" :tick="docVersion" :files="pageFiles" :choose-images="pickImages" :row="overTitle" />
      <div ref="mount" :class="type.editor?.layout ? 'editor-mount editor-mount-lines' : 'editor-mount'" />
      <button
        v-for="m in margin"
        :key="m.key"
        type="button"
        :class="['feature-mark', { 'feature-tag': m.kind === 'tag', 'feature-icon': m.kind !== 'tag' && m.icon, active: m.active }]"
        :style="m.kind === 'tag' ? { top: `${m.at}px`, left: `${m.left}px`, maxWidth: `${m.room}px`, '--mark-color': m.color ?? 'var(--muted)' } : { top: `${m.at}px`, left: `${m.left}px`, color: m.color }"
        :title="m.title"
        :aria-label="m.title ?? m.label"
        :data-testid="m.kind === 'tag' ? 'feature-tag' : 'feature-mark'"
        @mousedown.stop.prevent
        @mouseenter="m.hover?.(true)"
        @mouseleave="m.hover?.(false)"
        @click="runMark(m, $event)"
      ><svg v-if="m.kind !== 'tag' && m.icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path v-for="(d, i) in m.icon.paths" :key="i" :d="d" /></svg><template v-else>{{ m.label }}</template></button>
      <div v-if="selectionBar && !barShown" class="selection-actions" role="toolbar" :aria-label="S.features.selection" :style="{ top: `${selectionBar.top}px`, left: `${selectionBar.left}px` }" data-testid="selection-actions" @mousedown.stop.prevent>
        <button v-for="a in selectionBar.items" :key="a.label" type="button" :data-testid="a.testid" @click="a.run()">{{ a.label }}</button>
      </div>
      <div
        v-if="atCursor"
        :class="['at-cursor', { above: atCursor.above }]"
        role="toolbar"
        :aria-label="atCursor.label"
        :style="{ top: `${atCursor.top}px`, left: `${atCursor.left}px` }"
        :data-testid="atCursor.testid"
        @mousedown.stop.prevent
      >
        <span class="at-cursor-text" :title="atCursor.title" :data-testid="atCursor.textTestid">{{ atCursor.text }}</span>
        <button
          v-for="a in atCursor.items"
          :key="a.label"
          type="button"
          :title="a.title ?? (a.keys ? keyLabel(a.keys) : undefined)"
          :disabled="a.disabled"
          :data-testid="a.testid"
          @click="a.run()"
        >{{ a.label }}</button>
      </div>
    </div>
    <div v-if="showSource && view" ref="sourceMount" class="source-view" />
    <Teleport v-if="topBarShown && view && bar && barPlace" :to="barPlace">
      <FormatBar :view="view" :items="bar.items" :undo="bar.undo" :redo="bar.redo" :tick="tick" place="top" />
    </Teleport>
    <Teleport v-if="barShown && view && bar" :to="paneFoot ?? 'body'" :disabled="!embedded">
      <FormatBar :view="view" :items="bar.items" :undo="bar.undo" :redo="bar.redo" :tick="tick" :actions="selectionBar?.items ?? []" />
    </Teleport>
  </div>
</template>
