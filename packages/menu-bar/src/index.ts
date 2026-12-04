// The System menu bar (0369, step 4): Kuraa's commands (0091, 0192), the core's and every component's, in the app's
// own menu bar, where the device has one (the desktop app's; later an iPad's), beside the app's own items. A component
// with a client half only, which `needs` the platform's `menuBar`: not started where the device has none (a phone, a
// browser), as its row in Settings › Components says. On by default; off, the page's own menus and keys still do
// everything. This, its host half, says what it is and that it is on by default.
import { defineFeature } from '@kuraa/feature-kit/host';

export const menuBarFeature = defineFeature({
  id: 'menu-bar',
  label: 'System menu bar',
  description: 'Kuraa’s commands in the app’s own menu bar, where the device has one: a computer’s.',
  onByDefault: true,
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default menuBarFeature;
