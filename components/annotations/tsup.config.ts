// @kuraa-writer/annotations/contract built to be published (0426, H3), as the editor's is: dev/scripts/contract-build.mjs.
import { defineConfig } from 'tsup';
import { contractBuild } from '../../dev/scripts/contract-build.mjs';

export default defineConfig(contractBuild());
