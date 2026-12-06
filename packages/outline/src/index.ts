// The Outline (docs/decisions/0089-preview-search-and-outline-are-components.md):
// the open document's headings, over its top left, to go to one. A feature with
// a client half only; this, its host half, says what it is and that it is on
// by default.
import { defineHost } from '@kuraa-writer/feature-kit/host';

export const outlineFeature = defineHost({
  id: 'outline',
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default outlineFeature;
