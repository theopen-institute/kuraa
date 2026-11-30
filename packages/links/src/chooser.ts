// Link to document… (0182): with text selected, a field to find a document by its title, and the list as `[[` shows
// it; the one chosen makes the selected words a link to it (`[words](doc:id)`); with nothing selected, a link at the
// cursor that shows its title (`<doc:id>`). Its own field, as typing in the document would replace the selection.
import type { FeatureEditorContext, NavigationFile } from '@kuraa/feature-kit/client';
import { relativeTarget } from '@kuraa/kernel';
import type { EditorView } from 'prosemirror-view';
import { docHref } from './contract.js';
import { idFor, keep, kept, matching, titleOf, type PickerDeps } from './picker.js';
import { S } from './strings.js';

const SHOWN = 8;
let open: (() => void) | null = null;

export function chooseDocument(view: EditorView, ctx: FeatureEditorContext, deps: PickerDeps): boolean {
  if (ctx.readOnly || !view.editable) return false;
  open?.();
  const { from, to } = view.state.selection;
  const tokens = keep(view, from, to);
  const box = document.createElement('div');
  box.className = 'kuraa-link-picker kuraa-link-chooser';
  box.dataset.testid = 'link-chooser';
  const field = document.createElement('input');
  field.type = 'text';
  field.className = 'kuraa-link-field';
  field.placeholder = S.chooserPlaceholder;
  field.setAttribute('aria-label', S.chooserPlaceholder);
  field.dataset.testid = 'link-chooser-field';
  const list = document.createElement('div');
  list.setAttribute('role', 'listbox');
  box.append(field, list);
  document.body.append(box);
  const at = view.coordsAtPos(from);
  box.style.left = `${Math.max(4, Math.min(at.left, window.innerWidth - 300))}px`;
  box.style.top = `${Math.min(at.bottom + 4, window.innerHeight - 320)}px`;

  let items: NavigationFile[] = [];
  let active = 0;
  let done = false;
  const close = (back = true) => {
    if (done) return;
    done = true;
    open = null;
    box.remove();
    document.removeEventListener('mousedown', outside, true);
    const places = kept(view, tokens);
    if (back && !view.isDestroyed) view.focus();
    return places;
  };
  const outside = (e: MouseEvent) => {
    if (!box.contains(e.target as Node)) close(false);
  };
  open = () => void close(false);
  const highlight = (i: number) => {
    active = i;
    [...list.children].forEach((el, j) => {
      el.classList.toggle('active', j === i);
      el.setAttribute('aria-selected', String(j === i));
    });
  };
  const fill = () => {
    items = matching(ctx.files?.() ?? [], field.value, ctx.path).slice(0, SHOWN);
    list.replaceChildren();
    if (!items.length) {
      const none = document.createElement('div');
      none.className = 'kuraa-link-none';
      none.textContent = S.noMatch;
      list.append(none);
      return;
    }
    items.forEach((f, i) => {
      const el = document.createElement('div');
      el.className = 'kuraa-link-option';
      el.setAttribute('role', 'option');
      el.dataset.testid = `link-option:${f.path}`;
      const title = document.createElement('span');
      title.className = 'kuraa-link-option-title';
      title.textContent = titleOf(f);
      const where = document.createElement('span');
      where.className = 'kuraa-link-option-path';
      where.textContent = f.path;
      el.append(title, where);
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.addEventListener('click', () => void choose(i));
      el.addEventListener('mousemove', () => highlight(i));
      list.append(el);
    });
    highlight(0);
  };
  const choose = async (i: number) => {
    const file = items[i];
    if (!file) return;
    const id = await idFor(ctx, deps, file);
    const [a, b] = close() ?? [null, null];
    if (a === null || a === undefined || b === null || b === undefined || view.isDestroyed) return;
    const state = view.state;
    const { doc_link: docLink } = state.schema.nodes;
    const { link } = state.schema.marks;
    const href = id ? docHref(id) : relativeTarget(ctx.path, file.path);
    if (a === b) {
      // Nothing selected: a link at the cursor, showing the document's title.
      const node = id && docLink ? docLink.create({ id }) : state.schema.text(titleOf(file), link ? [link.create({ href })] : []);
      view.dispatch(state.tr.insert(a, node).scrollIntoView());
    } else if (link) {
      view.dispatch(state.tr.removeMark(a, b, link).addMark(a, b, link.create({ href })).scrollIntoView());
    }
  };
  field.addEventListener('input', fill);
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      highlight((active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void choose(active);
    }
  });
  document.addEventListener('mousedown', outside, true);
  fill();
  field.focus();
  return true;
}
