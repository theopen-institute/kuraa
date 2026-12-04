// Find and replace (0160; a feature of its own since 0313): the open document searched as it is written, the next
// and previous match, case, and replacing one or all, in a bar over each editor. A feature with a client half only;
// this, its host half, says what it is and that it is on by default.
import { defineFeature } from '@kuraa/feature-kit/host';

export const findFeature = defineFeature({
  id: 'find',
  label: 'Find and replace',
  description: 'Find words in the open document, and replace them (⌘F).',
  onByDefault: true,
});

// Its manifest's host module (0332): the feature, as a component from elsewhere gives one.
export default findFeature;
