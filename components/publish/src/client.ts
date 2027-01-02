// Publish's page part (0328; 0417 §3): Publish… in the open document's menu (`shell.menus`), where the workspace is
// shared through a server, and in a folder's (1159: its book), opening the Publish dialog (0268) over the page (`shell.surfaces`, the dialog layer).
//
// Sealed (0426): it imports only what the page shares (the kit, Vue) and its own files; its look is its own (`styles`,
// from styles.css, every class it draws starting "publish-", beside feature-ui's common ones).
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { KURAA_PUBLICATIONS, contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES_2, type PageContext, type Surface } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const PublishDialog = defineAsyncComponent(() => import('./PublishDialog.vue'));

/** Its surfaces' ids: the open document's, and a folder's. */
const SURFACE = 'publish';
const FOLDER = 'publish.folder';

const dialog = (ctx: PageContext): Pick<Surface, 'label' | 'place' | 'mount'> => ({
  label: S.label,
  place: { layer: 'dialog' },
  mount(element, surface) {
    const app = createApp(PublishDialog, { ctx, surface });
    app.mount(element);
    return () => app.unmount();
  },
});

export const publishPage = definePage('publish', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES_2, { ...dialog(ctx), id: SURFACE, about: 'document', opens: { help: false } }),
    // A folder's, as a book (1159): opened from its menu, with no command of its own.
    contribute(SHELL_SURFACES_2, { ...dialog(ctx), id: FOLDER }),
    contribute(SHELL_MENUS_2, {
      fileMenu: (path) => (path.endsWith('/') && path.length > 1 && ctx.service(KURAA_PUBLICATIONS).offered()
        ? [{ label: S.menu, testid: 'context:publish', run: () => ctx.window.open(FOLDER, path.replace(/\/+$/, '')) }]
        : []),
      documentMenu: () => (ctx.service(KURAA_PUBLICATIONS).offered() ? [{ label: S.menu, testid: 'menu-publish', run: () => ctx.window.open(SURFACE) }] : []),
    }),
  ],
  styles: STYLES,
}));

export const clients = { publish: publishPage };

// Its manifest's page module (0333): the feature's page part.
export default publishPage;
