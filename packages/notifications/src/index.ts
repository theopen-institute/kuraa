// System notifications (0391, step 1): what happened while Kuraa was not in front (a comment or reply on a document of
// yours, a long render or run done, sync trouble that lasts, an update ready), told by the system's notifications. The
// features and the core say each (`ctx.notice`); the hub shows it through the device's app, where the component is on
// for the workspace and you have not hidden it, nor turned its kind off (your settings: `features.notifications`).
// Where the host has no app (a server, a browser's), its client half shows it, through the page's own. On by default.
// This, its host half, says what it is.
import { defineFeature } from '@kuraa/feature-kit/host';
import { S } from './strings.js';

export const notificationsFeature = defineFeature({
  id: 'notifications',
  label: S.label,
  description: S.description,
  onByDefault: true,
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default notificationsFeature;
