// Document sets' page part (0142): a set's folder marked in the file tree and
// shown, when clicked, as a list (a folder view offered only for sets, and
// first for them); a folder made a set, or an ordinary folder again, from its
// menu, or made new from the top level's, ＋'s (0571: Create document set…, which 0156 had left out);
// the columns a set puts under each document's title, there (0375). Each a contribution to its point (0417 §3):
// the inspector's section, the line under the title, the folder's tab, a folder's menu and its mark.
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`, feature-ui, the editor's and the
// inspector's contracts, Vue) and its own files (yaml built in); its look is its own (`styles`, from styles.css, every
// class it draws starting "sets-", its inspector section's fields too). A list's rows are dragged with the page's
// drags (`ctx.drag`: items carrying the list's own data and their file's drag, sticky targets by their edges, `onDrag`
// to show the row dragged), never a copy of Pragmatic drag and drop of its own. A document's start is read by its
// type's meaning (reading.ts: `semantics`, `header.body`). dev/tools/component-test/test/sealed.test.ts builds and
// checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, KURAA_FILE_MARKS, SHELL_MENUS_2, SHELL_TABS_2, type FeatureMenuItem, type FileMark, type PageContext } from '@kuraa-writer/page-kit';
import { EDITOR_UNDER_TITLE } from '@kuraa-writer/editor/contract';
import { SECTIONS } from '@kuraa-writer/inspector/contract';
import SetSection from './SetSection.vue';
import SetUnderTitle from './SetUnderTitle.vue';
import { SAVE_SET, UNSET } from './routes.js';
import { SET_FILE } from './set.js';
import { forget, load, madeHere, sets, setKnown } from './store.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const SetView = defineAsyncComponent(() => import('./SetView.vue'));

/** A list: three lines, each with a box before it. */
const LIST = { paths: ['M2.5 3.5h2v2h-2z', 'M2.5 7h2v2h-2z', 'M2.5 10.5h2v2h-2z', 'M6.5 4.5h7', 'M6.5 8h7', 'M6.5 11.5h7'] };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** A document of a set: directly in a set's folder, of a type with a header (0123), not the set's own file. */
const inSet = (ctx: PageContext, path: string): boolean => sets.value.has(folderOf(path)) && nameOf(path) !== SET_FILE && !!ctx.files.typeOf(path)?.header;

/** Whether a route refused a new folder's name as taken (its RouteError's code). */
const taken = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 'conflict';

/** A folder made a set, with no columns yet: shown in its list at once, its columns to be chosen. */
async function make(ctx: PageContext, folder: string, fresh = false): Promise<boolean> {
  try {
    await ctx.route(SAVE_SET, { body: { folder, ...(fresh ? { new: true } : {}) } });
    madeHere(folder);
    setKnown(ctx, folder, true);
    ctx.files.changed();
    if (!ctx.window.showFolder(folder, 'sets:list')) ctx.notify(S.made(nameOf(folder)));
  } catch (e) {
    // A new one's name taken: said by whoever asked it, not here.
    if (fresh && taken(e)) return false;
    ctx.notify(ctx.explain(e).text, 'warn');
  }
  return true;
}

/** A new folder that is a set (0571: Create document set… on ＋'s menu), its name (or path from the top) asked. */
async function create(ctx: PageContext): Promise<void> {
  let asked = S.createAsk;
  let folder: string | undefined = '';
  while ((folder = (await ctx.window.ask(asked, folder, S.createOk))?.trim().replace(/^\/+|\/+$/g, ''))) {
    if (await make(ctx, folder, true)) return;
    asked = S.createTaken(folder);
  }
}

export const setsClient = definePage('sets', (ctx) => {
  forget();
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  return {
    contributes: [
      // A document of a set, in the inspector (0210): the set's columns, edited there.
      contribute(SECTIONS, {
        id: 'set',
        label: S.section,
        about: 'document',
        order: 35,
        shows: (path) => inSet(ctx, path),
        mount(element, here) {
          const path = here.path();
          if (!path) return () => {};
          const app = createApp(SetSection, { ctx, here, folder: folderOf(path) });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      // Under a document's title (0375): the columns the set puts there, edited there.
      contribute(EDITOR_UNDER_TITLE, {
        id: 'fields',
        shows: (path) => inSet(ctx, path),
        mount(element, document) {
          const app = createApp(SetUnderTitle, { ctx, document, folder: folderOf(document.path()) });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      // A set seen as its list: a document's fields set in the list, its header, open or not.
      contribute(SHELL_TABS_2, {
        shows: 'folder',
        id: 'list',
        label: S.list,
        offers: (folder) => sets.value.has(folder),
        first: (folder) => sets.value.has(folder),
        // A set is its list (0164): not a corkboard, an outline or one text too.
        only: (folder) => sets.value.has(folder),
        mount(element, tab) {
          const app = createApp(SetView, { ctx, tab });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      contribute(SHELL_MENUS_2, {
        fileMenu(path): FeatureMenuItem[] {
          // The top level's (＋'s, 0571): a new set, made as a folder of its own.
          if (path === '/') return [{ label: S.create, testid: 'context:create-set', makes: true, run: () => void create(ctx) }];
          const folder = path.replace(/\/+$/, '');
          if (!path.endsWith('/') || !folder) return [];
          if (sets.value.has(folder)) {
            return [{
              label: S.unmake,
              testid: 'context:unmake-set',
              folderKind: 'unmake',
              run: () => void (async () => {
                if (!(await ctx.window.confirm(S.unmakeAsk(nameOf(folder)), S.unmakeOk))) return;
                try {
                  await ctx.route(UNSET, { query: { folder } });
                  setKnown(ctx, folder, false);
                  ctx.files.changed();
                } catch (e) {
                  ctx.notify(ctx.explain(e).text, 'warn');
                }
              })(),
            }];
          }
          return [{ label: S.makeSet, testid: 'context:make-set', folderKind: 'make', run: () => void make(ctx, folder) }];
        },
      }),
      contribute(KURAA_FILE_MARKS, {
        mark(path): FileMark | null {
          if (!path.endsWith('/')) return null;
          const folder = path.replace(/\/+$/, '');
          return sets.value.has(folder) ? { label: S.mark, icon: LIST, whole: true, testid: `mark:set:${folder}` } : null;
        },
      }),
    ],
    styles: STYLES,
    close() {
      forget();
    },
  };
});

// Its manifest's page module (0333): the feature's page part.
export default setsClient;
