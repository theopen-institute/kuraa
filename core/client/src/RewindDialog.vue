<script setup lang="ts">
// Go back to an earlier point… (1020): who is in the workspace, and what they may do, as it was at a point its owner
// chooses, on their device that confirms the changes. Each point says when, how many changes made since count for
// nothing then, and who is in no longer or in again by it. Opened from People.
import { onMounted, ref } from 'vue';
import type { RewindPoints } from '@kuraa-writer/core-routes';
import type { HostApi } from './api.js';
import { time } from './labels.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{ api: HostApi }>();
const emit = defineEmits<{ close: []; done: [] }>();

const list = ref<RewindPoints | null>(null);
const chosen = ref<number | null>(null);
const busy = ref(false);
const error = ref('');

onMounted(async () => {
  try {
    list.value = await props.api.rewindPoints();
  } catch (e) {
    error.value = (e as Error).message;
  }
});

async function goBack(): Promise<void> {
  const point = chosen.value === null ? undefined : list.value?.points[chosen.value];
  if (!point || !list.value?.under) return;
  busy.value = true;
  error.value = '';
  try {
    await props.api.rewind(point.from, list.value.under);
    emit('done');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog labelledby="rewind-title" @escape="emit('close')" @backdrop="emit('close')">
    <form class="modal rewind" data-testid="rewind" @submit.prevent="goBack">
      <h2 id="rewind-title">{{ S.devices.goBackTitle }}<HelpTip :text="S.devices.goBackAbout" :about="S.devices.goBackTitle" /></h2>
      <p v-if="list && !list.here" class="naming-hint" data-testid="rewind-not-here">{{ S.devices.goBackNotHere }}</p>
      <p v-else-if="list && !list.points.length" class="naming-hint" data-testid="rewind-none">{{ S.devices.goBackNone }}</p>
      <div v-else-if="list" class="rewind-points" role="radiogroup" aria-labelledby="rewind-title">
        <label v-for="(p, i) in list.points" :key="String(p.from)" class="rewind-point" :data-testid="`rewind-point:${i}`">
          <input v-model="chosen" type="radio" name="rewind-point" :value="i" />
          <span>
            <strong>{{ time(new Date(p.at).toISOString()) }}</strong>
            <span v-if="p.undone !== undefined"> · {{ S.devices.goBackUndone(p.undone) }}</span>
            <br />
            <span v-if="p.out.length">{{ S.devices.goBackOut(p.out.join(', ')) }} </span>
            <span v-if="p.back.length">{{ S.devices.goBackIn(p.back.join(', ')) }}</span>
            <span v-if="!p.out.length && !p.back.length">{{ S.devices.goBackSame }}</span>
          </span>
        </label>
      </div>
      <p v-if="error" class="naming-error" role="alert" data-testid="rewind-error">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" @click="emit('close')">{{ S.common.cancel }}</button>
        <button v-if="list?.here && list.points.length" type="submit" class="danger" :disabled="busy || chosen === null" data-testid="rewind-go">{{ S.devices.goBackButton }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.rewind-points {
  display: flex;
  flex-direction: column;
  gap: 0.6em;
  max-height: 50vh;
  overflow-y: auto;
}
.rewind-point {
  display: flex;
  gap: 0.6em;
  align-items: baseline;
}
</style>
