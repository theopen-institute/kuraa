// Link to document… (0182): with text selected, a field to find a document by its title, and the list as `[[` shows
// it; the one chosen makes the selected words a link to it (`[words](doc:id)`); with nothing selected, a link at the
// cursor that shows its title (`<doc:id>`). Its own field, as typing in the document would replace the selection.
// Where the device holds other workspaces (0415), a choice of workspace above the field: a document of another is
// imported into this one, and the link made to the import. A popover of the window's (0417): the shell places it at the
// cursor, gives its field focus and the text it back, and closes it on Escape, a press elsewhere or another opened.
import type { Elsewhere, NavigationFile, WindowTransient } from '@kuraa-writer/feature-kit/client';
import { relativeTarget } from '@kuraa-writer/feature-kit/workspace';
import type { EditorView } from 'prosemirror-view';
import { docHref } from './contract.js';
import { idFor, keep, kept, optionElement, optionsFor, titleOf, type LinkEditor, type Option, type PickerDeps } from './picker.js';
import { S } from './strings.js';

export function chooseDocument(view: EditorView, ctx: LinkEditor, deps: PickerDeps): boolean {
  if (ctx.readOnly || !view.editable) return false;
  const { from, to } = view.state.selection;
  const tokens = keep(view, [from, to]);
  const field = document.createElement('input');
  field.type = 'text';
  field.className = 'kuraa-link-field';
  field.placeholder = S.chooserPlaceholder;
  field.setAttribute('aria-label', S.chooserPlaceholder);
  field.dataset.testid = 'link-chooser-field';
  // What the shell gives focus to as it opens (not the choice of workspace above it).
  field.dataset.autofocus = '';
  const list = document.createElement('div');
  list.setAttribute('role', 'listbox');
  // Other workspaces (0415): this one first, then each by name; another's documents asked of it once chosen.
  const elsewhere: Elsewhere | null = ctx.elsewhere();
  let source: string | null = null;
  const theirs = new Map<string, Promise<NavigationFile[]>>();
  let which: HTMLSelectElement | null = null;
  if (elsewhere?.workspaces.length) {
    which = document.createElement('select');
    which.className = 'kuraa-link-workspace';
    which.setAttribute('aria-label', S.chooseWorkspace);
    which.dataset.testid = 'link-chooser-workspace';
    const choice = (label: string, value: string) => Object.assign(document.createElement('option'), { textContent: label, value });
    which.append(choice(S.thisWorkspace, ''), ...elsewhere.workspaces.map((w) => choice(w.name, w.id)));
    which.addEventListener('change', () => {
      source = which!.value || null;
      fill();
      field.focus();
    });
  }
  const at = view.coordsAtPos(from);
  const pop: WindowTransient = ctx.window.popover({ left: at.left, top: at.top, bottom: at.bottom }, (box) => {
    box.append(...(which ? [which] : []), field, list);
  }, { label: S.chooserPlaceholder, testid: 'link-chooser', className: 'kuraa-link-picker kuraa-link-chooser' });
  /** Where the link goes, once chosen (the selection, as typed around since); the place let go of however it closed. */
  let place: { from: number; to: number } | null | undefined;
  void pop.closed.then(() => {
    if (place === undefined) [place] = kept(view, tokens);
  });
  /** Closed for a document chosen: where the link goes, focus back in the text. */
  const close = () => {
    // Closed meanwhile (pressed elsewhere while the document's id was asked for): no link.
    if (!pop.open()) return null;
    if (place === undefined) [place] = kept(view, tokens);
    pop.close('done');
    if (!view.isDestroyed) view.focus();
    return place;
  };
  const done = () => !pop.open();

  let items: Option[] = [];
  let asking = 0;
  let active = 0;
  const highlight = (i: number) => {
    active = i;
    [...list.children].forEach((el, j) => {
      el.classList.toggle('active', j === i);
      el.setAttribute('aria-selected', String(j === i));
    });
  };
  const show = (options: Option[], none: string) => {
    items = options;
    list.replaceChildren();
    if (!items.length) {
      const el = document.createElement('div');
      el.className = 'kuraa-link-none';
      el.textContent = none;
      list.append(el);
    } else {
      items.forEach((o, i) => {
        const el = optionElement(o);
        el.addEventListener('mousedown', (e) => e.preventDefault());
        el.addEventListener('click', () => void choose(i));
        el.addEventListener('mousemove', () => highlight(i));
        list.append(el);
      });
      highlight(0);
    }
    // Placed again at the size it now has: below the cursor, or above where there is no room below.
    pop.move();
  };
  const fill = () => {
    const query = field.value;
    const n = ++asking;
    if (source && elsewhere) {
      // Another workspace's documents, by title (not its headings: those are asked of this workspace's host).
      const from = source;
      if (!theirs.has(from)) theirs.set(from, elsewhere.documents(from).then((fs) => fs.filter((f) => !f.path.startsWith('.kuraa/')), () => []));
      show([], S.looking);
      void theirs.get(from)!.then((fs) => {
        if (n !== asking || done()) return;
        const found = optionsFor(fs, query.split('#')[0]!, '', { headings: async () => [] });
        show(found instanceof Array ? found : [], fs.length ? S.noMatch : S.noDocuments);
      });
      return;
    }
    const options = optionsFor(ctx.files(), query, ctx.path, deps);
    if (options instanceof Promise) {
      show([], S.looking);
      void options.then((o) => {
        if (n === asking && !done()) show(o, S.noHeadingMatch);
      });
    } else show(options, S.noMatch);
  };
  const choose = async (i: number) => {
    const option = items[i];
    if (!option) return;
    const file = option.file;
    const anchor = option.heading?.anchor ?? '';
    let id: string | null;
    if (source && elsewhere) {
      // Imported into this workspace (or the import there is), and the link made to it (0415).
      show([], S.importing);
      try {
        id = (await elsewhere.import(source, file.path)).id;
        ctx.filesChanged();
      } catch (e) {
        show([], S.importFailed(e instanceof Error ? e.message : String(e)));
        return;
      }
      void deps.reload();
    } else id = await idFor(ctx, deps, file);
    const place = close();
    if (!place || view.isDestroyed) return;
    const { from: a, to: b } = place;
    const state = view.state;
    const { doc_link: docLink } = state.schema.nodes;
    const { link } = state.schema.marks;
    const href = (id ? docHref(id) : relativeTarget(ctx.path, file.path)) + (anchor ? `#${anchor}` : '');
    if (a === b) {
      // Nothing selected: a link at the cursor, showing the document's title.
      const node = id && docLink ? docLink.create({ id, anchor }) : state.schema.text(titleOf(file), link ? [link.create({ href })] : []);
      view.dispatch(state.tr.insert(a, node).scrollIntoView());
    } else if (link) {
      view.dispatch(state.tr.removeMark(a, b, link).addMark(a, b, link.create({ href })).scrollIntoView());
    }
  };
  field.addEventListener('input', fill);
  field.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      highlight((active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void choose(active);
    }
  });
  fill();
  return true;
}
