// A section drawn by whoever gives it (a component's `mount`), into an element of the inspector's: taken down as the
// section is (shut, another document, the inspector closed). One that fails to draw is logged and left empty.
import { defineComponent, h, onBeforeUnmount, onMounted, ref } from 'vue';

export const SectionMount = defineComponent({
  props: {
    mount: { type: Function, required: true },
    name: { type: String, required: true },
  },
  setup(props) {
    const el = ref<HTMLElement | null>(null);
    let down: (() => void) | null = null;
    onMounted(() => {
      try {
        down = (props.mount as (e: HTMLElement) => () => void)(el.value!);
      } catch (e) {
        console.error(`[kuraa] the inspector's section ${props.name} failed to draw`, e);
      }
    });
    onBeforeUnmount(() => {
      try {
        down?.();
      } catch (e) {
        console.error(`[kuraa] the inspector's section ${props.name} failed to come down`, e);
      }
    });
    return () => h('div', { ref: el, class: 'inspector-section-body' });
  },
});
