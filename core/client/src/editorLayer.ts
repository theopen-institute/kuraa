// The over-editor layer (0417 §2): the surfaces drawn over an editor's top right, each editor its own (find's bar), in
// the element the editor gives for them (Editor.vue's, over the rich view). The shell keeps their frames: one open at
// a time in each editor (another opened closes it, `replaced`), focus given to what is in it as it opens and back to
// the editor as it closes, Escape closing it, its role and label; and a surface opened by `ctx.window.open` goes to
// the editor named, else the one with focus, else the open document's.
import type { Json, SurfaceFrame, WindowClosing } from '@kuraa-writer/page-kit';
import type { EditorView } from 'prosemirror-view';
import { focusables } from './focus.js';
import { frameRole, isNarrow, type PlacedSurface } from './surfaces.js';
import { prosemirrorHold, READS_VIEW } from './features.js';

/** An editor's layer, while its rich view is shown. */
export interface EditorLayer {
  readonly view: EditorView;
  /** A surface of this layer's opened over this editor, or told again (`onShown`) where it is open. */
  open(placed: PlacedSurface, arg: Json | undefined): void;
  /** A surface closed here, where it is open. */
  close(id: string, how?: WindowClosing): void;
  isOpen(id: string): boolean;
}

/** The editors' layers, while each is shown. */
const layers = new Set<EditorLayer>();

/** The layer to open a surface in: the editor named, else the one with focus, else `fallback`'s (the open document's). */
export function layerFor(view: EditorView | null | undefined, fallback?: EditorView | null): EditorLayer | null {
  const all = [...layers];
  if (view) return all.find((l) => l.view === view) ?? null;
  return all.find((l) => !l.view.isDestroyed && l.view.hasFocus()) ?? (fallback ? all.find((l) => l.view === fallback) ?? null : null);
}

/** Every editor's layer (a surface closed by its id, over every editor). */
export const editorLayers = (): EditorLayer[] => [...layers];

/** An editor's layer, drawn into `host`, until `stop` (the editor gone, or its Source view shown: each open surface `away`). */
export function editorLayer(view: EditorView, host: HTMLElement): { layer: EditorLayer; stop(): void } {
  let shown: { id: string; frame: HTMLElement; arg: Json | undefined; told: Set<(arg: Json | undefined) => void>; close(how: WindowClosing): void } | null = null;

  function open(placed: PlacedSurface, arg: Json | undefined): void {
    const { active, surface } = placed;
    if (shown?.id === surface.id) {
      shown.arg = arg;
      for (const fn of [...shown.told]) {
        try {
          fn(arg);
        } catch (e) {
          console.error(`[kuraa] the feature ${active.feature.id}'s surface ${surface.id} failed on being opened again`, e);
        }
      }
      return;
    }
    shown?.close('replaced');
    const el = document.createElement('div');
    el.className = 'surface-frame surface-over-editor';
    el.dataset.surface = surface.id;
    el.dataset.testid = `surface-${surface.id}`;
    el.setAttribute('role', frameRole(surface));
    el.setAttribute('aria-label', surface.label);
    host.append(el);
    const told = new Set<(arg: Json | undefined) => void>();
    let stop: ((how: WindowClosing) => void) | void;
    let done = false;
    const close = (how: WindowClosing) => {
      if (done) return;
      done = true;
      el.removeEventListener('keydown', onKey);
      if (shown?.frame === el) shown = null;
      // Focus back to the editor, where it was in the frame (not where a press elsewhere put it); its selection is its own.
      const had = el.contains(document.activeElement);
      el.remove();
      if (had && (how === 'escape' || how === 'done') && !view.isDestroyed) view.focus();
      try {
        stop?.(how);
      } catch (e) {
        console.error(`[kuraa] the feature ${active.feature.id}'s surface ${surface.id} did not stop cleanly`, e);
      }
    };
    // Escape in it, where nothing in it took the key: closed, focus back to the editor.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      close('escape');
    };
    el.addEventListener('keydown', onKey);
    shown = { id: surface.id, frame: el, arg, told, close };
    // The editor it is over, ProseMirror's view, only where its manifest names kuraa.prosemirror (1000 K4).
    const editor = prosemirrorHold(active.feature.id, () => active.status.points).held(READS_VIEW, () => view);
    const frame: SurfaceFrame = {
      id: surface.id,
      arg: () => (shown?.frame === el ? shown.arg : arg),
      onShown: (fn) => {
        told.add(fn);
        return () => told.delete(fn);
      },
      close: () => close('done'),
      narrow: () => isNarrow(surface),
      get editor() {
        return editor();
      },
      navigation: null,
      document: null,
      hold: () => undefined,
    };
    try {
      stop = surface.mount(el, frame);
    } catch (e) {
      console.error(`[kuraa] the feature ${active.feature.id}'s surface ${surface.id} could not draw`, e);
      close('done');
      return;
    }
    if (done) return;
    // Focus given to what is in it, where it did not take it itself.
    if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[autofocus], [data-autofocus]') ?? focusables(el)[0])?.focus();
  }

  const layer: EditorLayer = {
    view,
    open,
    close: (id, how = 'done') => {
      if (shown?.id === id) shown.close(how);
    },
    isOpen: (id) => shown?.id === id,
  };
  layers.add(layer);
  return {
    layer,
    stop: () => {
      layers.delete(layer);
      shown?.close('away');
    },
  };
}
