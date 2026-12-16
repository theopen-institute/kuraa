// shell.providers 1, retired (0434 §5): the page's six slots were one contribution, each now a point of its own. A
// component built against it (its manifest naming `shell.providers` 1.0, `contribute(SHELL_PROVIDERS, { citing })`)
// has its contribution read as one to each point it gives to (`shell.citing`), and its manifest naming
// `shell.providers` names those points too, so the page uses them as it uses the points' own.
import { contribute, retirement, type Contribution } from '@kuraa-writer/feature-kit';
import { SHELL_CITING, SHELL_FOLDER_TEXT, SHELL_OPEN_LINK, SHELL_POPUP_MENUS, SHELL_SEARCH, SHELL_THEME_EDITOR, type ShellProviders } from '../shell.js';

/** `shell.providers` 1 into the points its slots became, each slot it gives made a contribution to its point. */
export const SHELL_PROVIDERS_1 = retirement<ShellProviders>(
  'shell.providers',
  1,
  [SHELL_POPUP_MENUS, SHELL_CITING, SHELL_SEARCH, SHELL_OPEN_LINK, SHELL_FOLDER_TEXT, SHELL_THEME_EDITOR],
  (old) => {
    const out: Contribution[] = [];
    if (!old || typeof old !== 'object') return out;
    if (old.popupMenus) out.push(contribute(SHELL_POPUP_MENUS, old.popupMenus));
    // Each function asked as the old contribution's member, as the page asked it before.
    if (old.citing) out.push(contribute(SHELL_CITING, { citing: () => old.citing!() }));
    if (old.search) out.push(contribute(SHELL_SEARCH, old.search));
    if (old.openLink) out.push(contribute(SHELL_OPEN_LINK, { openLink: (href, from) => old.openLink!(href, from) }));
    if (old.folderText) out.push(contribute(SHELL_FOLDER_TEXT, { folderText: (folder, names) => old.folderText!(folder, names) }));
    if (old.themeEditor) out.push(contribute(SHELL_THEME_EDITOR, old.themeEditor));
    return out;
  },
);
