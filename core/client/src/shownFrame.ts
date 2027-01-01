// A file shown as it is (0198, 0202, 0215; 0474 §4: the frame for files shown as they are), out of featureHost.ts: the
// features in use started on it by their contributions to `shown.places`, each guarded and started again as the features
// in use change, and what every feature offers for a passage selected: in the file's right-click menu on a computer,
// after the view's own Copy (0794), and in a bar at the file's foot on a touch screen, no longer in a bar over the
// passage; and what each adds to the file's ⋯ menu (1147). A shown file's pane calls `shownFile`; what is drawn is the features'.
import { watch, type Ref } from 'vue';
import type { FilePlaces, FileSelection } from '@kuraa-writer/format-kit';
import type { FeatureMenuEntry, FeatureMenuItem, WindowMenuItem } from '@kuraa-writer/page-kit';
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
  /** The window's menu (0417), at a point: the file's right-click menu (0794). */
  menu: (at: { x: number; y: number }, items: WindowMenuItem[]) => Promise<void>;
}

/** Whether the pointer is a finger (a touch screen): its long press is the system's, which selects. */
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function useShownFrame(o: ShownFrameOptions) {
  const { api, features } = o;
  /** The files shown, the last opened last: what each feature started on it adds to its ⋯ menu. */
  const shownNow: { path: string; menu(): { feature: string; entries: FeatureMenuEntry[] }[] }[] = [];
  /** What features add to a shown file's ⋯ menu (1147), each feature's together. */
  const shownMenu = (path: string) => (shownNow.findLast((f) => f.path === path)?.menu() ?? []).filter((m) => m.entries.length);
  /**
   * What can be done with a passage selected in a file shown, offered (0794): in its right-click menu on a computer, in a
   * bar at its foot on a touch screen. `path` is what it is called in the console. Returns how to stop, and how to hide
   * the bar.
   */
  function offerActions(path: string, places: FilePlaces, layer: HTMLElement, actionsFor: (sel: FileSelection | null) => FeatureMenuItem[]): { hide(): void; stop(): void } {
    /** An action done, guarded: one that fails says so in the console. */
    const guarded = (item: FeatureMenuItem) => () => {
      try {
        item.run();
      } catch (e) {
        console.error(`[kuraa] ${item.label} failed in ${path}`, e);
      }
    };

    /**
     * The file's right-click menu (0794), on a computer: the view's own (Copy; Cut and Paste in an office document),
     * then what every feature offers for the passage selected; none where there is nothing.
     */
    const openMenu = (at: { x: number; y: number }) => {
      let own: WindowMenuItem[] = [];
      try {
        own = (places.menuItems?.() ?? []).map((i) => ({ label: i.label, run: i.run, ...(i.keys ? { keys: i.keys } : {}), ...(i.disabled ? { disabled: true } : {}), ...(i.edit ? { edit: i.edit } : {}), ...(i.testid ? { testid: i.testid } : {}) }));
      } catch (e) {
        console.error(`[kuraa] the view of ${path} could not say its menu`, e);
      }
      const actions = actionsFor(places.selection()).map((a, n): WindowMenuItem => ({
        label: a.label,
        run: guarded(a),
        ...(a.keys ? { keys: a.keys } : {}),
        ...(a.disabled ? { disabled: true } : {}),
        ...(a.title ? { title: a.title } : {}),
        ...(a.testid ? { testid: a.testid } : {}),
        ...(n === 0 && own.length ? { divided: true } : {}),
      }));
      if (own.length || actions.length) void o.menu(at, [...own, ...actions]);
    };

    /**
     * On a touch screen, what features offer for the passage selected, by name, in a bar at the file's foot (0794, as a
     * document's in its formatting bar, 0343): not over the passage, where the system's own bar for a selection is.
     * An action chosen hides it.
     */
    let foot: HTMLElement | null = null;
    const hideFoot = () => {
      foot?.remove();
      foot = null;
    };
    const showFoot = (sel: FileSelection | null) => {
      hideFoot();
      if (!coarse()) return;
      const items = actionsFor(sel);
      if (!items.length) return;
      const b = document.createElement('div');
      b.className = 'shown-selection-foot';
      b.dataset.testid = 'shown-selection-foot';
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
        button.addEventListener('pointerdown', (e) => e.preventDefault());
        button.addEventListener('click', () => {
          hideFoot();
          guarded(item)();
        });
        b.append(button);
      }
      layer.append(b);
      foot = b;
    };

    const offSelection = places.onSelection(showFoot);
    const offMenu = places.onMenu?.(openMenu) ?? (() => undefined);
    return {
      hide: hideFoot,
      stop() {
        offSelection();
        offMenu();
        hideFoot();
      },
    };
  }

  /**
   * A file shown as it is, open, with the places its view names in it (0202): each contribution to `shown.places` of the
   * features in use started on it, and again as the features in use change; each guarded, so one that fails keeps no
   * other from it. Returns how to stop them all (the file closed).
   */
  function shownFile(path: string, type: string, places: FilePlaces, layer: HTMLElement): () => void {
    const host = api.value;
    let started: { id: string; shown: ShownParts | null; stop: (() => void) | null }[] = [];
    /** What every feature offers for a passage selected (Highlight, Comment, Quote, Code), in the order the features are. */
    const actionsFor = (sel: FileSelection | null): FeatureMenuItem[] => {
      if (!sel || sel.to <= sel.from || !places.text.slice(sel.from, sel.to).trim()) return [];
      return started.flatMap((s) => {
        try {
          return s.shown?.selectionActions?.(sel) ?? [];
        } catch (e) {
          console.error(`[kuraa] the feature ${s.id} offered nothing for a selection in ${path}`, e);
          return [];
        }
      });
    };
    const offered = offerActions(path, places, layer, actionsFor);
    const stopAll = () => {
      offered.hide();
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
    const here = {
      path,
      menu: () => started.map((s) => {
        try {
          return { feature: s.id, entries: s.shown?.menu?.() ?? [] };
        } catch (e) {
          console.error(`[kuraa] the feature ${s.id} could not add to the menu of ${path}`, e);
          return { feature: s.id, entries: [] };
        }
      }),
    };
    shownNow.push(here);
    const unwatch = watch(() => features.value.filter((f) => contributes(f, SHOWN_PLACES)).map((f) => f.feature.id).join(' '), start);
    return () => {
      shownNow.splice(shownNow.indexOf(here), 1);
      offered.stop();
      unwatch();
      stopAll();
    };
  }
  return { shownFile, shownMenu, offerActions };
}
