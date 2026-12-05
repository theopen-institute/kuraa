// The sidebar's contract (0146; 0417 §1, 0418 §5): its point, `sidebar.views`, the ways of seeing the workspace's files
// in navigation (the file tree, search, the library, the devices). The sidebar offers it; a second navigation surface
// may offer it too, and a view contributed to it is shown by whichever is in place. The shell gathers the views, as it
// keeps their keys (each a command, `view:<id>`, checked against the one keyboard map) and gives them to the navigation
// in use (its `views()`). Types and a token: no framework and no state.
import { extensionPoint } from '@kuraa/feature-kit';
import type { FeatureClientContext, FeatureMenuEntry, NavigationContext } from '@kuraa/feature-kit/client';
import type { FileIcon } from '@kuraa/kernel';

/**
 * What navigation gives a view, beside its own component's context: the workspace's files as navigation shows them,
 * the open file, what is done to files there, and the folder views to show them in. It keeps five members the base
 * context has too, as navigation says them its own way: `files` (with a new document's row before it has a file),
 * `place` and `newFile` (shown at once, the new document opened with the cursor in it), `order` and `showFolder`.
 * @since sidebar.views 1.0
 */
export type ViewNavigation = Omit<NavigationContext, Exclude<keyof FeatureClientContext, 'files' | 'order' | 'place' | 'newFile' | 'showFolder'>>;

/** A way of seeing the workspace's files (0087): it shows them; what is done to them is the core's. @since sidebar.views 1.0 */
export interface SidebarView {
  /** Its id among its component's views. */
  id: string;
  label: string;
  /** Its icon, drawn as a file's is (thin strokes on a 16 by 16 grid), where navigation offers views as icons. */
  icon?: FileIcon;
  /**
   * Keys that show it, as key bindings write them ('Mod-Shift-e'): a command of its own (`view:<id>`), bound while its
   * component is in use, refused where something else has them, and listed on the shortcuts sheet.
   */
  keys?: string;
  /** What the shortcuts sheet says its keys do: "Show <label>", if not said. */
  help?: string;
  /** Drawn into `element` where navigation gives it room; returns how to take it down. */
  mount(element: HTMLElement, navigation: ViewNavigation): () => void;
  /** What it adds to the ＋ menu, after the core's New file and New folder (a manuscript's New chapter). */
  newItems?(navigation: ViewNavigation): FeatureMenuEntry[];
}

/** The sidebar's views, version 1: `contribute(SIDEBAR_VIEWS, { id, label, mount })`. @since sidebar.views 1.0 */
export const SIDEBAR_VIEWS = extensionPoint<SidebarView>('sidebar.views', 1);
