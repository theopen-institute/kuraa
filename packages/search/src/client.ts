// Search's client half (0089): the workspace's search (0156). Navigation draws
// its field (the sidebar's, in Search's view in its strip, 0176), and while
// something is typed in it shows what this finds below it; ⇧⌘F shows it, with the
// cursor in the field. It was a panel beside the document before. A saved search shown as a list is a page of its
// own in the main area (0220).
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import SavedPage from './SavedPage.vue';
import SearchResults from './SearchResults.vue';
import { KEYS, S } from './strings.js';

export const searchClient = defineClientFeature({
  id: 'search',
  helpGroup: S.helpGroup,
  search: {
    placeholder: S.title,
    hint: S.hint,
    keys: KEYS.open,
    help: S.help,
    // While nothing is typed: what a search can be narrowed by (0217).
    empty: true,
    mount(element, ctx) {
      const app = createApp(SearchResults, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  },
  // A saved search as a list (0220): `{ query, title }`, its name the tab's.
  pages: [{
    id: 'saved',
    label: S.savedPage,
    mount(element, ctx) {
      const app = createApp(SavedPage, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
});

// Its manifest's client module (0332): the feature's client half.
export default searchClient;
