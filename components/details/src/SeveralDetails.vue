<script setup lang="ts">
// The details of several documents chosen together (1159), in a dialog: each as they all have it, and where they differ,
// said so and left alone until something is chosen. A label or a status set is given to all of them; the keywords are
// those they all have, one added given to all and one taken away taken from all, whatever else each has. Kept as each is
// changed, as in the inspector.
import { computed, ref, watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { colourOf, inCommon } from './details.js';
import { known, keywordColours, namesOf, setAll, statusesOf, used } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; paths: readonly string[] }>();
const emit = defineEmits<{ close: [] }>();

const common = computed(() => inCommon(props.paths.map((p) => known.value[p])));
const label = ref('');
watch(() => common.value.label, (l) => (label.value = l ?? ''), { immediate: true });
const names = computed(() => namesOf(props.ctx));
const statuses = computed(() => [...new Set([...statusesOf(props.ctx), ...(common.value.status ? [common.value.status] : [])])]);
/** One change at a time: each is made from what the last left. */
const busy = ref(false);

async function set(change: Parameters<typeof setAll>[2]) {
  busy.value = true;
  try {
    await setAll(props.ctx, props.paths, change);
  } catch (e) {
    props.ctx.notify(props.ctx.explain(e).text, 'warn');
  }
  busy.value = false;
}
function setLabel() {
  const l = label.value.trim() || null;
  if (l !== (common.value.label || null)) void set({ label: l });
}
function setKeywords(v: unknown) {
  const now = Array.isArray(v) ? v.map(String) : [];
  const had = common.value.keywords;
  void set({ add: now.filter((k) => !had.includes(k)), remove: had.filter((k) => !now.includes(k)) });
}
</script>

<template>
  <h2 class="details-several-title">{{ S.several(paths.length) }}</h2>
  <label class="details-section-field">
    <span>{{ names.label }}</span>
    <input v-model="label" type="text" list="details-several-labels" :placeholder="common.label === undefined ? S.differ : ''" :disabled="busy" data-testid="details-several-label" @change="setLabel" />
    <datalist id="details-several-labels"><option v-for="l in used((d) => [d.label])" :key="l" :value="l" /></datalist>
  </label>
  <label class="details-section-field">
    <span>{{ names.status }}</span>
    <select :value="common.status === undefined ? '?' : common.status ?? ''" :disabled="busy" data-testid="details-several-status" @change="set({ status: ($event.target as HTMLSelectElement).value || null })">
      <option v-if="common.status === undefined" value="?" disabled>{{ S.differ }}</option>
      <option value="">{{ S.noStatus }}</option>
      <option v-for="s in statuses" :key="s" :value="s">{{ s }}</option>
    </select>
  </label>
  <div class="details-section-field">
    <label for="details-several-keywords">{{ S.keywordsInCommon }}</label>
    <FieldInput
      kind="tags"
      :value="common.keywords"
      :label="S.keywordsInCommon"
      input-id="details-several-keywords"
      :placeholder="S.keywordsPlaceholder"
      :suggestions="used((d) => d.keywords)"
      :colour-of="(k) => colourOf(k, keywordColours(ctx))"
      :disabled="busy"
      testid="details-several-keywords"
      @set="setKeywords"
    />
  </div>
  <div class="details-several-foot"><button type="button" data-testid="details-several-done" @click="emit('close')">{{ S.done }}</button></div>
</template>
