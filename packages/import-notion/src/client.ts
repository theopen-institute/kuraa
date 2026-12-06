// Notion import's page part (0194; 0417 §3): a Notion export recognised among what is dropped or chosen in Import's
// dialog, and what of it to send.
import { contribute, definePage } from '@kuraa-writer/feature-kit/client';
import { SOURCES } from '@kuraa-writer/import/contract';
import { notionSource } from './recognize.js';

export const notionImportPage = definePage('import-notion', () => ({
  contributes: [contribute(SOURCES, notionSource)],
}));

// Its manifest's page module (0333): the feature's page part.
export default notionImportPage;
