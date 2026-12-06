// References (0427 §3), a person's feature with no view: the broker of reference libraries. Its providers (Zotero)
// contribute their sources to its point (`references.sources`), each from its own person part and with its own
// credential; it offers the person's libraries, as they switched them in its settings, to the features that cite,
// browse and write marks with them (`references.libraries`: the Library, Devices). Its settings panel is in
// Settings › Components › You (./client.ts).
//
// Sealed from its first commit (0426 §3): it imports only what the host and the page share, and its own files and
// dependencies. packages/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { defineHost } from '@kuraa-writer/feature-kit/host';
import { referencesPart } from './part.js';

export { PLACE, referencesPart } from './part.js';

export const referencesFeature = defineHost({ id: 'references', person: (ctx) => referencesPart(ctx) });

export default referencesFeature;
