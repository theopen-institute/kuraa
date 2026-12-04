// Notion import's page half (0194): a Notion export recognised among what is
// dropped or chosen in Import's dialog, and what of it to send.
import { contribute, defineClientFeature } from '@kuraa/feature-kit/client';
import { SOURCES } from '@kuraa/import/contract';
import { notionSource } from './recognize.js';

export const notionImportClient = defineClientFeature({
  id: 'import-notion',
  contributes: [contribute(SOURCES, notionSource)],
});

// Its manifest's client module (0332): the feature's client half.
export default notionImportClient;
