// Search's page part (0089): the workspace's search (0156). Navigation draws
// its field (the sidebar's, in Search's view in its strip, 0176), and while
// something is typed in it shows what this finds below it; ⇧⌘F shows it, with the
// cursor in the field. It was a panel beside the document before. A saved search shown as a list is a page of its
// own in the main area (0220).
//
// Its parts are contributions to the shell's points (0417 §1, §3): its heading on the shortcuts sheet to
// `shell.menus`, the search to `shell.search` (a slot, §7), the saved search's page to `shell.tabs`, each closing
// over its context.
//
// Sealed (0426): it imports only what the page shares (the kit, Vue) and its own files; its look is its own (`styles`,
// from styles.css, every class it draws starting "search-", beside feature-ui's common ones). Its host half imports the
// kit, sets' contract (a set's columns, as search reads them) and its own libraries. dev/tools/component-test/test/sealed.test.ts
// builds and checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_MENUS_2, SHELL_SEARCH, SHELL_TABS_2 } from '@kuraa-writer/page-kit';
import { KEYS, S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const SavedPage = defineAsyncComponent(() => import('./SavedPage.vue'));
const SearchResults = defineAsyncComponent(() => import('./SearchResults.vue'));

export const searchClient = definePage('search', (ctx) => ({
  contributes: [
    contribute(SHELL_MENUS_2, { group: S.helpGroup }),
    contribute(SHELL_SEARCH, {
      placeholder: S.title,
      hint: S.hint,
      keys: KEYS.open,
      help: S.help,
      // While nothing is typed: what a search can be narrowed by (0217).
      empty: true,
      mount(element, field) {
        const app = createApp(SearchResults, { ctx, field });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    // A saved search as a list (0220): `{ query, title }`, its name the tab's.
    contribute(SHELL_TABS_2, {
      shows: 'page',
      id: 'saved',
      label: S.savedPage,
      mount(element, tab) {
        const app = createApp(SavedPage, { ctx, tab });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default searchClient;
