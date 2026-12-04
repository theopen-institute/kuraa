// Obsidian import's page half (0197): a vault recognised among what is dropped
// or chosen in Import's dialog, and what of it to send.
import { contribute, defineClientFeature } from '@kuraa/feature-kit/client';
import { SOURCES } from '@kuraa/import/contract';
import { vaultSource } from './recognize.js';

export const obsidianImportClient = defineClientFeature({
  id: 'import-obsidian',
  contributes: [contribute(SOURCES, vaultSource)],
});

// Its manifest's client module (0332): the feature's client half.
export default obsidianImportClient;
