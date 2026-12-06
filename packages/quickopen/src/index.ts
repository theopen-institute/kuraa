// Quick open (docs/decisions/0157-quick-open.md): a file opened by a few letters of its title, name or path (⌘P). A
// feature with a client half only; this, its host half, says what it is and that it is on by default.
import { defineHost } from '@kuraa-writer/feature-kit/host';

export const quickOpenFeature = defineHost({
  id: 'quickopen',
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default quickOpenFeature;
