// The Pandoc markdown editor: what the format does in the editor. Typing the
// markdown for a construct turns it into that construct (Backspace straight
// afterwards turns it back); key bindings for marks, headings and lists;
// footnotes as a word processor has them (./notes.ts). The title, the YAML header kept out of the page and the open
// document's header are the editor's, made from the type's header (0428 §2), its form in Settings the core's (1008); the Source view's
// look (./source.ts) is the format's page half's (./component.ts), for any surface.
//
// `createPandocEditor` is the extension point, as `createPandocType` is for the
// format: R Markdown adds its chunks through it (format-pandoc's contract, `format-pandoc.extension`).
import type { EditorContext, FormatEditor, FormatMenuCommand, HelpItem, NodeLook } from '@kuraa-writer/prosemirror-kit';
import { smartPunctuation } from './smartPunctuation.js';
import type { Attrs, Mark, MarkType, NodeType, Schema } from 'prosemirror-model';
import { Plugin, TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { findWrapping } from 'prosemirror-transform';
import { chainCommands, createParagraphNear, exitCode, lift, liftEmptyBlock, newlineInCode, setBlockType, splitBlock, toggleMark, wrapIn } from 'prosemirror-commands';
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { InputRule, inputRules, textblockTypeInputRule, undoInputRule, wrappingInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { footnotes } from './notes.js';
import { cursorInOwnVersion, cursorOutOfOriginal, nextConflict } from './conflicts.js';
import { columnBackspace, columnDelete, columnsOnEnter, columnsPlugin, divViews } from './columns.js';
import { citationPlugins, citationRules, citationViews } from './citations.js';
import { fenceKindsPlugin } from './fences.js';
import { imagePlacement, imagePlugins, imageRules, imageViews, insertFile } from './images.js';
import { imageCopy } from './imageCopy.js';
import { insertTable, tableEnter, tableKeys, tablePlugins } from './tables.js';
import { tableWidths } from './tableWidths.js';
import { pandocBar } from './bar.js';
import { joinAfterList, liftAtItemStart, listRules, switchList } from './lists.js';
import { splitTask, taskPlugin, taskRules, untask } from './tasks.js';
import { markerPlugin } from './markers.js';
import { texDefinitions } from './math.js';
import { crossrefPlugin } from './crossrefs.js';
import { includePlugin } from './includes.js';
import { calloutsOf, divOnEnterWith } from './blockdivs.js';
import { definitionEnter, definitionRule } from './deflists.js';
import { openAlignMenu, openColourMenu, toggleIndexed } from './looks.js';

export { arrangeNotes } from './notes.js';
export { pandocHeaderFields } from '../header.js';
export { conflictPositions, nextConflict, versionDateLabel, versionLabel } from './conflicts.js';
export { Bibliography, citationLabel, describeEntry } from './citations.js';
export { addColumn, addRow, buildTable, cellAt, deleteColumn, deleteRow, deleteTable, goToCell, headerCells, insertTable, spanAt, widenColumn, wordAt } from './tables.js';
export { workspacePath } from './paths.js';
export { joinAfterList, liftAtItemStart, listRules, switchList } from './lists.js';
export { splitTask, taskPlugin, taskRules, untask } from './tasks.js';
export { IMAGE_TYPES, MAX_IMAGE_BYTES, aloneImage, imagePlacement } from './images.js';
export { besideBlock, columnBackspace, columnDelete, columnNode, columnsOnEnter, columnsNode, columnsPlugin, columnWidth, dropBeside, isColumn, isColumns, scaledWidths, sideOf, tidyColumns } from './columns.js';

export interface PandocEditorExtension {
  /**
   * A fence line typed then Enter or a space: ```` ``` ````, ```` ```lang ````, ```` ```{…} ````.
   * Return the block to make for `info`, or null for Pandoc's code block.
   */
  fence?(info: string, schema: Schema): { type: NodeType; attrs: Attrs } | null;
  /** The block that runs code in a language, where the extension has one (its editor module's `chunkFor`, 0510). */
  chunkFor?(language: string, schema: Schema): { type: NodeType; attrs: Attrs } | null;
  /** More key bindings, taking precedence over Pandoc's. */
  keys?(schema: Schema, ctx: EditorContext): Record<string, Command>;
  /** More typing cues, tried before Pandoc's. */
  rules?(schema: Schema): InputRule[];
  /**
   * How the editor draws its own nodes (its code blocks and chips), after Pandoc's (one with the same name replaces
   * Pandoc's): the look of 0002's hints, its type's `semantics` saying what they mean.
   */
  views?: Record<string, NodeLook>;
  /** What its cues and keys do, for the Markdown and shortcuts sheet (each of its keys should be here). */
  help?: HelpItem[];
}

/** Insert a node at the cursor, putting the cursor inside it if it holds text. */
export const insertNode = (type: NodeType | undefined, attrs?: Attrs): Command => (state, dispatch) => {
  if (!type) return false;
  const node = type.createAndFill(attrs);
  if (!node) return false;
  if (dispatch) {
    const tr = state.tr.replaceSelectionWith(node);
    const pos = tr.selection.from;
    if (node.isTextblock || node.type.spec.code) tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, pos - node.nodeSize + 1))));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/**
 * The link the selection is in or on (all of it in one link), as its range in the
 * document; null if none. A cursor just after a link's last letter is in it.
 */
export function linkAt(state: EditorState, type: MarkType): { from: number; to: number; href: string } | null {
  const { $from, $to, from, to } = state.selection;
  if (!$from.parent.inlineContent || !$from.sameParent($to)) return null;
  // The paragraph's links, each as one run of text however its other marks change along it.
  const runs: { from: number; to: number; mark: Mark }[] = [];
  const start = $from.start();
  $from.parent.forEach((child, offset) => {
    const mark = type.isInSet(child.marks);
    if (!mark) return;
    const a = start + offset;
    const last = runs[runs.length - 1];
    if (last && last.to === a && mark.eq(last.mark)) last.to = a + child.nodeSize;
    else runs.push({ from: a, to: a + child.nodeSize, mark });
  });
  const run = runs.find((r) => r.from <= from && to <= r.to);
  return run ? { from: run.from, to: run.to, href: String(run.mark.attrs.href ?? '') } : null;
}

/**
 * A link's address as typed or pasted, tidied: spaces and `<…>` around it
 * taken away, and an address pasted after the `https://` the dialog offers
 * (`https://https://…`) given one scheme. Nothing but a scheme is no address.
 */
export function tidyHref(typed: string): string {
  let href = typed.trim().replace(/^<(.*)>$/s, '$1').trim();
  const doubled = /^[a-z][a-z0-9+.-]*:\/\/(?=[a-z][a-z0-9+.-]*:)/i;
  while (doubled.test(href)) href = href.replace(doubled, '');
  return /^[a-z][a-z0-9+.-]*:(\/\/)?$/i.test(href) ? '' : href;
}

/**
 * ⌘K (and ⌘⇧K): link the selected text, asking for the address; in a link,
 * change its address, or take the link away (the address emptied).
 */
const editLink = (schema: Schema, ctx: EditorContext): Command => (state, dispatch, view) => {
  const link = schema.marks.link!;
  const at = linkAt(state, link);
  if ((!at && state.selection.empty) || !view) return false;
  if (dispatch) {
    void ctx.ui.askText('Link address', at?.href || 'https://', at ? 'Change link' : 'Add link').then((answer) => {
      if (answer === null || view.isDestroyed) return;
      const href = tidyHref(answer);
      // Where it is now: remote edits made while the dialog was open have moved it.
      const now = linkAt(view.state, link);
      const { from, to, empty } = view.state.selection;
      const range = now ?? (empty ? null : { from, to });
      if (!range) return;
      const tr = view.state.tr.removeMark(range.from, range.to, link);
      if (href) tr.addMark(range.from, range.to, link.create({ href }));
      else if (!now) return;
      view.dispatch(tr);
      view.focus();
    });
  }
  return true;
};

/** `**text**` and the like: drop the delimiters and mark what was between them, keeping its marks. */
/**
 * A list's cue typed straight after a line break (Shift-Return, 0891): "Advantages:", a break, then "- ". Pandoc reads a
 * cue only at a paragraph's start, and the rules above only fire there, so it stayed a dash. Here the break is where the
 * paragraph splits, the line after it the list's first item.
 */
export function afterBreakRule(pattern: RegExp, list: NodeType | undefined, hardBreak: NodeType | undefined, paragraph: NodeType | undefined, attrs: (m: RegExpMatchArray) => Attrs): InputRule | null {
  if (!list || !hardBreak || !paragraph) return null;
  return new InputRule(pattern, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    if ($start.parent.type !== paragraph || state.doc.nodeAt(start)?.type !== hardBreak) return null;
    // The break and the cue gone, the paragraph split where the break was: the line after it a paragraph of its own.
    const tr = state.tr.delete(start, end).split(start);
    const range = tr.doc.resolve(start + 2).blockRange();
    const wrapping = range && findWrapping(range, list, attrs(match));
    if (!wrapping) return null;
    return tr.wrap(range!, wrapping);
  });
}

/**
 * A superscript typed as a word processor has it (0891): x^2 or 10^th, then a space or a stop, the part after ^ raised.
 * The file still writes Pandoc's `x^2^`, which is typed as ever too. Not ^ on its own, nor a note's `^[`.
 */
export function caretSuperscript(type: MarkType | undefined): InputRule | null {
  if (!type) return null;
  return new InputRule(/(?<=[\p{L}\p{N})\]])\^([\p{L}\p{N}]+)([\s.,;:!?)])$/u, (state, match, start, end) => {
    const code = state.schema.marks.code;
    if (code && state.doc.rangeHasMark(start, end, code)) return null;
    const marks = state.doc.resolve(start).marks().filter((m) => m.type !== type);
    const raised = match[1]!;
    const after = match[2]!;
    const tr = state.tr.replaceWith(start, end, [state.schema.text(raised, type.create().addToSet(marks)), state.schema.text(after, marks)]);
    return tr.setSelection(TextSelection.create(tr.doc, start + raised.length + after.length)).setStoredMarks(marks);
  });
}

function markRule(pattern: RegExp, type: MarkType | undefined, attrs?: (m: RegExpMatchArray) => Attrs): InputRule | null {
  if (!type) return null;
  return new InputRule(pattern, (state, match, start, end) => {
    const inner = match[1]!;
    const open = match[0].indexOf(inner);
    // The last character of the closing delimiter has just been typed and is not in the document yet.
    const close = match[0].length - open - inner.length - 1;
    const code = state.schema.marks.code;
    if (code && state.doc.rangeHasMark(start, end, code)) return null;
    const tr = state.tr;
    tr.delete(end - close, end);
    tr.addMark(start + open, end - close, type.create(attrs?.(match)));
    tr.delete(start, start + open);
    tr.removeStoredMark(type);
    return tr;
  });
}

/** The block a fence makes: the extension's, or Pandoc's code block. */
function fenceBlock(info: string, schema: Schema, ext: PandocEditorExtension): { type: NodeType; attrs: Attrs } {
  return ext.fence?.(info, schema) ?? { type: schema.nodes.code_block!, attrs: { info } };
}

/** The block of a fence in place of the line it is typed on, the cursor in it. */
function fenceMade(state: EditorState, info: string, ext: PandocEditorExtension): Transaction {
  const { $from } = state.selection;
  const { type, attrs } = fenceBlock(info, state.schema, ext);
  const tr = state.tr.replaceWith($from.before(), $from.after(), type.create(attrs));
  return tr.setSelection(TextSelection.create(tr.doc, $from.before() + 1));
}

/** Enter on a line that is just a fence starts a code block (or what the extension makes of it). */
const fenceOnEnter = (schema: Schema, ext: PandocEditorExtension): Command => (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type !== schema.nodes.paragraph || $from.parentOffset !== $from.parent.content.size) return false;
  const fence = /^```\s*(\{[^}]*\}|[^`\s{]*)\s*$/.exec($from.parent.textContent);
  if (!fence) return false;
  dispatch?.(fenceMade(state, fence[1]!, ext).scrollIntoView());
  return true;
};

/** `$$` on a line of its own, then Enter: a display math block. */
const mathOnEnter = (schema: Schema): Command => (state, dispatch) => {
  const math = schema.nodes.math_display;
  const { $from, empty } = state.selection;
  if (!math || !empty || $from.parent.type !== schema.nodes.paragraph || $from.parent.textContent.trim() !== '$$') return false;
  if ($from.parentOffset !== $from.parent.content.size) return false;
  if (dispatch) {
    const tr = state.tr.replaceWith($from.before(), $from.after(), math.create());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.before() + 1)).scrollIntoView());
  }
  return true;
};

function markdownRules(schema: Schema, ext: PandocEditorExtension): InputRule[] {
  const n = schema.nodes;
  const m = schema.marks;
  // As in Pandoc: an opening delimiter must not follow a backslash or another
  // delimiter, and the text must not start or end with a space.
  const rules: (InputRule | null)[] = [
    textblockTypeInputRule(/^(#{1,6})\s$/, n.heading!, (x) => ({ level: x[1]!.length })),
    wrappingInputRule(/^\s*>\s$/, n.blockquote!),
    // A term, then `: ` on the next line: a definition list (0499, ./deflists.ts).
    definitionRule(schema),
    // In an empty item of the other kind of list: that item, as this kind (./lists.ts).
    ...listRules(schema),
    // "[ ] " or "[x] " at the start of a list item: a task (./tasks.ts).
    ...taskRules(schema),
    wrappingInputRule(/^\s*([-+*])\s$/, n.bullet_list!, (x) => ({ bullet: x[1] === '*' ? '*' : x[1] })),
    wrappingInputRule(/^(\d+)\.\s$/, n.ordered_list!, (x) => ({ order: Number(x[1]) }), (x, node) => node.childCount + node.attrs.order === Number(x[1])),
    afterBreakRule(/￼([-+*])\s$/, n.bullet_list, n.hard_break, n.paragraph, (x) => ({ bullet: x[1] === '*' ? '*' : x[1] })),
    afterBreakRule(/￼(\d+)\.\s$/, n.ordered_list, n.hard_break, n.paragraph, (x) => ({ order: Number(x[1]) })),
    // ```{…} then a space: whatever the extension makes of it (Pandoc alone waits for Enter).
    new InputRule(/^```(\{[^}]*\})\s$/, (state, x, start, end) => {
      const block = ext.fence?.(x[1]!, schema);
      if (!block) return null;
      return state.tr.delete(start, end).setBlockType(start, start, block.type, block.attrs);
    }),
    textblockTypeInputRule(/^```([^`\s{]*)\s$/, n.code_block!, (x) => ({ info: x[1] ?? '' })),
    n.horizontal_rule ? new InputRule(/^(?:---|\*\*\*|___)$/, (state, _x, start) => {
      const $start = state.doc.resolve(start);
      // Only when the paragraph holds nothing else (two characters typed, the third arriving now).
      if ($start.parent.type !== n.paragraph || $start.parentOffset !== 0 || $start.parent.content.size !== 2) return null;
      const tr = state.tr.replaceWith($start.before(), $start.after(), [n.horizontal_rule!.create(), n.paragraph!.create()]);
      return tr.setSelection(TextSelection.create(tr.doc, $start.before() + 2));
    }) : null,
    markRule(/(?<![*\\])\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, m.strong),
    markRule(/(?<![_\\\w])__([^_\s](?:[^_]*[^_\s])?)__$/, m.strong),
    markRule(/(?<![*\\])\*([^*\s](?:[^*]*[^*\s])?)\*$/, m.em),
    markRule(/(?<![_\\\w])_([^_\s](?:[^_]*[^_\s])?)_$/, m.em),
    markRule(/(?<![~\\])~~([^~\s](?:[^~]*[^~\s])?)~~$/, m.strike),
    markRule(/(?<![~\\])~([^~\s]+)~$/, m.subscript),
    markRule(/(?<![\^\\])\^([^^\s]+)\^$/, m.superscript),
    caretSuperscript(m.superscript),
    markRule(/(?<![`\\])`([^`]+)`$/, m.code),
    markRule(/(?<![!\\])\[([^\]]+)\]\(([^)\s]+)\)$/, m.link, (x) => ({ href: x[2] })),
    // A digit typed straight after math makes it the text it was typed as (0136): to Pandoc `$…$` before a digit is
    // not math, so a range of prices (`from $5-$10`) made math of `5-`, which the file was then read without.
    // (The math is the one character the rules see for a node; Backspace gives it back.)
    n.math_inline ? new InputRule(/￼\d$/, (state, x, start, end) => {
      const math = state.doc.nodeAt(start);
      if (!math || math.type !== n.math_inline || math.attrs.display) return null;
      return state.tr.replaceWith(start, end, schema.text(`$${String(math.attrs.tex)}$${x[0].slice(1)}`, math.marks));
    }) : null,
    n.math_inline ? new InputRule(/(?<![\\$\w])\$([^\s$](?:[^$]*[^\s$])?)\$$/, (state, x, start, end) =>
      state.tr.replaceWith(start, end, n.math_inline!.create({ tex: x[1] }))) : null,
    // $$tex$$ in a line: display math there.
    n.math_inline ? new InputRule(/(?<![\\$\w])\$\$([^\s$](?:[^$]*[^\s$])?)\$\$$/, (state, x, start, end) =>
      state.tr.replaceWith(start, end, n.math_inline!.create({ tex: x[1], display: true }))) : null,
  ];
  return rules.filter((r): r is InputRule => r !== null);
}

/**
 * The key bindings of a Pandoc document: marks, blocks, lists, footnotes,
 * tables, conflicts, and the extension's. Each key with a modifier is named in
 * PANDOC_HELP (a test checks), so the shortcuts sheet lists what is bound.
 */
export function pandocKeys(schema: Schema, ctx: EditorContext, ext: PandocEditorExtension = {}, notes = footnotes(schema, ctx)): Record<string, Command> {
  const n = schema.nodes;
  const m = schema.marks;
  // In a note, Shift+Enter starts a new paragraph; elsewhere it is a line break.
  const newParagraph = chainCommands(splitListItem(n.list_item!), newlineInCode, createParagraphNear, liftEmptyBlock, splitBlock);
  return {
    'Mod-b': toggleMark(m.strong!),
    'Mod-i': toggleMark(m.em!),
    'Mod-e': toggleMark(m.code!),
    'Mod-Shift-x': toggleMark(m.strike!),
    'Mod-k': editLink(schema, ctx),
    'Mod-Shift-k': editLink(schema, ctx),
    'Mod-Alt-0': setBlockType(n.paragraph!),
    'Mod-Alt-1': setBlockType(n.heading!, { level: 1 }),
    'Mod-Alt-2': setBlockType(n.heading!, { level: 2 }),
    'Mod-Alt-3': setBlockType(n.heading!, { level: 3 }),
    'Mod-Shift-8': chainCommands(switchList(n.bullet_list!), wrapInList(n.bullet_list!)),
    'Mod-Shift-7': chainCommands(switchList(n.ordered_list!), wrapInList(n.ordered_list!)),
    'Mod-Shift-.': wrapIn(n.blockquote!),
    'Mod-[': lift,
    'Mod-Alt-c': setBlockType(n.code_block!),
    'Mod-Alt-t': insertTable,
    // Word's keys for an index entry, and the colour and alignment menus beside them (1159).
    'Mod-Alt-Shift-x': toggleIndexed,
    'Mod-Alt-Shift-c': openColourMenu,
    'Mod-Alt-Shift-a': openAlignMenu,
    ...notes.keys,
    Enter: chainCommands(...(notes.enter ? [notes.enter] : []), fenceOnEnter(schema, ext), columnsOnEnter, divOnEnterWith(() => calloutsOf(ctx)), mathOnEnter(schema), ...tableEnter, definitionEnter, splitTask(splitListItem(n.list_item!))),
    'Shift-Enter': chainCommands(
      (state, dispatch, view) => (notes.inNote(state) ? newParagraph(state, dispatch, view) : false),
      exitCode,
      (state, dispatch) => {
        if (dispatch) dispatch(state.tr.replaceSelectionWith(n.hard_break!.create()).scrollIntoView());
        return true;
      },
    ),
    Backspace: chainCommands(undoInputRule, untask(n.list_item!), liftAtItemStart(n.list_item!), columnBackspace, joinAfterList),
    Delete: columnDelete,
    ...tableKeys(ctx.ui.askText, ctx.ui.textMenu),
    Tab: chainCommands(tableKeys().Tab!, sinkListItem(n.list_item!)),
    'Shift-Tab': chainCommands(tableKeys()['Shift-Tab']!, liftListItem(n.list_item!)),
    F8: nextConflict,
    ...(ext.keys?.(schema, ctx) ?? {}),
  };
}

/**
 * The commands the app's menus list (1000 M3), by their names in `commands`, with the keys `pandocKeys` binds for them:
 * a table put in where the text may be changed; the next conflict while the document keeps some.
 */
export const PANDOC_MENU: FormatMenuCommand[] = [
  { id: 'insertTable', label: 'Insert a table', keys: 'Mod-Alt-t' },
  { id: 'nextConflict', label: 'Next conflict', keys: 'F8', when: 'conflicts' },
];

const TEXT = 'Text';
const BLOCKS = 'Paragraphs';
const INSERT = 'Notes, citations, math';
const EDITING = 'Editing';

/**
 * What Pandoc markdown's cues and keys do: the Markdown and shortcuts sheet
 * (decisions 0008, 0040, 0085). One line for each thing, what to type for it
 * and its keys side by side; a note may name a key in braces ({Mod-Click}).
 */
export const PANDOC_HELP: HelpItem[] = [
  { group: TEXT, does: 'Bold', type: '**bold**', keys: ['Mod-b'] },
  { group: TEXT, does: 'Italic', type: '*italic*', keys: ['Mod-i'] },
  { group: TEXT, does: 'Struck through', type: '~~gone~~', keys: ['Mod-Shift-x'] },
  { group: TEXT, does: 'Code', type: '`code`', keys: ['Mod-e'] },
  { group: TEXT, does: 'Link', type: '[text](url)', keys: ['Mod-k', 'Mod-Shift-k'], note: '{Mod-Click} opens it' },
  { group: TEXT, does: 'Subscript, superscript', type: 'H~2~O x^2^', note: 'or x^2 and a space' },
  { group: TEXT, does: 'Colour, background', type: '[words]{.red}', keys: ['Mod-Alt-Shift-c'], note: 'or .red-background; nine colours; or the formatting bar’s Colour' },

  { group: BLOCKS, does: 'Heading 1, 2, 3', type: '# ## ###', keys: ['Mod-Alt-1', 'Mod-Alt-2', 'Mod-Alt-3'] },
  { group: BLOCKS, does: 'Plain paragraph', keys: ['Mod-Alt-0'] },
  { group: BLOCKS, does: 'Bullet list', type: '- ', keys: ['Mod-Shift-8'], note: 'at a line’s start, or after {Shift-Enter}' },
  { group: BLOCKS, does: 'Numbered list', type: '1. ', keys: ['Mod-Shift-7'] },
  { group: BLOCKS, does: 'Task (a box to tick)', type: '- [ ] ', note: '[x] for one done; click the box to tick it' },
  { group: BLOCKS, does: 'Block quote', type: '> ', keys: ['Mod-Shift-.'] },
  { group: BLOCKS, does: 'Code block', type: '```', enter: true, keys: ['Mod-Alt-c'], note: '```python for a language' },
  { group: BLOCKS, does: 'Line across the page', type: '---' },
  { group: BLOCKS, does: 'Centred, right, justified', type: '::: text-center', enter: true, keys: ['Mod-Alt-Shift-a'], note: 'or text-right, text-justify; or the formatting bar’s Alignment' },
  { group: BLOCKS, does: 'Note, tip, warning, caution, important', type: '::: note', enter: true, note: 'a box in its colour; click its title to change it; or the formatting bar’s Box' },
  { group: BLOCKS, does: 'Theorem, lemma, definition, …', type: '::: theorem', enter: true, note: 'numbered, and referred to as @thm-…; corollary, proposition, conjecture, example, exercise, solution, remark, algorithm too' },
  { group: BLOCKS, does: 'Proof', type: '::: proof', enter: true, note: 'ended with ∎' },
  { group: BLOCKS, does: 'Epigraph', type: '::: epigraph', enter: true, note: 'its last paragraph says whose' },
  { group: BLOCKS, does: 'Term and its meaning', type: ': ', note: 'at the start of the line after the term; Enter goes on to the next term' },

  { group: INSERT, does: 'References here', type: '::: references', enter: true, note: 'the works cited, listed where it is: ::: {#refs}' },
  { group: INSERT, does: 'Contents here', type: '::: contents', enter: true, note: 'the headings, listed where it is: ::: toc' },
  { group: INSERT, does: 'List of figures, of tables', type: '::: figures', enter: true, note: 'or ::: tables; ::: lof and ::: lot in the file' },
  { group: INSERT, does: 'Glossary', type: '::: glossary', enter: true, note: 'its terms and meanings, sorted in renders; refer to a term as @gls-term' },
  { group: INSERT, does: 'Term for the index', type: '[words]{.index}', keys: ['Mod-Alt-Shift-x'], note: 'listed under other words with entry="Harbour"' },
  { group: INSERT, does: 'Index here', type: '::: index', enter: true, note: 'the terms marked, with their pages in a PDF' },

  { group: INSERT, does: 'Footnote', type: '[^label]', keys: ['Mod-Alt-f'] },
  { group: INSERT, does: 'Inline note', type: '^[text]' },
  { group: INSERT, does: 'Citation', type: '@', note: 'pick from the bibliography' },
  { group: INSERT, does: 'Image', type: '![caption](file.png)', note: 'or paste or drop one; ⌥-drop one from the file list' },
  { group: INSERT, does: 'Image’s width and place', type: '{width=50% fig-align=right}', note: 'straight after an image; or select it, drag its sides, and place it from the bar above' },
  { group: INSERT, does: 'Columns', type: '::: columns', enter: true, note: 'or drag an image or selected text to the side of a paragraph; drag the gap between them' },
  { group: INSERT, does: 'Math', type: '$x^2$' },
  { group: INSERT, does: 'Display math', type: '$$', enter: true },
  { group: INSERT, does: 'Table', type: '| a | b |', enter: true, keys: ['Mod-Alt-t'] },

  { group: EDITING, does: 'List item in, out', keys: ['Tab', 'Shift-Tab'] },
  { group: EDITING, does: 'Out of a list or quote', keys: ['Mod-['] },
  { group: EDITING, does: 'Line break', keys: ['Shift-Enter'], note: 'in a note, a new paragraph; in a table, a new line in the cell' },
  { group: EDITING, does: 'Leave a code block or table', keys: ['Mod-Enter'] },
  { group: EDITING, does: 'Next cell, previous cell', keys: ['Tab', 'Shift-Tab'], note: 'in a table' },
  { group: EDITING, does: 'Rows and columns', keys: ['Shift-F10'], note: 'in a table; or right-click; select across rows to delete them together' },
  { group: EDITING, does: 'Next conflict', keys: ['F8'] },
];

/**
 * How the editor draws Pandoc's code blocks and chips (0002's hints' look, 0428 §1): what they mean, a block's language
 * and its run, is the type's `semantics.code`. Footnotes, inline notes and their references are drawn by the editor
 * module (./notes.ts); the header's block is kept out of the page by the editor (0428 §2).
 */
export const pandocViews: Record<string, NodeLook> = {
  code_block: { kind: 'code', languageAttr: 'info' },
  raw_block: { kind: 'code', language: 'markdown', header: { attr: '', prefix: 'raw' } },
  // Typeset in the page (0495), its TeX shown to be changed.
  // Its label after `math` (0501: `{#eq-energy}`, numbered and referred to as `@eq-energy`).
  math_display: { kind: 'code', language: 'latex', header: { attr: 'attrs', prefix: 'math', placeholder: '{#eq-…} to number it' }, typeset: 'tex' },
  raw_inline: { kind: 'atom', attr: 'text', className: 'format-pandoc-raw-inline' },
  citation: { kind: 'atom', attr: 'text', className: 'format-pandoc-citation' },
  math_inline: { kind: 'atom', attr: 'tex', className: 'format-pandoc-math-inline', prefix: '$', suffix: '$', typeset: 'tex', displayAttr: 'display' },
};

/**
 * The format's class on the editor's view of a Pandoc document (0426 H5): what its look (styles.css) puts under it, where
 * a rule is the document's as a whole (cells selected together, a task's item, a note's block, an image alone on its line).
 */
const pandocDoc = () => new Plugin({ props: { attributes: { class: 'format-pandoc-doc' } } });

/** A Pandoc markdown editor, optionally extended (R Markdown adds its chunks). */
export function createPandocEditor(ext: PandocEditorExtension = {}): FormatEditor {
  return {
    views: { ...pandocViews, ...(ext.views ?? {}) },
    texDefinitions,
    ...(ext.chunkFor ? { chunkFor: ext.chunkFor } : {}),
    plugins(ctx: EditorContext): Plugin[] {
      const { schema } = ctx;
      const notes = footnotes(schema, ctx);
      if (ctx.readOnly) return [pandocDoc(), ...notes.plugins, taskPlugin(true), markerPlugin(), imagePlacement(), imageCopy(ctx), crossrefPlugin(), includePlugin(ctx)];
      const keys = pandocKeys(schema, ctx, ext, notes);
      return [
        pandocDoc(),
        ...citationPlugins(ctx),
        // The kinds of block a fence may be, offered as it is typed (1134).
        ...fenceKindsPlugin(ctx, (language) => !!ext.chunkFor?.(language, schema), (state, info) => fenceMade(state, info, ext)),
        inputRules({ rules: [...(ext.rules?.(schema) ?? []), ...notes.rules, ...imageRules(schema), ...citationRules(schema), ...markdownRules(schema, ext)] }),
        keymap(keys),
        ...tablePlugins(ctx),
        tableWidths(),
        ...imagePlugins(ctx),
        imageCopy(ctx),
        imagePlacement(),
        cursorInOwnVersion(ctx),
        cursorOutOfOriginal(),
        columnsPlugin(ctx),
        ...notes.plugins,
        taskPlugin(false),
        markerPlugin(),
        // Figures, tables and equations numbered as they are written (0501).
        crossrefPlugin(),
        // Documents included in this one, as boxes (1157).
        includePlugin(ctx),
        // Quotation marks by the document's language, dashes and the ellipsis as typed (0274, step 4), where the person wants them.
        ...smartPunctuation({ language: () => ctx.language?.() ?? null, on: () => ctx.typing?.().smartPunctuation ?? true }),
      ];
    },
    nodeViews: (ctx) => ({
      ...footnotes(ctx.schema, ctx).nodeViews,
      ...divViews(!!ctx.readOnly, ctx),
      ...citationViews(ctx),
      ...imageViews(ctx),
    }),
    commands: (ctx) => ({ insertTable, nextConflict, insertFile: insertFile(ctx.path), editLink: editLink(ctx.schema, ctx) }),
    // Those the app's menus list (1000 M3: the menu bar's Document, Go to file's `>`), with the keys `pandocKeys` binds.
    menu: PANDOC_MENU,
    // The formatting bar on a touch screen (0315): its buttons do what the keys do.
    bar: (ctx) => (ctx.readOnly ? [] : pandocBar(ctx.schema, pandocKeys(ctx.schema, ctx, ext), calloutsOf(ctx))),
    help: [...PANDOC_HELP, ...(ext.help ?? [])],
  };
}

export const pandocEditor: FormatEditor = {
  ...createPandocEditor(),
  label: 'Markdown editing',
  description: 'Formatting as you type, footnotes, citations, images and tables.',
};
