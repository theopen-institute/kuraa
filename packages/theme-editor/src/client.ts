// The theme editor's page half (0212): a theme made or changed, in Settings › You › Theme. The core keeps the themes
// and shows the page in one; this only edits it, through the themes' context (ThemeEditorContext).
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import ThemeEditor from './ThemeEditor.vue';
import { S } from './strings.js';

export const themeEditorClient = defineClientFeature({
  id: 'theme-editor',
  themeEditor: {
    label: S.label,
    mount(element, ctx) {
      const app = createApp(ThemeEditor, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  },
});

// Its manifest's client module (0332): the feature's client half.
export default themeEditorClient;
