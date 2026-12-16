// Frozen (0434 §7): a page half built against page-kit 1 (kuraa.page 5.0, shell.menus 1.0), as an author from
// elsewhere builds one; its build (built/) committed and never made again, and run against today's page by
// component-test's frozen.test.ts. A command and a line of a document's ⋯ menu, contributed to the shell's menus.
import { contribute, definePage, SHELL_MENUS } from '@kuraa-writer/page-kit';

export default definePage('frozen.page', (ctx) => ({
  contributes: [
    contribute(SHELL_MENUS, {
      group: 'Frozen',
      commands: [{ id: 'frozen-say', label: 'Say it', run: () => ctx.notify('From a frozen page half.') }],
      documentMenu: (doc) => [{ note: `Frozen, at ${doc.path}`, testid: 'frozen-page' }],
    }),
  ],
}));
