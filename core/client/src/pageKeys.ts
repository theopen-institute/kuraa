// The keys the page hears (1000 S8), in one place: one listener before anything on the page has a key and one after,
// and everything of the shell's that answers to keys registered here, by its place. Which hears a key first is
// KEY_ORDER, not the order they were made in.
//
// A place says the keys it has (`keys`). Keys an earlier place has are refused a later one as it claims them: they are
// not bound for it, which is said in the console. A component's commands claim theirs from the same list (`takenFrom`,
// commands.ts), and are told who has them. Escape and Backspace, which several places answer to by what is open, are
// claimed by none.
//
// Not here: keys within one element (a menu, a dialog, a list), which that element hears, and a component's own.
import { computed, onBeforeUnmount, onMounted, shallowReactive, watch } from 'vue';
import { normalKeys, type KeyOwner } from './commands.js';
import { dialogOpen } from './focus.js';
import { keyMatches, onlyTypes } from './keys.js';
import { handedOn } from './shortcuts.js';

/** Places heard before anything on the page has the key (an editor among them), in order. */
const FIRST = ['page-alone', 'history', 'tabs', 'editors-changed'] as const;
/** Places heard once everything on the page has had it, and left it, in order. */
const THEN = ['drawer', 'backspace', 'app', 'workspaces', 'core', 'components', 'peek'] as const;
/** Places that hear nothing here: their keys are answered elsewhere (an editor, the browser, the app's menu), and are no component's to take. */
const KEPT = ['kept', 'browser', 'editors'] as const;

export type KeyPlace = (typeof FIRST)[number] | (typeof THEN)[number] | (typeof KEPT)[number];

/** Whose keys are whose, the first first: the shell's places as they hear them, then keys only kept, then components'. */
const CLAIM_ORDER: readonly KeyPlace[] = [...FIRST, ...THEN.filter((p) => p !== 'components' && p !== 'peek'), ...KEPT, 'components', 'peek'];

export interface KeyHearer {
  /** The keys it has, each with whose it is in words; read again as they change. None: keys no place has to itself. */
  keys?: () => readonly KeyOwner[];
  /** A key pressed: true where it was its, and no later place hears it. None: its keys are answered elsewhere. */
  hear?: (e: KeyboardEvent) => boolean;
  /** Whether it hears keys while a dialog is open: not, where not said. */
  inDialog?: () => boolean;
  /** Whether it hears a key that only types (0831 R5: one comes at each character typed): not, where not said. */
  typed?: () => boolean;
}

/** Keys a place asked for that another has. */
export interface KeyClash {
  place: KeyPlace;
  keys: string;
  /** Whose they were to be, and whose they are, in words. */
  asked: string;
  by: string;
}

/** The page's keys, without the window: what App.vue installs on it, and tests press keys on. */
export function makePageKeys() {
  const hearers = shallowReactive(new Map<KeyPlace, KeyHearer>());

  /** Each key and whose it is, and those refused; `upTo`: only what the places before that one have. */
  function claimed(upTo?: KeyPlace) {
    const owners = new Map<string, { place: KeyPlace; owner: KeyOwner }>();
    const clashes: KeyClash[] = [];
    for (const place of CLAIM_ORDER) {
      if (place === upTo) break;
      const h = hearers.get(place);
      for (const owner of h?.keys?.() ?? []) {
        if (!owner.keys) continue;
        const k = normalKeys(owner.keys);
        const has = owners.get(k);
        if (!has) owners.set(k, { place, owner });
        else if (has.place !== place && h?.hear) clashes.push({ place, keys: owner.keys, asked: owner.by, by: has.owner.by });
      }
    }
    return { owners, clashes };
  }
  const clashes = computed(() => claimed().clashes);
  const taken = computed((): KeyOwner[] => [...claimed('components').owners.values()].map((x) => x.owner));

  /** A place's hearer, until the returned function is called. One place, one hearer. */
  function register(place: KeyPlace, hearer: KeyHearer): () => void {
    if (hearers.has(place)) throw new Error(`[kuraa] the page's keys have a hearer for ${place} already`);
    hearers.set(place, hearer);
    return () => {
      if (hearers.get(place) === hearer) hearers.delete(place);
    };
  }

  function hear(places: readonly KeyPlace[], e: KeyboardEvent): void {
    // A key handed to an editor as its module's own (0526) is the editor's alone.
    if (handedOn(e)) return;
    const types = onlyTypes(e);
    const under = dialogOpen();
    for (const place of places) {
      const h = hearers.get(place);
      if (!h?.hear || (types && !h.typed?.()) || (under && !h.inDialog?.())) continue;
      if (clashes.value.some((c) => c.place === place && keyMatches(e, c.keys))) continue;
      if (h.hear(e)) return;
    }
  }
  /** A key before anything on the page has it. */
  const first = (e: KeyboardEvent) => hear(FIRST, e);
  /** A key everything on the page has had: none of the page's where something took it. */
  const then = (e: KeyboardEvent) => {
    if (!e.defaultPrevented) hear(THEN, e);
  };

  return { register, first, then, clashes, taken };
}

export type PageKeys = ReturnType<typeof makePageKeys>;

/** The page's keys heard on the window while App.vue is there, and a clash among the shell's own said once. */
export function usePageKeys(): PageKeys {
  const keys = makePageKeys();
  onMounted(() => {
    window.addEventListener('keydown', keys.first, true);
    window.addEventListener('keydown', keys.then);
  });
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', keys.first, true);
    window.removeEventListener('keydown', keys.then);
  });
  const said = new Set<string>();
  watch(keys.clashes, (clashes) => {
    for (const c of clashes) {
      const line = `[kuraa] ${c.asked} is not bound to ${c.keys}: ${c.by} has those keys`;
      if (!said.has(line)) console.warn(line);
      said.add(line);
    }
  });
  return keys;
}
