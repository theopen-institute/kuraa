// A window or dialog loaded when first shown, not with the page (0910): the page draws the files and the open document
// with less, and this comes when asked for. Where it takes a moment (a slow connection), the page shows it is busy (the
// wait pointer over it) rather than nothing.
import { defineAsyncComponent, h, type Component } from 'vue';

/** What shows while it loads, once it has taken a moment: the page busy, under a pointer that waits. */
const Busy: Component = { name: 'LaterBusy', render: () => h('div', { class: 'later-busy', 'aria-busy': 'true', 'data-testid': 'later-busy' }) };

/** The component `load` gives, loaded when first drawn. */
export function later<T extends Component>(load: () => Promise<{ default: T }>): T {
  return defineAsyncComponent({
    loader: load,
    loadingComponent: Busy,
    delay: 150,
  }) as T;
}
