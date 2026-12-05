// Search's client half (0089): the workspace's search (0156). Navigation draws
// its field (the sidebar's, in Search's view in its strip, 0176), and while
// something is typed in it shows what this finds below it; ⇧⌘F shows it, with the
// cursor in the field. It was a panel beside the document before. A saved search shown as a list is a page of its
// own in the main area (0220).
//
// Its parts are contributions to the shell's points (0417 §1, step 4b): its heading on the shortcuts sheet to
// `shell.menus`, the search to `shell.providers` (a slot, §7), the saved search's page to `shell.tabs`. Those that need
// its context are made from it (`contributeOpened`), until its page half is moved to `definePage`, whose closure gives
// it.
import { createApp } from 'vue';
import { contribute, contributeOpened, defineClientFeature, SHELL_MENUS, SHELL_PROVIDERS, SHELL_TABS, type FeatureClientContext, type PageTab } from '@kuraa/feature-kit/client';
import SavedPage from './SavedPage.vue';
import SearchResults from './SearchResults.vue';
import { KEYS, S } from './strings.js';

export const searchClient = defineClientFeature({
  id: 'search',
  contributes: [
    contribute(SHELL_MENUS, { group: S.helpGroup }),
    contributeOpened(SHELL_PROVIDERS, (ctx: FeatureClientContext) => ({
      search: {
        placeholder: S.title,
        hint: S.hint,
        keys: KEYS.open,
        help: S.help,
        // While nothing is typed: what a search can be narrowed by (0217).
        empty: true,
        mount(element, field) {
          const app = createApp(SearchResults, { ctx: { ...ctx, field } });
          app.mount(element);
          return () => app.unmount();
        },
      },
    })),
    // A saved search as a list (0220): `{ query, title }`, its name the tab's.
    contributeOpened(SHELL_TABS, (ctx: FeatureClientContext): PageTab => ({
      shows: 'page',
      id: 'saved',
      label: S.savedPage,
      mount(element, tab) {
        const app = createApp(SavedPage, { ctx: { ...ctx, ...tab.navigation, arg: () => tab.arg() } });
        app.mount(element);
        return () => app.unmount();
      },
    })),
  ],
});

// Its manifest's client module (0333): the feature's client half.
export default searchClient;
