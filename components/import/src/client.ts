// Import's page part (0116; 0417 §3, 0571): Import… on a folder's menu, and on the top level's (right-clicking the files'
// empty space, ＋'s menu) (`shell.menus`), opening its dialog for that folder (`shell.surfaces`, the dialog layer).
//
// Sealed (0426): it imports only what the page shares (the kit, Devices' contract, Vue) and its own files; its look is its
// own (`styles`, from styles.css, every class it draws starting "import-", beside feature-ui's common ones). Its host half
// imports the kit, compile's and annotations' contracts (a folder's compile settings and comments, which its plans write)
// and its own libraries. dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES_2, type FeatureMenuItem } from '@kuraa-writer/page-kit';
import { into } from './store.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const ImportDialog = defineAsyncComponent(() => import('./ImportDialog.vue'));

/** Its dialog's id: the feature's own. */
const SURFACE = 'import';

export const importClient = definePage('import', (ctx) => ({
  contributes: [
    // Kinds other components bring (0194): recognised among what is dropped or chosen.
    // What was made on a device (0181, step 5: a notebook) brought in from the same dialog.
    contribute(SHELL_SURFACES_2, {
      id: SURFACE,
      label: S.label,
      place: { layer: 'dialog' },
      mount(element, surface) {
        const app = createApp(ImportDialog, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS_2, {
      fileMenu(path): FeatureMenuItem[] {
        if (!path.endsWith('/')) return [];
        return [{
          label: S.menu,
          testid: 'context:import',
          // Any file, as it is, as well as what it makes documents of (0571): the core's Add files… left out for it.
          addsFiles: true,
          run: () => {
            into.value = path.replace(/\/+$/, '');
            ctx.window.open(SURFACE);
          },
        }];
      },
    }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default importClient;
