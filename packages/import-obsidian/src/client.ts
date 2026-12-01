// Obsidian import's page half (0195): a vault recognised among what is dropped
// or chosen in Import's dialog, and what of it to send.
import { contribute, defineClientFeature } from '@kuraa/feature-kit/client';
import { SOURCES } from '@kuraa/import/contract';
import { vaultSource } from './recognize.js';

export const obsidianImportClient = defineClientFeature({
  id: 'import-obsidian',
  contributes: [contribute(SOURCES, vaultSource)],
});
