// Linked from (0182): beside the open document, the documents that link to it, each opened by a click; asked of the
// host again as another document is opened, and when the workspace's texts change (a commit, a merge).
import { openIn, type FeaturePanel, type FeaturePanelContext } from '@kuraa/feature-kit/client';
import { S } from './strings.js';

/** Told when what links to what may have changed: each panel open asks again. */
const changed = new Set<() => void>();
export const textsChanged = () => {
  for (const fn of [...changed]) fn();
};

export const LINKED_FROM = 'linked-from';

export const linkedFromPanel: FeaturePanel = {
  id: LINKED_FROM,
  label: S.linkedFrom,
  about: 'document',
  mount(element: HTMLElement, ctx: FeaturePanelContext) {
    const box = document.createElement('div');
    box.className = 'kuraa-linked-from';
    box.dataset.testid = 'linked-from';
    element.append(box);
    let shown: string | null = null;
    let asked = 0;
    const say = (text: string) => {
      const p = document.createElement('p');
      p.className = 'kuraa-linked-note';
      p.textContent = text;
      box.replaceChildren(p);
    };
    const ask = async () => {
      const path = ctx.path();
      shown = path;
      const n = ++asked;
      if (!path) return say(S.noDocument);
      if (!box.childElementCount) say(S.looking);
      let documents: { path: string; title: string | null }[];
      try {
        documents = ((await ctx.request('GET', `linked-from?path=${encodeURIComponent(path)}`)) as { documents: { path: string; title: string | null }[] }).documents;
      } catch (e) {
        if (n === asked) say(ctx.explain(e).text);
        return;
      }
      if (n !== asked) return;
      if (!documents.length) return say(S.noneLinks);
      const list = document.createElement('ul');
      list.className = 'kuraa-linked-list';
      for (const d of documents) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kuraa-linked-item';
        b.dataset.testid = `linked-from:${d.path}`;
        const title = document.createElement('span');
        title.className = 'kuraa-linked-title';
        title.textContent = d.title || d.path.slice(d.path.lastIndexOf('/') + 1);
        const where = document.createElement('span');
        where.className = 'kuraa-linked-path';
        where.textContent = d.path;
        b.append(title, where);
        b.addEventListener('click', (e) => ctx.openFile(d.path, undefined, { in: openIn(e) }));
        li.append(b);
        list.append(li);
      }
      box.replaceChildren(list);
    };
    // Another document opened: asked again (an edit of this one changes nothing of what links to it).
    const onDocument = () => {
      if (ctx.path() !== shown) void ask();
    };
    const again = () => void ask();
    changed.add(again);
    const stops = [ctx.onDocument(onDocument), ctx.onAsk(again)];
    void ask();
    return () => {
      changed.delete(again);
      stops.forEach((s) => s());
      box.remove();
    };
  },
};
