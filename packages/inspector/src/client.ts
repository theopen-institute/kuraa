// The inspector's client half (0210): its panel, a column of its own at the
// right edge (the core's `inspector` place), open until closed and remembered
// on the device; its point, `inspector.sections`, which components contribute
// sections to; and its own sections: the document's notes and the workspace's
// (each a document of its own, edited live where it is), and its history.
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import InspectorPanel from './InspectorPanel.vue';
import { SECTIONS } from './contract.js';
import { S } from './strings.js';

// (⌥⌘I is R Markdown's New R chunk; ⇧⌘I, the browser's developer tools on Windows and Linux.)
const KEYS = 'Mod-Alt-Shift-i';

export const inspectorClient = defineClientFeature({
  id: 'inspector',
  // A document's versions (its history section).
  uses: ['documents'],
  provides: [SECTIONS],
  panels: [{
    id: 'inspector',
    label: S.label,
    about: 'workspace',
    place: 'inspector',
    keys: KEYS,
    help: S.help,
    mount(element, ctx) {
      const app = createApp(InspectorPanel, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  documentMenu: () => [{ command: 'panel:inspector', testid: 'menu-inspector' }],
});

// Its manifest's client module (0332): the feature's client half.
export default inspectorClient;
