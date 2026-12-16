// `platform.menuBar` (0369, step 4; 1.1 an item's `disabled`, 0488): the app's menu bar. A file for each point since 0792 R7; the kit's entry gives them all.

/** An item of Kuraa's in the app's menu bar: what is said when it is chosen, its words, its keys. */
export interface MenuBarItem {
  id: string;
  label: string;
  /** As key bindings write them ('Mod-Shift-z'); the app binds them where it can, else shows the item without. */
  keys?: string;
  /**
   * Shown greyed, not to be chosen now, so that a menu keeps its place in the menu bar with nothing in it to do (0488).
   * @since platform.menuBar 1.1
   */
  disabled?: boolean;
}

/**
 * One of the app's menus with Kuraa's items in it (0369, step 4): `app`, `file`, `edit`, `view`, `go`, `window` or
 * `help` are the app's own, where it has one (`app` is a Mac's application menu; elsewhere what it has there goes in
 * File), Kuraa's items set beside its own; any other id is a menu of Kuraa's, under its label, before Window. `null`
 * is a line between items.
 */
export interface MenuBarMenu {
  id: string;
  label: string;
  items: (MenuBarItem | null)[];
}

/**
 * The app's menu bar (0369, step 4): a computer's (the desktop app's), later an iPad's. Kuraa's items are put in it,
 * all at once, beside the app's own (About, Quit, Edit's, Window's, which stay the app's); the app says which is
 * chosen. A device with no menu bar (a phone, a browser) has none of this.
 */
export interface MenuBarService {
  /** Kuraa's items, in place of those set before; none (`[]`) takes them all away. */
  set(menus: MenuBarMenu[]): Promise<void>;
  /** Be told the id of an item chosen. Returns how to stop. */
  onChoose(fn: (id: string) => void): () => void;
}
