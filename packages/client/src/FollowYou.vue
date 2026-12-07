<script setup lang="ts">
// Which of your component choices follow you, in Settings › Components' You tab (0486, changing how 0241 shows 0201's
// override there): said in one line at the tab's head, *Your choices here follow you to every device*, with a way to a
// short list, each choice in it *Follows you* or *This device only*. A choice kept on this device only is then marked
// beside its kind's heading (`FollowYouBadge`), which opens the same list. What an override is, and where it is kept,
// stay as 0201 and 0205 have them.
import { computed, nextTick, ref } from 'vue';
import type { DeviceOverrides, YouKey } from './you.js';
import { S } from './strings.js';

const props = defineProps<{
  overrides: DeviceOverrides;
  /** The choices that may be kept on this device only, each by the name its kind's heading has. */
  items: { key: YouKey; label: string }[];
}>();
/** Whether the list is open: shared with the marks beside the kinds' headings, which open it too. */
const open = defineModel<boolean>('open', { default: false });

const T = S.components.followYou;
const isHere = (key: YouKey) => props.overrides.on.includes(key);
const anyHere = computed(() => props.items.some((i) => isHere(i.key)));
const list = ref<HTMLElement | null>(null);

function choose(key: YouKey, value: string) {
  props.overrides.toggle(key, value === 'here');
}

/** Opened from a kind's mark: the list in view, its choice focused. */
async function show(key?: YouKey) {
  open.value = true;
  await nextTick();
  list.value?.scrollIntoView({ block: 'nearest' });
  (list.value?.querySelector<HTMLElement>(key ? `[data-testid="follow-you-${key}"]` : 'select'))?.focus();
}
defineExpose({ show });
</script>

<template>
  <div class="follow-you" data-testid="follow-you">
    <p class="pref-note follow-you-line">
      <span>{{ anyHere ? T.someHere : T.all }}</span>
      <button
        type="button"
        class="link"
        :aria-expanded="open"
        aria-controls="follow-you-list"
        data-testid="follow-you-open"
        @click="open = !open"
      >{{ open ? S.common.done : anyHere ? T.change : T.keepSome }}</button>
    </p>
    <div v-if="open" id="follow-you-list" ref="list" class="follow-you-list" data-testid="follow-you-list">
      <label v-for="i in items" :key="i.key" class="follow-you-item">
        <span>{{ i.label }}</span>
        <select :value="isHere(i.key) ? 'here' : 'yours'" :data-testid="`follow-you-${i.key}`" @change="choose(i.key, ($event.target as HTMLSelectElement).value)">
          <option value="yours">{{ T.follows }}</option>
          <option value="here">{{ T.here }}</option>
        </select>
      </label>
      <p class="muted follow-you-about">{{ T.about }}</p>
    </div>
  </div>
</template>
