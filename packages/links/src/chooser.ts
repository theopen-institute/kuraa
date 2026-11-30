// Link to document… (0182): with text selected, a field to find a document by its title, and the list as `[[` shows
// it; the one chosen makes the selected words a link to it (`[words](doc:id)`); with nothing selected, a link at the
// cursor that shows its title (`<doc:id>`). Its own field, as typing in the document would replace the selection.
import type { FeatureEditorContext } from '@kuraa/feature-kit/client';
import { relativeTarget } from '@kuraa/kernel';
import type { EditorView } from 'prosemirror-view';
import { docHref } from './contract.js';
import { idFor, keep, kept, optionElement, optionsFor, titleOf, type Option, type PickerDeps } from './picker.js';
import { S } from './strings.js';

let open: (() => void) | null = null;

export function chooseDocument(view: EditorView, ctx: FeatureEditorContext, deps: PickerDeps): boolean {
  if (ctx.readOnly || !view.editable) return false;
  open?.();
  const { from, to } = view.state.selection;
  const tokens = keep(view, [from, to]);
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

  let items: Option[] = [];
  let asking = 0;
  let active = 0;
  let done = false;
  const close = (back = true) => {
    if (done) return;
    done = true;
    open = null;
    box.remove();
    document.removeEventListener('mousedown', outside, true);
    const [place] = kept(view, tokens);
    if (back && !view.isDestroyed) view.focus();
    return place;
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
  const show = (options: Option[], none: string) => {
    items = options;
    list.replaceChildren();
    if (!items.length) {
      const el = document.createElement('div');
      el.className = 'kuraa-link-none';
      el.textContent = none;
      list.append(el);
      return;
    }
    items.forEach((o, i) => {
      const el = optionElement(o);
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.addEventListener('click', () => void choose(i));
      el.addEventListener('mousemove', () => highlight(i));
      list.append(el);
    });
    highlight(0);
  };
  const fill = () => {
    const query = field.value;
    const n = ++asking;
    const options = optionsFor(ctx.files?.() ?? [], query, ctx.path, deps);
    if (options instanceof Promise) {
      show([], S.looking);
      void options.then((o) => {
        if (n === asking && !done) show(o, S.noHeadingMatch);
      });
    } else show(options, S.noMatch);
  };
  const choose = async (i: number) => {
    const option = items[i];
    if (!option) return;
    const file = option.file;
    const anchor = option.heading?.anchor ?? '';
    const id = await idFor(ctx, deps, file);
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
