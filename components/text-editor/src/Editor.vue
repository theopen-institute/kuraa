<script setup lang="ts">
// The live editor for one file: a ProseMirror view bound to the file's room, the
// format's editor module, chunk running, and the editable Source view. The
// header (for formats with one) is edited in Document settings, through the view
// this exposes.
//
// It reaches the app as a page part does (0423 §4), through its context (`ctx`, its component's page part's: 0423
// step 4, text-editor's client.ts): its room is the core's (`kuraa.rooms`), bound with its ProseMirror adapter, how the
// room stands, what the host says in it, and what was typed and carried across a replaced room or a rename being the
// core's (rooms.ts); its format's editor module and the languages formats give (`kuraa.formats`), the blocks drawn in
// it (`kuraa.blocks`), its runner (Running code's `code.runner`, 1000 M2), the spell checker (`platform.spelling`); its files
// (`ctx.files.of`), a file dropped on it (`files.dropTarget`), the layer over it, links followed and the components'
// commands (`ctx.window`), citing (`ctx.provider`); and what components add to it, its own points, read as a part reads
// the points it provides (`ctx.contributions`).
//
// The shell gives it what it shows as a document's surface (0423 §3, step 3: `shell.document-surface`'s DocumentTabFrame): the
// document, where the person was in its tab, its pane's Source view and formatting bar, the band over the text and the
// pane's foot; and it gives the shell back the document once it is open (`OpenDocument`), which everything else reads,
// with its title, icon and conflicts ahead of the host. Who may change the document is its room's (`mayChange`).
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowReactive, shallowRef, useTemplateRef, watch } from 'vue';
import { documentIcon, iconValue, ICON_FIELD, sourceMapOf, workspacePath } from '@kuraa-writer/format-kit';
import { KURAA_BLOCKS, KURAA_FORMATS, KURAA_ROOMS, type DocumentFiles, type DocumentTabFrame, type FeatureMenuEntry, type FeatureMenuItem, type FeatureState, type Json, type OpenDocument, type PageContext, type Reveal, type Room, type WindowMenuItem, splicedText } from '@kuraa-writer/page-kit';
import { type Command, EditorState, Selection, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap } from 'prosemirror-commands';
import { gapCursor } from 'prosemirror-gapcursor';
import { DELIBERATE_EDIT, FILES_TOLD, type FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { caretPlace, openedHere } from './caretPlace.js';
import { typedSpaces } from './typedSpaces.js';
import { replacedWords } from './replacedWords.js';
import { centreOn, matchShown, showMatch } from './matchShown.js';
import { CITING_SERVICE, editorContext, historyKeys, nodeViewsFor, questionsOf } from './editing.js';
import { cursorAtTextStart, cursorOnOpening, headerPlugins, openHeader } from './docHeader.js';
import type { SourceEditor, SourcePlace } from './SourceEditor.js';
import { linesPlugins } from './lines.js';
import { collectChunks } from './chunks.js';
import { holdTyping, typeHeld, type HeldKey } from './heldKeys.js';
import { defaultBlock } from './blocks.js';
import { blankDrops, type DropCaret } from './blankDrops.js';
import { dropMarker } from './dropMarker.js';
import { locateMatch, replaceWithText, selectionFor, type MatchTarget } from './docActions.js';
import FormatBar from './FormatBar.vue';
import ReadOnlyDoc from './ReadOnlyDoc.vue';
import { editableChanged } from './nodeviews.js';
import type { FormatMenuItem, WorkspaceFiles } from '@kuraa-writer/format-kit';
import type { EditorContext, FormatBarItem, FormatCommands } from '@kuraa-writer/prosemirror-kit';
import { makeDocument, placeCursor, typedInto, type PreviewTyped } from './previewTyped.js';
import { placeholderPlugin } from './placeholder.js';
import { codemirror, loadCodemirrorSoon, setFormatLanguages } from './codemirrorLater.js';
import { S } from './strings.js';
import ErrorBanner from '@kuraa-writer/feature-ui/ErrorBanner.vue';
import UnderTitle from './UnderTitle.vue';
import OverTitle from './OverTitle.vue';
import { marginLayout } from './margin.js';
import { openRoomFeatures, type RoomFeatureEditor } from './roomFeatures.js';
import { EDITOR_OVER_TITLE, EDITOR_PLUGINS, EDITOR_UNDER_TITLE, type DocumentsTogether, type FeatureAtCursor, type MarginItem, type MarginRoom } from '@kuraa-writer/editor/contract';
import { CODE_RUNNER, lateRunner } from '@kuraa-writer/code/contract';
import { readOnlyGuard } from './readOnly.js';
import { blackClipboard } from './clipboard.js';
import { atomKeys } from './atoms.js';
import { escapeUntaken } from './escape.js';
import { smartPunctuationOn } from './smartPunctuation.js';
import { formatBarFades, formatBarShown } from './barFade.js';
import { changeBackItems, clipboardItems, grouped, onText, spellingItems, takeDomSelection, type TextMenuWords } from './textMenu.js';
import { detectLanguage, languageAttributes, languageTag } from './docLanguage.js';

/** Whether this is a Mac (⌘ rather than Ctrl), for ⌘-click on a link. */
const isMac = (): boolean => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

const props = defineProps<{
  /** What it reaches the app by: its part's context (0423 step 4: the editor's feature's, `definePage`'s). */
  ctx: PageContext;
  /**
   * What the shell gives it as a document's surface (0423 §3: `shell.document-surface`'s DocumentTabFrame), a document's tab's; one
   * made for it by embed.ts inside a component's view.
   */
  frame: DocumentTabFrame;
  /**
   * Drawn inside a component's view, one of several (0148: `editor.embed`'s `document`): no scrolling of its own, the
   * page's padding the view's; ⌘F finds in it only while it has the focus. Its room is held by no pane, and its notes
   * about the document are not said.
   */
  embedded?: boolean;
  /** Told where its file went (renamed, moved: its path; deleted: null), inside a component's view (`EmbedOptions.onGone`). */
  onGone?: (to: string | null) => void;
  /** Told once it is open and who may change it is known (true), or that it could not be opened, inside a component's view (`EmbeddedEditor.opened`). */
  onOpened?: (open: boolean) => void;
  /** The documents the component's view shows as one text, this one among them (`EmbedOptions.together`, 1115). */
  together?: DocumentsTogether;
}>();
/** The questions its format's editor module asks, as its part's window asks them (0423 step 4: no modal of the client's). */
const questions = questionsOf(props.ctx.window);
const { frame } = props;
/** This person may not change the document (0066), as its room says: shown, not editable (others' edits still arrive live). */
const readOnly = ref(true);
/** The file's source (editable) shown instead of the rich view: its pane's, as its frame says. */
const showSource = ref(frame.source());
/** Goes up as its frame says something changed: where its bar over the text goes, too (1156). */
const frameTick = ref(0);
const stopFrame = frame.onChange(() => {
  showSource.value = frame.source();
  frameTick.value++;
});
onBeforeUnmount(stopFrame);
/** The formatting bar over the text on a computer (0396), and it faded while you type (0525): as you keep them in the editor's settings. */
const formatBarOn = ref(formatBarShown(props.ctx.you));
const barFades = ref(formatBarFades(props.ctx.you));
onBeforeUnmount(props.ctx.you.onChanged(() => {
  formatBarOn.value = formatBarShown(props.ctx.you);
  barFades.value = formatBarFades(props.ctx.you);
}));

const mount = useTemplateRef<HTMLDivElement>('mount');
const sourceMount = useTemplateRef<HTMLDivElement>('sourceMount');
// ProseMirror's view: held as is, never made reactive.
const view = shallowRef<EditorView | null>(null);
const error = shallowRef<unknown>(null);
const loading = ref(true);
/** While the room connects: the file as it is on disk, shown as it will look (read-only), so there is something to read at once. */
const preview = shallowRef<string | null>(null);
/**
 * The preview, typed in while the room connects (0653): where the document may be changed, and is not a file of lines
 * (code: its line editing is the live editor's). What is typed is made in the room once it is there.
 */
const previewDoc = useTemplateRef<InstanceType<typeof ReadOnlyDoc>>('previewDoc');
const previewScroller = useTemplateRef<HTMLDivElement>('previewScroller');
const previewEditable = computed(() => !readOnly.value && !frame.type.lines);
/** The formatting bar over the preview (0653): its view, and the buttons its format gives for it. */
const previewBar = shallowRef<{ view: EditorView; items: FormatBarItem[] } | null>(null);
/**
 * The live editor's view from the moment it is made, a tick before `view` is (0653): the bar goes from the preview to it
 * as the preview goes, never gone between.
 */
const barView = shallowRef<EditorView | null>(null);
/**
 * The preview's view, whose header what is drawn around the title reads until the live editor's is made (1036): the band,
 * the icon and the line under the title are there with the text, not after it, moving the page as they came.
 */
const previewView = shallowRef<EditorView | null>(null);
/** The document's title is drawn, in the preview or the live editor: what goes around it is drawn, once for both. */
const titled = computed(() => !!(barView.value ?? previewView.value));
/** Where the band over the page goes (OverTitle): the scroller shown, the preview's or the live editor's. */
const previewBand = useTemplateRef<HTMLDivElement>('previewBand');
const liveBand = useTemplateRef<HTMLDivElement>('liveBand');
/**
 * The preview touched since it last had the focus, and whether it has it (0653 on a touch screen): its bar at the foot,
 * above the keyboard, as the live editor's is; and, as the live editor takes over typing, its bar there at once.
 */
const previewTouched = ref(false);
const previewFocused = ref(false);
function previewTouch(e: PointerEvent | TouchEvent) {
  if (!('pointerType' in e) || e.pointerType !== 'mouse') previewTouched.value = true;
}
function previewFocus(on: boolean) {
  previewFocused.value = on;
  if (!on) previewTouched.value = false;
}
/** Goes up with every transaction in the preview: what is on in the bar, asked again. */
const previewTick = ref(0);
/** The preview is shown: not where the document opens in the Source view (1019), unless it was typed in already, as that is made in the room from it. */
const previewShown = computed(() => loading.value && !error.value && preview.value !== null && (!showSource.value || previewTick.value > 0));
/** How typing goes for this person in the preview, as in the live editor (smart punctuation). */
const previewTyping = () => ({ smartPunctuation: smartPunctuationOn(props.ctx.you) });
function previewDrawn(v: EditorView, pctx: EditorContext) {
  previewView.value = markRaw(v);
  let items: FormatBarItem[] = [];
  try {
    items = frame.type.lines ? [] : (formatEditor.value?.bar?.(pctx) ?? []);
  } catch (e) {
    console.error(`[kuraa] the format ${frame.type.id} could not say its formatting bar's buttons`, e);
  }
  previewBar.value = markRaw({ view: v, items });
  if (firstPlace && !previewScrolled) previewTop = firstPlace.scroll;
  if (previewScroller.value) {
    previewScroller.value.scrollTop = previewTop;
    previewTop = previewScroller.value.scrollTop; // No further than what is drawn yet.
  }
}
/**
 * How far down the preview is (0981): where the person was in the document, as it is drawn (again), then as far as they
 * scroll it, where the live editor is shown in its place.
 */
let previewTop = 0;
let previewScrolled = false;
function previewScroll() {
  const top = previewScroller.value?.scrollTop ?? previewTop;
  if (Math.abs(top - previewTop) < 1) return;
  previewTop = top;
  previewScrolled = true;
}
/** How what was typed as it opened and what the room held are named, where the two are merged with a conflict. */
const typedSides = (): [{ by: string }, { by: string }] => [{ by: S.editor.typedAsItOpened }, { by: S.editor.inTheDocument }];
/**
 * What was typed in the preview, its editor closed before the room was there (another document opened, the tab
 * closed): made in the room once it is, by a view of the room no one sees, before the room is let go of. What the host
 * has not yet taken is kept in this browser's cache of the room, as any edit is (0136).
 */
function carryAfterClose(live: Room, type: typeof frame.type, typed: PreviewTyped): void {
  void live.ready.then(() => {
    const pm = live.prosemirror({ schema: type.schema });
    const v = new EditorView(document.createElement('div'), {
      state: EditorState.create({ schema: type.schema, plugins: pm.plugins() }),
      // y-prosemirror 1 sends what it deferred a tick later, to a view gone by then: nothing to draw it in.
      dispatchTransaction(this: EditorView, tr) {
        if (!this.isDestroyed) this.updateState(this.state.apply(tr));
      },
    });
    try {
      const to = typedInto(type, typed, v.state.doc, typedSides());
      if (to) makeDocument(v, to);
    } finally {
      v.destroy();
    }
  }).catch((e: unknown) => console.error('[kuraa] what was typed as a document opened could not be kept', e)).finally(() => live.close());
}
/** The editor is in the page: its pane's parts (its top band) can be asked for. */
const mounted = ref(false);
onMounted(() => (mounted.value = true));
/** Opening has taken long enough, with nothing to show, to say so. */
const slow = ref(false);
/** How long opening may take, showing nothing, before "Opening…" is said. */
const SLOW_MS = 250;
/** Goes up with every change to the document: the parts over and under the title read their header again by it. */
const docVersion = ref(0);
/** Goes up with every transaction: the find bar and the outline follow the document by it. */
const tick = ref(0);
let source: SourceEditor | null = null;
/** What is to be shown in the Source view once it is there (a match, a range, the start of its text). */
let toShowInSource: ((s: SourceEditor) => void) | null = null;
/** How the document was opened, until the Source view is there: its first opening in this tab, where the person was in it, and what had the focus. */
let sourceOpening: { first: boolean; place: Place | null; was: Element | null } | null = null;
/** What features do in this document (0082), with each one's state in the room (null where the room keeps none for it). */
let featureEditors: RoomFeatureEditor[] = [];
/** Goes up when a feature asks to be drawn again, or its state in the room changes. */
const featureTick = ref(0);
/** Goes up when the editor gains or loses the focus: what features offer beside a selection is drawn again (and only that). */
const focusTick = ref(0);
/** The features at work in the open document, with their state in the room (said on the page, for tests and for reading it). */
const featuresHere = ref('');
/**
 * The line under the title (0375): features' parts, drawn here (UnderTitle) and put under the title as it is drawn
 * (docHeader.ts). One for as long as this document is shown, moved as the title is drawn anew.
 */
const underTitle = document.createElement('div');
underTitle.className = 'editor-under-title';
underTitle.dataset.testid = 'under-title';
/**
 * The row above the title (0413: the document's icon; what features offer there), drawn here (OverTitle) and put
 * above the title, as the line under it is. The band over the page (0414) is OverTitle's too.
 */
const overTitle = document.createElement('div');
overTitle.className = 'editor-over-title';
overTitle.dataset.testid = 'over-title';
/** Both, for the title drawn; none in a component's view. The preview's title has them, then the live editor's, made in its place. */
const titleRows = () => (props.embedded ? {} : { under: underTitle, over: overTitle });
/** The workspace's files as the open document reaches them, for what is drawn over its title (0414: an image kept beside it). */
const pageFiles = shallowRef<WorkspaceFiles | null>(null);
/** Images added over the title (0414: header art uploaded) through the dialog for images (0108), as the text's are. */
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
/** The document's room while it is open (the core's). */
let room: Room | null = null;

/** What the file is called, in messages: its name. */
const name = computed(() => frame.path.slice(frame.path.lastIndexOf('/') + 1));

// What its format does in it (`kuraa.formats`): its editor module, asked again as a format's page half comes; and the
// languages formats give, for highlighting.
const formats = props.ctx.service(KURAA_FORMATS);
/** The contributions to its format's own points, as the page gathers them (0906: the callout kinds components add), handed on to it. */
const formatContributions: NonNullable<EditorContext['contributions']> = (point) => {
  pointsAsked.set(point.id, () => (formats.contributions?.(point) ?? []).map((c) => c.from).join(' '));
  return formats.contributions?.(point) ?? [];
};
/** The points its format has asked for, each with who adds to it now. */
const pointsAsked = shallowReactive(new Map<string, () => string>());
const formatEditor = shallowRef<FormatEditor | undefined>(formats.editor(frame.type.id) ?? undefined);
setFormatLanguages(formats.languages());
const stopFormats = formats.onChange(() => {
  setFormatLanguages(formats.languages());
  formatEditor.value = formats.editor(frame.type.id) ?? undefined;
});
onBeforeUnmount(stopFormats);
/** The open document's header (docHeader.ts), through its live view, or the preview's until it is made: none where its type's header is no block. */
const openHeaderNow = () => {
  const v = barView.value ?? previewView.value;
  return v && !v.isDestroyed ? openHeader(frame.type, v) : null;
};

// What the components in use add to it, its own points as a part reads them (`ctx.contributions`): asked again as they
// change (one turned on or off, how one stands).
const contributed = ref(0);
const stopContributions = props.ctx.onContributions(() => void contributed.value++);
onBeforeUnmount(stopContributions);
/** What each component adds to the document (0082: plugins, the margin, actions on a selection), by its feature's id. */
const editorPlugins = () => props.ctx.contributions(EDITOR_PLUGINS);
/** A component in use marks the margin (editor.plugins 1.5): its room kept in a narrow pane, over the preview as over the live editor. */
const marginKept = computed(() => {
  void contributed.value;
  return editorPlugins().some(({ value }) => value.marksMargin === true);
});
const underParts = computed(() => {
  void contributed.value;
  return props.ctx.contributions(EDITOR_UNDER_TITLE);
});
const overParts = computed(() => {
  void contributed.value;
  return props.ctx.contributions(EDITOR_OVER_TITLE);
});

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
  if ((e.target as Element).closest?.('.editor-over-title-band, dialog')) return;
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
    // or a table's last cell, or after a rule) is an empty paragraph added; left empty, it writes nothing. A table's
    // cell is isolating, as is anything typing can't leave: Enter there goes to the cell below, not out of it. So is
    // a box the cursor sits beside (a callout, any fenced div: createGapCursor) ending the document: below it is
    // outside it, though its own text is somewhere to type.
    const end = Selection.atEnd(doc);
    let shut = false;
    if (end instanceof TextSelection) for (let d = end.$head.depth; d > 0; d--) shut ||= !!end.$head.node(d).type.spec.isolating;
    const last = doc.lastChild;
    const boxed = !!last && !last.isTextblock && (last.isAtom || !!last.type.spec.createGapCursor);
    const textEnd = end instanceof TextSelection && end.$head.parent.inlineContent && !end.$head.parent.type.spec.code && !shut && !boxed;
    if (!textEnd && block && !frame.type.lines) {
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
/** Whether a change to the first block could change the title: it is (or was) the header, if its type says which block that is (0428 §2: `header.block`). */
function touchesHeader(before: EditorView['state']['doc'], after: EditorView['state']['doc']) {
  const block = frame.type.header?.block;
  return !block || (!!before.firstChild && block.is(before.firstChild)) || (!!after.firstChild && block.is(after.firstChild));
}
/** The header read, once its text is had: the title reported, the language it declares shown (or the words' told). */
function reportTitle(doc: EditorView['state']['doc'], force = false) {
  const header = frame.type.header;
  const titles = header?.title;
  if (!titles && !header) return languageLater(force ? 0 : DETECT_AFTER);
  const text = frame.type.serialize(doc);
  const fields = header?.read(text);
  declaredLanguage = header ? languageTag(fields?.lang) : null;
  // Its icon (0413), for the file list ahead of the host's: as the title is.
  if (titles) {
    const shown = documentIcon(fields?.[ICON_FIELD]);
    const icon = shown ? iconValue(shown) : null;
    if (force || icon !== lastIcon) {
      lastIcon = icon;
      frame.said({ icon });
    }
  }
  if (declaredLanguage) showLanguage(declaredLanguage);
  else languageLater(force ? 0 : DETECT_AFTER);
  if (!titles) return;
  const title = titles.read(text);
  if (!force && title === lastTitle) return;
  lastTitle = title;
  frame.said({ title });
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
  if (declaredLanguage || frame.type.lines) return;
  languageTimer = setTimeout(() => {
    const shown = view.value;
    if (!shown || shown.isDestroyed || declaredLanguage) return;
    const doc = shown.state.doc;
    const header = frame.type.header?.block;
    const from = header && doc.firstChild && header.is(doc.firstChild) ? doc.firstChild.nodeSize : 0;
    void detectLanguage(doc.textBetween(from, Math.min(doc.content.size, from + 4000), ' ', ' ')).then((tag) => {
      if (shown === view.value && !declaredLanguage) showLanguage(tag);
    });
  }, ms);
}
/** The prose editor's attributes: its language and direction (null: unknown, its direction told by its text). */
function editorAttributes(): Record<string, string> {
  return { class: 'editor-prose', spellcheck: 'true', 'data-testid': 'editor', ...languageAttributes(shownLanguage) };
}

let lastConflicts = -1;
let conflictTimer: ReturnType<typeof setTimeout> | undefined;
/** Count the document's conflicts again, a moment after it changes. */
function reportConflicts(doc: EditorView['state']['doc'], now = false) {
  const count = frame.type.conflicts;
  if (!count) return;
  clearTimeout(conflictTimer);
  const run = () => {
    const n = count(frame.type.serialize(doc));
    if (n === lastConflicts) return;
    lastConflicts = n;
    frame.said({ conflicts: n });
  };
  if (now) run();
  else conflictTimer = setTimeout(run, 300);
}

/**
 * Where the person was in a document that is opened again under them (the workspace's features
 * changed, one was seeded, the room was replaced): the selection, as its places in the document,
 * whether the text, the title or the Source view had the focus, and how far it was scrolled. The document is
 * the same one, so they are put back once it is shown again (0136: it opened at the top, with
 * no cursor, and what was typed next went nowhere).
 */
export interface Place {
  selection: unknown;
  focus: 'text' | 'title' | 'source' | null;
  /** The caret in the title, as characters from its start. */
  title: [number, number] | null;
  scroll: number;
  /** Where they were in the Source view, while that is shown. */
  source: SourcePlace | null;
}
const titleOf = () => mount.value?.querySelector<HTMLElement>('.editor-title[contenteditable="true"]') ?? null;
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
  else if (source?.focused) focus = 'source';
  // In the Source view: as it is, or as it is to be put once it is there.
  const inSource = showSource.value ? (source?.place() ?? sourceOpening?.place?.source ?? null) : null;
  return { selection: v.state.selection.toJSON(), focus, title: caret, scroll: scroller.value?.scrollTop ?? 0, source: inSource };
}
/** Whether the focus may go back into the document shown again, and whether it was shown by a click on its tab. */
function focusBack(): { free: boolean; tabClicked: boolean } {
  // The focus goes back only if nothing else has taken it meanwhile (a dialog, a panel's field).
  const active = document.activeElement;
  // Shown by a click on its tab, it has the focus, where it was (as in other editors with tabs): the tab took the focus
  // as it was clicked, so the place told as the document went says none, and a selection without the focus is not
  // drawn. Not when the tabs are gone through by the keyboard: it stays there. Told by the pointer's press on the tab
  // (TabStrip's data-pointed), not :focus-visible, which Firefox does not give focus a script moves (reka-ui's arrows).
  // Its pane's tab, by the pane's id: the strip is in the pane, or in the window's row (0514), which names it too.
  const groupOf = (el: Element | null | undefined) => el?.closest('[data-group]')?.getAttribute('data-group') ?? null;
  const tabClicked = !!active && active.getAttribute('role') === 'tab' && active.hasAttribute('data-pointed')
    && !!mount.value && groupOf(active) !== null && groupOf(active) === groupOf(mount.value);
  const free = !props.ctx.window.modalOpen() && (!active || active === document.body || tabClicked || !!mount.value?.contains(active));
  return { free, tabClicked };
}
function restorePlace(v: EditorView, place: Place) {
  try {
    v.dispatch(v.state.tr.setSelection(Selection.fromJSON(v.state.doc, place.selection)));
  } catch { /* the document is shorter now, or the place is no longer one: the selection it opened with */ }
  const { free, tabClicked } = focusBack();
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
  } else if (free && focus) v.focus();
  if (scroller.value) scroller.value.scrollTop = place.scroll;
  // Again once the formatting bar over the text is back (0396): drawn as the editor is, a moment after this, it makes
  // the text's box shorter and its top lower; set before it, a place near the end was clamped short of where it was.
  // Not where something was asked to be shown as it opened (a search's match, 0595), which is shown over it.
  void nextTick(() => {
    if (scroller.value && view.value === v && !revealAsked) scroller.value.scrollTop = place.scroll;
  });
}

/** Opened once already in this tab: opened again (its room replaced, a feature seeded) it goes back where it was. */
let openedOnce = false;
/** The shell asked for something to be shown (a match, a range, a conflict, the start of its text) as it opened. */
let revealAsked = false;
/**
 * Whether a document just opened may take the focus, to put the cursor in it: in the pane worked in, with nothing over
 * the page, and the person not typing somewhere else that took the focus while it opened (0139). `was`: what had the
 * focus as it began to open (the file list's row clicked, the field searched in), which it takes from.
 */
function mayTakeFocus(was: Element | null): boolean {
  if (props.embedded || !frame.active() || readOnly.value || props.ctx.window.modalOpen()) return false;
  const active = document.activeElement;
  if (!active || active === document.body || active === was || mount.value?.contains(active)) return true;
  return !(active instanceof HTMLElement && (active.isContentEditable || active.matches('input, textarea, select')));
}

/**
 * Open the file's room (the core's) and build the editor bound to it. Returns how to undo it. `place`: where the person
 * was in it, opened again; `held`: the keys they typed meanwhile (0307), typed into it once it is there.
 */
function open(place: Place | null = null, held: (() => HeldKey[]) | null = null): () => void {
  const { ctx } = props;
  const { path, type } = frame;
  const draft = frame.draft();
  // Its format's editor module as it opens (opened again where it is another).
  const fe = formatEditor.value;
  let cancelled = false;
  // Its first opening in this tab, and what had the focus as it began (0139: left there if the person has moved on).
  const first = !openedOnce;
  openedOnce = true;
  const focusAsOpening = document.activeElement;
  sourceOpening = { first, place, was: focusAsOpening };
  let pmView: EditorView | null = null;
  let disposeFiles = () => {};
  let disposeFeatures = () => {};
  loading.value = true;
  error.value = null;
  view.value = null;
  preview.value = null;
  previewBar.value = null;
  previewView.value = null;
  previewTop = 0;
  previewScrolled = false;
  barView.value = null;
  slow.value = false;
  const slowTimer = setTimeout(() => (slow.value = true), SLOW_MS);
  // Its room, with what was typed and never reached the host carried in as it is ready (0136); replaced (another
  // device's room taken in its place, a branch switched, the access code changed), the document is opened again where
  // the person was. Not if the editor was closed or moved on meanwhile: that would open a room nobody closes.
  // Held by the pane of its tab (`tab`: its standing the shell's, its word about the workspace the core's), or by none
  // inside a component's view, which is told where its file went (`onGone`).
  // Its first opening takes the room asked for as the editor was mounted, and its text (0982: `ahead`).
  // Not one replaced meanwhile (another device's room taken in its place, the access code changed): asked for anew.
  const early = !place && !held && !ahead?.replaced ? ahead : null;
  if (early) ahead = null;
  else closeAhead();
  const live = early?.live ?? ctx.service(KURAA_ROOMS).open(path, { draft, ...(props.embedded ? {} : { tab: frame }) });
  room = live;
  const stopGone = props.onGone ? live.onGone((to) => props.onGone?.(to)) : () => undefined;
  const stopReplaced = live.onReplaced(() => {
    if (!cancelled) reopen();
  });
  // Who may change it (0066), as its room says: followed as the rules change.
  readOnly.value = !live.mayChange();
  const stopMay = live.onMayChange((may) => {
    if (!cancelled) mayChanged(!may);
  });
  // The file from disk, apart from the room (which can wait behind the host's other work): shown until the room is ready.
  // A draft (0097) has no file yet: nothing to read. Nor is the file shown for a document opened again where the
  // person was: it is the page they were on a moment ago, and the file may not have their last words yet.
  if (!draft && !place) (early?.text ?? live.fileText()).then((text) => {
    if (!cancelled && loading.value) {
      preview.value = text;
      // A step of the page's start (0981: the first mark of a name is the one its host is told).
      performance.mark('kuraa:start:text');
    }
  }, () => undefined);

  // The workspace's files as it reaches them: before its room is there, as the band over its preview shows a picture.
  const files: DocumentFiles = ctx.files.of(path);
  pageFiles.value = files;
  disposeFiles = () => {
    if (pageFiles.value === files) pageFiles.value = null;
    files.close();
  };

  // Its chunks as its type reads them (0428 §3: `semantics.code`).
  const code = type.semantics?.code;
  // The document's runner, where its type runs code (Running code's `code.runner`, 1000 M2): the room's, told what the
  // host runs as that changes, so it shows its chunks as they then stand without the document opened again (0134). Asked
  // again as the components in use change: as the page starts the document may open before Running code is in use, and
  // its chunks are drawn as it comes (lateRunner); let go of as the room is closed.
  const runner = code ? lateRunner(() => ctx.service(CODE_RUNNER)?.runner(live) ?? null) : null;
  const stopRunner = runner ? ctx.onContributions(() => runner.refresh()) : () => undefined;
  let chunkTimer: ReturnType<typeof setTimeout> | undefined;

  (async () => {
    await live.ready;
    if (cancelled) return;
    // ProseMirror's binding to the room: the core's one copy of y-prosemirror.
    const pm = live.prosemirror({ schema: type.schema });
    // Undoing is a change too, made to the room's text (and so not stopped by the guard below): none while read-only.
    const unlessReadOnly = (c: Command): Command => (state, dispatch, v) => !readOnly.value && c(state, dispatch, v);
    // Undo and redo come back through the room as its changes do: while one runs, what it dispatches is this person's.
    let stepping = false;
    const ownStep = (c: Command): Command => (state, dispatch, v) => {
      stepping = true;
      try {
        return c(state, dispatch, v);
      } finally {
        stepping = false;
      }
    };
    const history = { undo: unlessReadOnly(ownStep(pm.undo)), redo: unlessReadOnly(ownStep(pm.redo)) };
    const layout = type.lines;
    // A source file gets line editing; anything else gets its format's editor
    // module (cues, keys, behaviour), then undo/redo and ProseMirror's base keys.
    // A note about the document (an editor module's), said as the page says one about the open document (0136); none
    // inside a component's view, where it is not the document open.
    const notify = (text: string, kind: 'info' | 'warn' = 'info') => {
      if (!props.embedded) ctx.notify(text, kind, { document: true });
    };
    // A link followed: to a file another page put in this document and told of, not here yet, said to be on its way (1149).
    const followLink = (href: string) => {
      const to = workspacePath(path, href);
      const told = to !== null && pm.presence?.told(FILES_TOLD).some((t) => Array.isArray(t) && t.includes(to));
      if (told && !ctx.files.list().some((f) => f.path === to)) ctx.notify(S.editor.onItsWay(to.slice(to.lastIndexOf('/') + 1)), 'info', { document: true });
      else ctx.window.openLink(href, path);
    };
    // Citing (0177), as the slot's provider gives it (0298: the Library's; 0417 §7), handed to the editor module as the
    // service it asks for (0428 §1); none, and nothing is cited.
    const references = ctx.provider('citing')?.();
    // The rows over and under the title (0413, 0375), around the title the editor draws: none in a component's view.
    const rows = titleRows();
    // The device's spell checker, for the format's own menus (a table's), where it has one: asked each time it is wanted.
    const spelling = ctx.platform('spelling') ? { suggest: (word: string) => ctx.platform('spelling')?.suggest(word) ?? null, learn: (word: string) => ctx.platform('spelling')?.learn(word) } : undefined;
    // Images pasted or dropped are added through the window's dialog (0108); questions asked as the window asks them.
    // What a block of code can be here (1134): the languages highlighted are CodeMirror's, once it has come.
    const codeKinds = () => ({ drawn: ctx.service(KURAA_BLOCKS)?.languages?.() ?? [], highlighted: codemirror()?.highlightedNames() ?? [], runs: (language: string) => !!runner?.canRun(language) });
    const ectx = editorContext(type, questions, { history, isRemote: pm.isRemote, presence: pm.presence, language: () => shownLanguage, path, files, services: references ? { [CITING_SERVICE]: references } : {}, notify, spelling, textMenu: (at, own) => void openTextMenu(at, own), chooseImages: (images) => ctx.window.chooseImages(images), openFile: (p) => ctx.files.open(p), typing: () => ({ smartPunctuation: smartPunctuationOn(ctx.you) }), codeKinds }, formatContributions);
    commands = fe?.commands?.(ectx) ?? {};
    // A format's buttons, a component's perhaps: one that fails gives none, and the bar has undo and redo still.
    let barItems: FormatBarItem[] = [];
    try {
      barItems = layout ? [] : (fe?.bar?.(ectx) ?? []);
    } catch (e) {
      console.error(`[kuraa] the format ${type.id} could not say its formatting bar's buttons`, e);
    }
    bar.value = markRaw({ items: barItems, ...history });
    // Features (0082): each given the room's state for it, and their plugins, each guarded (roomFeatures.ts).
    const opened = openRoomFeatures({
      contributions: editorPlugins(),
      room: live,
      type,
      path,
      readOnly: !!readOnly.value,
      cancelled: () => cancelled,
      reopen: () => reopen(),
      redraw: () => void featureTick.value++,
      openLink: followLink,
      format: commands,
      isRemote: pm.isRemote,
      together: props.together,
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
    const commandKeys = Object.fromEntries(ctx.window.editorCommands()
      .filter((c) => c.keys && featureEditors.some((f) => f.id === c.feature && f.editor.commands?.[c.id]))
      .map((c) => [c.keys!, (_state: EditorState, _dispatch?: unknown, v?: EditorView) => !!v && runFeatureCommand(c.feature, c.id, v)]));
    const featureKeys = Object.keys(commandKeys).length ? keymap(commandKeys) : null;
    if (featureKeys) featurePlugins.push(featureKeys);
    // A feature's plugins come after the format's, before the client's generic ones. Among those, the gap cursor: the
    // place between two blocks the cursor can't be in (two tables, two code blocks), clicked or come to with the arrows,
    // where typing or Enter starts a paragraph; after the format's keys, so a table's arrows go from cell to cell first.
    // And the marker where a drag over the text would land (dropMarker.ts), after every plugin that shows a place of its own.
    const headerBlock = type.header?.block;
    const plugins = layout
      ? [...featurePlugins, ...linesPlugins(type.schema, layout, path, history)]
      : [...(fe?.plugins?.(ectx) ?? []), ...headerPlugins(type, ectx, rows), ...featurePlugins, atomKeys(), historyKeys(history), gapCursor(), dropMarker(), keymap(baseKeymap), placeholderPlugin(S.placeholder, headerBlock ? (node) => headerBlock.is(node) : undefined)];
    // Read-only as one rule (0066): no change made on this page reaches the document while the person may not change it.
    const guard = readOnlyGuard(() => !!readOnly.value, pm.isRemote);
    // Where the line being written sits on the screen (caretPlace.ts, 0558): out of the bottom quarter, and kept where it is as the text is laid out anew.
    // A search's match shown marked, in the middle of the page (matchShown.ts, 0595).
    // Spaces just typed carried to the next line with the cursor, where the line is full (typedSpaces.ts, 0653).
    // A word the system corrects (autocorrection, a spelling chosen) put in its place here, as a change (replacedWords.ts, 0891).
    const state = EditorState.create({ schema: type.schema, plugins: [...pm.plugins(), guard, ...plugins, blackClipboard(type.schema), escapeUntaken(), caretPlace((tr) => !stepping && pm.isRemote(tr)), matchShown(), typedSpaces(), replacedWords()] });
    // A document's language is its own: none until its header or its words say (0274).
    declaredLanguage = null;
    shownLanguage = null;
    pmView = new EditorView(mount.value!, {
      state,
      editable: () => !readOnly.value,
      nodeViews: nodeViewsFor(type, ectx, fe, { runner, blocks: ctx.service(KURAA_BLOCKS), keepDrawings: !draft }, rows),
      // A document that may not be changed takes the focus (a reader comments on a passage of it, 0082): only then is a
      // selection in it the view's, and what features offer beside it shown.
      attributes: () => ({
        ...(layout ? { class: 'editor-lines', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'data-testid': 'editor' } : editorAttributes()),
        ...(readOnly.value ? { tabindex: '0' } : {}),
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
          followLink(href);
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
        changed();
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
            runner.setChunks(collectChunks(pmView.state.doc, code));
          }, 150);
        }
      },
    });
    if (runner) runner.setChunks(collectChunks(pmView.state.doc, code));
    // What was typed in the preview as the room connected (0653), made in the room; and where its cursor was, if it had
    // the focus, so the person goes on typing there.
    const shownPreview = previewDoc.value;
    const typed = shownPreview?.typed() ?? null;
    const typingAt = shownPreview?.focused() ? shownPreview.selection() : null;
    const typedScroll = typingAt ? (previewScroller.value?.scrollTop ?? 0) : 0;
    if (typed && !readOnly.value) {
      const to = typedInto(type, typed, pmView.state.doc, typedSides());
      if (to) makeDocument(pmView, to);
    }
    barView.value = markRaw(pmView);
    previewBar.value = null;
    previewView.value = null;
    // The live editor is shown (in place of the preview) before anything is told it is ready:
    // what follows (go to a conflict, a search match, the title) scrolls and focuses it.
    loading.value = false;
    preview.value = null;
    clearTimeout(slowTimer);
    await nextTick();
    if (cancelled) return;
    view.value = markRaw(pmView);
    docVersion.value++; // What is drawn around the title, there since the preview, reads the live document.
    performance.mark('kuraa:start:editor');
    // CodeMirror, not read before the first screen (0997), there by the time a code block is typed.
    if (!readOnly.value) loadCodemirrorSoon();
    // Features' parts over this editor (0313), each in an element of its own, stopped with the features.
    if (!showSource.value) drawOvers(pmView);
    const withoutOvers = disposeFeatures;
    disposeFeatures = () => {
      stopOvers();
      withoutOvers();
    };
    // A language the header declared while the document loaded, before the view was shown: in its attributes now.
    if (shownLanguage) pmView.setProps({});
    // Opened again under the person, else where they were when it was last shown (a tab: 0178), once.
    const was = typingAt ? null : (place ?? firstPlace);
    const back = was && previewScrolled ? { ...was, scroll: previewTop } : was;
    firstPlace = null;
    if (sourceOpening) sourceOpening.place = back;
    if (back) restorePlace(pmView, back);
    else if (previewScrolled && !typingAt && scroller.value) scroller.value.scrollTop = previewTop;
    // Typing in the preview: on in the live editor, where the person was, the page as they had it scrolled.
    if (typingAt) {
      if (scroller.value) scroller.value.scrollTop = typedScroll;
      placeCursor(pmView, typingAt);
      // Typed in on a touch screen, the keyboard is up: the live editor's bar there at once, not after another touch.
      touchedText.value = previewTouched.value;
      pmView.focus();
    }
    previewTouched.value = false;
    previewFocused.value = false;
    if (held) typeHeld(pmView, held());
    // Open: told to the shell, which gives it what it held for it (a match, its first conflict, the start of its text).
    revealAsked = false;
    frame.opened(openDocument);
    // Not where it was opened again meanwhile, as who may change it was said: said then.
    if (props.onOpened) void live.mayChangeSaid.then(() => {
      if (!cancelled) props.onOpened?.(true);
    });
    // First opened with nothing of the kind, and no place to go back to: the cursor at the end of its text, the page
    // shown from its top (or as the preview was scrolled) all the same (0641, 0905), the engine's own scroll to the caret undone, then and a frame on.
    if (first && !back && !typingAt && !revealAsked && !showSource.value && mayTakeFocus(focusAsOpening)) {
      const v = pmView;
      void nextTick(() => {
        if (v.isDestroyed || view.value !== v || revealAsked || showSource.value || !mayTakeFocus(focusAsOpening)) return;
        cursorOnOpening(v, type);
        openedHere(v);
        const top = () => {
          if (scroller.value && view.value === v && !revealAsked) scroller.value.scrollTop = previewTop;
        };
        top();
        requestAnimationFrame(top);
      });
    }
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
      props.onOpened?.(false);
    }
  });

  return () => {
    held?.();
    disposeFiles();
    disposeFeatures();
    margin.value = [];
    selectionActions.value = [];
    cancelled = true;
    stopReplaced();
    stopGone();
    stopMay();
    clearTimeout(slowTimer);
    clearTimeout(chunkTimer);
    stopRunner();
    runner?.close();
    clearTimeout(conflictTimer);
    clearTimeout(languageTimer);
    // Typed in the preview, and closed before the room was there (0653): made in the room once it is, then closed.
    const typedLate = pmView ? null : (previewDoc.value?.typed() ?? null);
    if (barView.value === pmView) barView.value = null;
    pmView?.destroy();
    // Closed in the core: a room whose file went elsewhere hands what was typed here to the room there (0136).
    if (typedLate) carryAfterClose(live, type, typedLate);
    else live.close();
    if (room === live) room = null;
  };
}

let close: (() => void) | null = null;
/** Open the same document again (its room replaced, a feature seeded), the person where they were in it (0136). */
function reopen() {
  const place = placeNow();
  // What the person types while it opens again (the editor gone for a moment) goes into it once it is there (0307).
  const held = place?.focus && place.focus !== 'source' ? holdTyping(() => mount.value, () => props.ctx.window.modalOpen()) : null;
  close?.();
  close = open(place, held);
}
/** Where the person was when it was last shown (0178), put back as it first opens. */
let firstPlace: Place | null = (frame.place() as Place | null) ?? null;
/** Where the person is, told as it is scrolled (a moment after) and as it goes, for the tab to keep (0178). */
let placeTimer: ReturnType<typeof setTimeout> | undefined;
function tellPlace() {
  clearTimeout(placeTimer);
  const p = placeNow();
  if (p) frame.keep(p as unknown as Json);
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
// itself (0182), and only the innermost place that takes a drop acts. Without ⌥ the pane opens it (0178). Of several
// dragged at once (1118), each that goes in so, in their order.
/** The command putting in the file dragged, at `at`; null where none would (a folder, itself, or nothing here for it). */
function fileInsert(path: string, at?: number) {
  if (path.endsWith('/') || path === frame.path) return null;
  const v = view.value;
  if (!v || v.isDestroyed || !v.editable || showSource.value) return null;
  return commands.insertFile?.(path, at) ?? null;
}
let stopFileDrops: (() => void) | null = null;
onMounted(() => {
  if (!mount.value) return;
  // The page's file drags (`ctx.files.dropTarget`, 0424), made with its one copy of what drags.
  stopFileDrops = props.ctx.files.dropTarget(mount.value, {
    accepts: (drag) => drag.altKey && (drag.together ?? [drag.path]).some((path) => fileInsert(path) !== null),
    effect: 'link',
    drop: (drag) => {
      const v = view.value;
      if (!v) return;
      const at = v.posAtCoords({ left: drag.x, top: drag.y });
      // The last first, each put in at that place, before the one after it.
      for (const path of [...(drag.together ?? [drag.path])].reverse()) if (fileInsert(path, at?.pos)?.(v.state, v.dispatch, v)) v.focus();
    },
  });
});
onBeforeUnmount(() => stopFileDrops?.());

// Files dropped beside or below the text: the text's, at the line beside them or its end (0447), a caret showing where.
const dropCaret = shallowRef<DropCaret | null>(null);
let stopBlankDrops: (() => void) | null = null;
onMounted(() => {
  if (!scroller.value) return;
  stopBlankDrops = blankDrops(scroller.value, () => (showSource.value ? null : view.value), (at) => (dropCaret.value = at), (t) => !!t.closest('.editor-over-title-band, dialog, .editor-title-block'));
});
onBeforeUnmount(() => stopBlankDrops?.());
onBeforeUnmount(() => {
  scroller.value?.removeEventListener('scroll', onScrolled);
  // Not while it is still opening: it has no place of its own yet, and the one it was given stays.
  tellPlaceNow();
  clearTimeout(placeTimer);
});
/** How long a document waits for the host to say which features are on before it opens without them (0341). */
const FEATURES_WAIT_MS = 3000;
let featuresWait: (() => void) | null = null;
/**
 * The document's room and its file's text, asked for as the editor is mounted (0982), ahead of its opening: the
 * opening waits for the host to say which features are on (0341), which neither needs, and takes them then, already
 * on their way or come. Closed where the editor goes before it opens.
 */
let ahead: { live: Room; text: Promise<string> | null; replaced: boolean } | null = null;
function closeAhead() {
  ahead?.live.close();
  ahead = null;
}
onMounted(() => {
  {
    const draft = frame.draft();
    const live = props.ctx.service(KURAA_ROOMS).open(frame.path, { draft, ...(props.embedded ? {} : { tab: frame }) });
    const text = draft ? null : live.fileText();
    // Said by the opening, which takes it; none here.
    text?.catch(() => undefined);
    const asked = { live, text, replaced: false };
    live.onReplaced(() => (asked.replaced = true));
    ahead = asked;
  }
  // Opened once, with its features: not without them and again as they come (0341). The shell says when the host has
  // said which are on (its frame's `known`).
  const start = () => {
    if (!featuresWait) return;
    featuresWait();
    featuresWait = null;
    close = open();
  };
  const timer = setTimeout(start, FEATURES_WAIT_MS);
  featuresWait = () => clearTimeout(timer);
  void frame.known.then(start);
});
// The features on that do something in a document, by id: one turned on or off opens the document again, with it
// or without it. One that does nothing here (a layout, a view of the files) leaves the open document alone (0136).
const featureKey = computed(() => {
  void contributed.value;
  return [...new Set(editorPlugins().map((c) => c.from))].join(' ');
});
// (The access code changed: the core replaces its rooms, and the document is opened again as for a room replaced.
// Another document, another type or another context is another surface: the shell draws it anew.)
watch([formatEditor, featureKey], () => {
  // Not opened yet (waiting for its features): it opens with what there is then.
  if (featuresWait) return;
  // Its features, or its format's editing changed: where the person was.
  reopen();
});
// A component that adds to what its format draws (a kind of callout) turned on or off (1157): drawn and offered at once.
watch(() => ({ asked: pointsAsked.size, adding: [...pointsAsked.values()].map((who) => who()).join('|') }), (now, was) => {
  if (!featuresWait && now.asked === was.asked && now.adding !== was.adding) reopen();
});
onBeforeUnmount(() => {
  featuresWait?.();
  featuresWait = null;
  close?.();
  close = null;
  closeAhead();
  frame.opened(null);
});

// What other panels ask of the live document (docActions.ts): a search match to
// show (once the document is open), a past version to restore, its text now.
let pendingReveal: MatchTarget | null = null;
function applyReveal() {
  const v = view.value;
  if (!v || v.isDestroyed || !pendingReveal) return;
  if (showSource.value) {
    const target = pendingReveal;
    pendingReveal = null;
    return inSource((s) => s.showMatch(target));
  }
  const range = locateMatch(frame.type, v.state.doc, pendingReveal);
  pendingReveal = null;
  if (!range) return;
  v.focus();
  // Marked, selected and in the middle of the page (0595), not scrolled only as far as it takes to be in sight (at the
  // page's edge). Again a frame later, while it is still as shown: what the page draws as the document opens (the
  // formatting bar, the place it was last left at, a tab's) may move it meanwhile. Later layout (a picture loaded) keeps
  // it where it is on the screen (caretPlace.ts).
  const selection = selectionFor(v.state.doc, range);
  v.dispatch(showMatch(v.state.tr.setSelection(selection), range));
  centreOn(v, range);
  const shown = v.state;
  requestAnimationFrame(() => {
    if (!v.isDestroyed && view.value === v && v.state.selection.eq(shown.selection) && v.state.doc.eq(shown.doc)) centreOn(v, { from: v.state.selection.from, to: v.state.selection.to });
  });
}
watch(view, applyReveal, { flush: 'post' });
// A range of the file's text to show selected, once the document is open (a feature's openFile: 0082).
let pendingRange: { from: number; to: number } | null = null;
function applyRange() {
  const v = view.value;
  if (!v || v.isDestroyed || !pendingRange) return;
  const at = pendingRange;
  pendingRange = null;
  if (showSource.value) return inSource((s) => s.showRange(at));
  const { doc } = v.state;
  const map = sourceMapOf(frame.type, doc, frame.type.parse(frame.type.serialize(doc)));
  const from = Math.min(map.toDoc(at.from), doc.content.size);
  const to = Math.max(from, Math.min(map.toDoc(at.to, -1), doc.content.size));
  v.focus();
  v.dispatch(v.state.tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))).scrollIntoView());
}
watch(view, applyRange, { flush: 'post' });
// Its first conflict shown (its count in the file list was clicked), once it is open.
let pendingConflict = false;
function applyConflict() {
  const v = view.value;
  if (!v || v.isDestroyed || !pendingConflict) return;
  pendingConflict = false;
  const next = commands.nextConflict;
  if (!next) return;
  v.dispatch(v.state.tr.setSelection(Selection.atStart(v.state.doc)));
  next(v.state, v.dispatch, v);
  if (showSource.value) {
    const at = openDocument.selection();
    if (at) inSource((s) => s.showRange(at));
    return;
  }
  v.focus();
}
watch(view, applyConflict, { flush: 'post' });
// The cursor at the start of its text (a new document, 0303), once it is open: a format with a header keeps the cursor
// out of it, so the start is below the title (and a template's header). Whether the person has gone elsewhere meanwhile
// (a dialog opened, a field typed in, while it was still opening), whose typing would then go into it (0139), is the
// shell's to tell, which held the request.
let pendingStart = false;
function applyStart() {
  const v = view.value;
  if (!v || v.isDestroyed || !pendingStart) return;
  pendingStart = false;
  if (showSource.value) return inSource((s) => s.toTextStart());
  void nextTick(() => {
    if (!v.isDestroyed) cursorAtTextStart(v, frame.type);
  });
}
watch(view, applyStart, { flush: 'post' });
const documentActions = {
  /**
   * Show a match, a range of its text (offsets in its text), its first conflict or the start of its text, once it is
   * open. Given as it opens (the shell held it), after the page has drawn what the view brings (the bands over and under
   * the title), as the scroll to it is measured against them.
   */
  reveal(at: Reveal) {
    revealAsked = true;
    if (at.kind === 'match') {
      pendingReveal = at.match;
      void nextTick(applyReveal);
    } else if (at.kind === 'range') {
      pendingRange = { from: at.from, to: at.to };
      void nextTick(applyRange);
    } else if (at.kind === 'conflict') {
      pendingConflict = true;
      void nextTick(applyConflict);
    } else {
      pendingStart = true;
      applyStart();
    }
  },
  /** Make the document read as `text`, as this person's edit (undoable). False if it is not open. */
  replaceText(text: string): boolean {
    const v = view.value;
    if (!v || v.isDestroyed) return false;
    const tr = replaceWithText(v.state, frame.type, text);
    // A past version restored is the whole of it, its header too: an edit made on purpose, which the header lets through.
    if (tr) v.dispatch(tr.setMeta(DELIBERATE_EDIT, true).scrollIntoView());
    return true;
  },
  text: (): string | null => (view.value && !view.value.isDestroyed ? frame.type.serialize(view.value.state.doc) : null),
  /**
   * Put `text` in place of the source text from `from` to `to` (0907): read, spliced and replaced in this one step, so
   * that nothing (another person's edit, arriving through the room) comes between the reading and the replacing. A
   * RangeError for positions not within it.
   */
  replaceRange(from: number, to: number, text: string): boolean {
    const now = documentActions.text();
    if (now === null) return false;
    return documentActions.replaceText(splicedText(now, from, to, text));
  },
};

// What features put beside the text (0082): marks in the margin, at their lines, kept clear of each other. What can be
// done with the selection is in the text's right-click menu on a computer (0791), in the bar at the foot on a touch
// screen (0343), no longer in a bar beside it.
const scroller = useTemplateRef<HTMLDivElement>('scroller');
const overs = useTemplateRef<HTMLDivElement>('overs');
/** How to stop the layer over this editor, while it is drawn. */
let overStops: (() => void)[] = [];
/**
 * The layer for the surfaces that go over an editor (0417 §2: find's bar, opened by its id over this one): over the rich
 * view only; for one of several shown as one text, over them all (1115).
 */
function drawOvers(v: EditorView) {
  stopOvers();
  const at = props.together?.over() ?? overs.value;
  if (at) overStops.push(props.ctx.window.overEditor(at, v));
}
function stopOvers() {
  for (const s of overStops.splice(0)) s();
}
const margin = shallowRef<(MarginItem & { at: number; left: number; room: number })[]>([]);
/** A mark's width in the margin (style.css's .feature-mark.feature-icon). */
const MARK_WIDTH = 26;
/** A mark's size on a touch screen, whatever it draws (0318): a finger's. */
const TOUCH_MARK = 44;
/** A narrow pane's width at most (styles.css's container query, 0343). */
const NARROW = 480;
/** Tags in the margin (codes, say): the text moves left to make room for them, where there is room to. */
const marginTags = computed(() => margin.value.some((m) => m.kind === 'tag'));
function runMark(m: MarginItem, e: MouseEvent) {
  m.run?.(e.currentTarget as HTMLElement);
}
/** What features offer with the selection now (0082), for the bar at the foot on a touch screen (0343). */
const selectionActions = shallowRef<FeatureMenuItem[]>([]);
/** What features offer with the selection in `v` (none with none selected), each feature's guarded. */
const selectionActionsIn = (v: EditorView): FeatureMenuItem[] => (v.state.selection.empty ? [] : offeredIn(v, 'selectionActions'));
function offeredIn(v: EditorView, by: 'selectionActions' | 'placeActions'): FeatureMenuItem[] {
  return featureEditors.flatMap((f) => {
    try {
      return menuItems(f.id, f.editor[by]?.(v) ?? []);
    } catch (e) {
      console.error(`[kuraa] the feature ${f.id} could not say what to do with the text (${by})`, e);
      return [];
    }
  });
}
function drawFeatures() {
  const v = view.value;
  const box = scroller.value;
  if (!v || v.isDestroyed || !box || !featureEditors.length || showSource.value) {
    // (Only when there was something: most documents have no feature at work, and type on undisturbed.)
    if (margin.value.length) margin.value = [];
    if (selectionActions.value.length) selectionActions.value = [];
    return;
  }
  const outer = box.getBoundingClientRect();
  const at = (y: number) => y - outer.top + box.scrollTop;
  const mountEl = mount.value!;
  const inner = mountEl.getBoundingClientRect();
  const left = inner.right - outer.left + box.scrollLeft - parseFloat(getComputedStyle(mountEl).paddingRight || '0') + 6;
  const items: (MarginItem & { top: number })[] = [];
  // A narrow pane (editor.plugins 1.3), as styles.css's `@container (max-width: 480px)` has it: its pane's width,
  // scroll bar included, where tags have no room for their names.
  const room: MarginRoom = { narrow: box.offsetWidth <= NARROW };
  for (const f of featureEditors) {
    let list: MarginItem[] = [];
    try {
      list = f.editor.margin?.(v, room) ?? [];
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
  const least = coarse.value ? TOUCH_MARK : MARK_WIDTH;
  const wide = Math.max(least, right - left - 12);
  // As far apart as they are tall there, too (1125): nearer, a tap on one was its neighbour's.
  margin.value = marginLayout(items, coarse.value ? TOUCH_MARK : undefined).map((m) => ({ ...m, left: Math.max(0, Math.min(left, right - (m.kind === 'tag' ? wide : least))), room: wide }));
  // (A document you may not change, too: what is yours to say about it, features offer where they have your state.) Only while
  // the editor has the focus: typing elsewhere (a feature's panel), the selection stays, but what to do with it is done.
  // Asked only on a touch screen, whose bar at the foot shows them; a computer's menu asks as it opens.
  const actions = coarse.value && v.hasFocus() ? selectionActionsIn(v) : [];
  if (actions.length || selectionActions.value.length) selectionActions.value = actions;
}
watch([tick, featureTick, focusTick, view, () => showSource.value], drawFeatures, { flush: 'post' });

// The formatting bar (0315): on a touch screen, while the text is edited (touched, so the keyboard is up), where it may
// be changed. A part of a page of several (a composition's, 0148) has its bar at the foot of the pane it is in, not at
// its own, which is somewhere in what the pane scrolls (0342): the pane's foot is the window's, above the keyboard.
// (Found as the text takes the focus: a component's view may have drawn the editor before it put it in the page.)
const paneFoot = computed(() => {
  void focusTick.value;
  return props.embedded ? frame.foot() : null;
});
const barShown = computed(() => {
  void focusTick.value;
  const v = view.value;
  if (props.embedded && !paneFoot.value) return false;
  return coarse.value && touchedText.value && !!bar.value && !!v && !v.isDestroyed && !readOnly.value && !showSource.value && v.hasFocus();
});
/**
 * The bar at the foot with only what features offer with the selection (0791), on a touch screen where the formatting
 * bar is not there (a document read only, which you may still comment on): where they were, beside the selection,
 * before.
 */
const actionsShown = computed(() => {
  void focusTick.value;
  if (props.embedded && !paneFoot.value) return false;
  return coarse.value && !barShown.value && selectionActions.value.length > 0 && !showSource.value;
});
/**
 * The bar at the foot over the preview (0653, on a touch screen): while the room connects and the preview, touched, is
 * typed in, its format's buttons working on what is typed there, undo and redo greyed (the room's, not there yet).
 */
const previewFootBar = computed(() => {
  void focusTick.value;
  const p = previewBar.value;
  if (props.embedded && !paneFoot.value) return null;
  const on = coarse.value && previewTouched.value && previewFocused.value && loading.value && preview.value !== null && previewEditable.value && !readOnly.value;
  return on && p && p.items.length > 0 && !p.view.isDestroyed ? p : null;
});

// The formatting bar over the text, on a computer (0396): while the person has it shown, where the document may be
// changed, in the rich view, for a format that gives buttons (a source file gives none). In the pane's top band, over
// the editor (its `.format-bar-place`), so what features float over the text's top (Find, the Outline) is under it. On a
// touch screen the bar is at the foot (above). Of several in a component's view, the one worked in has it, where the view says (1156).
const barPlace = computed(() => {
  void mounted.value;
  void view.value;
  void previewBar.value;
  void frameTick.value;
  return frame.top();
});
/**
 * The bar over the text: the live editor's; while the room connects, the preview's (0653), so it is there as the
 * document is, and works on what is typed there (undo is the room's: none yet).
 */
const nothingToDo: Command = () => false;
const barNow = computed(() => {
  const v = view.value ?? barView.value;
  if (v && bar.value) return { view: v, ...bar.value };
  const p = previewBar.value;
  return p && loading.value && preview.value !== null && previewEditable.value ? { view: p.view, items: p.items, undo: nothingToDo, redo: nothingToDo } : null;
});
const topBarShown = computed(() => {
  const b = barNow.value;
  return !!formatBarOn.value && !coarse.value && !!barPlace.value && !!b && b.items.length > 0 && !b.view.isDestroyed && !readOnly.value && !showSource.value;
});

/**
 * The bar's room kept while the document opens (1134): its buttons are its format's to give, and come after its text, which
 * would move down as they did. Not where the format has said it gives none.
 */
const barComing = computed(() => {
  const p = previewBar.value;
  return !!formatBarOn.value && !coarse.value && !!barPlace.value && !topBarShown.value && loading.value && !error.value && !readOnly.value && !showSource.value && !frame.type.lines
    && !(p && formatEditor.value && p.items.length === 0);
});

// What a feature shows beside the cursor (0316: the links component's bubble, where the link the cursor is in goes,
// with Open and Edit): the first to offer, only while the editor has the focus and the document may be changed.
const atCursor = shallowRef<(FeatureAtCursor & { top: number; left: number }) | null>(null);
function drawAtCursor() {
  const v = view.value;
  const box = scroller.value;
  let offer: FeatureAtCursor | null = null;
  if (v && box && !v.isDestroyed && !readOnly.value && !showSource.value && v.hasFocus()) {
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
  atCursor.value = {
    ...offer,
    top: c.bottom + 6 - outer.top + box.scrollTop,
    left: Math.max(8, c.left - outer.left + box.scrollLeft - 12),
  };
}
watch([tick, featureTick, focusTick, view, () => showSource.value, () => readOnly.value], drawAtCursor, { flush: 'post' });
/**
 * What is drawn beside the text at the cursor kept inside the pane (0343): placed at the cursor, it would reach past a
 * narrow pane's edge, and the whole document scroll sideways.
 */
function keepInside() {
  const box = scroller.value;
  if (!box) return;
  const edge = box.clientWidth + box.scrollLeft - 8;
  for (const el of box.querySelectorAll<HTMLElement>(':scope > .editor-at-cursor')) {
    const over = el.offsetLeft + el.offsetWidth - edge;
    if (over > 0) el.style.left = `${Math.max(box.scrollLeft + 8, el.offsetLeft - over)}px`;
  }
}
watch([atCursor, barShown], keepInside, { flush: 'post' });
// How the features stand changed (their settings, say): drawn again with it.
watch(contributed, () => featureTick.value++);
let resizeObserver: ResizeObserver | null = null;
onMounted(() => {
  if (typeof ResizeObserver === 'undefined' || !scroller.value) return;
  resizeObserver = new ResizeObserver(() => featureTick.value++);
  resizeObserver.observe(scroller.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());
/**
 * A feature's menu entries as items to draw (what it offers with the selection): a command it names (`{ command }`) as
 * its `editor` command is, its label and keys, done in this document.
 */
function menuItems(feature: string, entries: FeatureMenuEntry[]): FeatureMenuItem[] {
  const named = entries.some((e) => 'command' in e) ? props.ctx.window.editorCommands() : [];
  return entries.flatMap((e): FeatureMenuItem[] => {
    // A note is a line of the ⋯ menu's, not an item of the selection's.
    if ('note' in e) return [];
    if (!('command' in e)) return [e];
    const c = named.find((x) => x.feature === feature && x.id === e.command);
    if (!c) {
      console.error(`[kuraa] a menu names the command ${e.command}, which its feature does not have`);
      return [];
    }
    return [{ label: e.label ?? c.label, ...(c.keys ? { keys: c.keys } : {}), ...(e.testid ? { testid: e.testid } : {}), run: () => void runFeatureCommand(feature, c.id) }];
  });
}

/** The text's right-click menu's words (0791), in the language shown now. */
const menuWords = (): TextMenuWords => ({ cut: S.menu.cut, copy: S.menu.copy, copyImage: S.menu.copyImage, paste: S.menu.paste, noSuggestions: S.menu.noSuggestions, learn: S.menu.learn, changeBack: S.menu.changeBack });
/**
 * The text's right-click menu (0791), at a point of the page, for the selection as it now is: the spelling of the word
 * there (the device's spell checker, where the page can ask it), Cut, Copy and Paste, what features offer with the
 * selection, and at the place itself (1134: Split here), then the format's own (`own`: a table's rows and columns, which asks for it through its editor context).
 */
async function openTextMenu(at: { x: number; y: number }, own: FormatMenuItem[] = []): Promise<void> {
  const v = view.value;
  if (!v || v.isDestroyed) return;
  const hit = v.posAtCoords({ left: at.x, top: at.y });
  const checker = props.ctx.platform('spelling');
  const spelling = checker ? { suggest: (word: string) => checker.suggest(word), learn: (word: string) => checker.learn(word) } : undefined;
  const words = menuWords();
  const spelled = hit ? await spellingItems(v, spelling, hit.pos, words) : [];
  // (The spell checker answers a moment later in the desktop app: the document may have gone meanwhile.)
  if (v.isDestroyed || view.value !== v) return;
  const keysOf: Record<'cut' | 'copy' | 'paste', string> = { cut: 'Mod-x', copy: 'Mod-c', paste: 'Mod-v' };
  const refused = (edit: 'cut' | 'copy' | 'paste') => props.ctx.notify(S.menu.byKeys(props.ctx.keyLabel(keysOf[edit])), 'info');
  const drawn = (items: FeatureMenuItem[]) => items.map((a): WindowMenuItem => ({ label: a.label, run: a.run, ...(a.keys ? { keys: a.keys } : {}), ...(a.disabled ? { disabled: true } : {}), ...(a.title ? { title: a.title } : {}), ...(a.testid ? { testid: a.testid } : {}) }));
  const format = own.map((i): WindowMenuItem => ({ label: i.label, run: () => i.run?.(), ...(i.run ? {} : { disabled: true }), ...(i.danger ? { danger: true } : {}), ...(i.divided ? { divided: true } : {}), ...(i.testid ? { testid: i.testid } : {}) }));
  // A word the system corrected first, as the system's own menu has it; then its spelling.
  const back = hit ? changeBackItems(v, hit.pos, words) : [];
  await props.ctx.window.menu(at, grouped([[...back, ...spelled], clipboardItems(v, words, refused), drawn(selectionActionsIn(v)), drawn(offeredIn(v, 'placeActions')), format]));
}
/**
 * A right-click in the text (0791), on a computer: the text's menu, for the selection as the system leaves it (a word
 * selected on a Mac). Not on a touch screen, whose long press is the system's (it selects); not with ⇧ held, which
 * gives the browser's own menu (its spelling where the page cannot ask the spell checker, in a browser); not in a part
 * of the text with a menu of its own (a table's cells, whose format opens this menu with its items: taken already).
 */
function onTextMenu(e: MouseEvent) {
  const v = view.value;
  if (e.defaultPrevented || e.shiftKey || !v || v.isDestroyed || showSource.value) return;
  const pointer = 'pointerType' in e ? (e as PointerEvent).pointerType : '';
  if (pointer === 'touch' || (!pointer && coarse.value)) return;
  if (!onText(v, e.target)) return;
  e.preventDefault();
  takeDomSelection(v);
  void openTextMenu({ x: e.clientX, y: e.clientY });
}

/** A feature's state in the open document's room, for its panels (null if it keeps none here). */
const featureState = (id: string): FeatureState | null => featureEditors.find((f) => f.id === id)?.state ?? null;

/**
 * Run a command the format offers by name (those its menu lists among them, 1000 M3); false if it has none, or it did
 * not apply.
 */
function command(name: string): boolean {
  const v = view.value;
  const c = name === 'insertFile' ? undefined : (commands as Readonly<Record<string, unknown>>)[name];
  if (!v || typeof c !== 'function' || showSource.value) return false;
  // What changes the document is not done to one that may not be changed (0136); going somewhere in it is (its menu's
  // `when`: going to a conflict).
  const when = formatEditor.value?.menu?.find((m) => m.id === name)?.when ?? (name === 'nextConflict' ? 'conflicts' : 'editing');
  if (!v.editable && when === 'editing') return false;
  v.focus();
  return (c as Command)(v.state, v.dispatch, v);
}
// Features' parts over the editor (0313) are the rich view's: stopped as the Source view is shown, drawn again as it goes.
watch(() => showSource.value, (s) => {
  const v = view.value;
  if (s) stopOvers();
  else if (v && !v.isDestroyed) {
    drawOvers(v);
    // Back in the text where the source was, once it is drawn.
    if (source && goesOn()) {
      pendingRange = source.range();
      void nextTick(applyRange);
    }
  }
});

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

/** Whoever follows the open document (the shell, for the surfaces about it): told of each change. */
const changeListeners = new Set<() => void>();
function changed() {
  for (const fn of [...changeListeners]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] what follows the open document failed', e);
    }
  }
}
// Shown or gone (opened again), drawn again (a feature's state, its settings), the Source view: told.
watch(view, changed, { flush: 'sync' });
watch([featureTick, showSource], changed);
/** The live view, while it is shown. */
const liveView = (): EditorView | null => (view.value && !view.value.isDestroyed ? view.value : null);
/**
 * The open document, as the shell has it (0423 §3: `OpenDocument`): its common reads, any editor's, and ProseMirror's
 * view beside them. One for as long as this editor is drawn; told to the shell each time it is opened (again).
 */
const openDocument: OpenDocument = markRaw({
  path: frame.path,
  type: frame.type,
  selection: () => {
    const v = liveView();
    if (!v) return null;
    const { doc, selection } = v.state;
    const map = sourceMapOf(frame.type, doc, frame.type.parse(frame.type.serialize(doc)));
    return { from: map.toText(selection.from), to: map.toText(selection.to) };
  },
  view: liveView,
  source: () => showSource.value,
  header: () => openHeaderNow(),
  state: (feature: string) => featureState(feature),
  onChange: (fn: () => void) => {
    changeListeners.add(fn);
    return () => void changeListeners.delete(fn);
  },
  reveal: (at: Reveal) => documentActions.reveal(at),
  command: (name: string) => command(name),
  run: (feature: string, id: string) => runFeatureCommand(feature, id),
  text: () => documentActions.text(),
  replaceText: (text: string) => documentActions.replaceText(text),
  replaceRange: (from: number, to: number, text: string) => documentActions.replaceRange(from, to, text),
  focus: () => (showSource.value ? source : liveView())?.focus(),
  place: () => placeNow() as unknown as Json | null,
});

/**
 * Becoming read-only, or editable again (the workspace's rules changed, as its room says): the view asks `editable`
 * again. A feature given the document (told whether it is read-only as it opened it) opens it again, told anew, where
 * the person was.
 */
function mayChanged(ro: boolean) {
  if (ro === readOnly.value) return;
  const v = view.value;
  // Heard while its room connects: the preview is drawn again as its file reads, what was typed in it let go of (1100).
  if (ro && !v && previewDoc.value?.typed()) props.ctx.notify(S.editor.typedNotKept, 'warn', { document: true });
  readOnly.value = ro;
  if (!v) return;
  if (!ro) loadCodemirrorSoon();
  if (featureEditors.length) return reopen();
  v.setProps({});
  // Its code blocks are editors of their own, asked nothing by that (0136).
  editableChanged(v);
  source?.setReadOnly(ro);
}

function inSource(show: (s: SourceEditor) => void) {
  if (source) show(source);
  else toShowInSource = show;
}
/** Whether the text and its source, switched between, are what the person is in: not another pane, nor Settings. */
const goesOn = () => frame.active() && !props.ctx.window.modalOpen();
/** The Source view just drawn: what was asked for shown in it, else the person where they were, or the cursor in it. */
function startInSource(s: SourceEditor, switched: boolean) {
  const opening = sourceOpening;
  sourceOpening = null;
  s.scroller.addEventListener('scroll', onScrolled, { passive: true });
  const show = toShowInSource;
  toShowInSource = null;
  if (show) return show(s);
  // Switched to from the text: the person goes on in it where they were, unless it was from Settings, which they are still in.
  if (switched) {
    const at = goesOn() ? openDocument.selection() : null;
    if (at) s.showRange(at);
    return;
  }
  if (opening?.place) {
    if (opening.place.source) s.restore(opening.place.source);
    const { free, tabClicked } = focusBack();
    if (free && (opening.place.focus || tabClicked)) s.focus();
    return;
  }
  // First opened, with nothing of the kind: the cursor in it, as in the text (0641, 0905).
  if (opening?.first && !revealAsked && mayTakeFocus(opening.was)) s.toTextEnd();
}

// The editable Source view, while it is shown. It starts from the file as it is
// on disk, so blocks nobody has touched show exactly as written. Its code (CodeMirror's) and its format's look, which
// may come as it is first asked for (0997), are loaded as it is first shown, with the file's text.
watch([() => showSource.value, view], ([showSource, v], [, had], onCleanup) => {
  if (!showSource || !v) return;
  // Switched to over the text the person is in, or the document opened in it (1019).
  const switched = had === v;
  const { type } = frame;
  const from = room;
  let cancelled = false;
  const look = Promise.resolve(formats.source(type.id)).catch((e: unknown) => {
    console.error('[kuraa] the Source view’s look could not be loaded', e);
    return null;
  });
  Promise.all([from ? from.fileText().catch(() => '') : Promise.resolve(''), import('./SourceEditor.js'), look]).then(([onDisk, { SourceEditor }, look]) => {
    if (cancelled || !sourceMount.value || v.isDestroyed) return;
    const initial = type.serialize(v.state.doc, onDisk ? type.parse(onDisk) : undefined);
    source = new SourceEditor(sourceMount.value, v, type, initial, !!readOnly.value, shownLanguage, look);
    startInSource(source, switched);
  }, (e: unknown) => console.error('[kuraa] the Source view could not be loaded', e));
  onCleanup(() => {
    cancelled = true;
    toShowInSource = null;
    source?.scroller.removeEventListener('scroll', onScrolled);
    source?.destroy();
    source = null;
  });
}, { flush: 'post' });
</script>

<template>
  <div :class="['editor-pane', { 'editor-embedded': embedded }]">
    <ErrorBanner v-if="error" :explained="ctx.explain(error)" :lead="S.editor.couldNotOpen(name)" :details-label="S.common.details" />
    <div v-if="loading && !error && !previewShown && slow" class="editor-loading">{{ S.editor.opening(name) }}</div>
    <div v-if="previewShown" ref="previewScroller" :class="['editor-scroll', 'editor-preview', { 'editor-margin-kept': marginKept, 'editor-preview-typed': previewEditable, 'editor-under-bar': topBarShown || barComing }]" aria-busy="true" data-testid="editor-preview" @scroll.passive="previewScroll" @touchstart.passive="previewTouch" @pointerdown="previewTouch" @focusin="previewFocus(true)" @focusout="previewFocus(false)">
      <div ref="previewBand" class="editor-over-title-at" />
      <ReadOnlyDoc ref="previewDoc" :text="preview!" :type="frame.type" :path="frame.path" :format-editor="formatEditor" :blocks="ctx.service(KURAA_BLOCKS)" :contributions="formatContributions" :questions="questions" :editable="previewEditable" :typing="previewTyping" :rows="titleRows()" @drawn="previewDrawn" @changed="previewTick++" />
    </div>
    <!-- Features' parts of the line under the title (0375), in the element the format's editor puts there. -->
    <Teleport v-if="titled && !embedded" :to="underTitle">
      <UnderTitle :parts="underParts" :path="frame.path" :view="() => view" :header="openHeaderNow" :read-only="!!readOnly" :tick="docVersion + previewTick" />
    </Teleport>
    <!-- Features' own parts over this editor's top right (find's bar: 0313), each its element. -->
    <div v-show="view && !showSource" ref="overs" class="editor-overs" />
    <div v-show="!showSource && !previewShown" ref="scroller" :class="['editor-scroll', { 'editor-margin-tags': marginTags, 'editor-margin-marks': margin.length > 0, 'editor-margin-kept': marginKept, 'editor-under-bar': topBarShown || barComing }]" :data-features="featuresHere || undefined" @mousedown="onBlankMouseDown" @contextmenu="onTextMenu">
      <div ref="liveBand" class="editor-over-title-at" />
      <div ref="mount" :class="frame.type.lines ? 'editor-mount editor-mount-lines' : 'editor-mount'" />
      <div v-if="dropCaret" class="editor-drop-caret" :style="{ top: `${dropCaret.top}px`, left: `${dropCaret.left}px`, height: `${dropCaret.height}px` }" data-testid="drop-caret" />
      <button
        v-for="m in margin"
        :key="m.key"
        type="button"
        :class="['editor-mark', { 'editor-mark-tag': m.kind === 'tag', 'editor-mark-icon': m.kind !== 'tag' && m.icon, 'editor-mark-active': m.active }]"
        :style="m.kind === 'tag' ? { top: `${m.at}px`, left: `${m.left}px`, maxWidth: `${m.room}px`, '--mark-color': m.color ?? 'var(--muted)' } : { top: `${m.at}px`, left: `${m.left}px`, color: m.color }"
        :title="m.title"
        :aria-label="m.title ?? m.label"
        :data-testid="m.testid ?? (m.kind === 'tag' ? 'feature-tag' : 'feature-mark')"
        @mousedown.stop.prevent
        @mouseenter="m.hover?.(true)"
        @mouseleave="m.hover?.(false)"
        @click="runMark(m, $event)"
      ><svg v-if="m.kind !== 'tag' && m.icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path v-for="(d, i) in m.icon.paths" :key="i" :d="d" /></svg><template v-else>{{ m.label }}</template></button>
      <div
        v-if="atCursor"
        class="editor-at-cursor"
        role="toolbar"
        :aria-label="atCursor.label"
        :style="{ top: `${atCursor.top}px`, left: `${atCursor.left}px` }"
        :data-testid="atCursor.testid"
        @mousedown.stop.prevent
      >
        <span class="editor-at-cursor-text" :title="atCursor.title" :data-testid="atCursor.textTestid">{{ atCursor.text }}</span>
        <button
          v-for="a in atCursor.items"
          :key="a.label"
          type="button"
          :title="a.title ?? (a.keys ? ctx.keyLabel(a.keys) : undefined)"
          :disabled="a.disabled"
          :data-testid="a.testid"
          @click="a.run()"
        >{{ a.label }}</button>
      </div>
    </div>
    <!-- Over the title (0413, 0414): features' band across the page, and the row above the title (the icon), in the element the
         format's editor puts there. One for the preview and the live editor (1036): moved as the one takes the other's place. -->
    <Teleport v-if="titled && !embedded && !frame.type.lines && frame.type.header?.block && (previewShown ? previewBand : liveBand)" :to="previewShown ? previewBand : liveBand">
      <OverTitle :parts="overParts" :path="frame.path" :view="() => view" :header="openHeaderNow" :read-only="!!readOnly" :tick="docVersion + previewTick" :files="pageFiles" :row="overTitle" :dialog="ctx.window.dialog" />
    </Teleport>
    <div v-if="showSource && view" ref="sourceMount" class="editor-source" />
    <Teleport v-if="topBarShown && barNow && barPlace" :to="barPlace">
      <FormatBar :view="barNow.view" :items="barNow.items" :undo="barNow.undo" :redo="barNow.redo" :tick="tick + previewTick" :key-label="ctx.keyLabel" :fades="barFades" place="top" />
    </Teleport>
    <Teleport v-else-if="barComing && barPlace" :to="barPlace">
      <div class="editor-format-bar editor-format-bar-top" aria-hidden="true" data-testid="format-bar-coming" />
    </Teleport>
    <Teleport v-if="!view && previewFootBar" :to="paneFoot ?? 'body'" :disabled="!embedded">
      <FormatBar :view="previewFootBar.view" :items="previewFootBar.items" :undo="nothingToDo" :redo="nothingToDo" :tick="previewTick" :key-label="ctx.keyLabel" />
    </Teleport>
    <Teleport v-if="barShown && view && bar" :to="paneFoot ?? 'body'" :disabled="!embedded">
      <FormatBar :view="view" :items="bar.items" :undo="bar.undo" :redo="bar.redo" :tick="tick" :key-label="ctx.keyLabel" :actions="selectionActions" />
    </Teleport>
    <Teleport v-else-if="actionsShown && view" :to="paneFoot ?? 'body'" :disabled="!embedded">
      <FormatBar :view="view" :items="[]" :undo="nothingToDo" :redo="nothingToDo" :tick="tick" :key-label="ctx.keyLabel" :actions="selectionActions" actions-only />
    </Teleport>
  </div>
</template>
