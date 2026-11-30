// Links' client half (0179): a link to a document by its id drawn as what it
// links to. `<doc:k7f3q2>` (the format's `doc_link`) shows the document's title
// as it is now; `[words](doc:k7f3q2)` its words, marked as a link to a
// document. A link no document here carries the id of is marked as such.
// Followed (⌘-click, or a click where the document may not be changed) by its
// id, wherever the document is now.
//
// Where each id is comes from the host half (`GET ids`), again whenever it says
// so; titles from the core's list of files, as it changes.
import { defineClientFeature, type FeatureClientContext } from '@kuraa/feature-kit/client';
import { documentIdOf } from '@kuraa/format-pandoc';
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView, type NodeView } from 'prosemirror-view';
import { docHref, type IdLookup } from './contract.js';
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
  const file = ctx.files?.().find((f) => f.path === path);
  const text = file?.title || path.slice(path.lastIndexOf('/') + 1);
  const twice = lookup.twice[id];
  const tip = S.opens(text, `${ctx.keyLabel('Mod')}-click`) + (twice ? `\n${S.twice(id, twice)}` : '');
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
    const stops = [ctx.onMessage(() => void load(ctx)), ctx.onFilesChange?.(redraw) ?? (() => {})];
    addStyles();
    return () => {
      stops.forEach((s) => s());
      if (active === ctx) {
        active = null;
        lookup = null;
      }
    };
  },
  editor: () => ({ plugins: () => [linksPlugin()] }),
  openLink(href, _from, ctx) {
    const id = documentIdOf(href);
    if (!id) return false;
    const s = shown(id);
    if (s.path) ctx.openFile(s.path);
    else ctx.notify(s.tip, 'warn');
    return true;
  },
});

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
`;
  document.head.append(style);
}
