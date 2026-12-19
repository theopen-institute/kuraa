<script setup lang="ts">
// Settings › You › Reports (0933): where reports of what went wrong are sent, chosen among your servers that take them
// (each said so as it was asked how it stands), or another server's address; whether one is sent each day and after a
// crash; and Send a report… Both settings are yours, on every device of yours (your settings, 0205); where you chose
// none, the server keeping your identity may name itself (0699). Shown where this device runs its hub, whose logs a
// report holds.
import { computed, onMounted, ref, useId } from 'vue';
import type { HubApi } from './hubApi.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import SendReportDialog from './SendReportDialog.vue';

const props = defineProps<{ hub: HubApi }>();
const id = useId();

/** Your settings as known: false until read, or where this hub keeps none (the dialog still saves a report as a file). */
const known = ref(false);
/** Where yours go now: your own choice, else the server keeping your identity's; '' for nowhere. */
const to = ref('');
const daily = ref(false);
/** Your servers that take reports, as each said (asked of them: a few seconds). */
const places = ref<{ name: string; to: string }[]>([]);
/** Another server's address being typed. */
const other = ref(false);
const typed = ref('');
const error = ref('');
const sending = ref(false);

const OTHER = '\u0000other';
const hostOf = (origin: string) => origin.replace(/^https?:\/\//, '');

onMounted(async () => {
  const you = await props.hub.yourSettings.you().catch(() => null);
  known.value = !!you;
  to.value = you?.reportsTo ?? '';
  daily.value = you?.reportsDaily === true;
  const where = await props.hub.thisDevice.reportPlaces().catch(() => null);
  if (!where) return;
  places.value = where.places;
  // Named by the server keeping your identity, where you named none.
  if (!to.value && where.to) to.value = where.to;
});

/** The choices: nowhere, your servers that take reports, where yours go now if it is none of those, another address. */
const choices = computed(() => {
  const now = to.value.trim();
  const listed = places.value.map((p) => ({ value: p.to, label: p.name }));
  const same = (a: string, b: string) => hostOf(a).replace(/\/$/, '') === hostOf(b).replace(/\/$/, '');
  const elsewhere = now && !listed.some((p) => same(p.value, now)) ? [{ value: now, label: hostOf(now) }] : [];
  return [{ value: '', label: S.reports.nowhereChoice }, ...listed, ...elsewhere, { value: OTHER, label: S.reports.otherChoice }];
});
const chosen = computed(() => {
  if (other.value) return OTHER;
  const now = to.value.trim();
  return choices.value.find((c) => c.value !== OTHER && hostOf(c.value).replace(/\/$/, '') === hostOf(now).replace(/\/$/, ''))?.value ?? now;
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
    if (now.reportsTo !== undefined) to.value = now.reportsTo;
    daily.value = now.reportsDaily === true;
    other.value = false;
  } catch (e) {
    error.value = S.reports.failed((e as Error).message);
  }
}

function choose(value: string): void {
  if (value === OTHER) {
    other.value = true;
    typed.value = '';
    return;
  }
  other.value = false;
  void change({ reportsTo: value });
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
        <select :id="`${id}-to`" :value="chosen" data-testid="reports-to" @change="choose(($event.target as HTMLSelectElement).value)">
          <option v-for="c in choices" :key="c.value" :value="c.value">{{ c.label }}</option>
        </select>
        <input
          v-if="other"
          v-model="typed"
          autocomplete="off"
          spellcheck="false"
          maxlength="300"
          :aria-label="S.reports.otherChoice"
          :placeholder="S.reports.toPlaceholder"
          data-testid="reports-other"
          @change="change({ reportsTo: typed.trim() })"
          @keydown.enter.prevent="change({ reportsTo: typed.trim() })"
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
