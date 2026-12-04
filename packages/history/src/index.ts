// History (a feature of its own since 0317): the open document's versions, newest first, the host's own saves
// grouped into editing sessions, a version shown in the document's place (the core's view, to read, compare with now
// and restore); and a version saved by name. A feature with a client half only; this, its host half, says what it is
// and that it is on by default.
import { defineFeature } from '@kuraa/feature-kit/host';

export const historyFeature = defineFeature({
  id: 'history',
  label: 'History',
  description: 'The open document’s versions, its saves grouped into editing sessions, and versions saved by name.',
  onByDefault: true,
});

// Its manifest's host module (0332): the feature, as a component from elsewhere gives one.
export default historyFeature;
