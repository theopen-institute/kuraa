// Keys as key bindings write them ('Mod-Shift-z', the page's and the feature contract's) as the app's menus take them
// ('CmdOrCtrl+Shift+Z', muda's accelerators): for Kuraa's items in the app's menu bar (0369, step 4) and in the page's
// pop-up menus (0394). Here alone: the app takes them converted (0613 2G). It drops one it cannot read, and shows the
// item without it.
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

/**
 * A pop-up menu as the app takes it: each item's keys (0394) as the menus write them, converted here as the menu bar's
 * are (0613 2G: the app had its own conversion, which took a letter or a digit alone), the page's `keys` left out, and
 * an accelerator of its own too: the app's are made here.
 */
export function popupWithAccelerators(menu: unknown): unknown {
  const m = (menu ?? {}) as { items?: unknown };
  if (!Array.isArray(m.items)) return menu;
  return {
    ...m,
    items: m.items.map((i: unknown) => {
      if (!i || typeof i !== 'object') return i;
      const item: Record<string, unknown> = { ...i };
      const keyed = typeof item.keys === 'string' ? accelerator(item.keys) : undefined;
      delete item.keys;
      delete item.accelerator;
      return keyed ? { ...item, accelerator: keyed } : item;
    }),
  };
}
