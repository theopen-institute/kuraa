// Keys as key bindings write them ('Mod-Shift-z', the page's and the feature contract's) as the app's menus take them
// ('CmdOrCtrl+Shift+Z', muda's accelerators): for Kuraa's items in the app's menu bar (0369, step 4). The app drops
// one it cannot read, and shows the item without it.
const MODIFIERS: { readonly [m: string]: string } = { Mod: 'CmdOrCtrl', Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Meta: 'Cmd', Cmd: 'Cmd' };

/** The menus' accelerator for these keys, or none: for no keys, a sequence ('Mod-k Mod-s'), or a modifier it does not know. */
export function accelerator(keys: string | undefined): string | undefined {
  if (!keys || /\s/.test(keys)) return undefined;
  // The last part is the key, a '-' too ('Mod--').
  const parts = keys.split(/-(?!$)/);
  const key = parts.pop()!;
  const mods = parts.map((m) => MODIFIERS[m]);
  if (!key || mods.some((m) => !m)) return undefined;
  return [...mods, key.length === 1 ? key.toUpperCase() : key].join('+');
}
