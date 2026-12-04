// History's client half (0317): its panel beside the document, staying while a version is shown in the document's
// place (FeaturePanel.versions), and Save version… in the document's menu, by name, as you.
import { createApp } from 'vue';
import { defineClientFeature, type FeatureClientContext } from '@kuraa/feature-kit/client';
import HistoryPanel from './HistoryPanel.vue';
import { S } from './strings.js';

const PANEL = 'history';
const SAVE = 'save-version';

/** Keep the document as it is now as a version, by a name asked for (its title and today's date, to start with). */
async function saveVersion(ctx: FeatureClientContext, path: string) {
  const file = ctx.files().find((f) => f.path === path);
  const title = file?.title || path.slice(path.lastIndexOf('/') + 1);
  const name = (await ctx.ui.askText(S.namePrompt, S.defaultName(title), S.save))?.trim();
  if (!name) return;
  try {
    await ctx.host.documents.saveVersion(path, name);
    // About this document: gone when another is opened, as the core's was (0136).
    ctx.notify(S.savedVersion(name), 'info', { document: true });
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

export const historyClient = defineClientFeature({
  id: 'history',
  uses: ['documents'],
  panels: [{
    id: PANEL,
    label: S.title,
    about: 'document',
    versions: true,
    mount(element, ctx) {
      const app = createApp(HistoryPanel, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  commands: [{ id: SAVE, label: S.saveVersion, about: 'document', run: (ctx, doc) => void (doc && saveVersion(ctx, doc.path)) }],
  documentMenu: () => [{ command: `panel:${PANEL}`, testid: 'menu-history' }, { command: SAVE, testid: 'menu-save-version' }],
});

export const clients = { history: historyClient };

// Its manifest's client module (0333): the feature's client half.
export default historyClient;
