// Obsidian import (docs/decisions/0197-importing-from-obsidian.md): an Obsidian
// vault, or any folder of Markdown notes, made into a folder of the workspace
// as it is, its notes documents keeping their properties, their [[links]] and
// embeds Kuraa's links and images. A component built on Import (0146, 0194):
// its page half says which of what is dropped or chosen is a vault (./client,
// SOURCES); this, its host half, plans the folder from what is sent (PLANS),
// which Import writes and adds at once. Nothing without Import.
import { contribute, defineFeature } from '@kuraa/feature-kit/host';
import { PLANS } from '@kuraa/import/contract';
import { planVault } from './plan.js';

export { planVault, splitProperties } from './plan.js';
export { convertNote, callouts } from './markdown.js';
export { Vault } from './vault.js';

export const obsidianImportFeature = defineFeature({
  id: 'import-obsidian',
  label: 'Obsidian import',
  description: 'An Obsidian vault (or any folder of Markdown notes) made into a folder: its notes documents, their [[links]] and embeds kept as Kuraa’s links and images. Import… on a folder’s menu.',
  onByDefault: true,
  requires: ['import'],
  contributes: [contribute(PLANS, { plan: (input) => planVault(input) })],
});

// Its manifest's host module (0332): the feature, as a component from elsewhere gives one.
export default obsidianImportFeature;
