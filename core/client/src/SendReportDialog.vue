<script setup lang="ts">
// Send a report… (0936): what happened, in its person's words if they give any, with this device's logs and what the page
// said on its console, sent sealed to where Settings › You › Error logging says; or saved as a file, to read and send as they
// choose. Opened from the Help menu and from that card.
import { onMounted, ref } from 'vue';
import type { HubApi } from './hubApi.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import { usePlatform, webSave } from './webPlatform.js';
import { pageConsole } from './pageConsole.js';
import HelpTip from './HelpTip.vue';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{ hub: HubApi }>();
const emit = defineEmits<{ done: [] }>();
const platform = usePlatform();

const what = ref('');
/** Where reports go (your settings' `reportsTo`): none, only saved. */
const to = ref('');
const busy = ref(false);
const error = ref('');
/** Sent: where, and the id it was kept by. */
const sent = ref<{ to: string; id: string } | null>(null);

onMounted(async () => {
  to.value = (await props.hub.yourSettings.you().catch(() => null))?.reportsTo?.trim() ?? '';
  // Where none is yours, the server keeping your identity may name itself (0699).
  if (!to.value) to.value = (await props.hub.thisDevice.reportPlaces().catch(() => null))?.to ?? '';
});

const asked = () => ({ ...(what.value.trim() ? { what: what.value.trim() } : {}), console: pageConsole() });

async function send(): Promise<void> {
  busy.value = true;
  error.value = '';
  try {
    sent.value = await props.hub.thisDevice.sendReport(asked());
  } catch (e) {
    error.value = S.reports.notSent((e as Error).message);
  } finally {
    busy.value = false;
  }
}

async function save(): Promise<void> {
  busy.value = true;
  error.value = '';
  try {
    const data = await props.hub.thisDevice.reportFile(asked());
    const name = `kuraa-report-${new Date().toISOString().slice(0, 10)}.json`;
    await (platform().get('save') ?? webSave).save({ name, type: 'application/json', data });
  } catch (e) {
    error.value = S.reports.notSaved((e as Error).message);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog labelledby="report-title" @escape="emit('done')" @backdrop="emit('done')">
    <form class="modal send-report" data-testid="send-report" @submit.prevent="send">
      <h2 id="report-title">{{ S.reports.title }}<HelpTip :text="S.reports.holds" :about="S.reports.title" /></h2>
      <template v-if="sent">
        <p class="send-report-sent" data-testid="report-sent">{{ S.reports.sent(sent.to, sent.id) }}</p>
        <div class="modal-actions">
          <button type="button" class="primary" @click="emit('done')">{{ S.common.done }}</button>
        </div>
      </template>
      <template v-else>
        <label class="send-report-what">
          <span>{{ S.reports.what }}</span>
          <textarea v-model="what" v-focus rows="4" maxlength="2000" data-testid="report-what" />
        </label>
        <p v-if="!to" class="naming-hint">{{ S.reports.nowhere }}</p>
        <p v-if="error" class="naming-error" role="alert" data-testid="report-error">{{ error }}</p>
        <div class="modal-actions">
          <button type="button" @click="emit('done')">{{ S.common.cancel }}</button>
          <button type="button" :disabled="busy" data-testid="report-save" @click="save">{{ S.reports.save }}</button>
          <button v-if="to" type="submit" class="primary" :disabled="busy" data-testid="report-send">{{ S.reports.send }}</button>
        </div>
      </template>
    </form>
  </ModalDialog>
</template>
