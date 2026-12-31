<script setup lang="ts">
// Settings › You › Error logging (0936, 0953): whether a report of what went wrong is sent each day and after a crash,
// and, while it is, where: among your servers that take them (each said so as it was asked how it stands), or another
// server's address; and Send a report… Both settings are yours, on every device of yours (your settings, 0205); where you chose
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
/** Not yet read, whether it keeps any (1121). */
const waiting = ref(true);
/** Where yours go now: your own choice, else the server keeping your identity's; '' for nowhere. */
const to = ref('');
const daily = ref(false);
/** Your servers that take reports, as each said (asked of them: a few seconds). */
const places = ref<{ name: string; to: string }[]>([]);
/** Your other servers, each with whether it answered (1026): listed too, not to be chosen, saying why. */
const without = ref<{ name: string; reached: boolean }[]>([]);
/** Your servers not heard from yet (1026): said in the list, so it is not taken for all there is. */
const asking = ref(true);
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
  waiting.value = false;
  const where = await props.hub.thisDevice.reportPlaces().catch(() => null);
  asking.value = false;
  if (!where) return;
  places.value = where.places;
  without.value = where.without;
  // Named by the server keeping your identity, where you named none.
  if (!to.value && where.to) to.value = where.to;
});

/**
 * The choices, shown while reports are sent by themselves (0953): your servers that take reports, where yours go now if
 * it is none of those, and another address last. No "nowhere": unticking the box is that.
 */
const choices = computed(() => {
  const now = to.value.trim();
  const listed = places.value.map((p) => ({ value: p.to, label: p.name }));
  const same = (a: string, b: string) => hostOf(a).replace(/\/$/, '') === hostOf(b).replace(/\/$/, '');
  const elsewhere = now && !listed.some((p) => same(p.value, now)) ? [{ value: now, label: hostOf(now) }] : [];
  return [...listed, ...elsewhere, { value: OTHER, label: S.reports.otherChoice }];
});
/** Another address is typed where you chose to, or where there is nowhere yet for them to go. */
const typing = computed(() => other.value || !to.value.trim());
const chosen = computed(() => {
  if (typing.value) return OTHER;
  const now = to.value.trim();
  return choices.value.find((c) => c.value !== OTHER && hostOf(c.value).replace(/\/$/, '') === hostOf(now).replace(/\/$/, ''))?.value ?? now;
});

/** Whether a server's address looks like one (the hub says more as it sends). */
const looksRight = (t: string) => !t.trim() || /^(https?:\/\/)?[a-z0-9.-]+(:\d+)?\/?$/i.test(t.trim());

async function change(c: { reportsTo?: string; reportsDaily?: boolean }): Promise<boolean> {
  error.value = '';
  if (c.reportsTo !== undefined && !looksRight(c.reportsTo)) {
    error.value = S.reports.toWrong;
    return false;
  }
  try {
    const now = await props.hub.yourSettings.changeYou(c);
    if (now.reportsTo !== undefined) to.value = now.reportsTo;
    daily.value = now.reportsDaily === true;
    if (c.reportsTo !== undefined) other.value = false;
    return true;
  } catch (e) {
    error.value = S.reports.failed((e as Error).message);
    return false;
  }
}

/**
 * Sent by themselves, or not (0953). Ticked with nowhere chosen yet: to the server keeping your identity (already where
 * they go, unsaved: it may name itself, 0699), else the first of yours that takes them, else another address, typed.
 * Unticked, where they go is kept: Send a report… still sends there.
 */
function setDaily(on: boolean): void {
  if (!on || to.value.trim()) return void change({ reportsDaily: on });
  const first = places.value[0];
  if (first) return void change({ reportsTo: first.to, reportsDaily: true });
  typed.value = '';
  void change({ reportsDaily: true });
}

function choose(value: string): void {
  if (value === OTHER) {
    other.value = true;
    typed.value = '';
    return;
  }
  void change({ reportsTo: value });
}
</script>

<template>
  <fieldset class="pref-group reports-setting" :data-waiting="waiting ? 'whole' : undefined" data-testid="reports">
    <legend>{{ S.reports.legend }}<HelpTip :text="S.reports.about" :about="S.reports.legend" /></legend>
    <template v-if="known">
      <label class="check">
        <input :checked="daily" type="checkbox" data-testid="reports-daily" @change="setDaily(($event.target as HTMLInputElement).checked)">
        {{ S.reports.daily }}
      </label>
      <!-- Where they go, only while they are sent by themselves (0953): Other… last, its address typed beneath. -->
      <div v-if="daily" class="field you-setting">
        <div class="field-head">
          <label :for="`${id}-to`">{{ S.reports.to }}</label>
        </div>
        <select :id="`${id}-to`" :value="chosen" data-testid="reports-to" @change="choose(($event.target as HTMLSelectElement).value)">
          <option v-for="c in choices" :key="c.value" :value="c.value">{{ c.label }}</option>
          <option v-if="asking" disabled value="">{{ S.reports.asking }}</option>
          <option v-for="(s, i) in without" :key="i" disabled value="">{{ s.reached ? S.reports.takesNone(s.name) : S.reports.notReached(s.name) }}</option>
        </select>
        <input
          v-if="typing"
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
    </template>
    <div>
      <button type="button" data-testid="reports-open" @click="sending = true">{{ S.reports.open }}</button>
    </div>
    <div v-if="error" class="components-error" role="alert">{{ error }}</div>
    <SendReportDialog v-if="sending" :hub="hub" @done="sending = false" />
  </fieldset>
</template>
