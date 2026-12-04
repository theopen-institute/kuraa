// The System menu bar's client half (0369, step 4): what can be done now (`commandList`) put in the app's menu bar,
// again whenever it changes; an item chosen, its command done, as from Go to file's list (0192). Started only where
// the device has a menu bar (`needs`).
import { defineClientFeature } from '@kuraa/feature-kit/client';
import { menusOf } from './menus.js';

export const menuBarClient = defineClientFeature({
  id: 'menu-bar',
  needs: ['platform.menuBar'],
  activate(ctx) {
    const bar = ctx.platform('menuBar');
    if (!bar) return;
    /** What the menu bar was last given, so it is set again only when that changes. */
    let shown = '';
    const put = () => {
      const menus = menusOf(ctx.commandList());
      const said = JSON.stringify(menus);
      if (said === shown) return;
      shown = said;
      bar.set(menus).catch((e: unknown) => console.error('[kuraa] the menu bar could not be set', e));
    };
    put();
    const stops = [
      ctx.onCommandListChange(put),
      // Done as it is now: a command no longer there (its document closed meanwhile) is not done.
      bar.onChoose((id) => ctx.commandList().find((c) => c.id === id)?.run()),
    ];
    return () => {
      for (const stop of stops) stop();
      bar.set([]).catch(() => undefined);
    };
  },
});

export const clients = { 'menu-bar': menuBarClient };

// Its manifest's client module (0333): the feature's client half.
export default menuBarClient;
