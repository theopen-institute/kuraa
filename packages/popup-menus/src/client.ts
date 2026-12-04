// The System pop-up menus' client half (0369, step 4): each menu the core opens at a point handed to the system's own
// (`popupMenus`), the item chosen told back. Started only where the device offers it (`needs`).
import { defineClientFeature } from '@kuraa/feature-kit/client';

export const popupMenusClient = defineClientFeature({
  id: 'popup-menus',
  needs: ['platform.popupMenus'],
  popupMenus: {
    draw: (menu, ctx) => ctx.platform('popupMenus')?.show(menu) ?? null,
  },
});

export const clients = { 'popup-menus': popupMenusClient };

// Its manifest's client module (0333): the feature's client half.
export default popupMenusClient;
