<script setup lang="ts">
// Settings on their own, before a host is known or a name is set. The first
// time, it is a short welcome: what to call you (and your email and colour),
// with the host's address and access code only if the link did not bring
// them. The menu has the same form. Where this device runs the host, what to
// call the device too (0332), suggested from your name. Where the host keeps
// your identity (0047), the welcome offers signing in from another device of
// yours instead (0386): your name and settings come from it. Where the device keeps others too (0402: someone signed
// out), they are offered last, as a fallback. Those ways in are a part of the welcome of their own (0854), reached by
// I already use Kuraa beneath Start writing, each said plainly. Choosing yourself signs you in again, as you left it.
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import type { HostApi } from './api.js';
import type { HubApi, PersonHere, YourWorkspace } from './hubApi.js';
import { switchPerson } from './people.js';
import { personShellFor } from './hostPerson.js';
import type { Settings } from './settings.js';
import type { PersonShell, Shell } from './shell.js';
import { S } from './strings.js';
import ModalDialog from './ModalDialog.vue';
import SettingsForm from './SettingsForm.vue';
import SubpanelLink from './SubpanelLink.vue';
import WelcomeSignIn from './WelcomeSignIn.vue';

const props = defineProps<{
  initial: Settings;
  shell: Shell;
  cancellable: boolean;
  api?: HostApi;
  hub?: HubApi;
  /** A server a sign-in link names (0642, 0643): the welcome signs in there. */
  accountServer?: string | null;
}>();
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
 * host already known, whose person is the page's; not a server device signed in from a browser, whose identity is the server's
 * business (0170).
 */
const person = shallowRef<PersonShell | null>(null);
/**
 * Signing in from another device, or by a server's account (0640), in place of the welcome's questions; by an account
 * at once, where a link named a server (0642).
 */
const signingIn = ref<'device' | 'account' | 'recovery' | null>(props.accountServer ? 'account' : null);
watch(() => props.accountServer, (g) => {
  if (g) signingIn.value = 'account';
});
/**
 * The welcome's two parts (0854): making your identity here, the first; or the ways in for someone who already uses
 * Kuraa, each said plainly, reached beneath Start writing.
 */
const existing = ref(!!props.accountServer);
/** The others kept on this device (0402), by name: whoever is using it may be one of them. */
const others = shallowRef<(PersonHere & { name: string })[]>([]);
/** The one chosen, while their hub starts in this one's place. */
const switching = shallowRef<(PersonHere & { name: string }) | null>(null);
const switchError = ref<string | null>(null);
/** Your recovery key made here and on this device only (0577): said in the welcome too, where you start. */
const recoveryOnlyHere = ref(false);
onMounted(async () => {
  if (!welcome.value || part.value !== 'profile' || props.shell.signedIn || !props.api || !props.hub) return;
  const [p, here] = await Promise.all([personShellFor(props.api), props.hub.peopleHere.people().catch(() => null)]);
  person.value = p;
  void p?.get().then((i) => (recoveryOnlyHere.value = i.identity?.recovery === 'here'), () => undefined);
  // Anyone but whoever is in this window: someone signed in beside them too (0479). In a window beside the others'
  // (someone new's, step 5), not those signed in already: they have windows of their own.
  others.value = (here?.people ?? []).filter((x): x is PersonHere & { name: string } => !!x.name && x.folder !== here?.signedIn && !(here?.alongside && x.signedIn));
});

async function choose(p: PersonHere & { name: string }) {
  if (switching.value || !props.hub) return;
  switching.value = p;
  switchError.value = null;
  try {
    await switchPerson(props.hub, p.folder);
  } catch (e) {
    switchError.value = (e as Error).message;
    switching.value = null;
  }
}

/** Forgetting someone whose keys were deleted: asked first, and again, naming them, where their work is only here. */
const forgetting = shallowRef<{ person: PersonHere & { name: string }; onlyHere: string[] | null } | null>(null);

async function forget(force: boolean) {
  const f = forgetting.value;
  if (!f || !props.hub) return;
  switchError.value = null;
  try {
    const refused = await props.hub.peopleHere.forgetPerson(f.person.folder, force);
    if (refused) {
      forgetting.value = { person: f.person, onlyHere: refused.onlyHere.map((w) => w.name) };
      return;
    }
    others.value = others.value.filter((x) => x.folder !== f.person.folder);
    forgetting.value = null;
  } catch (e) {
    switchError.value = (e as Error).message;
  }
}

function onEscape() {
  if (props.cancellable) emit('cancel');
}
</script>

<template>
  <ModalDialog labelledby="settings-title" @escape="onEscape">
    <div class="modal settings-dialog" data-testid="settings">
      <template v-if="welcome">
        <h2 id="settings-title">{{ S.settings.welcome }}</h2>
        <template v-if="!signingIn && !existing">
          <!-- What Kuraa is where this device keeps your work (0640): no one else to be asking. -->
          <p v-if="shell.managesHost" class="muted" data-testid="welcome-about">{{ S.settings.welcomeAbout }}</p>
          <p v-if="recoveryOnlyHere" class="muted" data-testid="welcome-recovery">{{ S.settings.welcomeRecovery }}</p>
          <p class="welcome-question">{{ S.settings.welcomeYou }}</p>
        </template>
      </template>
      <h2 v-else id="settings-title">{{ S.settings.title }}</h2>
      <WelcomeSignIn
        v-if="signingIn && person && hub"
        :person="person"
        :hub="hub"
        :initial="initial"
        :ask-device="askDevice"
        :way="signingIn"
        :at="accountServer ?? null"
        @save="(s, device, workspaces) => emit('save', s, device, workspaces)"
        @back="signingIn = null"
      />
      <!-- Someone who already uses Kuraa (0854): the ways in, each said plainly, and back to making an identity here. -->
      <template v-else-if="welcome && existing">
        <p class="welcome-question">{{ S.settings.existingQuestion }}</p>
        <p class="muted">{{ S.settings.existingHow }}</p>
        <SubpanelLink
          v-if="person"
          class="welcome-other-device"
          :title="S.settings.haveKuraa"
          :about="S.settings.haveKuraaAbout"
          testid="welcome-other-device"
          @open="signingIn = 'device'"
        />
        <!-- A server's account (0611, 0620), signed in to or made: a way of its own, as anyone may make one (0640). -->
        <SubpanelLink
          v-if="person?.account"
          class="welcome-other-device"
          :title="S.settings.useServer"
          :about="S.settings.useServerAbout"
          testid="welcome-server-account"
          @open="signingIn = 'account'"
        />
        <!-- Others kept on this device (0402), each signed in again by choosing them: last, a fallback. -->
        <fieldset v-if="others.length" class="pref-group who-is" data-testid="who-is">
          <legend>{{ S.onDevice.whoIs }}</legend>
          <p class="muted">{{ S.onDevice.whoIsAbout }}</p>
          <div class="menu-actions">
            <span v-for="p in others" :key="p.folder" class="who-is-person">
              <button type="button" :disabled="!!switching || !!forgetting" :data-testid="`who-is:${p.name}`" @click="choose(p)">
                {{ switching?.folder === p.folder ? S.onDevice.switching(p.name) : p.name }}
                <span v-if="!p.keys" class="muted">({{ S.onDevice.keysGone }})</span>
              </button>
              <!-- Their keys deleted from this device: theirs to sign in to again, or forgotten here (0402, step 3). -->
              <button v-if="!p.keys" type="button" class="link" :disabled="!!switching || !!forgetting" :data-testid="`who-is-forget:${p.name}`" @click="forgetting = { person: p, onlyHere: null }">{{ S.onDevice.forget }}</button>
            </span>
          </div>
          <div v-if="forgetting" class="who-is-forget" role="alert" data-testid="who-is-forgetting">
            <p class="menu-facts">{{ forgetting.onlyHere ? S.onDevice.forgetOnlyHere(forgetting.onlyHere) : S.onDevice.forgetAsk(forgetting.person.name) }}</p>
            <div class="menu-actions">
              <button type="button" @click="forgetting = null">{{ S.common.cancel }}</button>
              <button type="button" class="danger" data-testid="who-is-forget-confirm" @click="forget(!!forgetting.onlyHere)">{{ forgetting.onlyHere ? S.onDevice.forgetAnyway : S.onDevice.forget }}</button>
            </div>
          </div>
          <p v-if="switchError" class="menu-facts person-error" role="status">{{ switchError }}</p>
        </fieldset>
        <!-- Your recovery key alone (0806, step 3): every other device of yours lost, your servers give back the rest. Not
             one of the ways in, as if a convenience (1002): a line of its own, for when nothing else is left. -->
        <p v-if="person && shell.managesHost" class="muted welcome-lost" data-testid="welcome-lost">
          {{ S.settings.lostEveryDevice }}
          <button type="button" class="link" data-testid="welcome-recovery-key" @click="signingIn = 'recovery'">{{ S.settings.haveRecoveryKey }}</button>
        </p>
        <div class="modal-actions">
          <button type="button" data-testid="welcome-new" @click="existing = false">{{ S.settings.newHere }}</button>
        </div>
      </template>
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
        <!-- Beneath Start writing, for someone who already uses Kuraa (0854): the ways in, on a part of their own. -->
        <SubpanelLink
          v-if="welcome && (person || others.length)"
          class="welcome-other-device"
          :title="S.settings.existing"
          :about="S.settings.existingAbout"
          testid="welcome-existing"
          @open="existing = true"
        />
      </template>
    </div>
  </ModalDialog>
</template>
