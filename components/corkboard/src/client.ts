// The corkboard's and the outline's page part (0096; 0417 §3): two views of a folder for the main area (`shell.tabs`),
// offered on a folder's menu, and for files and folders chosen together in the file tree (0150, 1117); each switches to
// the other.
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`, feature-ui, details' and sets' contracts, Vue) and
// its own files; its look is its own (`styles`, from styles.css, every class it draws starting "corkboard-"). Its cards
// and rows are dragged with the page's drags (`ctx.drag`: items carrying the board's own data, sticky targets by their
// edges, `onDrag` to show what is dragged), never a copy of Pragmatic drag and drop of its own.
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_TABS_2, type FolderTabFrame, type PageContext } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const CorkboardView = defineAsyncComponent(() => import('./CorkboardView.vue'));

const mountAs = (page: PageContext, mode: 'cards' | 'rows') => (element: HTMLElement, tab: FolderTabFrame) => {
  const app = createApp(CorkboardView, { page, tab, mode });
  app.mount(element);
  return () => app.unmount();
};

export const corkboardPage = definePage('corkboard', (ctx) => ({
  // Editing a document's synopsis, label, status, keywords, target or fields in place: its header, open or not.
  contributes: [
    contribute(SHELL_TABS_2, { shows: 'folder', id: 'corkboard', label: S.corkboard, selection: true, mount: mountAs(ctx, 'cards') }),
    contribute(SHELL_TABS_2, { shows: 'folder', id: 'outline', label: S.outline, selection: true, mount: mountAs(ctx, 'rows') }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default corkboardPage;
