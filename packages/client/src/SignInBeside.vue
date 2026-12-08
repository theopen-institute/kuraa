<script setup lang="ts">
// Sign in to another account… (0479, step 5): someone kept on this device, or someone new, signed in beside whoever is here,
// in a window of their own (the app opens it as their hub starts). Nobody here is signed out.
import { computed, ref } from 'vue';
import type { HubApi, PeopleHere, PersonPage } from './hubApi.js';
import { mayJoin } from './peopleSignedIn.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{ hub: HubApi; here: PeopleHere | null }>();
/** `done`: their hub's page, which a phone's one window shows (step 6). */
const emit = defineEmits<{ done: [page: PersonPage]; cancel: [] }>();

const kept = computed(() => mayJoin(props.here));
/** The one being signed in (`''` someone new), while their hub starts. */
const busy = ref<string | null>(null);
const error = ref<string | null>(null);

async function signIn(folder: string | null) {
  if (busy.value !== null) return;
  busy.value = folder ?? '';
  error.value = null;
  try {
    emit('done', folder === null ? await props.hub.signInNew() : await props.hub.signInAlso(folder));
  } catch (e) {
    error.value = S.onDevice.signInFailed((e as Error).message);
    busy.value = null;
  }
}
</script>

<template>
  <ModalDialog labelledby="sign-in-beside-title" @escape="emit('cancel')" @backdrop="emit('cancel')">
    <div class="modal" data-testid="sign-in-beside">
      <h2 id="sign-in-beside-title">{{ S.onDevice.signInSomeoneHeading }}</h2>
      <p class="menu-facts">{{ S.onDevice.signInSomeoneAbout }}</p>
      <div class="menu-actions">
        <button v-for="p in kept" :key="p.folder" type="button" :disabled="busy !== null" :data-testid="`sign-in-beside:${p.name}`" @click="signIn(p.folder)">
          {{ busy === p.folder ? S.onDevice.signingInSomeone : p.name }}
        </button>
        <button type="button" :disabled="busy !== null" :title="S.onDevice.someoneNewAbout" data-testid="sign-in-beside-new" @click="signIn(null)">
          {{ busy === '' ? S.onDevice.signingInSomeone : S.onDevice.someoneNew }}
        </button>
      </div>
      <p v-if="error" class="menu-facts person-error" role="alert">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" @click="emit('cancel')">{{ S.common.cancel }}</button>
      </div>
    </div>
  </ModalDialog>
</template>
