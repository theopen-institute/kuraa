// What a Settings section does at a button (People, a person's own view, Rules): busy meanwhile, what went wrong said,
// and what it shows read again after.
import { ref, shallowRef } from 'vue';

/** `act(fn)`: busy while `fn` runs, then `after` (what the section shows, read again); what went wrong, in `error`. */
export function useAction(after: () => Promise<void>) {
  const busy = ref(false);
  const error = shallowRef<unknown>(null);
  async function act(fn: () => Promise<unknown>) {
    busy.value = true;
    error.value = null;
    try {
      await fn();
      await after();
    } catch (e) {
      error.value = e;
    } finally {
      busy.value = false;
    }
  }
  return { busy, error, act };
}
