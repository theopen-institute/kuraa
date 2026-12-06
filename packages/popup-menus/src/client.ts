// The System pop-up menus' page part (0369, step 4; 0417 §3): each menu the core opens at a point handed to the system's
// own (`shell.providers`' `popupMenus`), the item chosen told back. Started only where the device offers it (its
// manifest requires it). Sealed (0426): it imports only the page's kit and draws nothing of its own;
// packages/component-test/test/sealed.test.ts checks it as a component from elsewhere.
import { contribute, definePage, SHELL_PROVIDERS } from '@kuraa-writer/feature-kit/client';

export const popupMenusClient = definePage('popup-menus', (ctx) => ({
  contributes: [contribute(SHELL_PROVIDERS, {
    popupMenus: { draw: (menu) => ctx.platform('popupMenus')?.show(menu) ?? null },
  })],
}));

export const clients = { 'popup-menus': popupMenusClient };

// Its manifest's page module (0333): the feature's page part.
export default popupMenusClient;
