// The widths where the app behaves otherwise (1000 S8): two, named here, and every one of the shell's media queries that
// a behaviour hangs on is one of them (test/widths.test.ts holds the stylesheet to them too).
//
//   up to 700px    a phone's (0294): navigation a drawer over the page; Settings a list, then a section, the whole screen
//                  (0879); a component's popover a sheet, its dialog as its narrow form says (0417 §2).
//   up to 900px    one pane (0178, 0343): the panes joined into one (0443); what is beside the page (History, a side
//                  panel) a sheet over its lower part (0294). Navigation is still a column, but in a phone's width.
//   wider          panes side by side, and what is beside the page in columns of its own.
import { onScopeDispose, ref, type Ref } from 'vue';

/** The widest a phone's width is, and the widest that shows one pane, in px. */
export const PHONE_WIDTH = 700;
export const ONE_PANE_WIDTH = 900;

export const PHONE_QUERY = `(max-width: ${PHONE_WIDTH}px)`;
export const ONE_PANE_QUERY = `(max-width: ${ONE_PANE_WIDTH}px)`;

/** Whether the window is that narrow now. */
export const narrowNow = (query: typeof PHONE_QUERY | typeof ONE_PANE_QUERY): boolean => typeof matchMedia === 'function' && matchMedia(query).matches;

/** Whether the window is that narrow, followed until the scope it is asked in ends; `changed`, told as it becomes so or no longer is. */
export function useNarrow(query: typeof PHONE_QUERY | typeof ONE_PANE_QUERY, changed?: (narrow: boolean) => void): Readonly<Ref<boolean>> {
  const narrow = ref(narrowNow(query));
  const q = typeof matchMedia === 'function' ? matchMedia(query) : null;
  const follow = () => {
    narrow.value = !!q?.matches;
    changed?.(narrow.value);
  };
  q?.addEventListener('change', follow);
  onScopeDispose(() => q?.removeEventListener('change', follow), true);
  return narrow;
}
