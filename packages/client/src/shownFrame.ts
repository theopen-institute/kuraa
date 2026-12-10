// A file shown as it is (0198, 0202, 0215; 0474 §4: the frame for files shown as they are), out of featureHost.ts: the
// features in use started on it by their contributions to `shown.places`, each guarded and started again as the features
// in use change, and the bar over a passage selected with what every feature offers for it. A shown file's pane calls
// `shownFile`; what is drawn is the features'.
import { watch, type Ref } from 'vue';
import type { FilePlaces, FileSelection } from '@kuraa-writer/format-kit';
import { SHOWN_PLACES, type ShownParts } from '@kuraa-writer/editor/contract';
import type { HostApi } from './api.js';
import type { ActiveFeature } from './features.js';
import { contributedTo, contributes } from './pointsInUse.js';

/** What a shown file's features are started from. */
export interface ShownFrameOptions {
  /** The open workspace's host, which a file's companions are asked of. */
  api: Readonly<Ref<HostApi>>;
  /** The page parts in use. */
  features: Readonly<Ref<ActiveFeature[]>>;
}

export function useShownFrame(o: ShownFrameOptions) {
  const { api, features } = o;
  /**
   * A file shown as it is, open, with the places its view names in it (0202): each contribution to `shown.places` of the
   * features in use started on it, and again as the features in use change; each guarded, so one that fails keeps no
   * other from it. Returns how to stop them all (the file closed).
   */
  function shownFile(path: string, type: string, places: FilePlaces, layer: HTMLElement): () => void {
    const host = api.value;
    let started: { id: string; shown: ShownParts | null; stop: (() => void) | null }[] = [];
    let bar: HTMLElement | null = null;
    const hideBar = () => {
      bar?.remove();
      bar = null;
    };
    /**
     * The passage selected (0215): one bar above it with what every feature offers for it (Highlight, Comment, Quote),
     * in the order the features are; none where none offers anything. An action chosen hides it.
     */
    const showBar = (sel: FileSelection | null) => {
      hideBar();
      if (!sel || sel.to <= sel.from || !places.text.slice(sel.from, sel.to).trim()) return;
      const items = started.flatMap((s) => {
        try {
          return s.shown?.selectionActions?.(sel) ?? [];
        } catch (e) {
          console.error(`[kuraa] the feature ${s.id} offered nothing for a selection in ${path}`, e);
          return [];
        }
      });
      if (!items.length) return;
      const at = layer.getBoundingClientRect();
      const b = document.createElement('div');
      b.className = 'shown-selection-bar';
      b.dataset.testid = 'shown-selection-bar';
      b.setAttribute('role', 'toolbar');
      for (const item of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = item.label;
        if (item.testid) button.dataset.testid = item.testid;
        if (item.title) button.title = item.title;
        button.disabled = !!item.disabled;
        // Not taking the selection away as it is pressed.
        button.addEventListener('mousedown', (e) => e.preventDefault());
        button.addEventListener('click', () => {
          hideBar();
          try {
            item.run();
          } catch (e) {
            console.error(`[kuraa] ${item.label} failed in ${path}`, e);
          }
        });
        b.append(button);
      }
      b.style.left = `${Math.max(4, sel.rect.left - at.left)}px`;
      b.style.top = `${Math.max(4, sel.rect.top - at.top - 34)}px`;
      layer.append(b);
      bar = b;
    };
    const stopAll = () => {
      hideBar();
      for (const s of started) {
        try {
          s.stop?.();
        } catch (e) {
          console.error(`[kuraa] the feature ${s.id} did not stop on ${path}`, e);
        }
        places.mark(s.id, []);
      }
      started = [];
      layer.replaceChildren();
    };
    const start = () => {
      stopAll();
      for (const { active, value } of contributedTo(features.value, SHOWN_PLACES)) {
        try {
          const shown = value.open({
            path, type, places, layer,
            companions: async (suffix) => (await host.companions(path, suffix).catch(() => [])).map((c) => ({ person: c.person, text: c.text })),
          });
          started.push({ id: active.feature.id, shown, stop: shown?.stop ? () => shown.stop!() : null });
        } catch (e) {
          console.error(`[kuraa] the feature ${active.feature.id} could not act on ${path}`, e);
        }
      }
    };
    start();
    const offSelection = places.onSelection(showBar);
    const unwatch = watch(() => features.value.filter((f) => contributes(f, SHOWN_PLACES)).map((f) => f.feature.id).join(' '), start);
    return () => {
      offSelection();
      unwatch();
      stopAll();
    };
  }
  return { shownFile };
}
