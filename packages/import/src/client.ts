// Import's page part (0116; 0417 §3): Import… on a folder's menu, and on the top level's (right-clicking the files'
// empty space, ＋'s menu) (`shell.menus`), opening its dialog for that folder (`shell.surfaces`, the dialog layer).
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES, type FeatureMenuItem } from '@kuraa-writer/feature-kit/client';
import ImportDialog from './ImportDialog.vue';
import { into } from './store.js';
import { S } from './strings.js';

/** Its dialog's id: the feature's own. */
const SURFACE = 'import';

export const importClient = definePage('import', (ctx) => ({
  contributes: [
    // Kinds other components bring (0194): recognised among what is dropped or chosen.
    // What was made on a device (0181, step 5: a notebook) brought in from the same dialog.
    contribute(SHELL_SURFACES, {
      id: SURFACE,
      label: S.label,
      place: { layer: 'dialog' },
      mount(element, surface) {
        const app = createApp(ImportDialog, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS, {
      fileMenu(path): FeatureMenuItem[] {
        if (!path.endsWith('/')) return [];
        return [{
          label: S.menu,
          testid: 'context:import',
          run: () => {
            into.value = path.replace(/\/+$/, '');
            ctx.window.open(SURFACE);
          },
        }];
      },
    }),
  ],
}));

// Its manifest's page module (0333): the feature's page part.
export default importClient;
