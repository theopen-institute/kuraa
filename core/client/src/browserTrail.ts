// The browser's own Back and Forward (0395): through the places seen in this window, rather than out of Kuraa to the
// page before it. Each time the active pane comes to show something else (a file opened, a tab shown or closed, Back
// in a tab, another workspace), the browser is given a step, its place kept in the step's state; Back and Forward
// show that place again (layout.showPlace). The address does not change: what is open stays out of it, and out of
// what the browser syncs of it.
//
// While a dialog holds Back (1149: Settings), Back goes out of the page shown in it, as its ‹ link does, and then
// closes it, before it goes to the place seen before. So the browser has a step for each of those: steps of the same
// place, added as the person opens and goes into pages there (a browser passes over steps added unasked). Those left
// when it is closed otherwise are passed over, as any step to what is shown already.
import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue';
import { backLink, backLinks } from './dialogSwipe.js';
import * as L from './layout.js';
import { useShellState } from './shellState.js';

/** A step in the browser's history: where it is in this window's, and the place seen there. */
interface Step {
  n: number;
  workspace: string;
  place: L.Place;
}
const KEY = 'kuraaTrail';

/** The window's shared state (0635) gives the rest: the panes, the hub's workspaces, whether one is open. */
export interface BrowserTrailContext {
  /** The workspace whose panes these are, once they are read for it (tabPlaces' `panesOf`). */
  panesOf: () => string | null;
  switchTo: (workspace: string) => void;
  /** Whether what a step showed is still there (paneCommands' stillThere): a step to what is gone is passed over. */
  stillThere: (t: L.TabTarget) => boolean;
}

const placeOf = (l: L.Layout): L.Place | null => {
  const t = L.shownTab(l.groups[l.active]);
  return t ? { group: l.active, tab: t.id, target: L.targetOf(t) } : null;
};
const samePlace = (a: L.Place, b: L.Place) => a.group === b.group && a.tab === b.tab && L.sameTarget(a.target, b.target);
/** What a pane shows: its tab, and what that shows. */
const shownIn = (l: L.Layout, group: string): string | null => {
  const t = L.shownTab(l.groups[group]);
  return t ? `${t.id}|${JSON.stringify(L.targetOf(t))}` : null;
};

/** A step's state, as the browser gives it back: Kuraa's, else null. */
function stepOf(state: unknown): Step | null {
  const s = state && typeof state === 'object' ? (state as Record<string, unknown>)[KEY] : null;
  if (!s || typeof s !== 'object') return null;
  const { n, workspace, place } = s as Partial<Step>;
  if (typeof n !== 'number' || typeof workspace !== 'string' || !place || typeof place.group !== 'string' || typeof place.tab !== 'string') return null;
  const t = place.target as Partial<L.TabTarget> | undefined;
  if (!t || (t.kind !== 'file' && t.kind !== 'folder' && t.kind !== 'page')) return null;
  return { n, workspace, place };
}

/**
 * Whether the person did this (a click or a key a moment ago): only then is it a step. What happens of itself (a file
 * deleted elsewhere closing its tab, a rename from another device) changes the step the browser is at instead, as
 * browsers pass over steps a page adds unasked. Where the browser cannot say, it is taken as done.
 */
function byThePerson(): boolean {
  const ua = (navigator as { userActivation?: { isActive: boolean } }).userActivation;
  return ua ? ua.isActive : true;
}

/** The dialog that holds Back while it is open, and what gives the browser the steps for it. */
let held: HTMLElement | null = null;
let addSteps: () => void = () => undefined;

/** Hold Back for the dialog `root` is in, while the component calling this is mounted (1149). */
export function useBackHeld(root: Readonly<Ref<HTMLElement | null>>): void {
  // After what was pressed has shown its page, with the press still the person's.
  const pressed = () => setTimeout(() => addSteps());
  onMounted(() => {
    held = root.value?.closest('dialog') ?? null;
    addSteps();
    window.addEventListener('click', pressed);
  });
  onBeforeUnmount(() => {
    held = null;
    window.removeEventListener('click', pressed);
  });
}

/** Back, in the dialog open last (one asking something, over the one that holds it, first): its ‹ link, else as Escape. */
function backInDialog() {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (!dialog) return;
  const link = backLink(dialog);
  if (link) link.click();
  else dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
}

export function useBrowserTrail(ctx: BrowserTrailContext) {
  const { layout, hub, ready } = useShellState();
  /** The workspace whose panes these are; null while none is open. */
  const workspace = () => (ready.value ? ctx.panesOf() : null);
  /** Whether a step in another workspace can be gone back to: one of the host's, that opens. */
  const canSwitch = (id: string) => !!hub.value?.some((w) => w.id === id && !w.error);
  /** The step the browser is at, as this page knows it; null until a workspace's panes are first seen. */
  let at: Step | null = null;
  /** A step being shown again: the change it makes is no new step. */
  let restoring = false;
  /** A step in another workspace, shown once its panes are read. */
  let pending: Step | null = null;
  /** How many steps just before the one the browser is at are of its same place: what Back in a dialog uses up. */
  let spare = 0;

  function write(step: Step, push: boolean) {
    const kept = history.state && typeof history.state === 'object' ? (history.state as Record<string, unknown>) : {};
    try {
      if (push) history.pushState({ [KEY]: step }, '');
      else history.replaceState({ ...kept, [KEY]: step }, '');
    } catch {
      // A browser that refuses (too many steps too fast) keeps its own: nothing here depends on it.
    }
    at = step;
  }

  function show(step: Step) {
    at = step;
    restoring = true;
    layout.value = L.showPlace(layout.value, step.place);
  }

  /** A step in another workspace: that workspace opened, the step shown once its panes are read. */
  function switchFor(step: Step) {
    at = step;
    pending = step;
    ctx.switchTo(step.workspace);
  }

  /** The browser at a step of Kuraa's, by Back (-1) or Forward (1). */
  function reach(step: Step, dir: -1 | 1) {
    // Passed over, the way the person was going: what it showed is gone, or is what is shown already.
    const passOver = () => {
      at = at ? { ...at, n: step.n } : step;
      history.go(dir);
    };
    if (step.workspace !== workspace()) {
      if (canSwitch(step.workspace)) switchFor(step);
      else passOver();
      return;
    }
    const now = placeOf(layout.value);
    if ((now && samePlace(now, step.place)) || !ctx.stillThere(step.place.target)) passOver();
    else show(step);
  }

  function onPop(e: PopStateEvent) {
    const step = stepOf(e.state);
    if (!step || !at) return;
    const dir = step.n < at.n ? -1 : 1;
    const now = placeOf(layout.value);
    const same = step.workspace === workspace() && !!now && samePlace(now, step.place);
    spare = same ? Math.max(0, spare + step.n - at.n) : 0;
    if (!same || !held) return reach(step, dir);
    at = step;
    if (dir < 0) backInDialog();
  }
  // A step for each way back in the dialog, and one for closing it, those there already counted.
  const give = () => {
    while (held && at && byThePerson() && spare < backLinks(held).length + 1) {
      write({ ...at, n: at.n + 1 }, true);
      spare++;
    }
  };
  onMounted(() => {
    addSteps = give;
    window.addEventListener('popstate', onPop);
  });
  onBeforeUnmount(() => {
    if (addSteps === give) addSteps = () => undefined;
    window.removeEventListener('popstate', onPop);
  });

  watch(() => [layout.value, workspace()] as const, ([l, workspace], before) => {
    const wasRestoring = restoring;
    restoring = false;
    if (workspace === null) return;
    const place = placeOf(l);
    if (pending) {
      if (pending.workspace !== workspace) return;
      const step = pending;
      pending = null;
      if (!place || !samePlace(place, step.place)) show(step);
      return;
    }
    if (!at) {
      // The page opened: at a step of its own from before (a reload, or Back into it from another site), shown again.
      // The file list is not read yet: a tab whose file is gone since closes once it is.
      const kept = stepOf(history.state);
      if (kept && kept.workspace === workspace) {
        at = kept;
        if (!place || !samePlace(place, kept.place)) show(kept);
      } else if (kept && canSwitch(kept.workspace)) switchFor(kept);
      else if (place) write({ n: kept?.n ?? 0, workspace, place }, false);
      return;
    }
    if (!place || (at.workspace === workspace && samePlace(at.place, place))) return;
    const [was, wasWorkspace] = before ?? [null, null];
    if (was && wasWorkspace === workspace && !wasRestoring && was.active !== l.active) {
      // Another pane made the active one, each showing what it did: no step (both were in sight).
      const groups = new Set([...Object.keys(was.groups), ...Object.keys(l.groups)]);
      if ([...groups].every((g) => shownIn(was, g) === shownIn(l, g))) return;
    }
    // The same tab showing what it did under another name (a rename followed, a folder in another of its views): the
    // same place, not a step. A step in a tab leaves what it showed last in its Back, or in its Forward.
    const t = L.shownTab(l.groups[l.active]);
    const last = (xs: L.TabTarget[] | undefined) => !!xs?.length && L.sameTarget(xs[xs.length - 1]!, at!.place.target);
    const renamed = at.workspace === workspace && at.place.group === place.group && at.place.tab === place.tab && !!t && !last(t.back) && !last(t.forward);
    const step = !wasRestoring && !renamed && byThePerson();
    write({ n: step ? at.n + 1 : at.n, workspace, place }, step);
    spare = 0;
  }, { immediate: true });
}
