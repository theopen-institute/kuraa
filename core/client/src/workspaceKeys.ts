// Workspaces' order (decision 0463) and their keys (0394, 0532). The order: the workspaces as the menu, Settings › You
// and Move to… list them, as you arranged them in Settings › You. The keys follow it, with nothing to set: the first is
// ⌘1, the second ⌘2, and so on to the ninth (⌘ with the number in an app, ⌃⌘ in a browser on a Mac: keys.ts's
// workspaceKeySpec); a key opens its workspace as choosing it from the workspaces' menu does.
//
// The order is a setting of yours (0205), kept in step among your computers, naming each workspace by its own id where
// it syncs (the same on every device that holds it), else by its id on the list of the computer that placed it. Kept
// in this browser too, for a host that does not keep your settings. One you never placed (one added since, or first
// opened on this computer) comes after those you did, in the order they were added here. Moving one here keeps the
// places of those that are only on your other computers, so arranging the workspaces here leaves theirs as they were.
import { computed, ref, type InjectionKey, type Ref } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { HubWorkspace } from './api.js';
import { keyMatches, WORKSPACE_NUMBERS, workspaceKeySpec } from './keys.js';
import { useShellState } from './shellState.js';

const ORDER_KEY = 'kuraa:workspace-order';

/** The workspaces as you arranged them (0463): each a workspace's ref (workspaceRef), the first first. */
export type WorkspaceOrder = string[];

/** What the order names a workspace by: its own id where it syncs, else its id on this list. */
export const workspaceRef = (w: Pick<HubWorkspace, 'id' | 'workspace'>): string => w.workspace ?? w.id;

/** Only refs, each once, at most MOST_PLACED of them. */
export function cleanOrder(v: unknown): WorkspaceOrder {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((r): r is string => typeof r === 'string' && !!r && r.length <= 200))].slice(0, MOST_PLACED);
}
/** The most workspaces an order places: as the host's check has it. */
export const MOST_PLACED = 500;

function loadWorkspaceOrder(): WorkspaceOrder {
  try {
    return cleanOrder(JSON.parse(browserStorage().local.get(ORDER_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

function saveWorkspaceOrder(order: WorkspaceOrder): void {
  if (order.length) browserStorage().local.set(ORDER_KEY, JSON.stringify(order));
  else browserStorage().local.remove(ORDER_KEY);
}

/** Whether `ref` is this workspace: by its own id, or by its id on this list (placed before it synced). */
const names = (w: HubWorkspace, r: string) => r === w.workspace || r === w.id;

/** Where in the order a workspace is placed, or -1 where it is not: by its own id first. */
function placeOf(order: WorkspaceOrder, w: HubWorkspace): number {
  const own = w.workspace ? order.indexOf(w.workspace) : -1;
  return own >= 0 ? own : order.indexOf(w.id);
}

/** The workspaces on the list as arranged: those placed in their places, then the others as the list has them. */
export function ordered(list: readonly HubWorkspace[], order: WorkspaceOrder): HubWorkspace[] {
  const placed = list.map((w, i) => ({ w, i, at: placeOf(order, w) }));
  return placed
    .sort((a, b) => (a.at < 0 ? (b.at < 0 ? a.i - b.i : 1) : b.at < 0 ? -1 : a.at - b.at || a.i - b.i))
    .map((p) => p.w);
}

/**
 * The order with `w` moved to place `to` among the workspaces on the list (as `ordered` shows them): every workspace on
 * the list placed, each named by its own id where it has one now, and the places of those not on the list (on your
 * other computers) kept, those here taking the places those here had.
 */
export function moveTo(order: WorkspaceOrder, list: readonly HubWorkspace[], w: HubWorkspace, to: number): WorkspaceOrder {
  const shown = ordered(list, order);
  const from = shown.findIndex((x) => x.id === w.id);
  if (from < 0) return order;
  const next = [...shown];
  next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, w);
  // The slots of the order those here have, each workspace here once; those here never placed after the rest.
  const here = (r: string) => list.find((x) => names(x, r));
  const slots: (string | null)[] = [];
  const seen = new Set<string>();
  for (const r of order) {
    const x = here(r);
    if (!x) slots.push(r);
    else if (!seen.has(x.id)) {
      seen.add(x.id);
      slots.push(null);
    }
  }
  for (const x of list) if (!seen.has(x.id)) slots.push(null);
  let i = 0;
  return slots.map((r) => r ?? workspaceRef(next[i++]!)).slice(0, MOST_PLACED);
}

/** A workspace's number (0532): its place among the first nine of `list`, 1 first; null after the ninth. */
export function numberAt(list: readonly HubWorkspace[], w: HubWorkspace): number | null {
  const at = list.findIndex((x) => x.id === w.id);
  return at >= 0 && at < WORKSPACE_NUMBERS.length ? at + 1 : null;
}

/** What Settings › You, the menu and the shortcuts sheet need of workspaces' order and keys. */
export interface WorkspaceKeysState {
  /** The workspaces on this computer's list (none for a host of one workspace), as arranged (0463). */
  workspaces: Readonly<Ref<HubWorkspace[]>>;
  /** Move a workspace on the list to a place among them (0463): 0 first. */
  move: (w: HubWorkspace, to: number) => void;
  /** Any list of the hub's workspaces, as arranged (0463). */
  ordered: (list: readonly HubWorkspace[]) => HubWorkspace[];
  /** Whether workspaces have keys here (not in a browser off a Mac). */
  available: boolean;
  /** The key of a workspace on the list, by its place (0532), if it has one here. */
  keyOf: (w: HubWorkspace) => string | null;
}

export const WORKSPACE_KEYS: InjectionKey<WorkspaceKeysState> = Symbol('workspace-keys');

export interface WorkspaceKeysOptions {
  /** The page is in a browser (its tabs have ⌘1–⌘9), not an app. */
  inBrowser: boolean;
  /** Open a workspace, by its id on the list. */
  open: (id: string) => void;
  /** The order changed here (0463): to keep in step (0205). */
  orderChanged: (order: WorkspaceOrder) => void;
}

/** Takes the window's shared state (0635): the hub's list of workspaces, once known, and the one open, if one is. */
export function useWorkspaceKeys(o: WorkspaceKeysOptions) {
  const { hub, ready, chosen } = useShellState();
  const order = ref<WorkspaceOrder>(loadWorkspaceOrder());
  const spec = (n: number) => workspaceKeySpec(n, o.inBrowser);
  const available = spec(1) !== null;
  // A host of one workspace (its id on the list '') has nothing to switch to.
  const workspaces = computed(() => ordered((hub.value ?? []).filter((w) => w.id !== ''), order.value));

  /** The order as your settings have it now (another computer's change, or this device's own): kept here too. */
  function applyOrder(next: WorkspaceOrder) {
    const clean = cleanOrder(next);
    if (JSON.stringify(clean) === JSON.stringify(order.value)) return;
    order.value = clean;
    saveWorkspaceOrder(clean);
  }

  const state: WorkspaceKeysState = {
    workspaces,
    move: (w, to) => {
      const before = order.value;
      applyOrder(moveTo(order.value, workspaces.value, w, to));
      if (order.value !== before) o.orderChanged(order.value);
    },
    ordered: (list) => ordered(list, order.value),
    available,
    keyOf: (w) => {
      const n = numberAt(workspaces.value, w);
      return n === null ? null : spec(n);
    },
  };

  /** A key pressed: the workspace in its place on the list here opened (the open one left as it is). True where it was one. */
  function onKey(e: KeyboardEvent): boolean {
    if (!available) return false;
    for (const n of WORKSPACE_NUMBERS) {
      const s = spec(n);
      if (!s || !keyMatches(e, s)) continue;
      const w = workspaces.value[n - 1];
      if (!w) return false;
      e.preventDefault();
      if (w.id !== (ready.value ? chosen.value : null)) o.open(w.id);
      return true;
    }
    return false;
  }

  /** The shortcuts sheet's lines: the first nine workspaces on the list, each with its key. */
  const help = computed(() => (available ? workspaces.value.slice(0, WORKSPACE_NUMBERS.length).map((w, i) => ({ name: w.name, keys: spec(i + 1)! })) : []));

  return { state, order, applyOrder, onKey, help };
}
