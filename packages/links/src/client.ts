// Links' client half (0182): a link to a document by its id drawn as what it
// links to. `<doc:k7f3q2>` (the format's `doc_link`) shows the document's title
// as it is now; `[words](doc:k7f3q2)` its words, marked as a link to a
// document. A link no document here carries the id of is marked as such.
// Followed (⌘-click, or a click where the document may not be changed) by its
// id, wherever the document is now.
//
// Where each id is, and each such document's title, come from the host half
// (`GET ids`), again whenever it says they changed.
import { defineClientFeature, type FeatureClientContext } from '@kuraa/feature-kit/client';
import { documentIdOf } from '@kuraa/format-pandoc';
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView, type NodeView } from 'prosemirror-view';
import { docHref, ID_FIELD, type IdLookup } from './contract.js';
import { LINKED_FROM, linkedFromPanel, textsChanged } from './linkedPanel.js';
import { pickerPlugin, type PickerDeps } from './picker.js';
import { chooseDocument } from './chooser.js';
import { dropPlugin } from './drop.js';
import { OUTSIDE_FILTER, OUTSIDE_FILTER_NAME } from './outsideFilter.js';

/** Link to document… (0182): the selected words a link to a document, or a link at the cursor. */
const LINK_DOCUMENT = 'link-document';
import { S } from './strings.js';

/** This component's context while it is in use. */
let active: FeatureClientContext | null = null;
/** Where each id is, as the host half last said; null until it has. */
let lookup: IdLookup | null = null;
/** What draws links now: told when what they show may have changed. */
const drawn = new Set<() => void>();

const redraw = () => {
  for (const fn of [...drawn]) fn();
};

async function load(ctx: FeatureClientContext): Promise<void> {
  try {
    lookup = (await ctx.request('GET', 'ids')) as unknown as IdLookup;
  } catch {
    // Said nothing: links show their ids until it does.
  }
  redraw();
}

/** What a link to a document shows, and how. */
interface Shown {
  /** The document's path, if one here carries the id. */
  path: string | null;
  /** Its title (its filename where it has none), or the link's address while not found. */
  text: string;
  /** What the link says when pointed at. */
  tip: string;
  state: 'found' | 'missing' | 'loading';
}

function shown(id: string): Shown {
  const ctx = active;
  if (!lookup || !ctx) return { path: null, text: docHref(id), tip: S.loading, state: 'loading' };
  const path = lookup.ids[id] ?? null;
  if (!path) return { path: null, text: docHref(id), tip: S.missing(id), state: 'missing' };
  // Its title as its header says now (the host half reads it with the id), else its filename.
  const text = lookup.titles[path] || path.slice(path.lastIndexOf('/') + 1);
  const twice = lookup.twice[id];
  const tip = S.opens(text, ctx.keyLabel('Mod-Click')) + (twice ? `\n${S.twice(id, twice)}` : '');
  return { path, text, tip, state: 'found' };
}

/** `<doc:k7f3q2>`: drawn as the document's title, one piece. */
class DocLinkView implements NodeView {
  dom: HTMLAnchorElement;
  private id: string;
  private readonly draw = () => {
    const s = shown(this.id);
    this.dom.textContent = s.text;
    this.dom.title = s.tip;
    this.dom.setAttribute('href', docHref(this.id));
    this.dom.classList.toggle('kuraa-doc-link-missing', s.state === 'missing');
    this.dom.classList.toggle('kuraa-doc-link-loading', s.state === 'loading');
  };

  constructor(node: PMNode) {
    this.id = String(node.attrs.id);
    this.dom = document.createElement('a');
    this.dom.className = 'kuraa-doc-link';
    this.dom.contentEditable = 'false';
    this.dom.dataset.testid = 'doc-link';
    this.draw();
    drawn.add(this.draw);
  }

  update(node: PMNode): boolean {
    if (node.type.name !== 'doc_link') return false;
    this.id = String(node.attrs.id);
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
      const id = documentIdOf(mark.attrs.href);
      if (!id) continue;
      const s = shown(id);
      const cls = `kuraa-doc-link-text${s.state === 'missing' ? ' kuraa-doc-link-missing' : ''}`;
      decos.push(Decoration.inline(pos, pos + node.nodeSize, { class: cls, title: s.tip }));
    }
  });
  return DecorationSet.create(doc, decos);
}

const key = new PluginKey<DecorationSet>('kuraa-links');

function linksPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_config, state) => textLinks(state.doc),
      apply: (tr, set, _old, state) => (tr.docChanged || tr.getMeta(key) ? textLinks(state.doc) : set),
    },
    props: {
      decorations: (state) => key.getState(state),
      nodeViews: { doc_link: (node) => new DocLinkView(node) },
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

export const linksClient = defineClientFeature({
  id: 'links',
  activate(ctx) {
    active = ctx;
    void load(ctx);
    const stops = [ctx.onMessage((m) => {
      const said = (m ?? {}) as { ids?: boolean; texts?: boolean };
      if (said.ids) void load(ctx);
      if (said.texts) textsChanged();
    })];
    addStyles();
    return () => {
      stops.forEach((s) => s());
      if (active === ctx) {
        active = null;
        lookup = null;
      }
    };
  },
  // A document given an id when first linked to (its header set by the core, as a change of its own).
  uses: ['documents'],
  // A past version restored keeps the document's id: from before it had one (or another), it would take it away.
  restoreKeeps: [ID_FIELD],
  // Its own, not the writer's to fill in: not listed among the document's fields in Document settings.
  ownHeaderFields: [ID_FIELD],
  editor: (ctx) => {
    const deps: PickerDeps = {
      idOf: async (path) => {
        const r = (await ctx.request('GET', `id?path=${encodeURIComponent(path)}`)) as { id?: string | null };
        return r.id ?? null;
      },
      knownId: (path) => {
        for (const [id, p] of Object.entries(lookup?.ids ?? {})) if (p === path) return id;
        return null;
      },
      reload: () => load(ctx),
    };
    return {
      plugins: () => [linksPlugin(), pickerPlugin(ctx, deps), dropPlugin(ctx, deps)],
      commands: { [LINK_DOCUMENT]: (view) => chooseDocument(view, ctx, deps) },
    };
  },
  commands: [{ id: LINK_DOCUMENT, label: S.linkDocument, keys: 'Mod-Shift-l', about: 'editor', help: S.linkDocumentHelp }],
  helpGroup: S.label,
  // The documents that link to the open one (0182).
  panels: [linkedFromPanel],
  // For rendering the workspace's documents outside Kuraa: the filter that makes its links links there too.
  settings: { workspace: { label: S.outside, inline: true, mount: mountOutside } },
  documentMenu: (ctx) => [{ label: `${S.linkedFrom}…`, testid: 'menu-linked-from', run: () => ctx.openPanel(LINKED_FROM) }],
  openLink(href, _from, ctx) {
    const id = documentIdOf(href);
    if (!id) return false;
    const s = shown(id);
    if (s.path) ctx.openFile(s.path);
    else ctx.notify(s.tip, 'warn');
    return true;
  },
});

/** The filter for rendering outside Kuraa, handed to the browser to save (the desktop app asks where). */
function mountOutside(root: HTMLElement): () => void {
  const box = document.createElement('div');
  box.className = 'kuraa-links-outside';
  const about = document.createElement('span');
  about.textContent = S.outsideAbout;
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = S.saveFilter;
  save.dataset.testid = 'links-save-filter';
  save.onclick = () => {
    const url = URL.createObjectURL(new Blob([OUTSIDE_FILTER], { type: 'text/x-lua' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = OUTSIDE_FILTER_NAME;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  box.append(about, save);
  root.append(box);
  return () => box.remove();
}

let styled = false;
function addStyles(): void {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const style = document.createElement('style');
  style.dataset.feature = 'links';
  style.textContent = `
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
.kuraa-links-outside { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; font-size: 13px; color: var(--muted, #666); }
.kuraa-linked-from { padding: 8px 12px 24px; font: 13px/1.45 var(--font, system-ui); }
.kuraa-linked-note { margin: 0; color: var(--muted, #666); }
.kuraa-linked-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.kuraa-linked-item { all: unset; box-sizing: border-box; width: 100%; display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; border-radius: 6px; cursor: pointer; }
.kuraa-linked-item:hover, .kuraa-linked-item:focus-visible { background: var(--selected, #eee); }
.kuraa-linked-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kuraa-linked-path { color: var(--muted, #666); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;
  document.head.append(style);
}
