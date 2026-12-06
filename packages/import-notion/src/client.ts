// Notion import's page part (0194; 0417 §3): a Notion export recognised among what is dropped or chosen in Import's
// dialog, and what of it to send.
//
// Sealed (0426): both halves import only what is shared (the kit, its /workspace, Import's contract) and their own files
// and libraries; it draws nothing, so it has no styles. packages/component-test/test/sealed.test.ts builds and checks it
// as a component from elsewhere.
import { contribute, definePage } from '@kuraa-writer/feature-kit/client';
import { SOURCES } from '@kuraa-writer/import/contract';
import { notionSource } from './recognize.js';

export const notionImportPage = definePage('import-notion', () => ({
  contributes: [contribute(SOURCES, notionSource)],
}));

// Its manifest's page module (0333): the feature's page part.
export default notionImportPage;
