// Frozen (0434 §7): a page half built against page-kit 1 (kuraa.page 5.0, shell.providers 1.0), as an author from
// elsewhere builds one, before shell.providers was split into a point per provider (0434 §5); its build (built/)
// committed and never made again, and run against today's page by component-test's frozen.test.ts. Two of the page's
// slots in one contribution: a folder's text and links it opens itself.
import { contribute, definePage, SHELL_PROVIDERS } from '@kuraa-writer/page-kit';

export default definePage('frozen.providers', (ctx) => ({
  contributes: [
    contribute(SHELL_PROVIDERS, {
      folderText: (_folder, names) => (names.includes('frozen.md') ? 'frozen.md' : null),
      openLink: (href) => {
        if (!href.startsWith('frozen:')) return false;
        ctx.notify(`Opened ${href}`);
        return true;
      },
    }),
  ],
}));
