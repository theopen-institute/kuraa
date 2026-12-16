// The app's icons by name (0413): Lucide's, ISC, for a document's icon. Loaded only when one is first wanted (a
// document that has one, the picker opened), as the set is large: `loadIcons()` starts it, and `icons` holds it once
// loaded, for what draws them to be drawn again then. A name is matched without its dashes, so that one written by
// hand (`book-open`, `bookopen`) and an alias of Lucide's (an icon's former name) find the same icon.
import { shallowRef } from 'vue';

/** An icon as Lucide gives it: its SVG elements, on a 24 by 24 grid, each a tag and its attributes. */
export type IconNode = [tag: string, attrs: Record<string, string | number>][];

/** One icon of the set, by the name it is written with. */
export interface NamedIcon {
  name: string;
  node: IconNode;
}

/** The set, once loaded: each icon by its name and aliases (`key`), and each once, in order, for the picker. */
export interface IconSet {
  byKey: Map<string, IconNode>;
  list: NamedIcon[];
}

/** The set, once loaded; null until then. */
export const icons = shallowRef<IconSet | null>(null);

/** What a name is looked up by: lowercase, its dashes taken out. */
const key = (name: string) => name.toLowerCase().replace(/-/g, '');

/** Lucide's export name as its icon's name: `BookOpen` → `book-open`, `Clock12` → `clock-12`, `ALargeSmall` → `a-large-small`. */
export const kebab = (pascal: string): string =>
  pascal
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    // A number after a word, not within one (`grid-2x2`).
    .replace(/(?<![0-9])([a-zA-Z])([0-9])/g, '$1-$2')
    .toLowerCase();

let loading: Promise<IconSet> | null = null;

/** The set, loaded the first time it is asked for. */
export function loadIcons(): Promise<IconSet> {
  loading ??= import('lucide').then((m) => {
    const byKey = new Map<string, IconNode>();
    const seen = new Set<unknown>();
    const list: NamedIcon[] = [];
    for (const [pascal, node] of Object.entries(m.icons as unknown as Record<string, IconNode>)) {
      const name = kebab(pascal);
      byKey.set(key(name), node);
      if (seen.has(node)) continue;
      seen.add(node);
      list.push({ name, node });
    }
    const set = { byKey, list };
    icons.value = set;
    return set;
  });
  return loading;
}

/** An icon by its name, if the set is loaded and has it (starting it loading where it is not). */
export function iconNamed(name: string): IconNode | null {
  const set = icons.value;
  if (!set) {
    void loadIcons();
    return null;
  }
  return set.byKey.get(key(name)) ?? null;
}
