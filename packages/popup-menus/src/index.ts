// The System pop-up menus (0369, step 4): the page's menus (a right-click's, a file's) drawn by the system, as its
// other apps' are, where the device offers it (the desktop app on a Mac and on Windows). A component with a client
// half only, which `needs` the platform's `popupMenus`: not started where the device has none, as its row in Settings
// › Components says. Off by default (the owner's choice): the page's own menus are Kuraa's look, and do more (icons
// on a row, typing to find an item). This, its host half, says what it is.
import { defineFeature } from '@kuraa/feature-kit/host';

export const popupMenusFeature = defineFeature({
  id: 'popup-menus',
  label: 'System pop-up menus',
  description: 'Right-click menus drawn by the system, as its other apps’ are, where the device offers it.',
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default popupMenusFeature;
