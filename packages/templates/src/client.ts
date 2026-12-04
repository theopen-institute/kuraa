// Templates' client half (0211): New from template… on a folder's menu and the
// top level's (＋'s), opening its dialog for that folder, and Template for new
// documents… there, the same dialog choosing what a draft there begins with; a folder made a
// templates folder, or an ordinary one again, from its menu, and marked in the
// file tree; Save as template on a document's menu in the tree.
import { createApp } from 'vue';
import { defineClientFeature, type FeatureClientContext, type FeatureMenuItem, type FileMark } from '@kuraa/feature-kit/client';
import NewFromTemplate from './NewFromTemplate.vue';
import { inTemplates } from './contract.js';
import { count, folders, forget, into, load, mode } from './store.js';
import { S } from './strings.js';

/** Two pages, one before the other: a page to copy. */
const PAGES = { paths: ['M5.5 2.5h5l3 3v8h-8z', 'M10.5 2.5v3h3', 'M3.5 5v9h7'] };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const warn = (ctx: FeatureClientContext, e: unknown) => ctx.notify(ctx.explain(e).text, 'warn');

async function makeFolder(ctx: FeatureClientContext, folder: string): Promise<void> {
  try {
    await ctx.request('POST', 'folder', { folder });
    ctx.notify(S.madeFolder(nameOf(folder)));
    ctx.filesChanged();
    await load(ctx);
  } catch (e) {
    warn(ctx, e);
  }
}

async function unmakeFolder(ctx: FeatureClientContext, folder: string): Promise<void> {
  if (!(await ctx.ui.askConfirm(S.unmakeAsk(nameOf(folder)), S.unmakeOk))) return;
  try {
    await ctx.request('DELETE', `folder?folder=${encodeURIComponent(folder)}`);
    ctx.filesChanged();
    await load(ctx);
  } catch (e) {
    warn(ctx, e);
  }
}

async function saveAsTemplate(ctx: FeatureClientContext, path: string): Promise<void> {
  try {
    const r = (await ctx.request('POST', 'save', { path })) as { path: string; folder: string; title: string };
    ctx.filesChanged();
    ctx.notify(S.saved(r.title, nameOf(r.folder)));
    await load(ctx);
  } catch (e) {
    warn(ctx, e);
  }
}

/** The dialog, for a folder: a new document from a template, or the template the folder's new documents begin with. */
const dialog = (ctx: FeatureClientContext, folder: string, as: 'new' | 'default'): FeatureMenuItem => ({
  label: as === 'new' ? S.newFromTemplate : S.chooseDefault,
  testid: as === 'new' ? 'context:new-from-template' : 'context:template-for-new',
  run: () => {
    into.value = folder;
    mode.value = as;
    ctx.openPanel('new');
  },
});
/** What a folder ('' the top level) is offered where there are templates. */
const fromTemplates = (ctx: FeatureClientContext, folder: string): FeatureMenuItem[] => (count.value ? [dialog(ctx, folder, 'new'), dialog(ctx, folder, 'default')] : []);

export const templatesClient = defineClientFeature({
  id: 'templates',
  helpGroup: S.helpGroup,
  activate(ctx) {
    forget();
    void load(ctx);
    const stop = ctx.onMessage(() => void load(ctx));
    return () => {
      stop();
      forget();
    };
  },
  panels: [{
    id: 'new',
    label: S.newFromTemplate,
    about: 'workspace',
    place: 'dialog',
    help: false,
    mount(element, ctx) {
      const app = createApp(NewFromTemplate, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  fileMenu(path, ctx): FeatureMenuItem[] {
    // The top level's (＋'s): a new document there from a template, where there are templates.
    if (path === '/') return fromTemplates(ctx, '');
    if (path.endsWith('/')) {
      const folder = path.replace(/\/+$/, '');
      if (!folder) return [];
      if (folders.value.includes(folder)) return [{ label: S.unmakeFolder, testid: 'context:unmake-templates', run: () => void unmakeFolder(ctx, folder) }];
      return [
        ...fromTemplates(ctx, folder),
        // A folder inside a templates folder is one already: its documents are templates.
        ...(inTemplates(path, folders.value) === null ? [{ label: S.makeFolder, testid: 'context:make-templates', run: () => void makeFolder(ctx, folder) }] : []),
      ];
    }
    // A document, not a template already: copied into the templates folder.
    if (!ctx.typeOf(path)?.title || inTemplates(path, folders.value) !== null) return [];
    return [{ label: S.saveAsTemplate, testid: 'context:save-as-template', run: () => void saveAsTemplate(ctx, path) }];
  },
  marks(path): FileMark | null {
    if (!path.endsWith('/')) return null;
    const folder = path.replace(/\/+$/, '');
    return folders.value.includes(folder) ? { label: S.mark, icon: PAGES, testid: `mark:templates:${folder}` } : null;
  },
});

// Its manifest's client module (0332): the feature's client half.
export default templatesClient;
