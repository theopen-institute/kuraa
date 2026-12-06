// @kuraa-writer/format-pandoc's contracts built to be published (0428 §7, as 0426's H3 builds a component's): its
// extension point (/contract) and its editor's (/editor-contract), scripts/contract-build.mjs.
import { defineConfig } from 'tsup';
import { contractBuild } from '../../scripts/contract-build.mjs';

export default defineConfig(contractBuild(['contract', 'editor-contract']));
