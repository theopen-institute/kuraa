// Devices (docs/decisions/0181-devices.md, the Devices view): your paired
// devices (a reMarkable) in the sidebar's strip: what was sent there from the
// workspace and the marks made on it, notebooks to bring in, and the device's
// whole library to browse, a document of it opened in a tab of its own. A
// feature with a client half only: the devices and their pairings are the
// core's (Settings › Components › Devices); this, its host half, says what it is
// and that it is on by default.
import { defineFeature } from '@kuraa/feature-kit/host';

export const devicesFeature = defineFeature({
  id: 'devices',
  label: 'Devices',
  description: 'Your paired devices (a reMarkable), in the sidebar: what was sent there and the marks made on it, notebooks to bring in, and its whole library to browse.',
  onByDefault: true,
});
