// Links' page part (0182; 0417 §3): a link to a document by its id drawn as what it
// links to. `<doc:k7f3q2>` (the format's `doc_link`) shows the document's title
// as it is now; `[words](doc:k7f3q2)` its words, marked as a link to a
// document. A link no document here carries the id of is marked as such.
// Followed (⌘-click, Open beside the cursor in it, or a click where the document
// may not be changed) by its id, wherever the document is now. A link to a
// heading of its own document (`#the-harbour`) goes there (0250).
//
// Where each id is, and each such document's title, come from the host half
// (`GET ids`), again whenever it says they changed. The header fields it owns, and those a past version restored
// keeps, are its manifest's (`header`).
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_SURFACES, type NavigationFile, type PageContext } from '@kuraa-writer/feature-kit/client';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import { EDITOR_PLUGINS, type EditorDocument, type EditorParts } from '@kuraa-writer/editor/contract';
import { documentHref, documentLinkOf } from '@kuraa-writer/feature-kit/workspace';
import { SECTIONS, type InspectorHere, type InspectorSection } from '@kuraa-writer/inspector/contract';
import BookmarksSection, { type ShownBookmark } from './BookmarksSection.vue';
import { bookmarkKind, webText } from './bookmarks.js';
import { idFor, pickerPlugin, type LinkEditor, type PickerDeps } from './picker.js';
import { anchorNow } from './headings.js';
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView, type NodeView } from 'prosemirror-view';
import type { IdLookup } from './contract.js';
import { linkedFromSurface, textsChanged } from './linkedPanel.js';
import { chooseDocument } from './chooser.js';
import { dropPlugin } from './drop.js';
import { linkAtCursor } from './atCursor.js';
import { OUTSIDE_FILTER, OUTSIDE_FILTER_NAME } from './outsideFilter.js';
import { HEADINGS, ID, IDS } from './routes.js';
import { S } from './strings.js';

/** Link to document… (0182): the selected words a link to a document, or a link at the cursor. */
const LINK_DOCUMENT = 'link-document';

/** This component's context while it is in use. */
let active: PageContext | null = null;
/** Where each id is, as the host half last said; null until it has. */
let lookup: IdLookup | null = null;
/** What draws links now: told when what they show may have changed. */
const drawn = new Set<() => void>();

const redraw = () => {
  for (const fn of [...drawn]) fn();
};

async function load(ctx: PageContext): Promise<void> {
  try {
    lookup = await ctx.route(IDS);
  } catch {
    // Said nothing: links show their ids until it does.
  }
  redraw();
}

/** What a bookmark shows (0210): a document's title as it is now (by its id, or its path), or a web page's address. */
function shownBookmark(b: string): ShownBookmark {
  const kind = bookmarkKind(b);
  if (kind === 'web') return { text: webText(b), path: null, href: b, missing: false };
  if (kind === 'doc') {
    const s = shown(b.slice(DOC_PREFIX.length));
    return { text: s.state === 'missing' ? S.missingBookmark(b) : s.text, path: s.path, href: null, missing: s.state === 'missing' };
  }
  const f = active?.files.list().find((x) => x.path === b);
  return { text: f ? f.title || b.slice(b.lastIndexOf('/') + 1) : S.missingBookmark(b), path: f ? b : null, href: null, missing: !f };
}
const DOC_PREFIX = documentHref('');

/** The id a document carries, as the host half last said; null where it said none. */
const knownId = (path: string): string | null => {
  for (const [id, p] of Object.entries(lookup?.ids ?? {})) if (p === path) return id;
  return null;
};

/** A document's header fields set by the core, as a change of its own (an id given it). */
const setHeader = (ctx: PageContext) => (path: string, fields: { [key: string]: unknown }) => ctx.service('kuraa.documents').setHeader(path, fields);

/** The id to bookmark a document by: the one it carries, else one given it now; null where it may not be (by its path). */
function bookmarkId(ctx: PageContext, file: NavigationFile): Promise<string | null> {
  return idFor({ setHeader: setHeader(ctx), notify: (text, kind) => ctx.notify(text, kind) }, {
    idOf: async (path) => (await ctx.route(ID, { query: { path } })).id,
    knownId,
    reload: () => load(ctx),
  }, file);
}

/** A bookmarks section: a document's (where it is) or the workspace's. */
const bookmarksMount = (ctx: PageContext, forDocument: boolean) => (element: HTMLElement, here: InspectorHere) => {
  const app = createApp(BookmarksSection, {
    ctx,
    here: forDocument ? here : null,
    resolve: shownBookmark,
    onRedraw: (fn: () => void) => {
      drawn.add(fn);
      return () => drawn.delete(fn);
    },
    idOf: (f: NavigationFile) => bookmarkId(ctx, f),
  });
  app.mount(element);
  return () => app.unmount();
};
const bookmarkSections = (ctx: PageContext): InspectorSection[] => [
  { id: 'bookmarks', label: S.bookmarks, about: 'document', order: 70, shows: (path) => !!ctx.files.typeOf(path)?.header, mount: bookmarksMount(ctx, true) },
  { id: 'project-bookmarks', label: S.projectBookmarks, about: 'workspace', order: 95, shut: true, mount: bookmarksMount(ctx, false) },
];

/** What a link to a document shows, and how. */
interface Shown {
  /** The document's path, if one here carries the id. */
  path: string | null;
  /** Its title (its filename where it has none), and the heading's after it where the link goes to one; the link's address while not found. */
  text: string;
  /** What the link says when pointed at. */
  tip: string;
  /** Found; the document not found; the document found but not the heading (it opens the document); not known yet. */
  state: 'found' | 'missing' | 'no-heading' | 'loading';
  /** The heading it goes to, where it was found: its words and line. */
  heading?: { text: string; line: number | null };
}

function shown(id: string, anchor: string | null = null): Shown {
  const ctx = active;
  const href = documentHref(id) + (anchor ? `#${anchor}` : '');
  if (!lookup || !ctx) return { path: null, text: href, tip: S.loading, state: 'loading' };
  const path = lookup.ids[id] ?? null;
  if (!path) return { path: null, text: href, tip: S.missing(id), state: 'missing' };
  // Its title as its header says now (the host half reads it with the id), else its filename.
  const title = lookup.titles[path] || path.slice(path.lastIndexOf('/') + 1);
  const twice = lookup.twice[id];
  const also = twice ? `\n${S.twice(id, twice)}` : '';
  if (!anchor) return { path, text: title, tip: S.opens(title) + also, state: 'found' };
  // A heading in it, followed through what it was renamed from.
  const headings = lookup.headings?.[path] ?? [];
  const now = anchorNow(anchor, headings, lookup.aliases?.[path]);
  const heading = now ? headings.find((h) => h.anchor === now) : undefined;
  if (!heading) return { path, text: title, tip: S.noHeading(anchor, title), state: 'no-heading' };
  const text = `${title} › ${heading.text}`;
  return { path, text, tip: S.opens(text) + also, state: 'found', heading: { text: heading.text, line: heading.line } };
}

/** `<doc:k7f3q2>`: drawn as the document's title, one piece. */
class DocLinkView implements NodeView {
  dom: HTMLAnchorElement;
  private id: string;
  private anchor: string | null;
  private readonly draw = () => {
    const s = shown(this.id, this.anchor);
    this.dom.textContent = s.text;
    this.dom.title = s.tip;
    this.dom.setAttribute('href', documentHref(this.id) + (this.anchor ? `#${this.anchor}` : ''));
    this.dom.classList.toggle('kuraa-doc-link-missing', s.state === 'missing' || s.state === 'no-heading');
    this.dom.classList.toggle('kuraa-doc-link-loading', s.state === 'loading');
  };

  constructor(node: PMNode, private readonly read: (node: PMNode) => { id: string; heading?: string } | null) {
    const to = read(node);
    this.id = to?.id ?? '';
    this.anchor = to?.heading || null;
    this.dom = document.createElement('a');
    this.dom.className = 'kuraa-doc-link';
    this.dom.contentEditable = 'false';
    this.dom.dataset.testid = 'doc-link';
    this.draw();
    drawn.add(this.draw);
  }

  update(node: PMNode): boolean {
    const to = this.read(node);
    if (!to) return false;
    this.id = to.id;
    this.anchor = to.heading || null;
    this.draw();
    return true;
  }

  selectNode(): void {
    this.dom.classList.add('ProseMirror-selectednode');
  }

  deselectNode(): void {
    this.dom.classList.remove('ProseMirror-selectednode');
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy(): void {
    drawn.delete(this.draw);
  }
}

/** `[words](doc:k7f3q2)`: its words marked as a link to a document, and whether one here has the id. */
function textLinks(doc: PMNode): DecorationSet {
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const mark of node.marks) {
      if (mark.type.name !== 'link') continue;
      const to = documentLinkOf(mark.attrs.href);
      if (!to) continue;
      const s = shown(to.id, to.anchor);
      const cls = `kuraa-doc-link-text${s.state === 'missing' || s.state === 'no-heading' ? ' kuraa-doc-link-missing' : ''}`;
      decos.push(Decoration.inline(pos, pos + node.nodeSize, { class: cls, title: s.tip }));
    }
  });
  return DecorationSet.create(doc, decos);
}

const key = new PluginKey<DecorationSet>('kuraa-links');

/** The open document's links drawn: its links to documents (by its type's node for one, 0428 §3), and `[words](doc:…)`. */
function linksPlugin(type: DocumentType): Plugin<DecorationSet> {
  const read = type.semantics?.docLink;
  // The node its type makes a link to a document with, drawn by its own view.
  const name = type.semantics?.make?.docLink?.('', undefined)?.type.name;
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_config, state) => textLinks(state.doc),
      apply: (tr, set, _old, state) => (tr.docChanged || tr.getMeta(key) ? textLinks(state.doc) : set),
    },
    props: {
      decorations: (state) => key.getState(state),
      nodeViews: name && read ? { [name]: (node) => new DocLinkView(node, read) } : {},
    },
    view(view: EditorView) {
      const again = () => {
        if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, true).setMeta('addToHistory', false));
      };
      drawn.add(again);
      return { destroy: () => void drawn.delete(again) };
    },
  });
}

/** What links' parts in one open document are given: the page's, and the document's. */
const linkEditor = (ctx: PageContext, document: EditorDocument): LinkEditor => ({
  path: document.path,
  readOnly: document.readOnly,
  files: () => ctx.files.list(),
  elsewhere: () => ctx.files.elsewhere(),
  filesChanged: () => ctx.files.changed(),
  setHeader: setHeader(ctx),
  notify: (text, kind) => ctx.notify(text, kind),
  window: ctx.window,
  dropTarget: (element, target) => ctx.files.dropTarget(element, target),
  docLink: (id, anchor) => document.type.semantics?.make?.docLink?.(id, anchor || undefined) ?? null,
});

/** What links do in an open document: draw them, `[[`, a document dropped with ⌥, Link to document…, the bubble. */
function editorParts(ctx: PageContext, document: EditorDocument): EditorParts {
  const editor = linkEditor(ctx, document);
  const deps: PickerDeps = {
    idOf: async (path) => (await ctx.route(ID, { query: { path } })).id,
    knownId,
    reload: () => load(ctx),
    headings: async (path) => (await ctx.route(HEADINGS, { query: { path } })).headings,
  };
  return {
    plugins: () => [linksPlugin(document.type), pickerPlugin(editor, deps), dropPlugin(editor, deps)],
    commands: { [LINK_DOCUMENT]: (view) => chooseDocument(view, editor, deps) },
    // The link the cursor is in (0250): where it goes, Open (as ⌘-click), and for a format's link Edit (as ⌘K). A
    // plain click in a link puts the cursor there to edit it; where the document may not be changed it opens it, and
    // there is no bubble.
    atCursor: (view) => {
      const at = linkAtCursor(view);
      const { openLink } = document;
      if (!at || !openLink) return null;
      const edit = at.mark ? document.format.editLink : undefined;
      return {
        pos: at.pos,
        label: S.bubble,
        text: at.text,
        title: at.href,
        testid: 'link-bubble',
        textTestid: 'link-bubble-to',
        items: [
          { label: S.open, title: S.openKeys(ctx.keyLabel('Mod-Click')), testid: 'link-bubble-open', run: () => openLink(at.href) },
          ...(edit ? [{ label: S.edit, keys: 'Mod-k', testid: 'link-bubble-edit', run: () => void edit(view.state, view.dispatch, view) }] : []),
        ],
      };
    },
  };
}

/** A link followed in a document: to a document by its id, or to a heading of its own; false for any other. */
function followed(ctx: PageContext, href: string, from: string | null): boolean {
  // A heading of the document the link is in, found as one in another is (by its identifier, or what it was renamed from).
  if (href.startsWith('#') && href.length > 1 && from) {
    void toHeading(ctx, from, href.slice(1));
    return true;
  }
  const to = documentLinkOf(href);
  if (!to) return false;
  const s = shown(to.id, to.anchor);
  // To the heading where it goes to one and it is found (its line), else the document; a heading not found is said.
  if (s.path && s.heading?.line) ctx.files.openMatch(s.path, { line: s.heading.line, at: 0, query: s.heading.text, caseSensitive: true });
  else if (s.path) ctx.files.open(s.path);
  if (!s.path || s.state === 'no-heading') ctx.notify(s.tip, 'warn');
  return true;
}

export const linksClient = definePage('links', (ctx) => {
  active = ctx;
  void load(ctx);
  ctx.onMessage((m) => {
    const said = (m ?? {}) as { ids?: boolean; texts?: boolean };
    if (said.ids) void load(ctx);
    if (said.texts) textsChanged();
  });
  return {
    contributes: [
      // Bookmarks, the document's and the workspace's, in the inspector (0210).
      ...bookmarkSections(ctx).map((b) => contribute(SECTIONS, b)),
      // A document given an id when first linked to (its header set by the core, as a change of its own).
      contribute(EDITOR_PLUGINS, { open: (document) => editorParts(ctx, document) }),
      contribute(SHELL_MENUS, {
        group: S.label,
        commands: [{ id: LINK_DOCUMENT, label: S.linkDocument, keys: 'Mod-Shift-l', about: 'editor', help: S.linkDocumentHelp }],
        // The documents that link to the open one: its surface's command.
        documentMenu: () => [{ command: 'linked-from', testid: 'menu-linked-from' }],
      }),
      // The documents that link to the open one (0182), beside it.
      contribute(SHELL_SURFACES, linkedFromSurface(ctx)),
      // For rendering the workspace's documents outside Kuraa: the filter that makes its links links there too.
      contribute(SHELL_SETTINGS, { place: 'workspace', label: S.outside, inline: true, mount: (root) => mountOutside(root, ctx) }),
      contribute(SHELL_PROVIDERS, { openLink: (href, from) => followed(ctx, href, from) }),
    ],
    styles: STYLES,
    close() {
      if (active === ctx) {
        active = null;
        lookup = null;
      }
    },
  };
});

/** To a heading of a document as it is now (0250: `#the-harbour` in it); said where it has none by that name. */
async function toHeading(ctx: PageContext, path: string, written: string): Promise<void> {
  let anchor = written;
  try {
    anchor = decodeURIComponent(written);
  } catch {
    // Written with a stray %: as it is.
  }
  let found: { anchor: string; text: string; line: number | null }[] = [];
  let aliases: { [from: string]: string } = {};
  try {
    ({ headings: found, aliases } = await ctx.route(HEADINGS, { query: { path } }));
  } catch {
    // Not a document with headings: none found.
  }
  const now = anchorNow(anchor, found, aliases);
  const heading = now ? found.find((h) => h.anchor === now) : undefined;
  if (heading?.line) ctx.files.openMatch(path, { line: heading.line, at: 0, query: heading.text, caseSensitive: true });
  else ctx.notify(S.noHeadingHere(anchor), 'warn');
}

/** The filter for rendering outside Kuraa, saved where the person says (0369: the desktop app asks where). */
function mountOutside(root: HTMLElement, ctx: PageContext): () => void {
  const box = document.createElement('div');
  box.className = 'kuraa-links-outside';
  const about = document.createElement('span');
  about.textContent = S.outsideAbout;
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = S.saveFilter;
  save.dataset.testid = 'links-save-filter';
  save.onclick = () => void ctx.platform('save')?.save({ name: OUTSIDE_FILTER_NAME, type: 'text/x-lua', data: new TextEncoder().encode(OUTSIDE_FILTER) });
  box.append(about, save);
  root.append(box);
  return () => box.remove();
}

const STYLES = `
.kuraa-doc-link { color: var(--accent, #2e6b5a); text-decoration: underline; text-decoration-style: dotted; text-underline-offset: 2px; cursor: text; }
.kuraa-doc-link.ProseMirror-selectednode { outline: 2px solid var(--accent-soft, #cde); border-radius: 2px; }
.kuraa-doc-link-text { text-decoration-style: dotted; }
.kuraa-doc-link-missing, .kuraa-doc-link-missing.kuraa-doc-link { color: var(--warn, #a15c00); text-decoration: underline wavy; text-decoration-color: var(--warn, #a15c00); }
.kuraa-doc-link-loading { color: var(--muted, #666); }
.kuraa-link-picker { position: fixed; z-index: 30; min-width: 280px; max-width: min(520px, 90vw); max-height: 280px; overflow: auto; padding: 4px; background: var(--surface, #fff); border: 1px solid var(--border, #ddd); border-radius: 8px; box-shadow: 0 6px 20px rgb(0 0 0 / 0.16); font: 13px var(--font, system-ui); }
.kuraa-link-option { display: flex; gap: 10px; justify-content: space-between; align-items: baseline; padding: 5px 8px; border-radius: 5px; cursor: pointer; }
.kuraa-link-option.active { background: var(--selected, #eee); }
.kuraa-link-option-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kuraa-link-option-path { color: var(--muted, #666); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 45%; flex: none; }
.kuraa-link-none { padding: 5px 8px; color: var(--muted, #666); }
.kuraa-link-chooser { padding: 6px; }
.kuraa-link-field { box-sizing: border-box; width: 100%; margin: 0 0 4px; padding: 5px 8px; font: inherit; border: 1px solid var(--border, #ddd); border-radius: 5px; background: var(--bg, #fff); color: inherit; }
.kuraa-link-workspace { box-sizing: border-box; width: 100%; margin: 0 0 4px; padding: 4px 6px; font: inherit; font-size: 12px; border: 1px solid var(--border, #ddd); border-radius: 5px; background: var(--bg, #fff); color: var(--muted, #666); }
.kuraa-links-outside { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; font-size: 13px; color: var(--muted, #666); }
.kuraa-linked-from { padding: 8px 12px 24px; font: 13px/1.45 var(--font, system-ui); }
.kuraa-linked-note { margin: 0; color: var(--muted, #666); }
.kuraa-linked-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.kuraa-linked-item { all: unset; box-sizing: border-box; width: 100%; display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; border-radius: 6px; cursor: pointer; }
.kuraa-linked-item:hover, .kuraa-linked-item:focus-visible { background: var(--selected, #eee); }
.kuraa-linked-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kuraa-linked-path { color: var(--muted, #666); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

// Its manifest's page module (0333): the feature's page part.
export default linksClient;
