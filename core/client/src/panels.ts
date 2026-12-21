// Surfaces placed as panels (0082, 0089, 0092, 0120, 0210; 0417 §2), out of featureHost.ts: one beside the document at
// a time, the inspector in a column of its own (remembered on this device), any over the document, at its foot, and
// dialogs; each made once as a panel for its surface, shown where it may be now, asked for again while open, and told
// how it was closed. And surfaces opened, closed and asked after by their ids, wherever they are placed (a panel, over
// an editor, navigation).
// Browser specs: inspector.spec.ts, feature-hooks.spec.ts, features.spec.ts
import { computed, shallowRef, watch, type Ref } from 'vue';
import type { EditorView } from 'prosemirror-view';
import { browserStorage, type Surface, type SurfaceFrame, type SurfaceNarrow, type WindowClosing } from '@kuraa-writer/page-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import { prosemirrorHold, READS_VIEW, type ActiveFeature, type ShellWindow } from './features.js';
import { isNarrow, narrowForm, readSurfaces, type PanelPlace, type PlacedSurface, type SurfacePanel } from './surfaces.js';
import { editorLayers, layerFor } from './editorLayer.js';

/** A panel's id: `surface:<id>`, by the surface it places. */
export const SURFACE = 'surface:';

/** A surface open as a panel (`surface:<id>`), how many times it has been asked for (0089), and what it was last opened with (0417 §2). */
type OpenPanel = { feature: string; panel: string; asks: number; arg?: Json };
/** A panel open that can be shown now, with its feature in use and its surface as a panel. */
export type ShownPanel = { active: ActiveFeature; panel: SurfacePanel; asks: number };

/** The inspector open on this device (0210): `feature:surface:<id>`, or nothing. */
const INSPECTOR_KEY = 'kuraa:inspector';
function readInspector(): OpenPanel | null {
  const v = browserStorage().local.get(INSPECTOR_KEY);
  const at = v ? v.indexOf(':') : -1;
  return v && at > 0 ? { feature: v.slice(0, at), panel: v.slice(at + 1), asks: 0 } : null;
}

/** What the panels are shown beside, and what they tell the shell. */
export interface PanelsShell {
  /** The window's primitives (0417): its popovers and dialogs closed as a dialog surface opens. */
  window: ShellWindow;
  /** The open document's live editor, where a surface over an editor opens with none named or focused (0417 §2). */
  documentView?(): EditorView | null;
  /** Navigation shown again, put away, and whether it is shown: a surface in the navigation region opened, closed (0417 §2). */
  showNavigation?(): void;
  hideNavigation?(): void;
  navigationShown?(): boolean;
  /** A live document is open; a file shown as it is; a version of the open document in its place (0214, 0317). */
  documentShown(): boolean;
  fileShown?(): boolean;
  versionShown?(): boolean;
  /** A panel was asked for: menus over the page close. */
  panelAsked?(): void;
}

/** The surfaces in use, and navigation's, which a surface in the navigation region opens and closes. */
export interface PanelsFrom {
  /** The page parts in use. */
  features: Readonly<Ref<ActiveFeature[]>>;
  /** Navigation in use (0417 §2, §7): its surface. */
  navigation: () => { readonly surface: Surface } | null;
}

export function usePanels(o: PanelsShell, from: PanelsFrom) {
  const { features } = from;
  const navigation = computed(() => from.navigation());
  // Surfaces placed as panels (0082, 0089; 0417 §2): one beside the document at a time, and any over it (the Outline).
  const side = shallowRef<OpenPanel | null>(null);
  const over = shallowRef<OpenPanel[]>([]);
  // The inspector (0210): a column of its own beside the side panel, one at a time, open until closed, and
  // remembered on this device (`feature:surface:<id>`), so it is there again after a reload or in another workspace.
  const inspector = shallowRef<OpenPanel | null>(readInspector());
  watch(inspector, (open) => {
    if (open) browserStorage().local.set(INSPECTOR_KEY, `${open.feature}:${open.panel}`);
    else browserStorage().local.remove(INSPECTOR_KEY);
  });
  // The shell's surfaces (0417 §2): what the features in use contribute to `shell.surfaces`, read as what is in use
  // changes. Those in `side`, `beside`, `foot`, `over` and `dialog` are placed as panels, by `surface:<id>` among their
  // feature's, one at a time in each place of the layer; the one in navigation in its slot (`navigation`); those over
  // an editor in that editor's layer (editorLayer.ts).
  const surfacesRead = computed(() => readSurfaces(features.value));
  const surfaces = computed(() => surfacesRead.value.surfaces);
  const surfaceById = (id: string) => surfaces.value.find((x) => x.surface.id === id);
  /** Each surface placed as a panel, made once for it (so what is drawn is not drawn again as how features stand changes). */
  const asPanels = new WeakMap<Surface, SurfacePanel>();
  /** How each surface placed as a panel was last closed (by `feature:panel`), for its stop. */
  const closings = new Map<string, WindowClosing>();
  const PANEL_PLACE: { readonly [place: string]: PanelPlace } = { dialog: 'dialog', over: 'over', beside: 'side', side: 'inspector', foot: 'foot' };
  function surfacePanel(placed: PlacedSurface): SurfacePanel | null {
    const { active, surface } = placed;
    const place = PANEL_PLACE[surface.place.layer ?? surface.place.region ?? ''];
    if (!place) return null;
    let made = asPanels.get(surface);
    if (!made) {
      const panel = `${SURFACE}${surface.id}`;
      const record = () => [side.value, inspector.value, ...over.value].find((x) => x?.feature === active.feature.id && x.panel === panel) ?? null;
      made = {
        id: panel,
        label: surface.label,
        about: surface.about ?? 'workspace',
        ...(surface.shown ? { shown: true } : {}),
        ...(surface.versions ? { versions: true } : {}),
        ...(surface.icon ? { icon: surface.icon } : {}),
        place,
        mount(element, panelCtx) {
          // The editor's view, ProseMirror's, only where its manifest names kuraa.prosemirror (1000 K4).
          const pm = prosemirrorHold(active.feature.id, () => active.status.points);
          const frame: SurfaceFrame = {
            id: surface.id,
            arg: () => record()?.arg,
            // Opened again while open: each ask after the one it was opened with.
            onShown: (fn) => {
              let seen = record()?.asks ?? 0;
              return panelCtx.onAsk(() => {
                const now = record();
                if (!now || now.asks <= seen) return;
                seen = now.asks;
                fn(now.arg);
              });
            },
            close: () => closeSurface(surface.id, 'done'),
            narrow: () => isNarrow(surface),
            editor: null,
            navigation: null,
            document: {
              path: () => panelCtx.path(),
              view: pm.held(READS_VIEW, () => panelCtx.view()),
              state: () => panelCtx.state(),
              header: () => panelCtx.header(),
              sync: () => panelCtx.document(),
              opened: () => pm.opened(panelCtx.open()),
              onChange: (fn) => panelCtx.onDocument(fn),
              showVersion: (v) => panelCtx.showVersion(v),
              shownVersion: () => panelCtx.shownVersion(),
            },
            hold: (on) => panelCtx.holdOpen(on),
          };
          const stop = surface.mount(element, frame);
          return () => {
            const key = `${active.feature.id}:${panel}`;
            const how = closings.get(key) ?? 'away';
            closings.delete(key);
            stop?.(how);
          };
        },
      };
      asPanels.set(surface, made);
      ofPanels.set(made, surface);
    }
    return made;
  }
  const ofPanels = new WeakMap<SurfacePanel, Surface>();
  /** A panel's narrow form (0417 §2): for its frame's look on a small screen. */
  const panelNarrow = (panel: SurfacePanel): SurfaceNarrow | null => {
    const surface = ofPanels.get(panel);
    return surface ? narrowForm(surface) : null;
  };
  const findPanel = (feature: string, panel: string): SurfacePanel | undefined => {
    if (!panel.startsWith(SURFACE)) return undefined;
    const placed = surfaceById(panel.slice(SURFACE.length));
    return placed && placed.active.feature.id === feature ? surfacePanel(placed) ?? undefined : undefined;
  };
  /** Whether a panel may be shown now: a workspace's always; a document's with a document, beside a shown file where it says so (0214), or beside a version of it where it says so (0317). */
  const panelHere = (panel: SurfacePanel) => panel.about !== 'document' || o.documentShown() || (!!panel.shown && !!o.fileShown?.())
    || (!!panel.versions && !!o.versionShown?.());
  function shown(open: OpenPanel | null): ShownPanel | null {
    if (!open) return null;
    const active = features.value.find((f) => f.feature.id === open.feature);
    const panel = active ? findPanel(open.feature, open.panel) : undefined;
    if (!active || !panel || !panelHere(panel)) return null;
    return { active, panel, asks: open.asks };
  }
  const sidePanel = computed(() => shown(side.value));
  const inspectorPanel = computed(() => {
    const p = shown(inspector.value);
    return p?.panel.place === 'inspector' ? p : null;
  });
  const overPanels = computed(() => over.value.map(shown).filter((p): p is ShownPanel => !!p && p.panel.place !== 'dialog' && p.panel.place !== 'foot'));
  /** At the foot of the page (0120): a count, a status. */
  const footPanels = computed(() => over.value.map(shown).filter((p): p is ShownPanel => !!p && p.panel.place === 'foot'));
  /** Dialogs (0092): over the whole page, each as it was asked for. */
  const dialogPanels = computed(() => over.value.map(shown).filter((p): p is ShownPanel => !!p && p.panel.place === 'dialog'));
  function panelOpen(feature: string, panel: string): boolean {
    const same = (s: ShownPanel | null) => s?.active.feature.id === feature && s.panel.id === panel;
    return same(sidePanel.value) || same(inspectorPanel.value) || overPanels.value.some(same) || dialogPanels.value.some(same) || footPanels.value.some(same);
  }
  /**
   * Ask for a surface placed as a panel: open it (beside the document, in place of the one there, or over it), or ask
   * it again if it is open, with what it is opened with (`arg`).
   */
  function askPanel(feature: string, panel: string, arg?: Json) {
    o.panelAsked?.();
    const spec = findPanel(feature, panel);
    if (!spec) return;
    const same = (x: OpenPanel | null) => x?.feature === feature && x.panel === panel;
    const again = (x: OpenPanel): OpenPanel => ({ ...x, asks: x.asks + 1, arg });
    const first: OpenPanel = { feature, panel, asks: 1, ...(arg !== undefined ? { arg } : {}) };
    if (spec.place === 'inspector') {
      const was = inspector.value;
      inspector.value = was && same(was) && inspectorPanel.value ? again(was) : first;
    } else if (spec.place === 'over' || spec.place === 'dialog' || spec.place === 'foot') {
      const was = over.value.find(same);
      over.value = was ? over.value.map((x) => (x === was ? again(x) : x)) : [...over.value, first];
    } else {
      const was = side.value;
      side.value = was && same(was) && sidePanel.value ? again(was) : first;
    }
  }
  /** Close a panel, if it is open, its surface told how (0417 §2: `escape`, `away`, `replaced`, `done`). */
  function closePanel(feature: string, panel: string, how: WindowClosing = 'done') {
    if (panelOpen(feature, panel)) closings.set(`${feature}:${panel}`, how);
    if (side.value?.feature === feature && side.value.panel === panel) side.value = null;
    if (inspector.value?.feature === feature && inspector.value.panel === panel) inspector.value = null;
    over.value = over.value.filter((x) => !(x.feature === feature && x.panel === panel));
  }
  /**
   * A surface opened by its id (0417 §2), with what to open it with: in its place, the one before in its place of the
   * layer closed (`replaced`), and in the dialog layer the window's popovers and dialogs too; told again where it is
   * open. Nothing where no surface in use has that id, or its narrow form is `hidden` and the window is that narrow.
   */
  function openSurface(id: string, arg?: Json, how?: { editor?: EditorView }): void {
    const placed = surfaceById(id) ?? (navigation.value?.surface?.id === id ? { surface: navigation.value.surface } : null);
    if (!placed) {
      console.warn(`[kuraa] no surface in use is "${id}": not opened`);
      return;
    }
    const { surface } = placed;
    if (narrowForm(surface) === 'hidden' && isNarrow(surface)) return;
    const { layer, region } = surface.place;
    if (region === 'navigation') {
      // Navigation's is the one in use, chosen in its slot (0417 §7): opened, it is shown.
      if (navigation.value?.surface?.id === id) o.showNavigation?.();
      return;
    }
    if (!('active' in placed)) return;
    if (layer === 'over-editor') {
      const target = layerFor(how?.editor, o.documentView?.());
      if (!target) console.warn(`[kuraa] the surface ${id} goes over an editor, and none is shown: not opened`);
      target?.open(placed, arg);
      return;
    }
    if (layer === 'dialog' || layer === 'over') {
      for (const other of surfaces.value) {
        if (other.surface.id !== id && other.surface.place.layer === layer) closePanel(other.active.feature.id, `${SURFACE}${other.surface.id}`, 'replaced');
      }
      if (layer === 'dialog' && !surfaceOpen(id)) o.window.closeTransients?.();
    }
    askPanel(placed.active.feature.id, `${SURFACE}${id}`, arg);
  }
  /** A surface closed by its id, where it is open (over every editor; navigation put away). */
  function closeSurface(id: string, how: WindowClosing = 'done'): void {
    if (navigation.value?.surface?.id === id) {
      o.hideNavigation?.();
      return;
    }
    const placed = surfaceById(id);
    if (!placed || placed.surface.place.region === 'navigation') return;
    if (placed.surface.place.layer === 'over-editor') {
      for (const l of editorLayers()) l.close(id, how);
    } else {
      closePanel(placed.active.feature.id, `${SURFACE}${id}`, how);
    }
  }
  /** Whether a surface is open: navigation's shown, over any editor, or placed as a panel. */
  function surfaceOpen(id: string): boolean {
    if (navigation.value?.surface?.id === id) return o.navigationShown?.() ?? true;
    const placed = surfaceById(id);
    if (!placed || placed.surface.place.region === 'navigation') return false;
    if (placed.surface.place.layer === 'over-editor') return editorLayers().some((l) => l.isOpen(id));
    return panelOpen(placed.active.feature.id, `${SURFACE}${id}`);
  }
  return {
    surfacesRead, surfaces, surfaceById, findPanel, panelHere, panelNarrow,
    sidePanel, inspectorPanel, overPanels, dialogPanels, footPanels, askPanel, closePanel, panelOpen,
    openSurface, closeSurface, surfaceOpen,
  };
}
