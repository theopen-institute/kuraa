// Document sets' client half (0142): a set's folder marked in the file tree and
// shown, when clicked, as a list (a folder view offered only for sets, and
// first for them); a folder made a set, or an ordinary folder again, from its
// menu (no new set from the top level's, ＋'s: a set is made from a folder, 0156);
// the columns a set puts under each document's title, there (0375).
import { createApp } from 'vue';
import { contribute, defineClientFeature, type FeatureClientContext, type FeatureMenuItem, type FileMark } from '@kuraa/feature-kit/client';
import { SECTIONS } from '@kuraa/inspector/contract';
import SetSection from './SetSection.vue';
import SetUnderTitle from './SetUnderTitle.vue';
import SetView from './SetView.vue';
import { SAVE_SET, UNSET } from './routes.js';
import { SET_FILE } from './set.js';
import { forget, load, sets, setKnown } from './store.js';
import { S } from './strings.js';

/** A list: three lines, each with a box before it. */
const LIST = { paths: ['M2.5 3.5h2v2h-2z', 'M2.5 7h2v2h-2z', 'M2.5 10.5h2v2h-2z', 'M6.5 4.5h7', 'M6.5 8h7', 'M6.5 11.5h7'] };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** This component's context while it is in use, for its section of the inspector. */
let active: FeatureClientContext | null = null;
/** A document of a set: directly in a set's folder, of a type with a header (0123), not the set's own file. */
const inSet = (path: string): boolean => sets.value.has(folderOf(path)) && nameOf(path) !== SET_FILE && !!active?.typeOf(path)?.header;

/** A folder made a set, with no columns yet: shown in its list at once, its columns to be chosen. */
async function make(ctx: FeatureClientContext, folder: string): Promise<void> {
  try {
    await ctx.route(SAVE_SET, { body: { folder } });
    setKnown(ctx, folder, true);
    ctx.filesChanged();
    if (!ctx.showFolder(folder, 'sets:list')) ctx.notify(S.made(nameOf(folder)));
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

export const setsClient = defineClientFeature({
  id: 'sets',
  // A document's fields set in the list: its header, open or not.
  // A document of a set, in the inspector (0210): the set's columns, edited there.
  contributes: [contribute(SECTIONS, {
    id: 'set',
    label: S.section,
    about: 'document',
    order: 35,
    shows: inSet,
    mount(element, here) {
      const path = here.path();
      if (!active || !path) return () => {};
      const app = createApp(SetSection, { ctx: active, here, folder: folderOf(path) });
      app.mount(element);
      return () => app.unmount();
    },
  })],
  // Under a document's title (0375): the columns the set puts there, edited there.
  underTitle: [{
    id: 'fields',
    shows: inSet,
    mount(element, ctx) {
      const app = createApp(SetUnderTitle, { ctx, folder: folderOf(ctx.path()) });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  activate(ctx) {
    active = ctx;
    forget();
    void load(ctx);
    const stop = ctx.onMessage(() => void load(ctx));
    return () => {
      stop();
      forget();
      if (active === ctx) active = null;
    };
  },
  folderViews: [{
    id: 'list',
    label: S.list,
    offers: (folder) => sets.value.has(folder),
    first: (folder) => sets.value.has(folder),
    // A set is its list (0164): not a corkboard, an outline or one text too.
    only: (folder) => sets.value.has(folder),
    mount(element, ctx) {
      const app = createApp(SetView, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  fileMenu(path, ctx): FeatureMenuItem[] {
    const folder = path.replace(/\/+$/, '');
    if (!path.endsWith('/') || !folder) return [];
    if (sets.value.has(folder)) {
      return [{
        label: S.unmake,
        testid: 'context:unmake-set',
        run: () => void (async () => {
          if (!(await ctx.ui.askConfirm(S.unmakeAsk(nameOf(folder)), S.unmakeOk))) return;
          try {
            await ctx.route(UNSET, { query: { folder } });
            setKnown(ctx, folder, false);
            ctx.filesChanged();
          } catch (e) {
            ctx.notify(ctx.explain(e).text, 'warn');
          }
        })(),
      }];
    }
    return [{ label: S.makeSet, testid: 'context:make-set', run: () => void make(ctx, folder) }];
  },
  marks(path): FileMark | null {
    if (!path.endsWith('/')) return null;
    const folder = path.replace(/\/+$/, '');
    return sets.value.has(folder) ? { label: S.mark, icon: LIST, whole: true, testid: `mark:set:${folder}` } : null;
  },
});

// Its manifest's client module (0333): the feature's client half.
export default setsClient;
