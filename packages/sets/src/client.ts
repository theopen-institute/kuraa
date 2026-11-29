// Document sets' client half (0141): a set's folder marked in the file tree and
// shown, when clicked, as a list (a folder view offered only for sets, and
// first for them); a folder made a set, or an ordinary folder again, from its
// menu; a new set (a to-do list) from the top level's.
import { createApp } from 'vue';
import { defineClientFeature, type FeatureClientContext, type FeatureMenuItem, type FileMark } from '@kuraa/feature-kit/client';
import { folderName } from '@kuraa/kernel';
import SetView from './SetView.vue';
import type { Template } from './set.js';
import { forget, load, sets, setKnown } from './store.js';
import { S } from './strings.js';

/** A list: three lines, each with a box before it. */
const LIST = { paths: ['M2.5 3.5h2v2h-2z', 'M2.5 7h2v2h-2z', 'M2.5 10.5h2v2h-2z', 'M6.5 4.5h7', 'M6.5 8h7', 'M6.5 11.5h7'] };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** A folder made a set (from a template): shown in its list at once. */
async function make(ctx: FeatureClientContext, folder: string, template: Template, asNew = false): Promise<void> {
  try {
    await ctx.request('POST', 'set', { folder, template, ...(asNew ? { new: true } : {}) });
    setKnown(ctx, folder, true);
    ctx.filesChanged?.();
    if (!ctx.showFolder?.(folder, 'sets:list')) ctx.notify(S.made(nameOf(folder)));
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

/** A new set at the top level, its name asked for: a folder of that name. */
async function makeNew(ctx: FeatureClientContext, template: Template): Promise<void> {
  const name = await ctx.ui.askText(template === 'todos' ? S.newTodosAsk : S.newSetAsk, '', S.newOk);
  if (!name?.trim()) return;
  await make(ctx, folderName(name), template, true);
}

export const setsClient = defineClientFeature({
  id: 'sets',
  // A document's fields set in the list: its header, open or not.
  uses: ['documents'],
  activate(ctx) {
    forget();
    void load(ctx);
    const stop = ctx.onMessage(() => void load(ctx));
    return () => {
      stop();
      forget();
    };
  },
  folderViews: [{
    id: 'list',
    label: S.list,
    offers: (folder) => sets.value.has(folder),
    first: (folder) => sets.value.has(folder),
    mount(element, ctx) {
      const app = createApp(SetView, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  fileMenu(path, ctx): FeatureMenuItem[] {
    if (!path.endsWith('/')) return [];
    const folder = path.replace(/\/+$/, '');
    if (!folder) {
      return [
        { label: S.newTodos, testid: 'context:new-todos', run: () => void makeNew(ctx, 'todos') },
        { label: S.newSet, testid: 'context:new-set', run: () => void makeNew(ctx, 'empty') },
      ];
    }
    if (sets.value.has(folder)) {
      return [{
        label: S.unmake,
        testid: 'context:unmake-set',
        run: () => void (async () => {
          if (!(await ctx.ui.askConfirm(S.unmakeAsk(nameOf(folder)), S.unmakeOk))) return;
          try {
            await ctx.request('DELETE', `set?folder=${encodeURIComponent(folder)}`);
            setKnown(ctx, folder, false);
            ctx.filesChanged?.();
          } catch (e) {
            ctx.notify(ctx.explain(e).text, 'warn');
          }
        })(),
      }];
    }
    return [
      { label: S.makeTodos, testid: 'context:make-todos', run: () => void make(ctx, folder, 'todos') },
      { label: S.makeSet, testid: 'context:make-set', run: () => void make(ctx, folder, 'empty') },
    ];
  },
  marks(path): FileMark | null {
    if (!path.endsWith('/')) return null;
    const folder = path.replace(/\/+$/, '');
    return sets.value.has(folder) ? { label: S.mark, icon: LIST, testid: `mark:set:${folder}` } : null;
  },
});
