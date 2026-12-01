// A feature from a package with both halves (0196, step 6). Its client half, as a component built elsewhere ships
// one: ProseMirror and the contracts imported by name, the page's own (its import map), never a copy of its own.
// In a folder of its own (all the page is served of the package), not dist/, which the repository's .gitignore leaves out.
import { Plugin } from 'prosemirror-state';
import { defineClientFeature } from '@kuraa/feature-kit/client';

export default {
  ...defineClientFeature({
    id: 'acme.hello',
    // Its plugin in the editor: made with the page's prosemirror-state, so the editor takes it.
    editor: () => ({ plugins: () => [new Plugin({ props: { attributes: { 'data-acme-hello': 'yes' } } })] }),
    // Its line at the foot of the document's ⋯ menu.
    documentFooter: () => ({ text: 'Hello from a package', testid: 'acme-hello' }),
  }),
  // Written for 2.0, as its manifest says.
  apiMinor: 0,
};
