// A feature's client half from a package (0196, step 6), as a third party's build would leave it: the contracts and
// ProseMirror imported by name, the page's own copies (its import map). A ProseMirror plugin made with another copy of
// prosemirror-state would not be the editor's kind of plugin; this one marks the editor it is in. (In page/, not
// dist/: the repository keeps no dist/ folder.)
import { defineClientFeature } from '@kuraa/feature-kit/client';
import { Plugin, PluginKey } from 'prosemirror-state';

const key = new PluginKey('acme-hello');

export default defineClientFeature({
  id: 'acme.hello',
  documentFooter: () => ({ text: 'Hello from a package', testid: 'acme-hello' }),
  editor: () => ({
    plugins: () => [new Plugin({ key, props: { attributes: { 'data-acme-hello': 'yes' } } })],
  }),
});
