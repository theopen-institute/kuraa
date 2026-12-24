// `platform.popupMenus` (0369, step 4; 1.1 keys, 0394; 1.2 muted, 0496; 1.3 edit, 0791; 1.4 lines, danger, detail, 1017): the system's own menus. A file for each point since 0792 R7; the kit's entry gives them all.

/** An item of a menu the system draws: what is said when it is chosen, its words, whether it can be now, a tick. */
export interface PopupMenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  checked?: boolean;
  /**
   * The keys that do the same, shown at its right, as the app spells keys ('Mod-1': ⌘1, Ctrl+1); for the system to
   * show, not to take. @since platform.popupMenus 1.1
   */
  keys?: string;
  /**
   * Its words in grey italics, standing apart from the others (0496: a workspace of yours not on this device), where
   * the system's menus can show them so; plain elsewhere. @since platform.popupMenus 1.2
   */
  muted?: boolean;
  /**
   * One of the system's own edits (0791: a text's right-click menu), done by the system on what has the focus, as its
   * Edit menu's Cut, Copy and Paste are: drawn as the system draws that item, its words and keys its own, and when it
   * is chosen, the menu answers none (the system has done it). A system without them shows the item as any other.
   * @since platform.popupMenus 1.3
   */
  edit?: 'cut' | 'copy' | 'paste';
  /**
   * A line to read, never chosen (1017): a heading over the items after it, or a note, greyed. The page hands such a
   * menu only to a device that offers 1.4. @since platform.popupMenus 1.4
   */
  line?: 'heading' | 'note';
  /** It takes something away: drawn as the system draws such an item (red). @since platform.popupMenus 1.4 */
  danger?: boolean;
  /** A smaller line under its words (how far a copy has come). @since platform.popupMenus 1.4 */
  detail?: string;
}

/** A menu of the page's, at a point of the page (its CSS pixels from the top left), `null` a line between items. */
export interface PopupMenu {
  at: { x: number; y: number };
  items: (PopupMenuItem | null)[];
}

/**
 * The system's own menus, for the page's (0369, step 4): a right-click's, a file's, drawn by the system as its other
 * apps' are. Where the device has none (a browser), the page draws its own.
 */
export interface PopupMenuService {
  /** Shown at its point; the id of the item chosen, null where it was closed with none. */
  show(menu: PopupMenu): Promise<string | null>;
}
