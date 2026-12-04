<script setup lang="ts">
// Settings on their own, before a host is known or a name is set. The first
// time, it is a short welcome: what to call you (and your email and colour),
// with the host's address and access code only if the link did not bring
// them. The menu has the same form. Where this device runs the host, what to
// call the device too (0332), suggested from your name. Where the host keeps
// your identity (0047), the welcome offers signing in from another device of
// yours instead (0386): your name and settings come from it.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { HostApi } from './api.js';
import type { HubApi, YourWorkspace } from './hubApi.js';
import { personShellFor } from './hostPerson.js';
import type { Settings } from './settings.js';
import type { PersonShell, Shell } from './shell.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';
import SettingsForm from './SettingsForm.vue';
import SubpanelLink from './SubpanelLink.vue';
import WelcomeSignIn from './WelcomeSignIn.vue';

const props = defineProps<{ initial: Settings; shell: Shell; cancellable: boolean; api?: HostApi; hub?: HubApi }>();
/** `workspaces`: your workspaces on your other devices, ticked as the welcome signed you in, to copy here (0387). */
const emit = defineEmits<{ save: [settings: Settings, deviceName?: string, workspaces?: YourWorkspace[]]; cancel: [] }>();

/** The first time: nothing to cancel back to. */
const welcome = computed(() => !props.cancellable);
/** Ask for the host only where the shell does not supply it and nothing brought it. */
const part = computed(() => (props.shell.managesHost || (props.initial.hostUrl && props.initial.token) ? 'profile' : 'all'));
/** This device's name asked too, where it runs the host (0332). */
const askDevice = computed(() => welcome.value && props.shell.managesHost && !props.shell.signedIn);

/**
 * You on this computer, through the host (0047), where the welcome can sign you in from another device (0386): a
 * host already known, whose person is the page's; not a seat signed in from a browser, whose identity is the server's
 * business (0170).
 */
const person = shallowRef<PersonShell | null>(null);
/** Signing in from another device, in place of the welcome's questions. */
const signingIn = ref(false);
onMounted(async () => {
  if (!welcome.value || part.value !== 'profile' || props.shell.signedIn || !props.api || !props.hub) return;
  person.value = await personShellFor(props.api);
});

function onEscape() {
  if (props.cancellable) emit('cancel');
}
</script>

<template>
  <ModalDialog labelledby="settings-title" @escape="onEscape">
    <div class="modal settings-dialog" data-testid="settings">
      <template v-if="welcome">
        <h2 id="settings-title">{{ S.settings.welcome }}</h2>
        <template v-if="!signingIn">
          <p class="welcome-question">{{ S.settings.welcomeQuestion }}</p>
          <p class="muted">{{ S.settings.welcomeAbout }}</p>
        </template>
      </template>
      <h2 v-else id="settings-title">{{ S.settings.title }}</h2>
      <WelcomeSignIn
        v-if="signingIn && person && hub"
        :person="person"
        :hub="hub"
        :initial="initial"
        :ask-device="askDevice"
        @save="(s, device, workspaces) => emit('save', s, device, workspaces)"
        @back="signingIn = false"
      />
      <template v-else>
        <SettingsForm
          :initial="initial"
          :shell="shell"
          :part="welcome ? part : 'all'"
          :cancellable="cancellable"
          :submit-label="welcome ? S.settings.start : undefined"
          :ask-device="askDevice"
          auto-focus
          @save="(s, device) => emit('save', s, device)"
          @cancel="emit('cancel')"
        />
        <SubpanelLink
          v-if="person"
          class="welcome-other-device"
          :title="S.settings.haveKuraa"
          :about="S.settings.haveKuraaAbout"
          testid="welcome-other-device"
          @open="signingIn = true"
        />
      </template>
    </div>
  </ModalDialog>
</template>
