// Coding (docs/decisions/0082-annotations.md, "Coding by #"), a type of annotation on the base
// (docs/decisions/0299-comments-and-coding-on-one-base.md), where the workspace codes: # typed over a selection, or at
// the caret, opens a box to name a code (./codebox): those there are suggested, and Enter applies the one named, or
// makes it (Code beside a selection, and ⌥⌘U, open it too). Each coding is a tag in the right margin with its code's
// name; its passage is highlighted only while it, or the passage, is pointed at; a tag opens what can be done (remove
// yours, find every passage with the code). Codes on the document as a whole are chips under its title. The Codes panel
// (the codebook as a tree, with counts: add, rename, define, colour, nest, merge, delete); the Retrieve panel (every
// passage coded with a code, and those under it, across the workspace). A file shown as it is (./shown; 0511: a PDF):
// its passages, and it as a whole, coded. A #tag written in the text (0584: a line of them, as Notion and Obsidian code
// a page): marked, and clicked, made a code of the document as a whole or of the paragraph above, the tag then taken out.
// A link a component says stands for a code (0589, `coding.links`: a link to a Khaani concept map) likewise, by a # after it.
import { TextSelection } from 'prosemirror-state';
import { UNDO_STEP } from '@kuraa-writer/prosemirror-kit';
import { Decoration, type EditorView } from 'prosemirror-view';
import type { Node, ResolvedPos } from 'prosemirror-model';
import { contribute, definePage, offer, SHELL_MENUS_2, SHELL_SURFACES_2, type Json, type PageContext, type SurfaceFrame, type WindowTransient } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS, type EditorParts, type MarginItem } from '@kuraa-writer/editor/contract';
import { KINDS, authorIn, button, codeOf, creator, el, namesOf, overlaps, screenAt, topAction, touchScreen, viewLink, whoMade, type AnnotatedDocument, type ClientKind, type Item, type KindEditor, type PeopleContext, type Shown, type Store } from '@kuraa-writer/annotations/contract';
import STYLES from '../styles.css?inline';
import { CODEBOOK, classifiedAs, codeTree, mergedInto, resolveCode, synonymsOf, type Code, type Codebook } from '../codebook.js';
import { openCodeBox, openMenu, type MenuItem, type Suggestion } from './codebox.js';
import { showPlace, shownFile } from './shown.js';
import { BRING, CHANGE_CODEBOOK, CODEBOOK_NOW, CODED, COUNTS, MISSING, RECODE, RETRIEVE, type CodebookChange } from '../routes.js';
import { CODE_LINKS, CODE_SCOPES, CODEBOOK_SERVICE, codesUnder, type CodebookCode, type CodebookService, type CodeLink } from '../contract.js';
import { codeLinksIn, linkRemoval, textWithout, type CodeLinkBlock } from '../links.js';
import { tagKey, tagsOfLine, type Tag } from '../tags.js';

const CODE_KEYS = 'Mod-Alt-u';

/** What coding keeps of the open document, beside the base's (`base`). */
interface Doc {
  base: Store;
  /** What is being coded while the code box is open (a passage, or a point: both ends one place): shown in the text meanwhile. */
  coding: { from: Json; to: Json } | null;
  /** The code box open for the document as a whole. */
  codingDocument: boolean;
  /** How to close the code box, while it is open. */
  closeBox: (() => void) | null;
  /** How to close the menu a tag in the margin last opened (closed already, it does nothing). */
  closeMenu: (() => void) | null;
  /** Typing as text what the code box was given (`#`, `# `): # then is typed, not taken for a code. */
  typing: boolean;
  /** The codings pointed at: by their tag in the margin, or by their passage in the text (their groups' keys). */
  hoverTag: string | null;
  hoverText: Set<string>;
  /** Its section under the title: the document's codes as a whole (made with the band), and what it showed as last drawn. */
  section: HTMLElement | null;
  codesShown: string;
  /** A tag in the text being made a code, while its code box is open (0584): where it is, and the paragraph above, while chosen. */
  tag: { from: number; to: number; passage: { from: number; to: number } | null } | null;
  /**
   * The pane narrow (0987), as the margin was last drawn (editor.plugins 1.3): a mark at each coded passage in place of
   * its tags.
   */
  narrow: boolean;
  /** The card a passage's mark opened (0987), and which passage's (`passageKey`), while it is open: drawn again as what it shows changes. */
  card: { pop: WindowTransient; refresh(): void } | null;
  cardFor: string | null;
}

// ---------------------------------------------------------------------------
// The codebook, as the client has it: one per workspace (per feature context), read from the host and read again
// when it says it changed.

export interface Codes {
  book: Codebook;
  path: string;
  loaded: boolean;
  listeners: Set<() => void>;
  reload(): Promise<void>;
  /**
   * Codes the codings here name that the codebook does not hold (0798), as last asked: each with how many codings name
   * it, and where another of the person's workspaces holds it.
   */
  missing: Map<string, Missing>;
  /** A code the codebook does not hold seen: asked about (once, a moment later, with any others seen meanwhile). */
  wanted(id: string): void;
  /** Asked about again: what is missing now (after codes were brought, say). */
  reloadMissing(): Promise<void>;
}

/** A code the codings here name that the codebook does not hold (0798), as MISSING says. */
export interface Missing {
  id: string;
  count: number;
  found: { label: string; color?: string; workspace: string } | null;
  /** One of your own codings names it (1124). */
  yours?: boolean;
}
const codebooks = new WeakMap<object, Codes>();

/** This component's own context, for the workspace open: the codebook's routes, its surfaces. */
let ownCtx: PageContext | null = null;
/** Its surfaces: the codebook, and every passage coded with a code. */
const CODES_SURFACE = 'coding.codes';
const RETRIEVE_SURFACE = 'coding.retrieve';
/** What the codebook is read and changed through: a page's context (its own, or the base's for a document). */
type CodebookContext = Pick<PageContext, 'route' | 'onMessage' | 'notify'>;
/** Its own context; the one given where it has none yet (a page with no workspace activated, as in a test). */
const own = (fallback: CodebookContext): CodebookContext => ownCtx ?? fallback;
/** Each open editor's, by its view: for the commands. */
const byView = new WeakMap<EditorView, Doc>();

/** Codes brought into the codebook (0798), said: which, and from where, as the host says it. */
const sayBrought = (ctx: CodebookContext, r: { brought: number; said?: string }) =>
  ctx.notify(r.said ?? (r.brought === 1 ? 'One code was added to the codebook. Keep, merge or delete it in Codes.' : `${r.brought} codes were added to the codebook. Keep, merge or delete them in Codes.`));

/** The codebook for a feature context (its workspace), loaded once and kept up to date. */
export function codesOf(given: CodebookContext): Codes {
  const ctx = own(given);
  let c = codebooks.get(ctx.route);
  if (c) return c;
  /** Codes not held that were seen since missing was last asked, and when it will be asked. */
  const asked = new Set<string>();
  /** Those brought by themselves, or tried (1124): once each, so that where the codebook is not yours to change they are only offered. */
  const tried = new Set<string>();
  let missingTimer: ReturnType<typeof setTimeout> | undefined;
  const codes: Codes = {
    book: { scheme: '', label: 'Codebook', codes: [] },
    path: CODEBOOK,
    loaded: false,
    listeners: new Set(),
    missing: new Map(),
    async reload() {
      try {
        const r = await ctx.route(CODEBOOK_NOW);
        codes.book = r.book;
        codes.path = r.path;
      } catch { /* off, or the host cannot say: as it was */ }
      codes.loaded = true;
      // What is missing may have changed with it: asked again where a code not held is seen.
      asked.clear();
      for (const fn of [...codes.listeners]) fn();
    },
    wanted(id) {
      if (!codes.loaded || asked.has(id)) return;
      asked.add(id);
      clearTimeout(missingTimer);
      missingTimer = setTimeout(() => void codes.reloadMissing(), 250);
    },
    async reloadMissing() {
      clearTimeout(missingTimer);
      let got: Missing[];
      try {
        got = await ctx.route(MISSING);
        // Your own codings' codes, found in another workspace of yours, are brought by themselves (1124), as in a move of
        // yours: a device without that workspace could only say they are not in this codebook. Anyone else's are offered.
        const ids = got.filter((m) => m.yours && m.found && !tried.has(m.id)).map((m) => m.id);
        if (ids.length) {
          for (const id of ids) tried.add(id);
          const r = await ctx.route(BRING, { body: { ids } }).catch(() => null);
          if (r?.brought) {
            codes.book = r.book;
            sayBrought(ctx, r);
            for (const fn of [...codes.listeners]) fn();
            got = await ctx.route(MISSING);
          }
        }
      } catch {
        return;
      }
      const next = new Map(got.map((m) => [m.id, m]));
      for (const id of next.keys()) asked.add(id);
      if (JSON.stringify([...next]) === JSON.stringify([...codes.missing])) return;
      codes.missing = next;
      for (const fn of [...codes.listeners]) fn();
    },
  };
  c = codes;
  codebooks.set(ctx.route, c);
  ctx.onMessage((m) => {
    if (m && typeof m === 'object' && !Array.isArray(m) && (m as { codebook?: unknown }).codebook) void codes.reload();
  });
  void codes.reload();
  return c;
}

/** What a code no longer in the codebook (deleted), or one it does not hold at all (0798), is called. */
export const NO_CODE = 'A code no longer in the codebook';
export const NOT_HERE = 'A code not in this codebook';
const GREY = '#888888';

/**
 * How a coding's code is shown (0798): the code as it is now (merged codes followed); one deleted, as no longer in the
 * codebook; one the codebook does not hold at all, by its name and colour where another of the person's workspaces holds
 * it (`elsewhere`), else as not in this codebook (`unknown`), asked about meanwhile.
 */
export interface ShownCode {
  code: Code | null;
  /** The code's id as the coding names it. */
  id: string | null;
  label: string;
  color: string;
  kind: 'here' | 'deleted' | 'elsewhere' | 'unknown';
  found?: Missing['found'];
}
export function shownCode(codes: Codes, id: string | null): ShownCode {
  const code = id ? resolveCode(codes.book, id) : null;
  if (code && !code.deleted) return { code, id, label: code.label, color: code.color ?? GREY, kind: 'here' };
  if (code || !id) return { code: null, id, label: NO_CODE, color: GREY, kind: 'deleted' };
  const m = codes.missing.get(id);
  if (!m) codes.wanted(id);
  if (m?.found) return { code: null, id, label: `${m.found.label} (from ${m.found.workspace})`, color: m.found.color ?? GREY, kind: 'elsewhere', found: m.found };
  return { code: null, id, label: NOT_HERE, color: GREY, kind: 'unknown' };
}

/**
 * Codes the codebook does not hold brought from where another workspace's codebook holds them (0798): `ids`, or all.
 * Said, and the codebook and what is missing read again.
 */
export async function bringMissing(given: CodebookContext, codes: Codes, ids?: string[]): Promise<void> {
  const ctx = own(given);
  try {
    const r = await ctx.route(BRING, { body: ids ? { ids } : {} });
    codes.book = r.book;
    for (const fn of [...codes.listeners]) fn();
    if (r.brought) sayBrought(ctx, r);
  } catch (e) {
    ctx.notify(`The codes were not added: ${(e as Error).message}`, 'warn');
  }
  await codes.reloadMissing();
}

/**
 * A code the codebook does not hold named (0798), by its id: a new code of that name, or one merged into a code chosen,
 * so that every coding of it, everyone's, has it again. Whether it was.
 */
export async function nameMissing(given: CodebookContext, codes: Codes, id: string, choice: { id: string } | { label: string }): Promise<boolean> {
  const ctx = own(given);
  try {
    const r = await ctx.route(CHANGE_CODEBOOK, { body: { op: 'name', id, ...('id' in choice ? { into: choice.id } : { label: choice.label }) } });
    codes.book = r.book;
    for (const fn of [...codes.listeners]) fn();
    await codes.reloadMissing();
    return true;
  } catch (e) {
    ctx.notify(`The code was not named: ${(e as Error).message}`, 'warn');
    return false;
  }
}

/**
 * What can be done with codings of a code the codebook does not hold (0798), for their menu: found elsewhere, added (it,
 * and the others from there used here); found nowhere, named (`name`: the code box, where it can be opened).
 */
export function missingItems(given: CodebookContext, codes: Codes, s: ShownCode, name?: () => void): MenuItem[] {
  if (!s.id || (s.kind !== 'elsewhere' && s.kind !== 'unknown')) return [];
  const id = s.id;
  if (s.kind === 'elsewhere' && s.found) {
    const from = s.found.workspace;
    const same = [...codes.missing.values()].filter((m) => m.found?.workspace === from).map((m) => m.id);
    return [
      { label: `Add “${s.found.label}” to this codebook`, testid: 'code-bring', run: () => void bringMissing(given, codes, [id]) },
      ...(same.length > 1 ? [{ label: `Add the ${same.length} codes from ${from} used here`, testid: 'code-bring-all', run: () => void bringMissing(given, codes, same) }] : []),
    ];
  }
  return name ? [{ label: 'Name this code…', testid: 'code-name', run: name }] : [];
}

/** A coding's code, as it is now (merged codes followed), or null: none, or one deleted (shown as no longer in the codebook). */
const codeFor = (codes: Codes, item: Item): Code | null => {
  const id = codeOf(item);
  const code = id ? resolveCode(codes.book, id) : null;
  return code && !code.deleted ? code : null;
};

/** The document's codings as a whole: one chip for each code, everyone's, by the code's name. */
function documentGroups(store: Doc, codes: Codes, doc: Node): Group[] {
  const groups = new Map<string, Group>();
  for (const s of store.base.collect(doc)) {
    if (s.kind !== 'coding' || s.about?.kind !== 'document') continue;
    const code = codeFor(codes, s.item);
    const key = `${code?.id ?? codeOf(s.item) ?? ''}@document`;
    const g = groups.get(key) ?? { key, code, shown: shownCode(codes, codeOf(s.item)), from: 0, to: 0, point: false, whole: true, list: [] };
    g.list.push(s);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => (a.code ? a.code.label : `￿${a.shown.label}`).localeCompare(b.code ? b.code.label : `￿${b.shown.label}`));
}

/**
 * Open the code box for the document as a whole, at its codes at the top: the code named there (or made) applied to
 * it, as a coding of yours (one you have already given it is not given again). False where it cannot be coded.
 */
function openDocumentCoding(store: Doc, view: EditorView): boolean {
  const { ctx } = store.base;
  if (!ctx.state || view.isDestroyed) return false;
  store.base.closeOpen();
  const codes = codesOf(ctx);
  store.codingDocument = true;
  store.base.redrawNow();
  const row = store.section;
  const placed = !!row && !row.hidden && row.isConnected;
  if (placed) row.scrollIntoView({ block: 'nearest' });
  const r = placed ? row.getBoundingClientRect() : view.dom.getBoundingClientRect();
  const closed = () => {
    store.closeBox = null;
    store.codingDocument = false;
    store.base.tell();
    if (!view.isDestroyed) view.focus();
  };
  store.closeBox = openCodeBox({
    at: { left: r.left, top: r.top, bottom: placed ? r.bottom : r.top },
    point: false,
    whole: true,
    codes: () => suggestions(codes.book, ctx.path),
    choose: (choice) => {
      closed();
      void ('id' in choice ? Promise.resolve(choice.id) : newCode(ctx, codes, choice.label, ctx.path)).then((id) => {
        if (id) codeDocument(store, view, codes, id);
      });
    },
    cancel: () => closed(),
  });
  store.base.tell();
  return true;
}

/** The document coded as a whole with a code, as yours: false where it cannot be (no room); one you gave it is not given again. */
function codeDocument(store: Doc, view: EditorView, codes: Codes, id: string): boolean {
  const { ctx } = store.base;
  const state = ctx.state;
  if (!state || view.isDestroyed) return false;
  const wanted = resolveCode(codes.book, id)?.id ?? id;
  const had = store.base.collect(view.state.doc).some((s) => s.mine && s.kind === 'coding' && s.about?.kind === 'document' && (codeFor(codes, s.item)?.id ?? codeOf(s.item)) === wanted);
  if (had) return true;
  const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
  const item = newCoding(ctx, state.me, id, `../${name}`);
  state.update({ set: { [String(item.id)]: { item } as unknown as Json } });
  store.base.tell();
  return true;
}

// ---------------------------------------------------------------------------
// Tags written in the text (0584): a line of #tags, as notes from Notion or Obsidian code a page. Each is marked where
// it is; clicked, the code box opens with its name, and where the code goes is chosen there: the document as a whole,
// or the paragraph above it. Nothing changes until a code is chosen; then the tag is taken out of the text (Undo puts
// it back).

/** A paragraph of nothing but #tags: where it is in the document, its size, and its tags (in its text). */
interface TagLine {
  pos: number;
  size: number;
  tags: Tag[];
}

/** A paragraph at the top level (not in a list, a quote or code) of text alone. */
function plainParagraph(node: Node): boolean {
  if (node.type.name !== 'paragraph' || node.type.spec.code || !node.childCount) return false;
  let text = true;
  node.forEach((c) => {
    if (!c.isText) text = false;
  });
  return text;
}

/** The document's lines of #tags, in order: its plain paragraphs whose text is tags and nothing else (`tagsOfLine`). */
function tagLines(doc: Node): TagLine[] {
  const lines: TagLine[] = [];
  doc.forEach((node, pos) => {
    const tags = plainParagraph(node) ? tagsOfLine(node.textContent) : null;
    if (tags) lines.push({ pos, size: node.nodeSize, tags });
  });
  return lines;
}

/** Where a line's tag is in the document. */
const tagRange = (l: TagLine, t: Tag) => ({ from: l.pos + 1 + t.from, to: l.pos + 1 + t.to });

/**
 * The paragraph above a line of tags, the passage a tag written under it codes: the nearest before it at the top level
 * with text of its own (not tags, not only links, as Notion's lists of linked pages are); null where there is none.
 */
function paragraphAbove(doc: Node, before: number): { from: number; to: number } | null {
  let found: { from: number; to: number } | null = null;
  doc.forEach((node, pos) => {
    if (pos >= before || !node.isTextblock || node.type.spec.code || node.type.name === 'heading' || !node.textContent.trim()) return;
    if (plainParagraph(node) && tagsOfLine(node.textContent)) return;
    let own = false;
    node.forEach((c) => {
      if (c.isText && c.text?.trim() && !c.marks.some((m) => m.type.name === 'link')) own = true;
    });
    if (own) found = { from: pos + 1, to: pos + node.nodeSize - 1 };
  });
  return found;
}

/**
 * A tag taken out of its line, and the line with it where it was its only one, in one step (Undo puts it back): the
 * tag of its name nearest where it was, as the text is now. Nothing where the document may not be changed.
 */
function removeTag(view: EditorView, label: string, near: number) {
  if (view.isDestroyed || !view.editable) return;
  let best: { l: TagLine; i: number; d: number } | null = null;
  for (const l of tagLines(view.state.doc)) {
    for (const [i, t] of l.tags.entries()) {
      const d = Math.abs(tagRange(l, t).from - near);
      if (tagKey(t.label) === tagKey(label) && (!best || d < best.d)) best = { l, i, d };
    }
  }
  if (!best) return;
  const { l, i } = best;
  const tr = view.state.tr;
  if (l.tags.length === 1) tr.delete(l.pos, l.pos + l.size);
  // With what is after it up to the next, or, the last, from the end of the one before: the others as they were.
  else if (i < l.tags.length - 1) tr.delete(tagRange(l, l.tags[i]!).from, tagRange(l, l.tags[i + 1]!).from);
  else tr.delete(tagRange(l, l.tags[i - 1]!).to, tagRange(l, l.tags[i]!).to);
  // Its own undo step: given once the code is (made), it may land beside another edit (0537).
  view.dispatch(tr.setMeta(UNDO_STEP, true));
}

/** Where a code made of something written was last given (the document as a whole, or a passage): offered first next time. */
let writtenPlace: 'document' | 'passage' = 'document';

/** Something written in the text that names a code (a #tag, 0584; a link that stands for one, 0589), to be made one. */
interface Written {
  /** Where it is in the text, shown meanwhile; and the element clicked, the box placed by it. */
  at: { from: number; to: number };
  element: HTMLElement;
  /** The name the code box opens with. */
  label: string;
  /** The passage it codes, named in the box (`The paragraph above`), where there is one; else why there is none. */
  passage: { name: string; range: { from: number; to: number } | null; quote: string; none: string };
  /** Once the code is given (made, perhaps, first): it taken out of the text, and whoever is told of it. */
  given(view: EditorView, id: string): void;
}

/**
 * The code box for something written in the text that names a code (`Written`), opened with its name: the code chosen
 * or made is given where chosen (the document as a whole, or the passage it codes), as yours, and what was written then
 * taken out of the text (`given`). False where it cannot be opened (no room).
 */
function openWrittenCoding(store: Doc, view: EditorView, w: Written): boolean {
  const { ctx } = store.base;
  const room = ctx.state;
  if (!room || view.isDestroyed) return false;
  store.base.closeOpen();
  const codes = codesOf(ctx);
  const { at, passage } = w;
  const range = passage.range;
  const anchors = range ? { from: room.anchorAt(range.from, 1), to: room.anchorAt(range.to, -1) } : null;
  const quote = passage.quote;
  let place: 'document' | 'passage' = range ? writtenPlace : 'document';
  const show = () => {
    store.tag = { ...at, passage: place === 'passage' ? range : null };
    store.base.redrawNow();
  };
  show();
  const r = w.element.getBoundingClientRect();
  const closed = () => {
    store.closeBox = null;
    store.tag = null;
    store.base.redrawNow();
    store.base.tell();
    if (!view.isDestroyed) view.focus();
  };
  store.closeBox = openCodeBox({
    at: { left: r.left, top: r.top, bottom: r.bottom },
    point: false,
    whole: true,
    initial: w.label,
    places: {
      choices: [
        { id: 'document', label: 'The document', title: 'The document as a whole' },
        { id: 'passage', label: passage.name, title: range ? `“${quote.length > 90 ? `${quote.slice(0, 90)}…` : quote}”` : passage.none, disabled: !range },
      ],
      chosen: place,
      change: (id) => {
        place = id === 'passage' ? 'passage' : 'document';
        show();
      },
    },
    codes: () => suggestions(codes.book, ctx.path),
    choose: (choice) => {
      const where = place;
      if (range) writtenPlace = where;
      closed();
      void ('id' in choice ? Promise.resolve(choice.id) : newCode(ctx, codes, choice.label, ctx.path)).then((id) => {
        const state = ctx.state;
        if (!id || !state || view.isDestroyed) return;
        if (where === 'passage' && anchors) {
          const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
          const item = newCoding(ctx, state.me, id, { source: `../${name}`, selector: [{ type: 'TextQuoteSelector', exact: quote }] });
          state.update({ set: { [String(item.id)]: { item, ...anchors } as unknown as Json } });
          store.base.tell();
        } else if (!codeDocument(store, view, codes, id)) return;
        w.given(view, id);
      });
    },
    cancel: () => closed(),
  });
  store.base.tell();
  return true;
}

/** The code box for a tag in the text (`tag`, of `line`): given to the document as a whole or the paragraph above. */
function openTagCoding(store: Doc, view: EditorView, line: TagLine, tag: Tag, element: HTMLElement): boolean {
  const above = paragraphAbove(view.state.doc, line.pos);
  const at = tagRange(line, tag);
  return openWrittenCoding(store, view, {
    at,
    element,
    label: tag.label,
    passage: { name: 'The paragraph above', range: above, quote: above ? view.state.doc.textBetween(above.from, above.to, ' ') : '', none: 'There is no paragraph above this tag' },
    given: (v) => removeTag(v, tag.label, at.from),
  });
}

// ---------------------------------------------------------------------------
// Links that stand for codes (0589): a link a component says is a code's (`coding.links`: a Khaani concept map's), as
// notes from Notion code a passage by linking the page that explains the code. Marked by a # just after it; clicked,
// the code box opens with the code's name, given to the document as a whole or to the passage the link codes (on a line
// of links, the paragraph above; in a paragraph's text, that paragraph), and the link then taken out of the text.

/** What the components contributing to `coding.links` say a link in a document stands for: the first to say. */
function linkedCode(path: string | undefined, href: string): CodeLink | null {
  if (!path || !ownCtx) return null;
  for (const { value } of ownCtx.contributions(CODE_LINKS)) {
    try {
      const said = value.linked(path, href);
      if (said) return said;
    } catch {
      // One that fails says nothing.
    }
  }
  return null;
}

/** The document's links that stand for codes, by block (`codeLinksIn`); none where no component says of any. */
function codeLinkBlocks(doc: Node, path: string | undefined): CodeLinkBlock[] {
  if (!path || !ownCtx || !ownCtx.contributions(CODE_LINKS).length) return [];
  return codeLinksIn(doc, (href) => linkedCode(path, href));
}

/** The passage a link codes, as it will be once the link is out of the text: the paragraph above a line of links, or the paragraph it is in. */
function linkPassage(doc: Node, block: CodeLinkBlock, i: number): Written['passage'] {
  if (block.alone) {
    const above = paragraphAbove(doc, block.pos);
    return { name: 'The paragraph above', range: above, quote: above ? doc.textBetween(above.from, above.to, ' ') : '', none: 'There is no paragraph above this link' };
  }
  const start = block.pos + 1;
  const end = block.pos + block.size - 1;
  const gone = linkRemoval(doc, block, i);
  const quote = textWithout(doc, block, gone);
  // Its ends where the text stays: a link at the paragraph's end (or start) is not part of what is coded.
  const range = { from: gone.from <= start ? Math.min(end, gone.to) : start, to: gone.to >= end ? Math.max(start, gone.from) : end };
  return { name: 'The paragraph', range: quote.trim() && range.to > range.from ? range : null, quote, none: 'The paragraph has no text but the link' };
}

/**
 * A link that stands for a code taken out of the text, in one step (Undo puts it back): the link to the same address
 * nearest where it was, as the text is now, with what goes with it (`linkRemoval`). Nothing where the document may not
 * be changed.
 */
function removeCodeLink(view: EditorView, path: string, href: string, near: number) {
  if (view.isDestroyed || !view.editable) return;
  let best: { block: CodeLinkBlock; i: number; d: number } | null = null;
  for (const block of codeLinkBlocks(view.state.doc, path)) {
    for (const [i, l] of block.links.entries()) {
      const d = Math.abs(l.from - near);
      if (l.href === href && (!best || d < best.d)) best = { block, i, d };
    }
  }
  if (!best) return;
  const { from, to } = linkRemoval(view.state.doc, best.block, best.i);
  // Its own undo step: given once the code is (made), it may land beside another edit (0537).
  view.dispatch(view.state.tr.delete(from, to).setMeta(UNDO_STEP, true));
}

/** The code box for a link that stands for a code (the `i`th of `block`), opened with the code's name. */
function openLinkCoding(store: Doc, view: EditorView, block: CodeLinkBlock, i: number, element: HTMLElement): boolean {
  const { ctx } = store.base;
  const link = block.links[i]!;
  const codes = codesOf(ctx);
  // The code it says it is already, by its name now (merged codes followed), else the name it gives.
  const was = link.link.code ? resolveCode(codes.book, link.link.code) : null;
  const label = was && !was.deleted ? was.label : link.link.label;
  return openWrittenCoding(store, view, {
    at: { from: link.from, to: link.to },
    element,
    label,
    passage: linkPassage(view.state.doc, block, i),
    given: (v, id) => {
      try {
        link.link.given?.(id);
      } catch {
        // Whoever said what it stands for is told; its failing changes nothing here.
      }
      removeCodeLink(v, ctx.path, link.href, link.from);
    },
  });
}

/**
 * The code a document's codes are kept under (0570 step 2: a Khaani project's), as the first component contributing to
 * `coding.scopes` names it; null where none does.
 */
function scopeOf(path: string | undefined): string | null {
  if (!path || !ownCtx) return null;
  for (const { value } of ownCtx.contributions(CODE_SCOPES)) {
    const root = value.within(path);
    if (root) return root;
  }
  return null;
}

/**
 * The codes to suggest for a document (its path), in the codebook's order, each with its parents' names: where its codes
 * are kept under a code (`scopeOf`), only those under it, their parents named from below it.
 */
function suggestions(book: Codebook, path?: string): Suggestion[] {
  const byId = new Map(book.codes.map((c) => [c.id, c]));
  const root = scopeOf(path);
  const inScope = root && byId.has(root) ? new Set(codesUnder(book.codes, root).map((c) => c.id)) : null;
  return codeTree(book).filter(({ code }) => !inScope || inScope.has(code.id)).map(({ code }) => {
    const parents: string[] = [];
    const seen = new Set([code.id]);
    for (let up = code.broader ? byId.get(code.broader) : undefined; up && !seen.has(up.id) && up.id !== root; up = up.broader ? byId.get(up.broader) : undefined) {
      seen.add(up.id);
      if (!up.deleted) parents.unshift(up.label);
    }
    const also = synonymsOf(book, code.id);
    return { code, parents, ...(also.length ? { also } : {}) };
  });
}

/** Whether the selection is in code (a code block, inline code): there, # is only ever typed. */
const inCode = (...at: ResolvedPos[]) => at.some(($p) => !!$p.parent.type.spec.code || $p.marks().some((m) => !!m.type.spec.code));

/**
 * Make a code, by its name, for a document (its path: under the code its codes are kept under, `scopeOf`), or under
 * `broader`: its id, or null (said why) where it could not be made.
 */
async function newCode(given: CodebookContext, codes: Codes, label: string, path?: string, broader?: string): Promise<string | null> {
  const ctx = own(given);
  const under = broader ?? scopeOf(path);
  try {
    const r = await ctx.route(CHANGE_CODEBOOK, { body: { op: 'add', label, ...(under && codes.book.codes.some((c) => c.id === under) ? { broader: under } : {}) } });
    codes.book = r.book;
    for (const fn of [...codes.listeners]) fn();
    return r.id;
  } catch (e) {
    ctx.notify(`The code “${label}” was not made: ${(e as Error).message}`, 'warn');
    return null;
  }
}

/** Type text as if typed (input rules and all: `# ` at a line's start is a heading's), not taken for a code. */
function typeAsText(store: Doc, view: EditorView, text: string) {
  store.typing = true;
  try {
    for (const ch of text) {
      const { from, to } = view.state.selection;
      const plain = () => view.state.tr.insertText(ch, from, to);
      if (!view.someProp('handleTextInput', (f) => f(view, from, to, ch, plain))) view.dispatch(plain());
    }
  } finally {
    store.typing = false;
  }
}

/**
 * Open the code box for what is selected, or for the point at the caret: the code named there (or made) applied to it,
 * as a coding of yours. False where there is nothing to code (no room, coding off, a selection of nothing but space).
 */
function openCoding(store: Doc, view: EditorView, range?: { from: number; to: number }): boolean {
  const { ctx } = store.base;
  const room = ctx.state;
  if (!room || view.isDestroyed) return false;
  // Where # was typed, as the editor says (its selection may not yet have caught up with a click), else the selection.
  const { from, to } = range ?? view.state.selection;
  const empty = from === to;
  const quote = empty ? '' : view.state.doc.textBetween(from, to, ' ');
  if (!empty && !quote.trim()) return false;
  store.base.closeOpen();
  const codes = codesOf(ctx);
  // A point: both ends at the caret, kept after what is before it as text is typed there.
  const anchors = empty ? { from: room.anchorAt(from, -1), to: room.anchorAt(from, -1) } : { from: room.anchorAt(from, 1), to: room.anchorAt(to, -1) };
  store.coding = anchors;
  const end = view.coordsAtPos(to);
  const closed = () => {
    store.closeBox = null;
    store.coding = null;
    store.base.tell();
    if (view.isDestroyed) return;
    // Back where # was typed: the passage selected again (to code it again, say), or the caret at the point.
    const a = ctx.state?.positionOf(anchors.from) ?? null;
    const b = ctx.state?.positionOf(anchors.to) ?? null;
    const size = view.state.doc.content.size;
    if (a !== null && b !== null && a <= b && b <= size) {
      try {
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, a, b)));
      } catch { /* not a place text can be selected at: as it was */ }
    }
    view.focus();
  };
  store.closeBox = openCodeBox({
    at: { left: end.left, top: view.coordsAtPos(from).top, bottom: end.bottom },
    point: empty,
    codes: () => suggestions(codes.book, ctx.path),
    choose: (choice) => {
      closed();
      void ('id' in choice ? Promise.resolve(choice.id) : newCode(ctx, codes, choice.label, ctx.path)).then((id) => {
        const state = ctx.state;
        if (!id || !state) return;
        const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        const item = newCoding(ctx, state.me, id, { source: `../${name}`, selector: [{ type: 'TextQuoteSelector', exact: quote }] });
        state.update({ set: { [String(item.id)]: { item, ...anchors } as unknown as Json } });
        store.base.tell();
      });
    },
    cancel: (typed) => {
      closed();
      if (typed && !view.isDestroyed) typeAsText(store, view, typed);
    },
  });
  store.base.tell();
  return true;
}

/** Codings of one code at one passage (or point), everyone's: one tag in the margin. */
interface Group {
  key: string;
  code: Code | null;
  /** How its code is shown (0798: one not in the codebook, by its name where found elsewhere). */
  shown: ShownCode;
  from: number;
  to: number;
  point: boolean;
  /** The document as a whole, not a passage (its chip at the top of the document). */
  whole?: boolean;
  list: Shown[];
}

/** The document's codings as tags: one for each code at each passage, in the order of the text. */
function codedGroups(store: Doc, codes: Codes, doc: Node): Group[] {
  const groups = new Map<string, Group>();
  for (const s of store.base.collect(doc)) {
    if (s.kind !== 'coding' || s.from === null || s.to === null) continue;
    const code = codeFor(codes, s.item);
    const key = `${code?.id ?? codeOf(s.item) ?? ''}@${s.from}-${s.to}`;
    const g = groups.get(key) ?? { key, code, shown: shownCode(codes, codeOf(s.item)), from: s.from, to: s.to, point: s.from === s.to, list: [] };
    g.list.push(s);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.from - b.from || a.to - b.to || a.shown.label.localeCompare(b.shown.label));
}

/** What can be done with a tag's codings: remove yours, find every passage with its code, open the codebook. */
function tagMenu(store: Doc, g: Group, at: HTMLElement) {
  const { ctx } = store.base;
  const state = ctx.state;
  const mine = g.list.filter((s) => s.mine);
  const who = [...new Set(g.list.map((s) => (s.mine ? 'you' : authorIn(ctx, s.item, s.person).name || 'someone')))];
  const quote = g.list[0]?.about?.kind === 'passage' ? g.list[0].about.exact : '';
  const label = g.shown.label;
  const codes = codesOf(ctx);
  // One at a time, and none left open when its document closes (0136): what it offers acts on this document's room.
  store.closeMenu?.();
  store.closeMenu = openMenu(at, {
    title: label,
    color: g.shown.color,
    lines: [
      g.whole ? 'The document as a whole' : g.point ? 'At a point in the text' : `“${quote.length > 90 ? `${quote.slice(0, 90)}…` : quote}”`,
      `Coded by ${who.join(', ')}`,
      ...(g.shown.kind === 'elsewhere' ? [`Not in this codebook: a code of ${g.shown.found!.workspace}’s`] : g.shown.kind === 'unknown' ? ['Not in a codebook here. Name it to bring it back.'] : []),
    ],
    items: [
      ...missingItems(ctx, codes, g.shown, () => nameInBox(store, g, at)),
      ...(mine.length && state ? [{ label: mine.length > 1 ? 'Remove your codings' : 'Remove your coding', testid: 'code-remove', danger: true, run: () => {
        state.update({ remove: mine.map((s) => s.id) });
        store.hoverTag = null;
        store.base.tell();
      } }] : []),
      ...(g.code ? [{ label: `Everything coded “${label}”`, testid: 'code-retrieve', run: () => retrieve(g.code!.id) }] : []),
      { label: 'The codebook…', testid: 'code-codebook', run: () => ownCtx?.window.open(CODES_SURFACE) },
    ],
  });
}

/** A code at a passage as a card names it: its name, in its colour, and who coded it. */
function codeEntry(ctx: AnnotatedDocument, g: Group): HTMLElement {
  const by = [...new Set(g.list.map((x) => (x.mine ? 'you' : authorIn(ctx, x.item, x.person).name || 'someone')))];
  const row = el('div', { cls: 'coding-card-code', testid: 'code-card-code' },
    el('div', { cls: 'coding-card-head' }, swatch(g.shown.color), el('span', { cls: 'coding-card-label', text: g.shown.label })),
    el('div', { cls: 'coding-card-line', text: `Coded by ${by.join(', ')}` }));
  row.dataset.code = g.code?.id ?? '';
  return row;
}

/** A coded passage (0987): its ends, every code at it under one mark in a narrow pane. */
const passageKey = (g: Group) => `${g.from}-${g.to}`;

/** The groups at each passage, in the order of the text. */
function byPassage(groups: Group[]): [string, Group[]][] {
  const by = new Map<string, Group[]>();
  for (const g of groups) by.set(passageKey(g), [...(by.get(passageKey(g)) ?? []), g]);
  return [...by];
}

/**
 * The codes at a passage (0987), in a card below it, as a comment's thread is (a sheet at the window's foot on a phone),
 * opened by its mark in a narrow pane: each code by its name, in its colour, who coded it, and what can be done (remove
 * yours, everything coded with it, a code not in the codebook brought or named); what else is on the passage, its
 * comments (1150); a code added; the codebook. Its mark
 * again closes it. It follows its passage as the text changes, and closes once nothing there is coded.
 */
function openCodesCard(store: Doc, view: EditorView, key: string, owner: HTMLElement) {
  const { ctx } = store.base;
  if (store.cardFor === key && store.card) {
    store.card.pop.close('done');
    return;
  }
  store.base.closeOpen();
  const codes = codesOf(ctx);
  let ids = new Set<string>();
  // Its passage as the text is now: by its ends, else (the text before it changed) by the codings it showed.
  const here = (): Group[] | null => {
    if (view.isDestroyed) return null;
    const all = byPassage(codedGroups(store, codes, view.state.doc));
    const found = all.find(([k]) => k === store.cardFor) ?? all.find(([, gs]) => gs.some((g) => g.list.some((x) => ids.has(x.id))));
    if (!found) return null;
    store.cardFor = found[0];
    ids = new Set(found[1].flatMap((g) => g.list.map((x) => x.id)));
    return found[1];
  };
  store.cardFor = key;
  here();
  /** What else is on the passage (1150): its comments. */
  const beside = (gs: Group[] | null) => (gs ? store.base.beside(gs[0]!) : []);
  const sign = (gs: Group[] | null) => JSON.stringify([!!ctx.state, namesOf(ctx).version, beside(gs).map((e) => e.outerHTML), gs?.map((g) => [g.key, g.shown.label, g.shown.color, g.shown.kind, g.list.map((x) => [x.id, x.mine])])]);
  let shownAs = '';
  const draw = (box: HTMLElement) => {
    const gs = here();
    shownAs = sign(gs);
    box.replaceChildren();
    if (!gs) return;
    const first = gs[0]!;
    const quote = first.list[0]?.about?.kind === 'passage' ? first.list[0].about.exact : '';
    box.append(el('div', { cls: 'coding-card-quote', text: first.point ? 'At a point in the text' : `“${quote.length > 140 ? `${quote.slice(0, 140)}…` : quote}”` }));
    const state = ctx.state;
    for (const g of gs) {
      const mine = g.list.filter((x) => x.mine);
      const row = codeEntry(ctx, g);
      if (g.shown.kind === 'elsewhere') row.append(el('div', { cls: 'coding-card-line', text: `Not in this codebook: a code of ${g.shown.found!.workspace}’s` }));
      else if (g.shown.kind === 'unknown') row.append(el('div', { cls: 'coding-card-line', text: 'Not in a codebook here. Name it to bring it back.' }));
      const tools = el('div', { cls: 'coding-card-tools' });
      for (const i of missingItems(ctx, codes, g.shown, () => nameInBox(store, g, owner))) tools.append(button(i.label, i.run, i.testid, 'coding-card-link'));
      if (g.code) tools.append(button(`Everything coded “${g.shown.label}”`, () => retrieve(g.code!.id), 'code-retrieve', 'coding-card-link'));
      if (mine.length && state) {
        tools.append(button(mine.length > 1 ? 'Remove yours' : 'Remove', () => {
          state.update({ remove: mine.map((x) => x.id) });
          store.base.tell();
        }, 'code-remove', 'coding-card-link danger'));
      }
      row.append(tools);
      box.append(row);
    }
    box.append(...beside(gs));
    const foot = el('div', { cls: 'coding-card-foot' });
    if (state) {
      foot.append(button('Add a code', () => {
        store.card?.pop.close('done');
        openCoding(store, view, { from: first.from, to: first.to });
      }, 'code-card-add', 'coding-card-add'));
    }
    foot.append(button('The codebook…', () => ownCtx?.window.open(CODES_SURFACE), 'code-codebook', 'coding-card-link'));
    box.append(foot);
  };
  const pop = ctx.window.popover(() => {
    const gs = here();
    return gs ? screenAt(view, gs[0]!.from, gs[0]!.to) : null;
  }, (box) => {
    draw(box);
    return () => {
      if (store.card?.pop !== pop) return;
      store.card = null;
      store.cardFor = null;
      store.base.tell();
    };
  }, { label: 'The codes on a passage', testid: 'code-card', className: 'annotations-box coding-card', focus: false, owner: () => owner });
  store.card = {
    pop,
    refresh: () => {
      const gs = here();
      if (!gs) pop.close('done');
      else if (sign(gs) !== shownAs) {
        draw(pop.element);
        pop.move();
      } else pop.move();
    },
  };
  store.base.tell();
}

/**
 * A code the codebook does not hold named in the code box (0798), beside its tag: a name typed, a new code of it; a code
 * chosen, one merged into it. Every coding of it, everyone's, has it then.
 */
function nameInBox(store: Doc, g: Group, at: HTMLElement) {
  const { ctx } = store.base;
  const id = g.shown.id;
  if (!id) return;
  const codes = codesOf(ctx);
  const r = at.getBoundingClientRect();
  store.closeBox?.();
  const closed = () => {
    store.closeBox = null;
  };
  store.closeBox = openCodeBox({
    at: { left: r.left, top: r.top, bottom: r.bottom },
    point: false,
    codes: () => suggestions(codes.book, ctx.path),
    choose: (choice) => {
      closed();
      void nameMissing(ctx, codes, id, choice);
    },
    cancel: () => closed(),
  });
}

/** The code action's icon under the title: a line drawing in the text's colour (paths in a 16×16 box). */
const CODE_ICON = 'M6.5 2.5 5 13.5M11 2.5 9.5 13.5M2.5 6h11M2 10.5h11';

function editor(base: Store): KindEditor {
  const { ctx } = base;
  const store: Doc = { base, coding: null, codingDocument: false, closeBox: null, closeMenu: null, typing: false, hoverTag: null, hoverText: new Set(), section: null, codesShown: '', tag: null, narrow: false, card: null, cardFor: null };
  const codes = codesOf(ctx);
  /** The passages pointed at in the text: drawn again only where that changed. */
  const hoverText = (keys: Set<string>) => {
    if (keys.size === store.hoverText.size && [...keys].every((k) => store.hoverText.has(k))) return;
    store.hoverText = keys;
    base.tell();
  };
  /** Where the pointer last was over the text, until it is looked up (at the next frame), and whether a look is due. */
  let pointer: { left: number; top: number } | null = null;
  let pointing = false;
  const frame = (fn: () => void) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));
  const redraw = () => base.redrawSoon();
  const live = (fn: (view: EditorView) => void) => () => {
    const view = base.view;
    if (view && !view.isDestroyed) fn(view);
  };
  const who = (g: Group) => [...new Set(g.list.map((s) => (s.mine ? 'you' : authorIn(ctx, s.item, s.person).name || 'someone')))];
  let mountedView: EditorView | null = null;
  let linksStops: (() => void)[] = [];
  /** A tag in the text clicked (not a selection made over it, nor a click with a key held): its code box (0584). */
  const tagClicked = (e: MouseEvent) => {
    const view = mountedView;
    const element = e.target instanceof Element ? e.target.closest('.coding-hashtag') : null;
    if (!view || view.isDestroyed || !(element instanceof HTMLElement) || e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
    // A link's # (0589): its code box, whatever the selection, as the # is no text to select.
    if (element.classList.contains('coding-link-code')) {
      e.preventDefault();
      base.safely('make a link a code', undefined, () => {
        const pos = view.posAtDOM(element, 0);
        let best: { block: CodeLinkBlock; i: number; d: number } | null = null;
        for (const block of codeLinkBlocks(view.state.doc, ctx.path)) {
          for (const [i, l] of block.links.entries()) {
            const d = Math.abs(l.to - pos);
            if (!best || d < best.d) best = { block, i, d };
          }
        }
        if (best && best.d <= 1) openLinkCoding(store, view, best.block, best.i, element);
      });
      return;
    }
    if (!view.state.selection.empty) return;
    base.safely('make a tag a code', undefined, () => {
      const pos = view.posAtDOM(element, 0);
      for (const l of tagLines(view.state.doc)) {
        const t = l.tags.find((x) => {
          const r = tagRange(l, x);
          return r.from <= pos && pos <= r.to;
        });
        if (t) {
          openTagCoding(store, view, l, t, element);
          return;
        }
      }
    });
  };
  /** A tag for each code at each passage, in its colour, at the passage's first line. */
  const codeTags = (view: EditorView): MarginItem[] => codedGroups(store, codes, view.state.doc).map((g) => {
    const label = g.shown.label;
    return {
      key: `code:${g.key}`,
      pos: g.from,
      kind: 'tag',
      label,
      title: `${label}${g.point ? ' (at a point)' : ''}, coded by ${who(g).join(', ')}`,
      color: g.shown.color,
      active: store.hoverTag === g.key || store.hoverText.has(g.key),
      hover: (on: boolean) => {
        store.hoverTag = on ? g.key : store.hoverTag === g.key ? null : store.hoverTag;
        base.tell();
      },
      run: (at: HTMLElement) => tagMenu(store, g, at),
    } satisfies MarginItem;
  });
  /**
   * A mark at each coded passage (0987), in a narrow pane: # in its first code's colour, #2 and so on where several
   * codes are on it; its title names them. Opened, its card (`openCodesCard`), and drawn as active meanwhile.
   */
  const passageMarks = (view: EditorView): MarginItem[] => byPassage(codedGroups(store, codes, view.state.doc)).map(([k, gs]) => ({
    key: `codes:${k}`,
    pos: gs[0]!.from,
    label: gs.length > 1 ? `#${gs.length}` : '#',
    title: `${gs.map((g) => g.shown.label).join(', ')}${gs[0]!.point ? ' (at a point)' : ''}`,
    color: gs[0]!.shown.color,
    active: store.cardFor === k,
    run: (at: HTMLElement) => openCodesCard(store, view, k, at),
    testid: 'coded-mark',
  } satisfies MarginItem));
  return {
    decorations: (doc) => {
      const size = doc.content.size;
      const decos: Decoration[] = [];
      // Coded passages: shown while pointed at (their tag in the margin, or the passage), in their code's colour. In a
      // narrow pane (0987) and on a touch screen of any width (1150), where nothing is pointed at, always, faintly; the one
      // whose card is open, as pointed at.
      const tinted = store.narrow || touchScreen();
      const pointed = new Set([...store.hoverText, ...(store.hoverTag ? [store.hoverTag] : [])]);
      if (pointed.size || tinted) {
        for (const g of codedGroups(store, codes, doc)) {
          const on = pointed.has(g.key) || (store.cardFor !== null && passageKey(g) === store.cardFor);
          if (!on && !tinted) continue;
          const style = `--kuraa-code: ${g.shown.color}`;
          if (g.point) decos.push(Decoration.widget(g.from, () => pin(style), { side: -1, key: `pin:${g.key}`, ignoreSelection: true }));
          else decos.push(Decoration.inline(g.from, g.to, { class: on ? 'coding-coded-hover' : 'coding-coded', style }));
        }
      }
      // What is being coded, while the code box is open (the selection is not shown while the box has the focus).
      const room = ctx.state;
      if (store.coding && room) {
        const from = room.positionOf(store.coding.from);
        const to = room.positionOf(store.coding.to);
        if (from !== null && to !== null && to <= size) {
          if (to > from) decos.push(Decoration.inline(from, to, { class: 'annotations-now' }));
          else if (to === from) decos.push(Decoration.widget(from, () => pin('--kuraa-code: var(--accent, #c08a00)'), { side: -1, key: 'pin:now', ignoreSelection: true }));
        }
      }
      // Tags in the text (0584), where a code can be made of them: each marked, to be clicked; the one being made a code
      // and, while chosen, the paragraph above it, shown meanwhile.
      if (room) {
        for (const l of tagLines(doc)) {
          for (const t of l.tags) {
            const { from, to } = tagRange(l, t);
            const now = store.tag?.from === from;
            decos.push(Decoration.inline(from, to, { class: `coding-hashtag${now ? ' annotations-now' : ''}`, title: `Make “${t.label}” a code` }));
          }
        }
        // Links that stand for codes (0589): each followed by a #, to be clicked; the link quiet, still a link. The one
        // being made a code shown meanwhile.
        for (const block of codeLinkBlocks(doc, ctx.path)) {
          for (const l of block.links) {
            if (store.tag?.from === l.from) decos.push(Decoration.inline(l.from, l.to, { class: 'annotations-now' }));
            decos.push(Decoration.widget(l.to, () => linkCodeMark(l.link.label), { side: 1, key: `link-code:${l.href}:${l.link.label}`, ignoreSelection: true }));
          }
        }
        const passage = store.tag?.passage;
        if (passage && passage.to <= size) decos.push(Decoration.inline(passage.from, passage.to, { class: 'annotations-now' }));
      }
      return decos;
    },
    // A tag for each code at each passage, in its colour, at the passage's first line. In a narrow pane (0987), with no
    // room for a code's name, a mark at each passage, as a comment's bubble is: # in its code's colour, with how many
    // codes where there are several, opening a card below the passage that names them.
    margin: (view, room) => {
      const narrow = !!room?.narrow;
      if (narrow !== store.narrow) {
        store.narrow = narrow;
        if (!narrow) store.card?.pop.close('done');
        // The passages tinted, or no longer.
        base.tell();
      }
      return narrow ? passageMarks(view) : codeTags(view);
    },
    // Its codes on the document as a whole, under its title: chips, each in its code's colour, saying who coded it.
    top: {
      order: 10,
      make: () => {
        const section = el('div', { cls: 'coding-top-codes', testid: 'document-codes' });
        // Their keys are their own (a chip's Enter), not the editor's.
        section.addEventListener('keydown', (e) => e.stopPropagation());
        store.section = section;
        return { action: topAction(CODE_ICON, 'Code', 'Code the document as a whole', 'document-code-add', live((view) => void openDocumentCoding(store, view))), section };
      },
      wants: (doc) => {
        const groups = documentGroups(store, codes, doc);
        return { has: groups.length > 0 || store.codingDocument, canBegin: !!ctx.state };
      },
      draw: (_view, doc) => {
        const section = store.section!;
        const groups = documentGroups(store, codes, doc);
        const showCodes = groups.length > 0 || store.codingDocument;
        const shown = JSON.stringify([showCodes, !!ctx.state, namesOf(ctx).version, groups.map((g) => [g.key, g.shown.label, g.shown.color, who(g)])]);
        if (shown === store.codesShown) return;
        store.codesShown = shown;
        section.hidden = !showCodes;
        section.replaceChildren();
        if (!showCodes) return;
        section.append(el('span', { cls: 'coding-top-label', text: 'Coded' }));
        for (const g of groups) {
          const label = g.shown.label;
          const by = who(g);
          const chip = el('button', { cls: 'coding-top-code', testid: 'document-code', title: `${label}: the document as a whole, coded by ${by.join(', ')}` }, label);
          chip.type = 'button';
          chip.dataset.code = g.code?.id ?? '';
          chip.setAttribute('style', `--kuraa-code: ${g.shown.color}`);
          if (by.length > 1) chip.append(el('span', { cls: 'coding-top-count', text: String(by.length) }));
          chip.onclick = () => tagMenu(store, g, chip);
          section.append(chip);
        }
      },
    },
    // # over a selection, or at the caret: the code box, not a #. (Not in code, and not while typing what the box gave back.)
    handleTextInput: (view, from, to, text) => text === '#' && !store.typing && !!ctx.state && !inCode(view.state.doc.resolve(from), view.state.doc.resolve(to)) && openCoding(store, view, { from, to }),
    // A coded passage pointed at: highlighted, its tags too.
    mousemove: (view, e) => {
      // Looked up once a frame, where the pointer then is, not at every move of it (0136).
      pointer = { left: e.clientX, top: e.clientY };
      if (pointing) return;
      pointing = true;
      frame(() => {
        pointing = false;
        const where = pointer;
        pointer = null;
        if (!where || view.isDestroyed) return;
        hoverText(base.safely('find what is pointed at', new Set<string>(), () => {
          const at = view.posAtCoords(where);
          const keys = new Set<string>();
          if (at && at.inside >= 0) {
            for (const g of codedGroups(store, codes, view.state.doc)) if (!g.point && g.from <= at.pos && at.pos < g.to) keys.add(g.key);
          }
          return keys;
        }));
      });
    },
    mouseleave: () => {
      pointer = null;
      hoverText(new Set());
    },
    // In a comment's card (1150): the codes on its passage.
    beside: (view, passage) => {
      if (store.cardFor !== null) return null;
      const here = codedGroups(store, codes, view.state.doc).filter((g) => overlaps(g, passage));
      return here.length ? el('div', { cls: 'coding-beside', testid: 'codes-beside' }, ...here.map((g) => codeEntry(ctx, g))) : null;
    },
    close: () => {
      store.closeBox?.();
      store.closeMenu?.();
      store.closeMenu = null;
      store.card?.pop.close('done');
    },
    // A passage's card (0987) drawn again where what it shows changed (anyone's coding, a code renamed), else kept below it.
    redrawn: () => store.card?.refresh(),
    update: () => store.card?.refresh(),
    mounted: (view) => {
      byView.set(view, store);
      codes.listeners.add(redraw);
      mountedView = view;
      view.dom.addEventListener('click', tagClicked);
      // What links stand for, as those who say it come to know more (0589): the text drawn again.
      linksStops = (ownCtx?.contributions(CODE_LINKS) ?? []).map(({ value }) => value.onChange?.(redraw) ?? (() => {}));
    },
    unmounted: () => {
      codes.listeners.delete(redraw);
      mountedView?.dom.removeEventListener('click', tagClicked);
      mountedView = null;
      for (const stop of linksStops) stop();
      linksStops = [];
    },
  };
}

/** The # after a link that stands for a code (0589): clicked, its code box; never text, so never the caret's. */
function linkCodeMark(label: string) {
  const s = document.createElement('span');
  s.className = 'coding-hashtag coding-link-code';
  s.contentEditable = 'false';
  s.textContent = '#';
  s.title = `Make “${label}” a code`;
  s.dataset.testid = 'link-code';
  s.addEventListener('mousedown', (e) => e.preventDefault());
  return s;
}

/** A point coded, as it is shown while pointed at: a pin between two characters, in its code's colour. */
function pin(style: string) {
  const s = document.createElement('span');
  s.className = 'coding-point';
  s.setAttribute('style', style);
  return s;
}

// ---------------------------------------------------------------------------
// Coding: the Codes panel and the Retrieve panel

/** A new coding of this person's: a passage (or the document as a whole, its target its name alone) classified with a code. */
function newCoding(ctx: PeopleContext & CodebookContext, me: string, code: string, target: Json): Item {
  const now = new Date().toISOString();
  return {
    id: `urn:uuid:${crypto.randomUUID()}`,
    type: 'Annotation',
    motivation: 'classifying',
    created: now,
    modified: now,
    creator: creator(ctx, me),
    body: classifiedAs(codesOf(ctx).book.codes.find((c) => c.id === code) ?? { id: code, label: '' }),
    target,
  };
}

/** What the Retrieve panel is to show, when a code's Retrieve was chosen. */
let retrieveWanted: { code: string; below: boolean } | null = null;
const retrieveListeners = new Set<() => void>();
/** Everything coded with a code (and those under it), in the Retrieve panel, opened. */
function retrieve(code: string) {
  retrieveWanted = { code, below: true };
  for (const fn of [...retrieveListeners]) fn();
  ownCtx?.window.open(RETRIEVE_SURFACE);
}

function mountCodes(root: HTMLElement, ctx: PageContext, surface: SurfaceFrame): () => void {
  const body = el('div', { cls: 'annotations-panel coding-codes', testid: 'annotations-codes' });
  root.append(viewLink('Retrieve coded passages →', 'annotations-to-retrieve', () => ctx.window.open(RETRIEVE_SURFACE)), body);
  const codes = codesOf(ctx);
  let counts: { [id: string]: number } = {};
  let editing: string | null = null;
  let error: string | null = null;
  /**
   * What is typed or chosen in the panel's boxes, by box (`label:<code>`, `new`…): drawing the panel again (someone else
   * codes, the counts change) keeps it, and the focus where it was, until it is saved or given up.
   */
  const drafts = new Map<string, string>();
  const kept = <T extends HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(box: T, key: string, initial: string): T => {
    box.dataset.key = key;
    box.value = drafts.get(key) ?? initial;
    const keep = () => drafts.set(key, box.value);
    if (box instanceof HTMLSelectElement || (box instanceof HTMLInputElement && box.type === 'color')) box.addEventListener('change', keep);
    box.addEventListener('input', keep);
    return box;
  };
  const forget = (prefix: string) => {
    for (const k of [...drafts.keys()]) if (k === prefix || k.endsWith(`:${prefix}`)) drafts.delete(k);
  };
  const loadCounts = async () => {
    try {
      const got = await ctx.route(COUNTS);
      if (JSON.stringify(got) === JSON.stringify(counts)) return;
      counts = got;
    } catch {
      counts = {};
    }
    draw();
  };
  // Counts are of what is written (a coding a moment after it is made): asked again a little after anything changes.
  let countsTimer: ReturnType<typeof setTimeout> | undefined;
  const countsSoon = () => {
    clearTimeout(countsTimer);
    countsTimer = setTimeout(() => void loadCounts(), 1500);
  };
  const change = async (b: CodebookChange) => {
    error = null;
    try {
      const r = await ctx.route(CHANGE_CODEBOOK, { body: b });
      codes.book = r.book;
      for (const fn of [...codes.listeners]) fn();
      return r.id;
    } catch (e) {
      error = (e as Error).message;
      draw();
      return null;
    }
  };
  function draw() {
    // Where the focus is, to put it back once drawn again.
    const active = document.activeElement as (HTMLElement & { selectionStart?: number | null; selectionEnd?: number | null }) | null;
    const focusKey = active && body.contains(active) ? active.dataset.key ?? null : null;
    const caret = focusKey ? [active!.selectionStart ?? null, active!.selectionEnd ?? null] as const : null;
    body.replaceChildren();
    if (focusKey) {
      queueMicrotask(() => {
        const again = body.querySelector<HTMLElement & { setSelectionRange?: (a: number, b: number) => void }>(`[data-key="${CSS.escape(focusKey)}"]`);
        if (!again) return;
        again.focus();
        if (caret && caret[0] !== null && caret[1] !== null && again.setSelectionRange) {
          try {
            again.setSelectionRange(caret[0], caret[1]);
          } catch { /* a box with no caret */ }
        }
      });
    }
    if (error) body.append(el('p', { cls: 'annotations-note annotations-error', text: error }));
    const tree = codeTree(codes.book);
    // The codebook: a tree, each with its count; add, and change each.
    const list = el('div', { cls: 'coding-codebook', testid: 'codes-tree' });
    if (!tree.length) list.append(el('p', { cls: 'annotations-note', text: 'No codes yet. Add one below, or type # in the text.' }));
    for (const { code, depth } of tree) {
      const row = el('div', { cls: 'coding-code', testid: 'codes-row' });
      row.style.paddingLeft = `${depth * 14}px`;
      const head = el('div', { cls: 'coding-code-head' }, swatch(code.color), el('span', { cls: 'coding-code-label', text: code.label }), el('span', { cls: 'annotations-meta', text: String(counts[code.id] ?? 0) }));
      // Brought from another workspace (0798): said so, until kept (or merged, or deleted, as any code is).
      if (code.from) {
        row.classList.add('coding-code-brought');
        head.append(
          el('span', { cls: 'coding-code-from', testid: 'codes-from', text: `from ${code.from}`, title: `From ${code.from}’s codebook. Keep, merge or delete it.` }),
          button('Keep', () => void change({ op: 'keep', id: code.id }), 'codes-keep'),
        );
      }
      head.append(button('Retrieve', () => {
        retrieveWanted = { code: code.id, below: true };
        for (const fn of [...retrieveListeners]) fn();
        ctx.window.open(RETRIEVE_SURFACE);
      }, 'codes-retrieve'), button(editing === code.id ? 'Done' : 'Edit', () => {
        editing = editing === code.id ? null : code.id;
        draw();
      }, 'codes-edit'));
      row.append(head);
      if (code.definition && editing !== code.id) row.append(el('div', { cls: 'annotations-meta annotations-text', text: code.definition }));
      if (editing === code.id) row.append(codeEditor(code));
      list.append(row);
    }
    body.append(list);
    // Codes the codings here name that the codebook does not hold (0798): those found in another workspace's codebook
    // to add, and how many there are of those found nowhere (named from a tag that shows one).
    const missing = [...codes.missing.values()];
    if (missing.length) {
      const found = missing.filter((m) => m.found);
      const lost = missing.filter((m) => !m.found);
      const box = el('div', { cls: 'coding-missing', testid: 'codes-missing' }, el('div', { cls: 'coding-missing-title', text: 'Used here, not in this codebook' }));
      for (const m of found) {
        box.append(el('div', { cls: 'coding-code-head', testid: 'codes-missing-row' },
          swatch(m.found!.color),
          el('span', { cls: 'coding-code-label', text: m.found!.label }),
          el('span', { cls: 'annotations-meta', text: `${m.count} · from ${m.found!.workspace}` }),
          button('Add', () => void bringMissing(ctx, codes, [m.id]), 'codes-missing-add'),
        ));
      }
      if (found.length > 1) box.append(el('div', { cls: 'annotations-actions' }, button(`Add all ${found.length}`, () => void bringMissing(ctx, codes, found.map((m) => m.id)), 'codes-missing-add-all')));
      if (lost.length) {
        const n = lost.reduce((x, m) => x + m.count, 0);
        box.append(el('p', { cls: 'annotations-note', text: `${lost.length === 1 ? 'One code' : `${lost.length} codes`} no codebook on this device holds (${n === 1 ? 'one coding' : `${n} codings`}): click one where it is shown in the margin, and name it.` }));
      }
      body.append(box);
    }
    const name = kept(el('input', { testid: 'codes-new-name' }) as HTMLInputElement, 'new', '');
    name.placeholder = 'A new code';
    const add = () => {
      if (!name.value.trim()) return;
      void change({ op: 'add', label: name.value.trim() }).then((id) => {
        if (id === null) return;
        forget('new');
        draw();
      });
    };
    name.onkeydown = (e) => {
      if (e.key === 'Enter') add();
    };
    body.append(el('div', { cls: 'annotations-bar' }, name, button('Add', add, 'codes-add')));
  }

  /** A code's settings: its name, what it means, its colour, where it goes; merging it into another; deleting it. */
  function codeEditor(code: Code) {
    const others = codeTree(codes.book).filter(({ code: c }) => c.id !== code.id);
    const box = el('div', { cls: 'annotations-composer', testid: 'codes-editor' });
    const label = kept(el('input', { testid: 'codes-label' }) as HTMLInputElement, `label:${code.id}`, code.label);
    const definition = kept(el('textarea', { testid: 'codes-definition' }) as HTMLTextAreaElement, `definition:${code.id}`, code.definition ?? '');
    definition.placeholder = 'What it means, and when to use it';
    const colour = el('input', { testid: 'codes-colour' }) as HTMLInputElement;
    colour.type = 'color';
    kept(colour, `colour:${code.id}`, code.color ?? '#888888');
    const parent = el('select', { testid: 'codes-parent' }) as HTMLSelectElement;
    const top = el('option', { text: '(at the top)' });
    top.value = '';
    parent.append(top);
    for (const { code: c, depth } of others) {
      const o = el('option', { text: `${'  '.repeat(depth)}${c.label}` });
      o.value = c.id;
      parent.append(o);
    }
    kept(parent, `parent:${code.id}`, code.broader ?? '');
    // Done only once saved: refused (a name left empty, a parent under itself), it stays open as typed, saying why.
    const done = (id: string | null) => {
      if (id === null) return false;
      editing = null;
      forget(code.id);
      draw();
      return true;
    };
    box.append(
      el('label', { text: 'Name ' }, label),
      el('label', { text: 'Means ' }, definition),
      el('label', { text: 'Colour ' }, colour),
      el('label', { text: 'Under ' }, parent),
      el('div', { cls: 'annotations-actions' }, button('Save', () => void change({ op: 'change', id: code.id, label: label.value, definition: definition.value, color: colour.value, broader: parent.value || null }).then(done), 'codes-save')),
    );
    const into = el('select', { testid: 'codes-merge-into' }) as HTMLSelectElement;
    for (const { code: c, depth } of others) {
      const o = el('option', { text: `${'  '.repeat(depth)}${c.label}` });
      o.value = c.id;
      into.append(o);
    }
    if (others.length) {
      kept(into, `into:${code.id}`, others[0]!.code.id);
      box.append(el('div', { cls: 'annotations-actions' }, el('label', { text: 'Merge into ' }, into), button('Merge', () => void ctx.window.confirm(`Merge “${code.label}” into the code chosen? Everyone’s passages coded with it become that code’s.`, 'Merge').then((ok) => {
        if (!ok) return;
        void change({ op: 'merge', id: code.id, into: into.value }).then((id) => {
          if (done(id)) void loadCounts();
        });
      }), 'codes-merge')));
    }
    box.append(el('div', { cls: 'annotations-actions' }, button('Delete…', () => void ctx.window.confirm(`Delete the code “${code.label}”? Codes under it move up. Passages coded with it keep its name.`, 'Delete', true).then((ok) => {
      if (!ok) return;
      void change({ op: 'delete', id: code.id }).then((id) => {
        if (done(id)) void loadCounts();
      });
    }), 'codes-delete', 'danger')));
    return box;
  }

  codes.listeners.add(draw);
  draw();
  void loadCounts();
  void codes.reloadMissing();
  const off = surface.document?.onChange(() => countsSoon()) ?? (() => undefined);
  return () => {
    clearTimeout(countsTimer);
    off();
    codes.listeners.delete(draw);
    body.remove();
  };
}

/** Every passage coded with a code (and those under it, if asked), across the workspace, each opening at its passage. */
function mountRetrieve(root: HTMLElement, ctx: PageContext): () => void {
  const body = el('div', { cls: 'annotations-panel', testid: 'annotations-retrieve' });
  root.append(viewLink('← Codes', 'annotations-to-codes', () => ctx.window.open(CODES_SURFACE)), body);
  const codes = codesOf(ctx);
  let wanted = retrieveWanted;
  let rows: { path: string; person: string; id: string; code: string; by: string; created: string; quote: string | null; at: { from: number; to: number } | null; area?: true; whole?: boolean }[] = [];
  let asked = 0;
  const load = async () => {
    const n = ++asked;
    if (!wanted) {
      rows = [];
      draw();
      return;
    }
    try {
      const got = await ctx.route(RETRIEVE, { query: { code: wanted.code, below: wanted.below ? '1' : '0' } });
      if (n === asked) rows = got;
    } catch {
      if (n === asked) rows = [];
    }
    draw();
  };
  function draw() {
    body.replaceChildren();
    const tree = codeTree(codes.book);
    const pick = el('select', { testid: 'retrieve-code' }) as HTMLSelectElement;
    const none = el('option', { text: 'Choose a code' });
    none.value = '';
    pick.append(none);
    for (const { code, depth } of tree) {
      const o = el('option', { text: `${'  '.repeat(depth)}${code.label}` });
      o.value = code.id;
      pick.append(o);
    }
    pick.value = wanted?.code ?? '';
    pick.onchange = () => {
      wanted = pick.value ? { code: pick.value, below: wanted?.below ?? true } : null;
      void load();
    };
    const below = el('input', { testid: 'retrieve-below' }) as HTMLInputElement;
    below.type = 'checkbox';
    below.checked = wanted?.below ?? true;
    below.onchange = () => {
      if (wanted) wanted = { ...wanted, below: below.checked };
      void load();
    };
    body.append(el('div', { cls: 'annotations-bar' }, pick, el('label', {}, below, ' and the codes under it')));
    if (!wanted) return;
    const wholes = rows.filter((r) => r.whole).length;
    const passages = rows.length - wholes;
    const count = [passages || !wholes ? `${passages} passage${passages === 1 ? '' : 's'}` : null, wholes ? `${wholes} whole document${wholes === 1 ? '' : 's'}` : null];
    body.append(el('p', { cls: 'annotations-note', testid: 'retrieve-count', text: count.filter(Boolean).join(', ') }));
    for (const r of rows) {
      const code = resolveCode(codes.book, r.code);
      const row = el('button', { cls: 'annotations-recent', testid: 'retrieve-row' });
      row.type = 'button';
      // By whose own file it is in (0136); `by`, the name written inside, only where nobody by that ID is known.
      const who = whoMade(ctx, { item: { creator: { name: r.by } }, person: r.person || null });
      row.append(el('span', { cls: 'annotations-meta', text: `${r.path} · ${who.name}${code && code.id !== wanted.code ? ` · ${code.label}` : ''}`, title: who.title }));
      if (r.whole) row.append(el('span', { cls: 'annotations-note', text: 'The document as a whole' }));
      else if (r.area) row.append(el('span', { cls: 'annotations-note', text: 'A place in the picture' }));
      else if (r.quote) row.append(el('blockquote', { text: r.quote }));
      row.onclick = () => {
        ctx.files.open(r.path, r.at ?? undefined);
        // A place in a picture is brought into view by what draws it there (1158).
        if (r.area) showPlace(r.path, r.id);
      };
      body.append(row);
    }
  }
  const follow = () => {
    wanted = retrieveWanted;
    void load();
  };
  retrieveListeners.add(follow);
  codes.listeners.add(draw);
  const names = namesOf(ctx);
  names.listeners.add(draw);
  void load();
  return () => {
    retrieveListeners.delete(follow);
    codes.listeners.delete(draw);
    names.listeners.delete(draw);
    body.remove();
  };
}

/** A small square of a code's colour. */
const swatch = (color: string | undefined) => {
  const s = el('span', { cls: 'coding-swatch' });
  s.style.background = color ?? '#888';
  return s;
};

/**
 * One workspace's codes are not another's (0136): the context, and so the codebook kept for it, lasts as long as the
 * page, and a workspace opened after another offered the first one's codes, and coded with them. As each is opened
 * its codebook is read afresh, and what the last one asked Retrieve for is let go of.
 */
function forWorkspace(ctx: PageContext): () => void {
  const afresh = (read: boolean) => {
    retrieveWanted = null;
    const codes = codebooks.get(ctx.route);
    if (!codes) return;
    codes.book = { scheme: '', label: 'Codebook', codes: [] };
    codes.path = CODEBOOK;
    codes.loaded = false;
    if (read) void codes.reload();
    else for (const fn of [...codes.listeners]) fn();
  };
  afresh(true);
  return () => afresh(false);
}

/** Its own editor half: its command, and what it offers beside a selection, done in the base's document (by its view). */
function ownEditor(): EditorParts {
  return {
    commands: {
      code: (view) => {
        const d = byView.get(view);
        return !!d && openCoding(d, view);
      },
    },
    // Where yours can be kept (the base's room).
    selectionActions: (view) => (byView.get(view)?.base.ctx.state ? [{ command: 'code', testid: 'annotations-code' }] : []),
  };
}

/** What it contributes to the base: its drawing in each open document, and on a file shown as it is. */
export const codingKind: ClientKind = {
  editor: (base) => {
    return editor(base);
  },
  // A file shown as it is (0511: a PDF), with the base's context (whose route writes the files there): its passages, and
  // it as a whole, coded. The codebook through coding's own context, as in a document.
  shown: (ctx) => shownFile(ctx, {
    codes: codesOf(ctx),
    suggestions: (book) => suggestions(book, ctx.path),
    newCode: (label) => newCode(ctx, codesOf(ctx), label, ctx.path),
    newCoding: (me, code, target) => newCoding(ctx, me, code, target),
    retrieve,
    openCodebook: () => ownCtx?.window.open(CODES_SURFACE),
    notify: (text, kind) => (ownCtx ?? ctx).notify(text, kind),
    shownCode: (id) => shownCode(codesOf(ctx), id),
    missingItems: (s, name) => missingItems(ctx, codesOf(ctx), s, name),
    nameMissing: (id, choice) => nameMissing(ctx, codesOf(ctx), id, choice),
  }),
};

/** The codebook offered to other components (0570 step 2: `coding.codebook`), through its own context. */
function codebookService(ctx: PageContext): CodebookService {
  const codes = codesOf(ctx);
  const live = (c: Code): CodebookCode => {
    const synonyms = synonymsOf(codes.book, c.id);
    const merged = mergedInto(codes.book, c.id);
    return { id: c.id, label: c.label, ...(c.broader ? { broader: c.broader } : {}), ...(c.definition ? { definition: c.definition } : {}), ...(c.color ? { color: c.color } : {}), ...(synonyms.length ? { synonyms } : {}), ...(merged.length ? { merged } : {}) };
  };
  /** A change to the codebook (0609), the codebook kept and everyone told; whether it was made (said why where not). */
  const changed = async (body: CodebookChange, failed: string): Promise<boolean> => {
    try {
      const r = await ctx.route(CHANGE_CODEBOOK, { body });
      codes.book = r.book;
      for (const fn of [...codes.listeners]) fn();
      return true;
    } catch (e) {
      ctx.notify(`${failed}: ${ctx.explain(e).text}`, 'warn');
      return false;
    }
  };
  return {
    codes: () => codeTree(codes.book).map(({ code }) => code).filter((c) => !c.deleted && !c.replacedBy).map(live),
    ready: () => (codes.loaded ? Promise.resolve() : new Promise<void>((done) => {
      const fn = () => {
        if (!codes.loaded) return;
        codes.listeners.delete(fn);
        done();
      };
      codes.listeners.add(fn);
    })),
    resolve: (id) => {
      const c = resolveCode(codes.book, id);
      return c && !c.deleted ? live(c) : null;
    },
    onChange: (fn) => {
      codes.listeners.add(fn);
      return () => void codes.listeners.delete(fn);
    },
    counts: () => ctx.route(COUNTS),
    coded: () => ctx.route(CODED),
    add: (label, o) => newCode(ctx, codes, label, undefined, o?.broader),
    retrieve: (id) => retrieve(id),
    change: (id, o) => changed({ op: 'change', id, ...(o.label !== undefined ? { label: o.label } : {}), ...(o.broader !== undefined ? { broader: o.broader } : {}) }, 'The code was not changed'),
    merge: (id, into) => changed({ op: 'merge', id, into }, 'The codes were not merged'),
    passages: async (id) => (await ctx.route(RETRIEVE, { query: { code: id, below: '0' } })).map((r) => ({ path: r.path, id: r.id, by: r.by, quote: r.quote, at: r.at, whole: r.whole, mine: !!r.mine })),
    recode: (items, into) => ctx.route(RECODE, { body: { items, into } }),
    separate: (id, o) => changed({ op: 'separate', id, ...(o?.broader !== undefined ? { broader: o.broader } : {}) }, 'The code was not separated'),
    remove: (id) => changed({ op: 'delete', id }, 'The code was not deleted'),
    restore: (id, o) => changed({ op: 'restore', id, ...(o?.broader !== undefined ? { broader: o.broader } : {}) }, 'The code was not brought back'),
  };
}

// Its page part (0417 §3): the workspace's codebook read as it comes into use, through its own context, kept while it
// is in use; offered to other components (`coding.codebook`).
export const codingPage = definePage('coding', (ctx) => {
  ownCtx = ctx;
  const done = forWorkspace(ctx);
  return {
    services: [offer(CODEBOOK_SERVICE, codebookService(ctx))],
    contributes: [
      // What it draws, it draws in the base's editor (its contribution, given each open document's annotations).
      contribute(KINDS, codingKind),
      contribute(EDITOR_PLUGINS, { open: () => ownEditor() }),
      contribute(SHELL_MENUS_2, {
        group: 'Coding',
        commands: [
          { id: 'code', label: 'Code #', keys: CODE_KEYS, about: 'editor', help: 'Code the selected text (#)' },
        ],
        // The codes' surface, under Show (0192); a code on the document as a whole, under its title.
        documentMenu: () => [{ command: 'codes', testid: 'menu-codes' }],
      }),
      contribute(SHELL_SURFACES_2, {
        id: CODES_SURFACE,
        label: 'Codes',
        place: { region: 'beside' },
        opens: {},
        mount: (element, surface) => mountCodes(element, ctx, surface),
      }),
      contribute(SHELL_SURFACES_2, {
        id: RETRIEVE_SURFACE,
        label: 'Retrieve',
        place: { region: 'beside' },
        opens: {},
        mount: (element) => mountRetrieve(element, ctx),
      }),
    ],
    styles: STYLES,
    close() {
      done();
      if (ownCtx === ctx) ownCtx = null;
    },
  };
});
