// Templates' page part (0211; 0417 §3): New from template… on a folder's menu and the top level's (＋'s), opening its
// dialog for that folder (`shell.surfaces`, the dialog layer), and Template for new documents… there, the same dialog
// choosing what a draft there begins with, and so its kind (`shell.new-document`, 1143); a folder made a templates folder, or an ordinary one again, from its menu,
// and marked in the file tree (`kuraa.file-marks`); Save as template on a document's menu in the tree (`shell.menus`).
//
// Sealed (0426): it imports only what the page shares (the kit, Vue) and its own files; its look is its own (`styles`,
// from styles.css, every class it draws starting "templates-", beside feature-ui's common ones). A template's title is
// written as its type writes it (`header.title`), never by its nodes. dev/tools/component-test/test/sealed.test.ts builds
// and checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, KURAA_FILE_MARKS, SHELL_MENUS_2, SHELL_NEW_DOCUMENT, SHELL_SURFACES_2, type FeatureMenuItem, type FileMark, type PageContext } from '@kuraa-writer/page-kit';
import { inTemplates } from './contract.js';
import { MAKE_FOLDER, SAVE, UNMAKE_FOLDER } from './routes.js';
import { count, folders, forget, into, load, mode, newExtension } from './store.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const NewFromTemplate = defineAsyncComponent(() => import('./NewFromTemplate.vue'));

/** Two pages, one before the other: a page to copy. */
const PAGES = { paths: ['M5.5 2.5h5l3 3v8h-8z', 'M10.5 2.5v3h3', 'M3.5 5v9h7'] };

/** Its dialog's id. */
const SURFACE = 'templates.new';

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const warn = (ctx: PageContext, e: unknown) => ctx.notify(ctx.explain(e).text, 'warn');

async function makeFolder(ctx: PageContext, folder: string): Promise<void> {
  try {
    await ctx.route(MAKE_FOLDER, { body: { folder } });
    ctx.notify(S.madeFolder(nameOf(folder)));
    ctx.files.changed();
    await load(ctx);
  } catch (e) {
    warn(ctx, e);
  }
}

async function unmakeFolder(ctx: PageContext, folder: string): Promise<void> {
  if (!(await ctx.window.confirm(S.unmakeAsk(nameOf(folder)), S.unmakeOk))) return;
  try {
    await ctx.route(UNMAKE_FOLDER, { query: { folder } });
    ctx.files.changed();
    await load(ctx);
  } catch (e) {
    warn(ctx, e);
  }
}

async function saveAsTemplate(ctx: PageContext, path: string): Promise<void> {
  try {
    const r = await ctx.route(SAVE, { body: { path } });
    ctx.files.changed();
    ctx.notify(S.saved(r.title, nameOf(r.folder)));
    await load(ctx);
  } catch (e) {
    warn(ctx, e);
  }
}

/** The dialog, for a folder: a new document from a template, or the template the folder's new documents begin with. */
const dialog = (ctx: PageContext, folder: string, as: 'new' | 'default'): FeatureMenuItem => ({
  label: as === 'new' ? S.newFromTemplate : S.chooseDefault,
  testid: as === 'new' ? 'context:new-from-template' : 'context:template-for-new',
  run: () => {
    into.value = folder;
    mode.value = as;
    ctx.window.open(SURFACE);
  },
});
/** What a folder ('' the top level) is offered where there are templates. */
const fromTemplates = (ctx: PageContext, folder: string): FeatureMenuItem[] => (count.value ? [dialog(ctx, folder, 'new'), dialog(ctx, folder, 'default')] : []);

export const templatesClient = definePage('templates', (ctx) => {
  forget();
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  return {
    contributes: [
      contribute(SHELL_SURFACES_2, {
        id: SURFACE,
        label: S.newFromTemplate,
        place: { layer: 'dialog' },
        mount(element, surface) {
          const app = createApp(NewFromTemplate, { ctx, surface });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      contribute(SHELL_MENUS_2, {
        group: S.helpGroup,
        // A folder inside a templates folder is one already (its documents are templates), so it is made no other kind.
        ofKind: (folder) => inTemplates(folder, folders.value) !== null,
        fileMenu(path): FeatureMenuItem[] {
          // The top level's (＋'s): a new document there from a template, where there are templates.
          if (path === '/') return fromTemplates(ctx, '');
          if (path.endsWith('/')) {
            const folder = path.replace(/\/+$/, '');
            if (!folder) return [];
            if (folders.value.includes(folder)) return [{ label: S.unmakeFolder, testid: 'context:unmake-templates', folderKind: 'unmake', run: () => void unmakeFolder(ctx, folder) }];
            return [
              ...fromTemplates(ctx, folder),
              // A folder inside a templates folder is one already: its documents are templates.
              ...(inTemplates(path, folders.value) === null ? [{ label: S.makeFolder, testid: 'context:make-templates', folderKind: 'make' as const, run: () => void makeFolder(ctx, folder) }] : []),
            ];
          }
          // A document, not a template already: copied into the templates folder.
          if (!ctx.files.typeOf(path)?.header?.title || inTemplates(path, folders.value) !== null) return [];
          return [{ label: S.saveAsTemplate, testid: 'context:save-as-template', run: () => void saveAsTemplate(ctx, path) }];
        },
      }),
      contribute(SHELL_NEW_DOCUMENT, { extension: newExtension }),
      contribute(KURAA_FILE_MARKS, {
        mark(path): FileMark | null {
          if (!path.endsWith('/')) return null;
          const folder = path.replace(/\/+$/, '');
          return folders.value.includes(folder) ? { label: S.mark, icon: PAGES, testid: `mark:templates:${folder}` } : null;
        },
      }),
    ],
    styles: STYLES,
    close: forget,
  };
});

// Its manifest's page module (0333): the feature's page part.
export default templatesClient;
