import * as vue from 'vue';

/** An icon as Lucide gives it: its SVG elements, on a 24 by 24 grid, each a tag and its attributes. */
type IconNode = [tag: string, attrs: Record<string, string | number>][];
/** One icon of the set, by the name it is written with. */
interface NamedIcon {
    name: string;
    node: IconNode;
}
/** The set, once loaded: each icon by its name and aliases (`key`), and each once, in order, for the picker. */
interface IconSet {
    byKey: Map<string, IconNode>;
    list: NamedIcon[];
}
/** The set, once loaded; null until then. */
declare const icons: vue.ShallowRef<IconSet | null, IconSet | null>;
/** Lucide's export name as its icon's name: `BookOpen` → `book-open`, `Clock12` → `clock-12`, `ALargeSmall` → `a-large-small`. */
declare const kebab: (pascal: string) => string;
/** The set, loaded the first time it is asked for. */
declare function loadIcons(): Promise<IconSet>;
/** An icon by its name, if the set is loaded and has it (starting it loading where it is not). */
declare function iconNamed(name: string): IconNode | null;

export { iconNamed, icons, kebab, loadIcons };
export type { IconNode, IconSet, NamedIcon };
