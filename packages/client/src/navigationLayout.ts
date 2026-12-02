// Navigation's layout as the page draws it (0087, App.vue's): the layout in use mounted in its column, anew only for
// another layout; its narrow form while put away (0180); one that could not draw itself none (0189); and what the
// views add to ＋.
import { computed } from 'vue';
import type { FeatureHost } from './featureHost.js';
import { layoutContext, navigationContext, viewNewItems, type NavigationApp, type NavigationEvents } from './navigation.js';

export interface NavigationLayoutContext {
  /** The layout and views in use (the features' runtime). */
  fh: Pick<FeatureHost, 'layout' | 'views' | 'layoutFailed' | 'layoutCouldNotDraw' | 'menuItems'>;
  /** Navigation as components are given it, with its events. */
  navApp: NavigationApp;
  navEvents: NavigationEvents;
}

export function useNavigationLayout(ctx: NavigationLayoutContext) {
  const { fh, navApp, navEvents } = ctx;
  const navLayout = fh.layout;
  const views = fh.views;

  /** What the views add to ＋. */
  const viewItems = () => viewNewItems(views.value.filter(({ view }) => view.newItems).map(({ active, view }) => () => fh.menuItems(active.feature.id, view.newItems!(navigationContext(active.ctx, navApp, navEvents)))));
  /** The layout's column's width while navigation is put away (0180), where it has a narrow form; else none, the column gone. */
  const navNarrow = computed(() => navLayout.value?.feature.layout?.narrow ?? null);
  const navLayoutKey = computed(() => (navLayout.value ? `${navLayout.value.feature.id}:${navLayout.value.feature.layout!.id}` : ''));
  /** The layout drawn: anew only for another layout, never because how features stand changed. */
  let drawnLayout: { key: string; mount: (el: HTMLElement) => () => void } | null = null;
  const layoutMount = computed(() => {
    const key = navLayoutKey.value;
    const l = navLayout.value;
    // One that could not draw itself is none (0189): the core's own menu, not an empty column.
    if (!key || !l || fh.layoutFailed.value === key) return null;
    if (drawnLayout?.key !== key) {
      const feature = l.feature;
      drawnLayout = {
        key,
        mount: (el: HTMLElement) => {
          try {
            return feature.layout!.mount(el, layoutContext(l.ctx, navApp, navEvents));
          } catch (e) {
            fh.layoutCouldNotDraw(key);
            throw e;
          }
        },
      };
    }
    return drawnLayout.mount;
  });

  return { viewItems, navNarrow, navLayoutKey, layoutMount };
}
