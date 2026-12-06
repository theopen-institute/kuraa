// The corkboard's and the outline's page part (0096; 0417 §3): two views of a folder for the main area (`shell.tabs`),
// offered on a folder's menu; each switches to the other.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_TABS, type FolderTabFrame, type PageContext } from '@kuraa-writer/feature-kit/client';
import CorkboardView from './CorkboardView.vue';
import { S } from './strings.js';

const mountAs = (page: PageContext, mode: 'cards' | 'rows') => (element: HTMLElement, tab: FolderTabFrame) => {
  const app = createApp(CorkboardView, { page, tab, mode });
  app.mount(element);
  return () => app.unmount();
};

export const corkboardPage = definePage('corkboard', (ctx) => ({
  // Editing a document's synopsis, label, status or target in place: its header, open or not.
  contributes: [
    contribute(SHELL_TABS, { shows: 'folder', id: 'corkboard', label: S.corkboard, mount: mountAs(ctx, 'cards') }),
    contribute(SHELL_TABS, { shows: 'folder', id: 'outline', label: S.outline, mount: mountAs(ctx, 'rows') }),
  ],
}));

// Its manifest's page module (0333): the feature's page part.
export default corkboardPage;
