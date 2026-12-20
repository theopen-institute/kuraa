<script setup lang="ts">
// Settings › You (decision 0064): what is yours alone, kept in this browser.
// Your name, email and colour, saved as each is changed (others see your name
// and colour beside what you type); you on this computer and your devices, with
// their keys kept apart from the rest (YourKeys, 0433: your devices by name, one
// asked act to remove one, signing in again on one removed; the recovery key
// alone since 0078: no trustees, escrow or email checks); and,
// where the shell does not run the host, the host and its access code, used
// as the window closes (pending): half an address would connect nowhere. The rest
// of You stays while a subpanel shows (hidden), so nothing typed there is lost.
// What components are on for you (a format's editing, a feature shown or
// hidden, a feature's settings of yours) is in Settings › Components, in its
// You column (0095).
import { computed, ref, shallowRef, useTemplateRef } from 'vue';
import type { HostApi } from './api.js';
import type { Settings } from './settings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import SettingsForm from './SettingsForm.vue';
import DeviceNameField from './DeviceNameField.vue';
import type { HubApi, YourWorkspace } from './hubApi.js';
import YourKeys from './YourKeys.vue';
import StyleChooser from './StyleChooser.vue';
import LanguageChooser from './LanguageChooser.vue';
import ThemeChooser from './ThemeChooser.vue';
import ThemeEditorMount from './ThemeEditorMount.vue';
import WorkspaceKeysSetting from './WorkspaceKeysSetting.vue';
import YourWorkspacesSetting from './YourWorkspacesSetting.vue';
import YourServersSetting from './YourServersSetting.vue';
import ReportsSetting from './ReportsSetting.vue';
import type { ThemeEditorPanel } from '@kuraa-writer/page-kit';
import type { EditStart } from './theme.js';
import type { DeviceOverrides } from './you.js';
import type { YouPlace } from './settingsWindow.js';

defineProps<{
  api: HostApi;
  /** The hub, for this device's name (0332), where the shell runs it. */
  hub?: HubApi;
  shell: Shell;
  settings: Settings;
  /** Components' theme editors (0212): a theme made or changed, in the chooser's place. */
  themeEditors?: { id: string; panel: ThemeEditorPanel }[];
  /** Your settings set differently on this device (0241), where they are kept in step (0205); else none. */
  here?: DeviceOverrides | null;
  /** Workspaces may be added here: those of yours on your other devices are listed, to copy here (0376). */
  canAdd?: boolean;
  /** Where in your keys to open (0502: a link's): Add a device…, or Sign in here. */
  at?: YouPlace | null;
}>();

/** A theme being made or changed (0212), by a component's editor, in place of the rest of You; the chooser drawn anew after. */
const editing = shallowRef<{ editor: { id: string; panel: ThemeEditorPanel }; start: EditStart } | null>(null);
const chooserKey = ref(0);
function editTheme(editor: { id: string; panel: ThemeEditorPanel }, start: EditStart) {
  editing.value = { editor, start };
}
/** Changes the theme editor cannot keep, and why (0557): Settings' Done says so, and offers to leave without them. */
const themeUnsaved = ref<string | null>(null);
function themeDone() {
  editing.value = null;
  themeUnsaved.value = null;
  chooserKey.value++;
}

/** Your settings changed: those given (the host and access code, or your name, email and colour), the rest as they are. */
const emit = defineEmits<{
  saveSettings: [settings: Partial<Settings>];
  /** One of your workspaces on your other devices, to copy here (0376): the app asks, then copies it. */
  openYours: [w: YourWorkspace];
}>();

/** A subpanel of your keys open (Add a device…), or a server's own view (0647): the rest of You hidden meanwhile, not gone. */
const keysSub = ref(false);
const serverSub = ref(false);
const sub = computed(() => keysSub.value || serverSub.value);
/** This device's name, as its field says (0332): for the line naming where you are signed in (0433). */
const deviceName = ref<string | null>(null);

const connection = useTemplateRef<InstanceType<typeof SettingsForm>>('connection');
/** The host and access code changed here, to use as the window closes (SettingsForm.pending). */
const pending = () => connection.value?.pending() ?? null;
defineExpose({ pending, themeUnsaved });
</script>

<template>
  <div data-testid="settings-you">
    <!-- A theme made or changed (0212): the rest of You hidden meanwhile, not gone, so nothing typed there is lost. -->
    <template v-if="editing">
      <div class="subpanel-head">
        <button type="button" class="subpanel-back" data-testid="subpanel-back" @click="themeDone">{{ S.person.back(S.sections.you) }}</button>
        <h4 data-testid="subpanel-title">{{ editing.editor.panel.label }}</h4>
      </div>
      <!-- Not in a card of the core's: the editor draws its parts as cards of their own (0560, feature-ui's pref-card). -->
      <section class="settings-theme-editor">
        <ThemeEditorMount :editor="editing.editor" :start="editing.start" @done="themeDone" @unsaved="(why) => (themeUnsaved = why)" />
      </section>
    </template>
    <div v-show="!editing" class="settings-you-rest">
    <section v-show="!sub" class="settings-part">
      <SettingsForm :initial="settings" :shell="shell" part="profile" autosave :here="here ?? null" @change="(s) => emit('saveSettings', s)" />
      <!-- This device's name (0332), where this device runs the host: what your devices and workspaces call it. -->
      <DeviceNameField v-if="hub && shell.managesHost && !shell.signedIn" :hub="hub" @named="(n) => (deviceName = n)" />
    </section>
    <!-- The language of the app's words, chosen here for this person alone (0269). -->
    <section v-show="!sub" class="settings-part">
      <LanguageChooser :api="api" />
    </section>
    <!-- The app's colours and fonts, and light or dark, chosen here for this person alone (0196, step 4; 0302). A document's
         fonts are its theme's: changed in the theme editor, not here (0302). -->
    <section v-show="!sub" class="settings-part">
      <ThemeChooser :key="chooserKey" :api="api" :editors="themeEditors" @edit="editTheme" />
      <!-- A style the host's owner added (0212, step 4), where it offers one: CSS, full access. -->
      <StyleChooser :api="api" />
    </section>
    <!-- Your workspaces (0484): their order and keys (0394, 0463), and, beneath, those on your other devices and not here
         (0376): the one place they are offered (0880). -->
    <section v-show="!sub" class="settings-part">
      <WorkspaceKeysSetting :here="here ?? null">
        <template v-if="hub && canAdd" #default>
          <YourWorkspacesSetting :hub="hub" @copy="(w) => emit('openYours', w)" />
        </template>
      </WorkspaceKeysSetting>
    </section>
    <!-- Your servers (0442): paired once, handed your new workspaces; shown, card and all, where your settings are kept here.
         A server's own view (0647) opens in the card's place, the rest of You hidden meanwhile. -->
    <YourServersSetting v-if="hub" :hub="hub" :hidden="keysSub" :open-at="at?.open === 'your-server' ? at : null" @sub="(open) => (serverSub = open)" />
    <!-- You on this computer and your devices, their keys kept apart from the rest (0433): your devices by name, Remove…
         asked and named, Add a device… (a computer, a phone or a browser), Sign out…, and folded recovery, signing in here and the keys. -->
    <div v-show="!serverSub" class="settings-you-keys">
      <YourKeys :api="api" :hub="hub" :shell="shell" :settings="settings" :device-name="deviceName" :at="at ?? null" @sub="(open) => (keysSub = open)" />
    </div>
    <!-- Reports (0936): where reports of what went wrong go, one each day, and Send a report…; where this device runs its hub,
         whose logs a report holds. -->
    <section v-if="hub && shell.managesHost && !shell.signedIn" v-show="!sub" class="settings-part">
      <ReportsSetting :hub="hub" />
    </section>
    <section v-if="!shell.managesHost" v-show="!sub" class="settings-part" data-testid="settings-connection">
      <fieldset class="pref-group">
        <legend>{{ S.preferences.connection }}<HelpTip :text="S.preferences.connectionAbout" :about="S.preferences.connection" /></legend>
        <SettingsForm ref="connection" :initial="settings" :shell="shell" part="connection" deferred />
      </fieldset>
    </section>
    </div>
  </div>
</template>
