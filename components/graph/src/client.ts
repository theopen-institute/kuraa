// The graph's page part (0572): two views of a folder for the main area (`shell.tabs`), offered on a folder's menu
// beside the corkboard and the outline, and for the whole workspace by a command: the graph of links (documents and
// the links between them) and the graph of codes (codes and the documents coded with them, where Coding is in use).
// Each switches to the other. And the local graph, a section of the inspector about the open document (Obsidian's local
// graph, beside the note): the document and what is linked with it, by links or by codes.
//
// Sealed (0426): it imports only what the page shares (the kit, Vue, Coding's contract) and its own files, with d3's
// forces, zoom and drag built in; its look is its own (`styles`, from styles.css, every class it draws starting "graph-").
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_MENUS_2, SHELL_TABS_2, type FolderTabFrame, type PageContext } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE } from '@kuraa-writer/coding/contract';
import { SECTIONS } from '@kuraa-writer/inspector/contract';
import type { Which } from './settings.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const GraphView = defineAsyncComponent(() => import('./GraphView.vue'));
const LocalGraph = defineAsyncComponent(() => import('./LocalGraph.vue'));

const mountAs = (page: PageContext, which: Which) => (element: HTMLElement, tab: FolderTabFrame) => {
  const app = createApp(GraphView, { page, tab, which });
  app.mount(element);
  return () => app.unmount();
};

export const graphPage = definePage('graph', (ctx) => ({
  contributes: [
    contribute(SHELL_TABS_2, { shows: 'folder', id: 'links', label: S.links, selection: true, mount: mountAs(ctx, 'links') }),
    // The graph of codes, where Coding is in use here.
    contribute(SHELL_TABS_2, { shows: 'folder', id: 'codes', label: S.codes, selection: true, offers: () => !!ctx.service(CODEBOOK_SERVICE), mount: mountAs(ctx, 'codes') }),
    contribute(SHELL_MENUS_2, {
      group: 'Graph',
      commands: [
        { id: 'show', label: S.command, keys: 'Mod-Alt-g', help: S.commandHelp, run: () => void ctx.window.showFolder('', 'graph:links') },
        { id: 'show-codes', label: S.codesCommand, help: false, run: () => void ctx.window.showFolder('', 'graph:codes') },
        // The inspector opened (its surface's id), its Local graph section in it as it was left there.
        { id: 'show-local', label: S.localCommand, help: S.localCommandHelp, run: () => ctx.window.open('inspector') },
      ],
    }),
    // The local graph: in the inspector, about the open document (drawn anew for each); after its words (60) and
    // bookmarks (70), before its history (80).
    contribute(SECTIONS, {
      id: 'local',
      label: S.local,
      about: 'document',
      order: 75,
      mount(element, here) {
        const path = here.path();
        if (!path) return () => {};
        const app = createApp(LocalGraph, { page: ctx, path });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default graphPage;
