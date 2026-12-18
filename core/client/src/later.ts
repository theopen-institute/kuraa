// A window or dialog loaded when first shown, not with the page (0910): the page draws the files and the open document
// with less, and this comes when asked for. Where it takes a moment (a slow connection), the page shows it is busy (the
// wait pointer over it) rather than nothing.
import { defineAsyncComponent, h, type Component } from 'vue';
import { S } from './strings.js';

/** What shows while it loads, once it has taken a moment: the page busy, under a pointer that waits. */
const Busy: Component = { name: 'LaterBusy', render: () => h('div', { class: 'later-busy', 'aria-busy': 'true', 'data-testid': 'later-busy' }) };

/**
 * What shows where it could not be loaded, after asking again: said, with the way out, rather than nothing opening. A
 * page open across an update of its host asks for a part by a name that has gone; the page loaded again has the new.
 */
const Failed: Component = {
  name: 'LaterFailed',
  render: () => h('div', { class: 'later-failed banner warn', role: 'alert', 'data-testid': 'later-failed' }, [
    `${S.later.failed} `,
    h('button', { type: 'button', onClick: () => location.reload() }, S.later.reload),
  ]),
};

/** The component `load` gives, loaded when first drawn; asked for twice more where it fails (a moment's poor line). */
export function later<T extends Component>(load: () => Promise<{ default: T }>): T {
  return defineAsyncComponent({
    loader: load,
    loadingComponent: Busy,
    errorComponent: Failed,
    delay: 150,
    onError: (_err, retry, fail, attempts) => (attempts <= 2 ? void setTimeout(retry, 500 * attempts) : fail()),
  }) as T;
}
