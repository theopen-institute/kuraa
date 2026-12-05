// The file tree's page part (0087): a navigation view, drawn wherever the
// navigation in use gives it room (`sidebar.views`); and its keys on the Markdown and shortcuts sheet (`shell.menus`).
// Started before the host has said how features stand (`navigation: true`), so that the tree is drawn meanwhile.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS } from '@kuraa/feature-kit/client';
import { SIDEBAR_VIEWS } from '@kuraa/sidebar/contract';
import FilesView from './FilesView.vue';
import { KEYS, S } from './strings.js';

const h = S.help;

export const filesClient = definePage('files', (ctx) => ({
  contributes: [
    // Its rows (0146): what other components may do with a row dropped onto a document's.
    contribute(SIDEBAR_VIEWS, {
      id: 'files',
      label: S.label,
      // Two pages, one before the other: its icon in the sidebar's strip (0176).
      // ⇧⌘E (Ctrl+Shift+E), as code editors have it: the files shown, the focus in them (0176).
      keys: KEYS.show,
      help: S.help.show,
      icon: { paths: ['M6 1.75h4.25l3 3v6.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8.5a1 1 0 0 1 1-1z', 'M10.25 1.75v3h3', 'M2.75 5v8.25a1 1 0 0 0 1 1H10'] },
      mount(element, navigation) {
        const app = createApp(FilesView, { ctx, navigation });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS, {
      help: [
        { group: S.helpGroup, does: h.move, keys: ['ArrowUp', 'ArrowDown'] },
        { group: S.helpGroup, does: h.folder, keys: ['ArrowRight', 'ArrowLeft'] },
        { group: S.helpGroup, does: h.open, keys: ['Enter'] },
        { group: S.helpGroup, does: h.rename, keys: ['F2'] },
        { group: S.helpGroup, does: h.remove, keys: ['Delete'] },
        { group: S.helpGroup, does: h.menu, keys: ['Shift-F10'], note: h.menuNote },
      ],
    }),
  ],
}), { navigation: true });

// Its manifest's page module (0333): the feature's page part.
export default filesClient;
