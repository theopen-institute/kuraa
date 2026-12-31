// The settings of yours this page keeps in this browser too (1000 S8), each a row of one table: where it is kept, how it
// is read (its default where nothing is) and how it is written. Each is a ref, set here (`set`: kept, and sent to the hub
// where it keeps your settings, 0205) and taken from there as another device of yours changed it (you.ts, which walks
// the rows). Adding one is a row, and its name in what the hub keeps (`YouSettings`, and the host's check of it).
//
// Its name, where it is kept and how it is written are as every version has them: not to be changed.
//
// Not here: what is this device's alone (`…-here`), what only the hub keeps (your keys' names, reports), and a
// component's own settings for you, which you.ts keeps whole.
import { shallowRef, type InjectionKey, type Ref, type ShallowRef } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { YouSettings } from './api.js';
import { exceptionsOf } from './features.js';
import { switchesOf } from './featureScopes.js';
import { saveSettings, type Settings } from './settings.js';
import { checkedShortcuts } from './shortcuts.js';
import { chosenTheme, takeChosenTheme } from './theme.js';
import { cleanOrder } from './workspaceKeys.js';
import type { YouKey, YouRow, YouRows } from './you.js';

/** A setting as this browser keeps it. */
interface Kept<T> {
  /** Its key in this browser. */
  at: string;
  /** What is kept (null: nothing) as the setting: its default where nothing, or nothing of use, is. */
  read: (text: string | null) => T;
  /** The setting as kept; null: nothing kept. */
  write: (value: T) => string | null;
  /** The setting as the hub gives it, as it is held here. */
  clean: (value: T) => T;
}

/** Kept as one of two words: `off`, or anything else for on, its default. */
const onUnless = (at: string, on: string, off: string): Kept<boolean> => ({ at, read: (t) => t !== off, write: (v) => (v ? on : off), clean: (v) => v });

/** Kept as JSON, read and taken by `check`, which gives its default for what is not one; `emptyNotKept`: nothing kept for none. */
const json = <T extends object>(at: string, check: (v: unknown) => T, o: { emptyNotKept?: boolean } = {}): Kept<T> => ({
  at,
  read: (t) => {
    try {
      return check(JSON.parse(t ?? 'null'));
    } catch {
      return check(null);
    }
  },
  write: (v) => (o.emptyNotKept && !Object.keys(v).length ? null : JSON.stringify(v)),
  clean: check,
});

const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const TABLE = {
  /** Formats whose documents open in the Source view (1019), by id; and set otherwise for a workspace (0662: false, as source). */
  editorsOff: json('kuraa:editors-off', words),
  editingIn: json('kuraa:editing-in', exceptionsOf),
  /** The features for you switched on or off (0417 §10), and set otherwise for a workspace (0657). */
  personFeatures: json('kuraa:features-person', switchesOf),
  personFeaturesIn: json('kuraa:features-person-in', exceptionsOf),
  /** Your name put in the files you export (0458): yes unless you said not. */
  nameInFiles: onUnless('kuraa:name-in-files', 'on', 'off'),
  /** The workspaces as you arranged them (0463), and those hidden from the menu (0880). */
  workspaceOrder: json('kuraa:workspace-order', cleanOrder, { emptyNotKept: true }),
  workspaceHidden: json('kuraa:workspace-hidden', cleanOrder, { emptyNotKept: true }),
  /** The kinds of notification you turned off or on (1114 §7), by kind. */
  noticeKinds: json('kuraa:notice-kinds', switchesOf),
  /** Your shortcuts (0526), by slot. */
  shortcuts: json('kuraa:shortcuts', (v) => checkedShortcuts(v) ?? {}),
} satisfies { [K in YouKey]?: Kept<NonNullable<YouSettings[K]>> };

type Key = keyof typeof TABLE;
type Value<K extends Key> = NonNullable<YouSettings[K]>;
const KEYS = Object.keys(TABLE) as Key[];
/** A row, whichever setting it is: its type is its own table entry's. */
const rowOf = (k: Key) => TABLE[k] as unknown as Kept<unknown>;

export interface YourSettings {
  /** Each setting as it is now. */
  value: { readonly [K in Key]: Readonly<Ref<Value<K>>> };
  /** Set some of them, all sent as one change. */
  set: (some: { [K in Key]?: Value<K> }) => void;
  /** Every setting of yours this page has, for you.ts to walk: these, who you are and your theme. */
  rows: YouRows;
}

/** Your settings, for what is drawn deep in the window (Settings' parts): App.vue provides them. */
export const YOUR_SETTINGS: InjectionKey<YourSettings> = Symbol('your settings');

export interface YourSettingsOptions {
  /** Who you are, as this browser keeps it with the host's address (settings.ts); none in a test. */
  settings?: Ref<Settings>;
  /** Some changed here: to send. */
  changed: (some: YouSettings) => void;
}

export function makeYourSettings(o: YourSettingsOptions): YourSettings {
  const value = {} as Record<Key, ShallowRef<unknown>>;
  const keep = (k: Key, v: unknown) => {
    value[k].value = v;
    const text = rowOf(k).write(v);
    if (text === null) browserStorage().local.remove(rowOf(k).at);
    else browserStorage().local.set(rowOf(k).at, text);
  };
  const rows: Record<string, YouRow<never>> = {};
  for (const k of KEYS) {
    value[k] = shallowRef(rowOf(k).read(browserStorage().local.get(rowOf(k).at)));
    rows[k] = {
      now: () => value[k].value as never,
      take: (v) => {
        const clean = rowOf(k).clean(v);
        if (JSON.stringify(clean) !== JSON.stringify(value[k].value)) keep(k, clean);
      },
    };
  }
  const { settings } = o;
  if (settings) {
    for (const k of ['name', 'email', 'color'] as const) {
      rows[k] = {
        now: () => settings.value[k] as never,
        take: (v) => {
          if (v === settings.value[k]) return;
          const next = { ...settings.value, [k]: v };
          saveSettings(next);
          settings.value = next;
        },
      };
    }
    // Kept by the page's look, which draws it before anything else is made (theme.ts): sent as it is chosen.
    rows.theme = { now: () => (chosenTheme() ?? undefined) as never, take: takeChosenTheme };
  }
  return {
    value: value as unknown as YourSettings['value'],
    set: (some) => {
      for (const k of KEYS) if (some[k] !== undefined) keep(k, some[k]);
      o.changed(some);
    },
    rows: rows as YouRows,
  };
}
