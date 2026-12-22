// Navigation in use (0087; 0417 §2, §7), out of featureHost.ts (0792 R8): the surface in the navigation region this
// device chose, else the first; the core's own menu where none draws it; the views of the files; and, until the host
// has said how features stand, the page parts that draw navigation, assumed on, so the page does not start without them.
import { computed, ref, type Ref } from 'vue';
import { SHELL_VIEWS, type FeaturePoints, type FeatureStatus, type Surface } from '@kuraa-writer/page-kit';
import { activeFeatures, type ActiveFeature, type FeatureContexts, type RunningFeature } from './features.js';
import { contributedTo } from './pointsInUse.js';
import { readSurfaces, type PlacedSurface } from './surfaces.js';

/** What gives navigation (0417 §2): a surface in the navigation region. */
export interface NavigationSlot {
  active: ActiveFeature;
  /** `surface:<id>`. */
  key: string;
  /** The surface's id: what this person's choice names. */
  id: string;
  surface: Surface;
}

/** What navigation is drawn from (featureHost.ts's). */
export interface NavigationFrom {
  /** The host has said how features stand for the open workspace. */
  settled: Readonly<Ref<boolean>>;
  /** The open workspace is ready to be asked. */
  ready: Readonly<Ref<boolean>>;
  /** The page parts in use. */
  features: Readonly<Ref<ActiveFeature[]>>;
  /** The page parts the page has, by id. */
  clients(): Record<string, RunningFeature>;
  contexts: FeatureContexts;
  /** A page part's points as its manifest says them, for before the host has said. */
  ownPoints(id: string): FeaturePoints | undefined;
  /** The surfaces placed, of the page parts in use. */
  surfaces: Readonly<Ref<PlacedSurface[]>>;
  /** What this device chose for the navigation slot (0417 §7). */
  chosen(): string | undefined;
}

export function useFeatureNavigation(from: NavigationFrom) {
  // Navigation (0087; 0417 §2): a surface in the navigation region places it, views show the files. Until the host has
  // said how features stand for the workspace (and with none open), the page parts that draw navigation or what it
  // shows (`{ navigation: true }`) are used, as on by default, so the page does not start without them and then change.
  const navFeatures = computed<ActiveFeature[]>(() => {
    if (from.settled.value) return from.features.value;
    const assumed: FeatureStatus[] = Object.values(from.clients())
      .filter((f) => f.navigation)
      .map((f) => {
        const points = from.ownPoints(f.id);
        return { id: f.id, label: f.id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: false, companions: [], me: null, ...(points ? { points } : {}) };
      });
    return activeFeatures(from.clients(), assumed, from.contexts);
  });
  /**
   * What is started: the features in use, and until the host has said how features stand, the page parts that draw
   * navigation or what it shows, as assumed (0417 §3: `{ navigation: true }`), whose contributions exist only while they
   * run. A page part's started so is kept running once the host has said, where it is in use, and stopped where not.
   */
  const startable = computed((): ActiveFeature[] => {
    if (from.settled.value) return from.features.value;
    const ids = new Set(from.features.value.map((f) => f.feature.id));
    return [...from.features.value, ...navFeatures.value.filter((f) => f.feature.navigation && !ids.has(f.feature.id))];
  });
  /** The surfaces in the navigation region (0417 §2), in the order features are listed: the navigation slot's candidates. */
  const navigationSurfaces = computed((): NavigationSlot[] => {
    const placed = from.settled.value ? from.surfaces.value : readSurfaces(navFeatures.value).surfaces;
    return navFeatures.value.flatMap((f): NavigationSlot[] => placed
      .filter((x) => x.active === f && x.surface.place.region === 'navigation')
      .map((x) => ({ active: f, key: `surface:${x.surface.id}`, id: x.surface.id, surface: x.surface })));
  });
  /**
   * Navigation in use (0087; 0417 §2, §7: the navigation region, a slot): the surface this device chose (Settings › Components,
   * the Device tab), else the first, among the features' surfaces in the navigation region. Its key: `surface:<id>`.
   */
  const navigation = computed((): NavigationSlot | null => {
    const slots = navigationSurfaces.value;
    const chosen = from.chosen();
    return slots.find((x) => x.id === chosen) ?? slots[0] ?? null;
  });
  /** The navigation that could not draw itself (its key), if one could not (0189): taken as none. */
  const layoutFailed = ref<string | null>(null);
  /** Navigation's mount threw: navigation is the core's menu, as with none, rather than an empty column. */
  function layoutCouldNotDraw(key: string) {
    layoutFailed.value = key;
  }
  /**
   * No surface gives navigation (or the one there is could not draw itself, or says it is not navigation, a bar of its
   * own): the core's own menu at the upper left. A surface in the navigation region gives it (it offers the workspaces
   * and Settings).
   */
  const fallback = computed(() => {
    const n = navigation.value;
    return !n || n.surface.navigation === false || layoutFailed.value === n.key;
  });
  /** The views of the files (`shell.views`, 0424), for whichever navigation is in place: the shell keeps their keys. */
  const views = computed(() => (from.ready.value ? contributedTo(navFeatures.value, SHELL_VIEWS).map(({ active, value: view }) => ({ active, view })) : []));
  return { navFeatures, startable, navigationSurfaces, navigation, layoutFailed, layoutCouldNotDraw, fallback, views };
}
