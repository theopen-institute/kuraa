// A feature's page part from a package (0196, step 6; definePage, 0417 §3), as a third party's build would leave it:
// the kit and ProseMirror imported by name, the page's own copies (its import map). A ProseMirror plugin made with
// another copy of prosemirror-state would not be the editor's kind of plugin; this one marks the editor it is in. The
// editor's points by their ids, as @kuraa/editor/contract names them. (In page/, not dist/: the repository keeps no
// dist/ folder.)
import { contribute, definePage, extensionPoint } from '@kuraa/feature-kit/client';
import { Plugin, PluginKey } from 'prosemirror-state';

const EDITOR_PLUGINS = extensionPoint('editor.plugins', 1);
const EDITOR_FOOTER = extensionPoint('editor.footer', 1);
const key = new PluginKey('acme-hello');

export default definePage('acme.hello', () => ({
  contributes: [
    contribute(EDITOR_FOOTER, { line: () => ({ text: 'Hello from a package', testid: 'acme-hello' }) }),
    contribute(EDITOR_PLUGINS, { open: () => ({ plugins: () => [new Plugin({ key, props: { attributes: { 'data-acme-hello': 'yes' } } })] }) }),
  ],
}));
