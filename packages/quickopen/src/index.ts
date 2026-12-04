// Quick open (docs/decisions/0157-quick-open.md): a file opened by a few letters of its title, name or path (⌘P). A
// feature with a client half only; this, its host half, says what it is and that it is on by default.
import { defineFeature } from '@kuraa/feature-kit/host';

export const quickOpenFeature = defineFeature({
  id: 'quickopen',
  label: 'Quick open',
  description: 'Open a file by a few letters of its title or name (⌘P).',
  onByDefault: true,
});

// Its manifest's host module (0332): the feature, as a component from elsewhere gives one.
export default quickOpenFeature;
