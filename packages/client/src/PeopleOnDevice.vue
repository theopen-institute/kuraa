<script setup lang="ts">
// Several people signed in at once on this device (0479, step 5), in Settings › You beside Sign out… (0402): everyone
// signed in, where several are, you said and each other shown when chosen (their window brought forward on a computer,
// their page in this window on a phone); Sign in to another account…, signing in someone kept here or someone new beside you.
// Here and in the app's People menu, not in the header's menu, which picks workspaces alone. Where the app has neither
// a window for each person nor switches its one (a browser), only Sign out….
import { computed, ref } from 'vue';
import type { HubApi, PeopleHere, PersonPage } from './hubApi.js';
import { peopleBeside, showPerson, signedInBeside } from './peopleSignedIn.js';
import { S } from './strings.js';
import SignInBeside from './SignInBeside.vue';

const props = defineProps<{ hub: HubApi; here: PeopleHere }>();
/** `signOut`: Sign out… pressed; `changed`: someone signed in beside, for who is signed in to be asked again. */
const emit = defineEmits<{ signOut: []; changed: [] }>();

const beside = computed(() => peopleBeside(props.here));
// Someone new who has not yet said who they are is no one yet (0675): left out, their window (or the Accounts menu) theirs.
const signed = computed(() => (beside.value ? props.here.people.filter((p) => p.signedIn && (p.name || p.folder === props.here.signedIn)) : []));
const nameOf = (p: { name?: string | null }) => p.name ?? S.onDevice.someone;
const signingIn = ref(false);
const error = ref<string | null>(null);

async function show(folder: string) {
  error.value = null;
  await showPerson(props.hub, props.here, folder).catch((e: Error) => (error.value = e.message));
}
function started(page: PersonPage) {
  signingIn.value = false;
  if (!signedInBeside(props.here, page)) emit('changed');
}
</script>

<template>
  <div class="people-on-device">
    <ul v-if="signed.length > 1" class="people-signed-in" :aria-label="S.onDevice.signedInHere" data-testid="people-signed-in">
      <li v-for="p in signed" :key="p.folder" :data-testid="`person-here:${nameOf(p)}`">
        <span class="people-name">{{ nameOf(p) }}</span>
        <span v-if="p.folder === here.signedIn" class="device-tag">{{ S.onDevice.you }}</span>
        <button v-else type="button" class="people-show" :title="here.switches ? S.onDevice.switchTitle(nameOf(p)) : S.onDevice.showTitle(nameOf(p))" @click="show(p.folder)">{{ S.onDevice.show }}</button>
      </li>
    </ul>
    <p v-if="error" class="menu-facts person-error" role="status">{{ error }}</p>
    <div class="menu-actions">
      <button v-if="beside" type="button" :title="S.onDevice.signInSomeoneTitle" data-testid="people-sign-in" @click="signingIn = true">{{ S.onDevice.signInSomeone }}</button>
      <button type="button" :title="S.onDevice.signOutTitle" data-testid="device-sign-out" @click="emit('signOut')">{{ S.onDevice.signOut }}</button>
    </div>
    <SignInBeside v-if="signingIn" :hub="hub" :here="here" @done="started" @cancel="signingIn = false" />
  </div>
</template>

<style scoped>
.people-signed-in { list-style: none; margin: 0 0 var(--sp-8); padding: 0; }
.people-signed-in li { display: flex; align-items: baseline; gap: var(--sp-8); padding: var(--sp-6) 0; border-bottom: 1px solid var(--border); }
.people-signed-in li:last-child { border-bottom: none; }
.people-name { font-weight: 600; }
.people-show { margin-left: auto; }
</style>
