// The System menu bar's page part (0369, step 4; 0417 §3): what can be done now (`commandList`) put in the app's menu
// bar, again whenever it changes; an item chosen, its command done, as from Go to file's list (0192). Started only where
// the device has a menu bar (its manifest requires it). Sealed (0426): it imports only the page's kit and its own
// files, and draws nothing in the page; packages/component-test/test/sealed.test.ts checks it so.
import { definePage } from '@kuraa-writer/feature-kit/client';
import { menusOf } from './menus.js';

export const menuBarPage = definePage('menu-bar', (ctx) => {
  const bar = ctx.platform('menuBar');
  if (!bar) return;
  /** What the menu bar was last given, so it is set again only when that changes. */
  let shown = '';
  const put = () => {
    const menus = menusOf(ctx.window.commandList());
    const said = JSON.stringify(menus);
    if (said === shown) return;
    shown = said;
    bar.set(menus).catch((e: unknown) => console.error('[kuraa] the menu bar could not be set', e));
  };
  put();
  ctx.window.onCommandListChange(put);
  // Done as it is now: a command no longer there (its document closed meanwhile) is not done.
  const offChoose = bar.onChoose((id) => ctx.window.commandList().find((c) => c.id === id)?.run());
  return {
    close() {
      offChoose();
      bar.set([]).catch(() => undefined);
    },
  };
});

export const clients = { 'menu-bar': menuBarPage };

// Its manifest's page module (0333): the feature's page part.
export default menuBarPage;
