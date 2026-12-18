// @kuraa-writer/format-pandoc's contracts built to be published (0426 H3, 0428 §7), as the editor's is: its extension
// point and citations (/contract) and its editor's (/editor-contract), dev/scripts/contract-build.mjs.
import { defineConfig } from 'tsup';
import { contractBuild } from '../../dev/scripts/contract-build.mjs';

export default defineConfig(contractBuild(['contract', 'editor-contract']));
