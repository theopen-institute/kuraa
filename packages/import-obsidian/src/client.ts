// Obsidian import's page part (0197; 0417 §3): a vault recognised among what is dropped or chosen in Import's dialog,
// and what of it to send.
import { contribute, definePage } from '@kuraa-writer/feature-kit/client';
import { SOURCES } from '@kuraa-writer/import/contract';
import { vaultSource } from './recognize.js';

export const obsidianImportClient = definePage('import-obsidian', () => ({
  contributes: [contribute(SOURCES, vaultSource)],
}));

// Its manifest's page module (0333): the feature's page part.
export default obsidianImportClient;
