// The kinds of block offered as a fence is typed (1134): after ``` alone on a line, the chunks that run here and the
// blocks drawn as pictures; with a letter more, every language it may be the start of. Arrows choose and Enter takes the
// one chosen; Tab takes the first. With none chosen Enter makes the block of what was typed, as it always has, so
// ```text is never made something else. Escape closes the list.
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import { placeBy, type Placed } from '@kuraa-writer/feature-ui';
import type { Schema } from 'prosemirror-model';
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** A kind offered: the info string it is written with (`{r}`, `mermaid`), and what is done with such a block. */
export interface FenceKind {
  info: string;
  does: 'run' | 'drawn' | 'highlighted';
}

const SAYS: Record<FenceKind['does'], string> = { run: 'Runs', drawn: 'Diagram', highlighted: '' };
/** The most kinds offered at once. */
const MOST = 8;

/** The kinds a fence may be the start of, `typed` what follows its ```; `chunk`, whether a language has a chunk here. */
export function fenceKinds(typed: string, kinds: ReturnType<NonNullable<EditorContext['codeKinds']>>, chunk: (language: string) => boolean): FenceKind[] {
  const braced = typed.startsWith('{');
  const word = typed.replace(/^\{/, '').toLowerCase();
  const starts = (names: readonly string[]) => [...new Set(names)].filter((n) => n.startsWith(word)).sort((a, b) => a.length - b.length || a.localeCompare(b));
  const runs: FenceKind[] = starts(kinds.highlighted).filter((n) => chunk(n) && kinds.runs(n)).map((n) => ({ info: `{${n}}`, does: 'run' }));
  if (braced) return runs.slice(0, MOST);
  // Not what is typed in full already: Enter makes that.
  const more = (names: readonly string[]) => starts(names).filter((n) => n !== word);
  const drawn = more(kinds.drawn);
  return [
    ...runs,
    ...drawn.map((info): FenceKind => ({ info, does: 'drawn' })),
    ...(word ? more(kinds.highlighted).filter((n) => !drawn.includes(n)).map((info): FenceKind => ({ info, does: 'highlighted' })) : []),
  ].slice(0, MOST);
}

interface Fence { from: number; typed: string }
interface FenceState { open: Fence | null; dismissed: number | null }

const key = new PluginKey<FenceState>('fence-kinds');

/** The fence the cursor ends, alone in its paragraph. */
function fenceAt(state: EditorState, dismissed: number | null): Fence | null {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type !== state.schema.nodes.paragraph || $from.parentOffset !== $from.parent.content.size) return null;
  const m = /^```(\{?[\w+#.-]*)$/.exec($from.parent.textContent);
  const from = $from.start();
  return m && from !== dismissed ? { from, typed: m[1]! } : null;
}

let lists = 0;

class FenceList {
  private readonly dom = document.createElement('div');
  private items: { kind: FenceKind; el: HTMLElement }[] = [];
  /** The one chosen by the arrows; -1, none. */
  private active = -1;
  private shown: Fence | null = null;
  private placed: Placed | null = null;

  constructor(private readonly view: EditorView, private readonly kindsOf: (typed: string) => FenceKind[], private readonly make: (state: EditorState, info: string) => Transaction) {
    this.dom.className = 'format-pandoc-citation-picker';
    this.dom.dataset.testid = 'fence-kinds';
    this.dom.id = `format-pandoc-fence-kinds-${++lists}`;
    this.dom.setAttribute('role', 'listbox');
    this.dom.setAttribute('aria-label', 'Kinds of block');
    this.dom.style.display = 'none';
    document.body.append(this.dom);
  }

  update(): void {
    const open = key.getState(this.view.state)?.open ?? null;
    if (open?.from === this.shown?.from && open?.typed === this.shown?.typed) return void this.placed?.move();
    this.shown = open;
    this.active = -1;
    this.items = open ? this.kindsOf(open.typed).map((kind, i) => ({ kind, el: this.option(kind, i) })) : [];
    this.dom.replaceChildren(...this.items.map((it) => it.el));
    this.view.dom.removeAttribute('aria-activedescendant');
    if (!this.items.length) return this.hide();
    this.dom.style.display = '';
    this.view.dom.setAttribute('aria-controls', this.dom.id);
    if (this.placed) this.placed.move();
    else this.placed = placeBy(this.dom, () => this.anchor(), { margin: 4 });
  }

  private anchor() {
    if (!this.shown || this.view.isDestroyed) return null;
    try {
      return this.view.coordsAtPos(this.shown.from);
    } catch {
      return null;
    }
  }

  private option(kind: FenceKind, i: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'format-pandoc-citation-option';
    el.setAttribute('role', 'option');
    el.id = `${this.dom.id}-${i}`;
    el.dataset.testid = `fence-kind:${kind.info}`;
    const name = Object.assign(document.createElement('span'), { className: 'format-pandoc-citation-option-label', textContent: kind.info });
    const does = Object.assign(document.createElement('span'), { className: 'format-pandoc-fence-does', textContent: SAYS[kind.does] });
    el.append(name, does);
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.take(i);
    });
    return el;
  }

  private choose(i: number) {
    this.active = i;
    this.items.forEach((it, j) => {
      it.el.classList.toggle('format-pandoc-citation-active', i === j);
      it.el.setAttribute('aria-selected', String(i === j));
    });
    const el = this.items[i]!.el;
    this.view.dom.setAttribute('aria-activedescendant', el.id);
    el.scrollIntoView?.({ block: 'nearest' });
  }

  private take(i: number) {
    const it = this.items[i];
    if (it && this.view.editable) this.view.dispatch(this.make(this.view.state, it.kind.info).scrollIntoView());
  }

  key(e: KeyboardEvent): boolean {
    const n = this.items.length;
    if (!n || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return false;
    if (e.key === 'ArrowDown') this.choose((this.active + 1) % n);
    else if (e.key === 'ArrowUp') this.choose(this.active > 0 ? this.active - 1 : n - 1);
    else if (e.key === 'Tab') this.take(Math.max(0, this.active));
    else if (e.key === 'Enter' && this.active >= 0) this.take(this.active);
    else if (e.key === 'Escape') this.view.dispatch(this.view.state.tr.setMeta(key, this.shown!.from));
    else return false;
    return true;
  }

  private hide() {
    this.dom.style.display = 'none';
    this.placed?.stop();
    this.placed = null;
    if (this.view.dom.getAttribute('aria-controls') === this.dom.id) this.view.dom.removeAttribute('aria-controls');
  }

  destroy() {
    this.hide();
    this.dom.remove();
  }
}

/** The list as a fence is typed; `make` makes the block of an info string in place of the fence's line. Nothing where the editor says no kinds. */
export function fenceKindsPlugin(ctx: EditorContext, chunk: (language: string, schema: Schema) => boolean, make: (state: EditorState, info: string) => Transaction): Plugin[] {
  if (!ctx.codeKinds) return [];
  let list: FenceList | null = null;
  return [new Plugin<FenceState>({
    key,
    state: {
      init: () => ({ open: null, dismissed: null }),
      apply(tr, prev, _old, state) {
        const closed = tr.getMeta(key) as number | undefined;
        const dismissed = closed ?? (prev.dismissed === null ? null : tr.mapping.map(prev.dismissed, -1));
        // Opened by one's own typing, and kept while the fence goes on.
        if (!prev.open && (!tr.docChanged || ctx.isRemote(tr))) return { open: null, dismissed };
        const open = fenceAt(state, dismissed);
        // Closed by Escape until the line is no fence: another begun there is offered them again.
        return { open, dismissed: open || !fenceAt(state, null) ? null : dismissed };
      },
    },
    view: (view) => (list = new FenceList(view, (typed) => fenceKinds(typed, ctx.codeKinds!(), (l) => chunk(l, ctx.schema)), make)),
    props: {
      handleKeyDown(_view, e) {
        if (!list?.key(e)) return false;
        e.preventDefault();
        return true;
      },
    },
  })];
}
