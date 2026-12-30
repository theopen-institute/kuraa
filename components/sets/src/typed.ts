import type { Directive } from 'vue';

type Box = HTMLInputElement & { typing?: boolean };

/**
 * `v-typed="text"`: a text box's value where it is kept as the box is left or on Enter (`@change`), in place of
 * `:value`, which Vue puts back at every drawing: the set's list answering while someone typed took what they had typed
 * for what it was before. Here what is being typed stays, and the box says the value again once it is kept.
 */
export const vTyped: Directive<Box, string> = {
  // Before the box's own handlers: a drawing one of them asks for finds the typing over.
  created(el) {
    el.addEventListener('input', () => (el.typing = true));
    for (const done of ['change', 'blur']) el.addEventListener(done, () => (el.typing = false));
  },
  mounted(el, { value }) {
    el.value = value;
  },
  updated(el, { value }) {
    if (!el.typing && el.value !== value) el.value = value;
  },
};
