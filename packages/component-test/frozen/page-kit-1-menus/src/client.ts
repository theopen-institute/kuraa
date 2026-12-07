// Frozen (0434 §7): a page half built against page-kit 1 (kuraa.page 6.0, shell.menus 1.0), as an author from elsewhere
// builds one, before the editor's view left shell.menus for kuraa.prosemirror (0434 §5); its build (built/) committed and
// never made again, and run against today's page by component-test's frozen.test.ts. A line of the document's ⋯ menu
// that counts the open document's words from ProseMirror's view, as the menu gives it (`DocumentMenuContext.view()`).
import { contribute, definePage, SHELL_MENUS } from '@kuraa-writer/page-kit';

export default definePage('frozen.menus', () => ({
  contributes: [
    contribute(SHELL_MENUS, {
      group: 'Frozen menus',
      documentMenu: (doc) => {
        const view = doc.view();
        const words = view ? view.state.doc.textContent.split(/\s+/).filter(Boolean).length : null;
        return [{ note: words === null ? `No view of ${doc.path}` : `${words} words in ${doc.path}`, testid: 'frozen-menus' }];
      },
    }),
  ],
}));
