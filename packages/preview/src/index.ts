// Preview (docs/decisions/0089-preview-search-and-outline-are-components.md): the
// open document rendered beside it, and saved as HTML, Word or PDF. Rendering
// is the host's (0041), asked through the core; this is a feature with a client
// half only, and this, its host half, says what it is and that it is on by
// default.
import { defineHost } from '@kuraa-writer/feature-kit/host';

export const previewFeature = defineHost({
  id: 'preview',
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default previewFeature;
