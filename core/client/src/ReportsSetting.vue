<script setup lang="ts">
// Settings › You › Reports (0933): where reports of what went wrong are sent (a server that takes them), whether one is
// sent each day and after a crash, and Send a report… Both settings are yours, on every device of yours (your settings,
// 0205). Shown where this device runs its hub, whose logs a report holds.
import { onMounted, ref, useId } from 'vue';
import type { HubApi } from './hubApi.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import SendReportDialog from './SendReportDialog.vue';

const props = defineProps<{ hub: HubApi }>();
const id = useId();

/** Your settings as known: null until read, or where this hub keeps none (the dialog still saves a report as a file). */
const known = ref(false);
const to = ref('');
const daily = ref(false);
const error = ref('');
const sending = ref(false);

onMounted(async () => {
  const you = await props.hub.yourSettings.you().catch(() => null);
  known.value = !!you;
  to.value = you?.reportsTo ?? '';
  daily.value = you?.reportsDaily === true;
});

/** Whether a server's address looks like one (the hub says more as it sends). */
const looksRight = (t: string) => !t.trim() || /^(https?:\/\/)?[a-z0-9.-]+(:\d+)?\/?$/i.test(t.trim());

async function change(c: { reportsTo?: string; reportsDaily?: boolean }): Promise<void> {
  error.value = '';
  if (c.reportsTo !== undefined && !looksRight(c.reportsTo)) {
    error.value = S.reports.toWrong;
    return;
  }
  try {
    const now = await props.hub.yourSettings.changeYou(c);
    to.value = now.reportsTo ?? '';
    daily.value = now.reportsDaily === true;
  } catch (e) {
    error.value = S.reports.failed((e as Error).message);
  }
}
</script>

<template>
  <fieldset class="pref-group reports-setting" data-testid="reports">
    <legend>{{ S.reports.legend }}<HelpTip :text="S.reports.about" :about="S.reports.legend" /></legend>
    <template v-if="known">
      <div class="field you-setting">
        <div class="field-head">
          <label :for="`${id}-to`">{{ S.reports.to }}</label>
        </div>
        <input
          :id="`${id}-to`"
          v-model="to"
          autocomplete="off"
          spellcheck="false"
          maxlength="300"
          :placeholder="S.reports.toPlaceholder"
          data-testid="reports-to"
          @change="change({ reportsTo: to.trim() })"
          @keydown.enter.prevent="change({ reportsTo: to.trim() })"
        >
      </div>
      <label class="check">
        <input :checked="daily" type="checkbox" :disabled="!to.trim()" data-testid="reports-daily" @change="change({ reportsDaily: ($event.target as HTMLInputElement).checked })">
        {{ S.reports.daily }}
      </label>
    </template>
    <div>
      <button type="button" data-testid="reports-open" @click="sending = true">{{ S.reports.open }}</button>
    </div>
    <div v-if="error" class="components-error" role="alert">{{ error }}</div>
    <SendReportDialog v-if="sending" :hub="hub" @done="sending = false" />
  </fieldset>
</template>
