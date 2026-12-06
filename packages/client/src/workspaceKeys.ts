// Workspaces' keys (decision 0394): none at first; in Settings › You a workspace may be given a number, 1 to 9, and its
// key (⌘ with the number in an app, ⌃⌘ in a browser on a Mac: keys.ts's workspaceKeySpec) then opens it, as choosing
// it from the workspaces' menu does. A number belongs to one workspace and a workspace has one number: giving a number
// that is taken moves it.
//
// A setting of yours (0205), kept in step among your computers, so that ⌘2 is the same workspace on each of them: a
// workspace is named by its own id where it syncs (the same on every device that holds it), else by its id on the list
// of the computer that gave it the key (on another, the workspace listed there by that id, if one is). A number given
// to a workspace not on this computer opens nothing here. Kept in this browser too, for a host that does not keep your
// settings.
import { computed, ref, type InjectionKey, type Ref } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { HubWorkspace } from './api.js';
import { keyMatches, WORKSPACE_NUMBERS, workspaceKeySpec } from './keys.js';

/** The workspaces given keys: by number ("1" to "9"), each a workspace's ref (workspaceRef). */
export type WorkspaceKeys = Record<string, string>;

const KEY = 'kuraa:workspace-keys';

/** What a key names a workspace by: its own id where it syncs, else its id on this list. */
export const workspaceRef = (w: Pick<HubWorkspace, 'id' | 'workspace'>): string => w.workspace ?? w.id;

/** Only the numbers 1 to 9, each with a workspace's ref. */
export function cleanKeys(v: unknown): WorkspaceKeys {
  const out: WorkspaceKeys = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [n, r] of Object.entries(v)) if (/^[1-9]$/.test(n) && typeof r === 'string' && r) out[n] = r;
  return out;
}

/** As kept in this browser. */
export function loadWorkspaceKeys(): WorkspaceKeys {
  try {
    return cleanKeys(JSON.parse(browserStorage().local.get(KEY) ?? '{}'));
  } catch {
    return {};
  }
}

function saveWorkspaceKeys(keys: WorkspaceKeys): void {
  if (Object.keys(keys).length) browserStorage().local.set(KEY, JSON.stringify(keys));
  else browserStorage().local.remove(KEY);
}

/** Whether `ref` is this workspace: by its own id, or by its id on this list (a key given before it synced). */
const names = (w: HubWorkspace, r: string) => r === w.workspace || r === w.id;

/** The keys with the workspace `w` given number `n`, or none: `n` taken from whatever had it, `w`'s old number freed. */
export function assignKey(keys: WorkspaceKeys, w: HubWorkspace, n: number | null): WorkspaceKeys {
  const out: WorkspaceKeys = {};
  for (const [k, r] of Object.entries(keys)) if (!names(w, r) && k !== String(n)) out[k] = r;
  if (n !== null) out[String(n)] = workspaceRef(w);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => Number(a) - Number(b)));
}

/** The number a workspace on the list has, if any. */
export function numberOf(keys: WorkspaceKeys, w: HubWorkspace): number | null {
  const hit = Object.entries(keys).find(([, r]) => names(w, r));
  return hit ? Number(hit[0]) : null;
}

/** The workspace on the list a number opens: one whose own id it is first, else one with it as its id here. */
export function workspaceFor(keys: WorkspaceKeys, n: number, list: HubWorkspace[]): HubWorkspace | undefined {
  const r = keys[String(n)];
  if (!r) return undefined;
  return list.find((w) => w.workspace === r) ?? list.find((w) => w.id === r);
}

/** What Settings › You, the menu and the shortcuts sheet need of workspaces' keys. */
export interface WorkspaceKeysState {
  /** The workspaces given keys, as they apply here. */
  keys: Readonly<Ref<WorkspaceKeys>>;
  /** The workspaces on this computer's list (none for a host of one workspace). */
  workspaces: Readonly<Ref<HubWorkspace[]>>;
  /** Whether workspaces have keys here (not in a browser off a Mac). */
  available: boolean;
  /** A number's key here, as the app spells keys; null where there are none. */
  spec: (n: number) => string | null;
  /** The number of a workspace on the list, if it has one. */
  numberOf: (w: HubWorkspace) => number | null;
  /** The key of a workspace on the list, if it has one here. */
  keyOf: (w: HubWorkspace) => string | null;
  /** Give a workspace a number, or none. */
  set: (w: HubWorkspace, n: number | null) => void;
  /** Numbers given to workspaces not on this computer's list. */
  elsewhere: Readonly<Ref<number[]>>;
  /** Take a number back from whatever has it. */
  clear: (n: number) => void;
}

export const WORKSPACE_KEYS: InjectionKey<WorkspaceKeysState> = Symbol('workspace-keys');

export interface WorkspaceKeysOptions {
  /** The page is in a browser (its tabs have ⌘1–⌘9), not an app. */
  inBrowser: boolean;
  /** The hub's list of workspaces, once known. */
  workspaces: () => HubWorkspace[] | null;
  /** The open workspace's id on the list, if one is open. */
  current: () => string | null;
  /** Open a workspace, by its id on the list. */
  open: (id: string) => void;
  /** The keys changed here: to keep in step (0205). */
  changed: (keys: WorkspaceKeys) => void;
}

export function useWorkspaceKeys(o: WorkspaceKeysOptions) {
  const keys = ref<WorkspaceKeys>(loadWorkspaceKeys());
  const spec = (n: number) => workspaceKeySpec(n, o.inBrowser);
  const available = spec(1) !== null;
  // A host of one workspace (its id on the list '') has nothing to switch to.
  const workspaces = computed(() => (o.workspaces() ?? []).filter((w) => w.id !== ''));

  /** The keys as your settings have them now (another computer's change, or this device's own): kept here too. */
  function apply(next: WorkspaceKeys) {
    const clean = cleanKeys(next);
    if (JSON.stringify(clean) === JSON.stringify(keys.value)) return;
    keys.value = clean;
    saveWorkspaceKeys(clean);
  }
  function change(next: WorkspaceKeys) {
    apply(next);
    o.changed(keys.value);
  }

  const state: WorkspaceKeysState = {
    keys,
    workspaces,
    available,
    spec,
    numberOf: (w) => numberOf(keys.value, w),
    keyOf: (w) => {
      const n = numberOf(keys.value, w);
      return n === null ? null : spec(n);
    },
    set: (w, n) => change(assignKey(keys.value, w, n)),
    elsewhere: computed(() => Object.keys(keys.value).map(Number).filter((n) => !workspaceFor(keys.value, n, workspaces.value))),
    clear: (n) => change(Object.fromEntries(Object.entries(keys.value).filter(([k]) => k !== String(n)))),
  };

  /** A key pressed: a workspace's, on the list here, opened (the open one left as it is). True where it was one. */
  function onKey(e: KeyboardEvent): boolean {
    if (!available) return false;
    for (const n of WORKSPACE_NUMBERS) {
      const s = spec(n);
      if (!s || !keyMatches(e, s)) continue;
      const w = workspaceFor(keys.value, n, workspaces.value);
      if (!w) return false;
      e.preventDefault();
      if (w.id !== o.current()) o.open(w.id);
      return true;
    }
    return false;
  }

  /** The shortcuts sheet's lines: each workspace on the list with a key, by its number. */
  const help = computed(() => WORKSPACE_NUMBERS.flatMap((n) => {
    const w = workspaceFor(keys.value, n, workspaces.value);
    const s = spec(n);
    return w && s ? [{ name: w.name, keys: s }] : [];
  }));

  return { state, apply, onKey, help };
}
