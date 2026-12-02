// What a Settings part reads of the workspace's host (its syncs, reference libraries, paired devices, styles): let go of
// and asked again whenever another workspace is shown, and an answer kept only for the one still shown.
import { shallowRef, watch } from 'vue';
import type { HostApi } from './api.js';

/** `value`: what `ask` answers of the api shown now (`empty()` until it has, or where it does not); `load()` asks again. */
export function useForApi<T>(api: () => HostApi, ask: (api: HostApi) => Promise<T>, empty: () => T) {
  const value = shallowRef<T>(empty());
  function load() {
    const asked = api();
    ask(asked).then((r) => {
      if (asked === api()) value.value = r;
    }, () => undefined);
  }
  watch(api, () => {
    value.value = empty();
    load();
  }, { immediate: true });
  return { value, load };
}
