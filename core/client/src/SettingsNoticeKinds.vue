<script setup lang="ts">
// The kinds of notification, a switch each (1113 §4; 1114 §7): yours, one of your settings (`noticeKinds`), so a kind
// turned off is none at all on every device of yours. One setting, shown twice: under Settings › Notifications, every
// kind by the component that declares it (the core's first); and on a component's own page, its own. Labels only.
// What needs you has no switch. Which kinds there are is the hub's to say (what the components in use declare).
import { computed, inject, onMounted, shallowRef } from 'vue';
import { noticeKindOf, noticeKindOn, type NoticeKindGroup } from '@kuraa-writer/feature-kit';
import type { HubApi } from './hubApi.js';
import { S } from './strings.js';
import { YOUR_SETTINGS } from './yourSettings.js';

const props = defineProps<{
  hub: HubApi;
  /** A feature's page: its own kinds alone, under one heading. Absent: every kind, by component. */
  feature?: string;
}>();

const yours = inject(YOUR_SETTINGS, null);
const groups = shallowRef<NoticeKindGroup[]>([]);
/** Not yet answered: what is beneath waits for these to have their place (1121). */
const waiting = shallowRef(true);
onMounted(() => {
  props.hub.notifications.kinds().then((g) => (groups.value = g), () => undefined).finally(() => (waiting.value = false));
});
const shown = computed(() => {
  const { feature } = props;
  if (!yours) return [];
  if (feature === undefined) return groups.value.filter((g) => g.kinds.length);
  const own = groups.value.flatMap((g) => g.kinds.filter((k) => noticeKindOf(feature, k.id)));
  return own.length ? [{ component: feature, name: S.components.page.notifications, kinds: own }] : [];
});
const on = (kind: NoticeKindGroup['kinds'][number]) => noticeKindOn(yours?.value.noticeKinds.value, kind.id, kind);
const set = (id: string, to: boolean) => yours?.set({ noticeKinds: { ...yours.value.noticeKinds.value, [id]: to } });
</script>

<template>
  <span v-if="waiting" hidden data-waiting />
  <section v-for="g in shown" :key="g.component ?? ''" class="settings-part pref-group" :data-testid="feature === undefined ? 'notice-kinds' : 'component-notice-kinds'">
    <h4>{{ g.name }}</h4>
    <label v-for="k in g.kinds" :key="k.id" class="pref-check">
      <input type="checkbox" :checked="on(k)" :data-testid="`notice-kind:${k.id}`" @change="set(k.id, ($event.target as HTMLInputElement).checked)">
      <span>{{ k.label }}</span>
    </label>
  </section>
</template>
