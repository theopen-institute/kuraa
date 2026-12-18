// Frozen (0434 §7): a page half built against page-kit 1 (kuraa.page 6.0, shell.tabs 1.0), as an author from elsewhere
// builds one, before a document's surface was split out of shell.tabs into shell.document-surface (0434 §5); its build
// (built/) committed and never made again, and run against today's page by component-test's frozen.test.ts. Both kinds
// of tab through the one point: a folder's view, and a surface for documents of its own type that draws their path and
// gives the shell the open document back.
import { contribute, definePage, SHELL_TABS, type OpenDocument } from '@kuraa-writer/page-kit';

export default definePage('frozen.tabs', () => ({
  contributes: [
    contribute(SHELL_TABS, {
      shows: 'folder',
      id: 'list',
      label: 'Frozen list',
      mount(element, tab) {
        element.textContent = `Folder ${tab.folder() || '(top)'}`;
        return () => {
          element.textContent = '';
        };
      },
    }),
    contribute(SHELL_TABS, {
      shows: 'document',
      id: 'plain',
      label: 'Frozen surface',
      opens: (type) => type.id === 'frozen-plain',
      mount(element, frame) {
        element.textContent = `Document ${frame.path}`;
        const doc: OpenDocument = {
          path: frame.path,
          type: frame.type,
          selection: () => null,
          view: () => null,
          source: () => false,
          header: () => null,
          state: () => null,
          onChange: () => () => undefined,
          reveal: () => undefined,
          command: () => false,
          run: () => false,
          text: () => element.textContent,
          replaceText: () => false,
          focus: () => undefined,
          place: () => null,
        };
        frame.opened(doc);
        frame.said({ title: 'Frozen' });
        return () => frame.opened(null);
      },
    }),
  ],
}));
