// Word counts' client half (0094; in the inspector, 0210): at the foot of the document's ⋯ menu,
// below when it was saved, its words and your total today (net, every
// document), counted as the menu opens; clicking it opens the Words
// panel, for the targets and the days before. Today's words come from the
// history: asked as it comes into use, every minute, and as the menu opens.
import { createApp } from 'vue';
import { contribute, defineClientFeature, type FeatureClientContext } from '@kuraa/feature-kit/client';
import { SECTIONS } from '@kuraa/inspector/contract';
import WordsPanel from './WordsPanel.vue';
import WordsSection from './WordsSection.vue';
import { liveWords } from './count.js';
import { day, follow, load, yours } from './session.js';
import { S } from './strings.js';

/** This component's context while it is in use, for its section of the inspector. */
let active: FeatureClientContext | null = null;

export const wordsClient = defineClientFeature({
  id: 'words',
  activate(ctx) {
    active = ctx;
    const stop = follow(ctx);
    return () => {
      stop();
      if (active === ctx) active = null;
    };
  },
  // The document's words and target, in the inspector (0210).
  contributes: [contribute(SECTIONS, {
    id: 'words',
    label: S.section,
    about: 'document',
    order: 60,
    shows: (path) => !!active?.typeOf(path),
    mount(element, here) {
      if (!active) return () => {};
      const app = createApp(WordsSection, { ctx: active, here });
      app.mount(element);
      return () => app.unmount();
    },
  })],
  panels: [{
    id: 'words',
    label: S.panel,
    about: 'document',
    mount(element, ctx) {
      const app = createApp(WordsPanel, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  documentFooter(ctx) {
    const view = ctx.view();
    if (!view) return null;
    // Asked again, for the next time the menu opens.
    void load(ctx);
    return { text: S.footer(liveWords(view.state.doc), yours(ctx, day()).net), testid: 'words-footer', title: S.footerTitle, run: () => ctx.openPanel('words') };
  },
});

// Its manifest's client module (0333): the feature's client half.
export default wordsClient;
