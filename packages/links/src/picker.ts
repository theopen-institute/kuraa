// `[[` (0182): typed in the rich view, a list of the workspace's documents by
// title, narrowed by what is typed after it; one chosen puts a link to it there,
// `<doc:id>`. A document with no id yet is given one first (in its header, by
// the core, as a change of its own), where the person may change it; where they
// may not, the link is a relative path to it, as before.
import type { FeatureEditorContext, NavigationFile } from '@kuraa/feature-kit/client';
import { relativeTarget } from '@kuraa/kernel';
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';
import { Plugin, PluginKey } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { ID_FIELD, newDocumentId } from './contract.js';
import { S } from './strings.js';

/** `[[` and what is typed after it, up to the cursor: no bracket, no line break. */
const AT_CURSOR = /\[\[([^[\]\n]{0,80})$/;
/** How many documents the list shows. */
const SHOWN = 8;

interface Open {
  /** Where `[[` begins, and the cursor. */
  from: number;
  to: number;
  query: string;
}

interface PickerState {
  open: Open | null;
  /** Where a list closed with Escape began: not opened there again until the `[[` is gone. */
  dismissed: number | null;
  /** Where links chosen go, while what they link to is given an id. */
  pending: { token: number; at: number }[];
}

interface PickerMeta {
  dismiss?: number | null;
  pending?: { token: number; at: number } | { token: number; at: number }[];
  settled?: number | number[];
}

export interface PickerDeps {
  /** The id a document carries now, as the host reads it (not the lookup, which may be a moment behind); null for none. */
  idOf(path: string): Promise<string | null>;
  /** The id of a document, as the lookup last said, if it has one. */
  knownId(path: string): string | null;
  /** The lookup asked again (after a document was given an id). */
  reload(): Promise<void>;
}

const key = new PluginKey<PickerState>('kuraa-links-picker');

let tokens = 0;

/** Places in the document kept (mapped through what is typed meanwhile) while something is chosen: their tokens. */
export function keep(view: EditorView, ...at: number[]): number[] {
  const kept = at.map((a) => ({ token: ++tokens, at: a }));
  view.dispatch(view.state.tr.setMeta(key, { pending: kept }).setMeta('addToHistory', false));
  return kept.map((k) => k.token);
}

/** Where kept places are now (null for one not kept), and they are no longer kept. */
export function kept(view: EditorView, keptTokens: number[]): (number | null)[] {
  const pending = key.getState(view.state)?.pending ?? [];
  const at = keptTokens.map((t) => pending.find((p) => p.token === t)?.at ?? null);
  if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, { settled: keptTokens }).setMeta('addToHistory', false));
  return at;
}

/** What a document is shown as in a list: its title, else its filename. */
export const titleOf = (file: NavigationFile): string => file.title || file.path.slice(file.path.lastIndexOf('/') + 1);

/**
 * The id to link to a document by: the one it carries, else one given it now (in its header, by the core, a change of
 * its own); null where it may not be given one (not this person's to change, or a header not to be read as fields),
 * and then the link is by its path, which works until it is moved, and the person is told so.
 */
export async function idFor(ctx: FeatureEditorContext, deps: PickerDeps, file: NavigationFile): Promise<string | null> {
  const known = deps.knownId(file.path);
  if (known) return known;
  try {
    // The document as it is now: the lookup may be a moment behind, and an id it has must never be written over.
    const has = await deps.idOf(file.path);
    if (has) return has;
    const id = newDocumentId();
    await ctx.host.documents.setHeader(file.path, { [ID_FIELD]: id });
    void deps.reload();
    return id;
  } catch {
    ctx.notify(S.byPath(titleOf(file)), 'info');
    return null;
  }
}
const pickers = new WeakMap<EditorView, PickerView>();

function openAt(state: EditorState, dismissed: number | null): Open | null {
  const { empty, $from, from } = state.selection;
  if (!empty || !$from.parent.inlineContent || $from.parent.type.spec.code) return null;
  if ($from.marks().some((m) => m.type.spec.code)) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
  const m = AT_CURSOR.exec(before);
  if (!m) return null;
  const at = from - m[0].length;
  if (at === dismissed) return null;
  return { from: at, to: from, query: m[1]! };
}

/** The documents that match what is typed: the title's words begin with it first, then any that hold it. */
export function matching(files: readonly NavigationFile[], query: string, here: string): NavigationFile[] {
  const q = query.trim().toLocaleLowerCase();
  const docs = files.filter((f) => f.title !== undefined && f.path !== here && !f.cannotOpen);
  const shown = (f: NavigationFile) => (f.title || f.path.slice(f.path.lastIndexOf('/') + 1)).toLocaleLowerCase();
  const rank = (f: NavigationFile): number => {
    if (!q) return 0;
    const t = shown(f);
    if (t.startsWith(q)) return 0;
    if (t.split(/[\s\-–—:,.;'‘’"“”()]+/).some((w) => w.startsWith(q))) return 1;
    if (t.includes(q)) return 2;
    if (f.path.toLocaleLowerCase().includes(q)) return 3;
    return -1;
  };
  return docs
    .map((f) => ({ f, r: rank(f) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || shown(a.f).localeCompare(shown(b.f)) || a.f.path.localeCompare(b.f.path))
    .map((x) => x.f);
}

class PickerView {
  private readonly dom: HTMLElement;
  private items: NavigationFile[] = [];
  private active = 0;
  private shown: Open | null = null;

  constructor(private readonly view: EditorView, private readonly ctx: FeatureEditorContext, private readonly deps: PickerDeps) {
    this.dom = document.createElement('div');
    this.dom.className = 'kuraa-link-picker';
    this.dom.dataset.testid = 'link-picker';
    this.dom.setAttribute('role', 'listbox');
    this.dom.style.display = 'none';
    // A click on the list leaves the cursor where it is.
    this.dom.addEventListener('mousedown', (e) => e.preventDefault());
    document.body.append(this.dom);
    pickers.set(view, this);
  }

  update(): void {
    const open = key.getState(this.view.state)?.open ?? null;
    const changed = !open || !this.shown || open.query !== this.shown.query || open.from !== this.shown.from;
    this.shown = open;
    if (!open) return this.hide();
    if (changed) this.fill(open);
    this.place(open);
  }

  private fill(open: Open): void {
    this.items = matching(this.ctx.files?.() ?? [], open.query, this.ctx.path).slice(0, SHOWN);
    this.active = 0;
    this.dom.replaceChildren();
    if (!this.items.length) {
      const none = document.createElement('div');
      none.className = 'kuraa-link-none';
      none.textContent = S.noMatch;
      this.dom.append(none);
      return;
    }
    this.items.forEach((f, i) => {
      const el = document.createElement('div');
      el.className = 'kuraa-link-option';
      el.setAttribute('role', 'option');
      el.dataset.testid = `link-option:${f.path}`;
      const title = document.createElement('span');
      title.className = 'kuraa-link-option-title';
      title.textContent = f.title || f.path.slice(f.path.lastIndexOf('/') + 1);
      const where = document.createElement('span');
      where.className = 'kuraa-link-option-path';
      where.textContent = f.path;
      el.append(title, where);
      el.addEventListener('click', () => void this.choose(i));
      el.addEventListener('mousemove', () => this.highlight(i));
      this.dom.append(el);
    });
    this.highlight(0);
  }

  private highlight(i: number): void {
    this.active = i;
    [...this.dom.children].forEach((el, j) => {
      el.classList.toggle('active', j === i);
      el.setAttribute('aria-selected', String(j === i));
    });
    (this.dom.children[i] as HTMLElement | undefined)?.scrollIntoView?.({ block: 'nearest' });
  }

  private place(open: Open): void {
    const at = this.view.coordsAtPos(open.from);
    this.dom.style.display = '';
    this.dom.style.left = `${Math.max(4, Math.min(at.left, window.innerWidth - this.dom.offsetWidth - 8))}px`;
    const below = at.bottom + 4;
    this.dom.style.top = below + this.dom.offsetHeight > window.innerHeight - 8 ? `${Math.max(4, at.top - this.dom.offsetHeight - 4)}px` : `${below}px`;
  }

  private hide(): void {
    this.dom.style.display = 'none';
    this.items = [];
  }

  /** Keys while the list is open: whether it took them. */
  key(e: KeyboardEvent): boolean {
    if (!this.shown) return false;
    if (e.key === 'Escape') {
      this.view.dispatch(this.view.state.tr.setMeta(key, { dismiss: this.shown.from }));
      return true;
    }
    if (!this.items.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const n = this.items.length;
      this.highlight((this.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      void this.choose(this.active);
      return true;
    }
    return false;
  }

  /** A document chosen: the `[[…` typed replaced by a link to it. */
  private async choose(i: number): Promise<void> {
    const file = this.items[i];
    const open = this.shown;
    if (!file || !open) return;
    const title = titleOf(file);
    const { doc_link: docLink } = this.view.state.schema.nodes;
    const { link } = this.view.state.schema.marks;
    // What was typed goes; where the link goes is kept (mapped through what is typed meanwhile: the id may take a moment).
    const token = ++tokens;
    this.view.dispatch(this.view.state.tr.delete(open.from, open.to).setMeta(key, { dismiss: null, pending: { token, at: open.from } }));
    const put = (make: (state: EditorState) => PMNode) => {
      if (this.view.isDestroyed) return;
      const state = this.view.state;
      const at = key.getState(state)?.pending.find((p) => p.token === token)?.at ?? state.selection.from;
      this.view.dispatch(state.tr.insert(Math.min(at, state.doc.content.size), make(state)).setMeta(key, { settled: token }));
    };
    const byPath = () => put((state) => state.schema.text(title, link ? [link.create({ href: relativeTarget(this.ctx.path, file.path) })] : []));
    const id = docLink ? await idFor(this.ctx, this.deps, file) : null;
    if (!id || !docLink) return byPath();
    put(() => docLink.create({ id }));
  }

  destroy(): void {
    this.dom.remove();
    pickers.delete(this.view);
  }
}

export function pickerPlugin(ctx: FeatureEditorContext, deps: PickerDeps): Plugin<PickerState> {
  return new Plugin<PickerState>({
    key,
    state: {
      init: () => ({ open: null, dismissed: null, pending: [] }),
      apply(tr, prev, _old, state) {
        const meta = tr.getMeta(key) as PickerMeta | undefined;
        let dismissed = meta && 'dismiss' in meta ? (meta.dismiss ?? null) : prev.dismissed === null ? null : tr.mapping.map(prev.dismissed);
        // The `[[` dismissed is gone: the next one opens the list again.
        if (dismissed !== null && state.doc.textBetween(dismissed, Math.min(dismissed + 2, state.doc.content.size), '\n', '\ufffc') !== '[[') dismissed = null;
        const settled = meta?.settled === undefined ? [] : ([] as number[]).concat(meta.settled);
        const pending = [...prev.pending.map((p) => ({ token: p.token, at: tr.mapping.map(p.at, -1) })), ...(meta?.pending ? ([] as { token: number; at: number }[]).concat(meta.pending) : [])]
          .filter((p) => !settled.includes(p.token));
        return { open: ctx.readOnly ? null : openAt(state, dismissed), dismissed, pending };
      },
    },
    props: {
      handleKeyDown: (view, e) => pickers.get(view)?.key(e) ?? false,
    },
    view: (view) => new PickerView(view, ctx, deps),
  });
}
