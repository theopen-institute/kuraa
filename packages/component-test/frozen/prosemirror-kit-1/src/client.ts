// Frozen (0434 §7): a format's page half with an editor module built against prosemirror-kit 1 (kuraa.prosemirror 1.0),
// as an author from elsewhere builds one; its build (built/) committed and never made again, and run against today's
// page by component-test's frozen.test.ts. A plugin that counts the transactions of this user's own editing, a command,
// and the help it gives.
import { Plugin, PluginKey } from 'prosemirror-state';
import { defineFormat } from '@kuraa-writer/prosemirror-kit';
import { edited } from './type.js';

export const COUNT = new PluginKey<number>('frozen-count');

export default defineFormat({
  type: edited,
  editor: {
    label: 'Frozen editing',
    plugins: (ctx) => [
      new Plugin<number>({
        key: COUNT,
        state: {
          init: () => 0,
          apply: (tr, n) => (tr.docChanged && !ctx.isRemote(tr) ? n + 1 : n),
        },
      }),
    ],
  },
});
