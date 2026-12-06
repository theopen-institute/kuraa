// Linked from (0182): beside the open document, the documents that link to it, each opened by a click; asked of the
// host again as another document is opened, when the workspace's texts change (a commit, a merge), and as it is shown
// again. A surface of the shell's beside the document (0417 §2), given the open document by its frame.
import { openIn, type PageContext, type Surface } from '@kuraa-writer/feature-kit/client';
import { S } from './strings.js';
import { LINKING_DOCUMENTS } from './routes.js';

/** Told when what links to what may have changed: each panel open asks again. */
const changed = new Set<() => void>();
export const textsChanged = () => {
  for (const fn of [...changed]) fn();
};

/** Its surface's id, and its command's (the id after the feature's). */
export const LINKED_FROM = 'links.linked-from';

export const linkedFromSurface = (ctx: PageContext): Surface => ({
  id: LINKED_FROM,
  label: S.linkedFrom,
  about: 'document',
  place: { region: 'beside' },
  opens: { help: false },
  mount(element, frame) {
    const doc = frame.document;
    const box = document.createElement('div');
    box.className = 'links-linked-from';
    box.dataset.testid = 'linked-from';
    element.append(box);
    let shown: string | null = null;
    let asked = 0;
    const say = (text: string) => {
      const p = document.createElement('p');
      p.className = 'links-linked-note';
      p.textContent = text;
      box.replaceChildren(p);
    };
    const ask = async () => {
      const path = doc?.path() ?? null;
      shown = path;
      const n = ++asked;
      if (!path) return say(S.noDocument);
      if (!box.childElementCount) say(S.looking);
      let documents: { path: string; title: string | null }[];
      try {
        documents = (await ctx.route(LINKING_DOCUMENTS, { query: { path } })).documents;
      } catch (e) {
        if (n === asked) say(ctx.explain(e).text);
        return;
      }
      if (n !== asked) return;
      if (!documents.length) return say(S.noneLinks);
      const list = document.createElement('ul');
      list.className = 'links-linked-list';
      for (const d of documents) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'links-linked-item';
        b.dataset.testid = `linked-from:${d.path}`;
        const title = document.createElement('span');
        title.className = 'links-linked-title';
        title.textContent = d.title || d.path.slice(d.path.lastIndexOf('/') + 1);
        const where = document.createElement('span');
        where.className = 'links-linked-path';
        where.textContent = d.path;
        b.append(title, where);
        b.addEventListener('click', (e) => ctx.files.open(d.path, undefined, { in: openIn(e) }));
        li.append(b);
        list.append(li);
      }
      box.replaceChildren(list);
    };
    // Another document opened: asked again (an edit of this one changes nothing of what links to it).
    const onDocument = () => {
      if ((doc?.path() ?? null) !== shown) void ask();
    };
    const again = () => void ask();
    changed.add(again);
    const stops = [...(doc ? [doc.onChange(onDocument)] : []), frame.onShown(again)];
    void ask();
    return () => {
      changed.delete(again);
      stops.forEach((s) => s());
      box.remove();
    };
  },
});
