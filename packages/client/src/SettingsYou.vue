<script setup lang="ts">
// Settings › You (decisions 0064, 0433): your preferences, apart from your account (Settings › Account: who you are,
// on which devices). Profile: your name, email and colour, saved as each is changed (others see your name and colour
// beside what you type). Appearance: the app's language (0269), theme and style (0196, 0212, 0302). Typing: smart
// punctuation (0274) and workspace keys (0394). A theme being made or changed takes the rest's place, which stays
// hidden meanwhile, so nothing typed there is lost. What components are on for you is in Settings › Components, in its
// You column (0095); your workspaces on your other devices, in the workspaces' menu (0376); the host and access code,
// where the shell runs none, in Settings › This device.
import { ref, shallowRef } from 'vue';
import type { HostApi } from './api.js';
import type { Settings } from './settings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import SettingsForm from './SettingsForm.vue';
import StyleChooser from './StyleChooser.vue';
import LanguageChooser from './LanguageChooser.vue';
import ThemeChooser from './ThemeChooser.vue';
import ThemeEditorMount from './ThemeEditorMount.vue';
import WorkspaceKeysSetting from './WorkspaceKeysSetting.vue';
import type { ThemeEditorPanel } from '@kuraa-writer/feature-kit/client';
import type { EditStart } from './theme.js';
import type { DeviceOverrides } from './you.js';
import { keepSmartPunctuation, smartPunctuationOn } from './smartPunctuation.js';

defineProps<{
  api: HostApi;
  shell: Shell;
  settings: Settings;
  /** Components' theme editors (0212): a theme made or changed, in the chooser's place. */
  themeEditors?: { id: string; panel: ThemeEditorPanel }[];
  /** Your settings set differently on this device (0241), where they are kept in step (0205); else none. */
  here?: DeviceOverrides | null;
}>();

/** A theme being made or changed (0212), by a component's editor, in place of the rest of You; the chooser drawn anew after. */
const editing = shallowRef<{ editor: { id: string; panel: ThemeEditorPanel }; start: EditStart } | null>(null);
const chooserKey = ref(0);
function editTheme(editor: { id: string; panel: ThemeEditorPanel }, start: EditStart) {
  editing.value = { editor, start };
}
function themeDone() {
  editing.value = null;
  chooserKey.value++;
}
/** Smart punctuation (0274), kept as it is changed. */
const smart = ref(smartPunctuationOn());
function setSmart(on: boolean) {
  smart.value = on;
  keepSmartPunctuation(on);
}

/** Your settings changed: those given (your name, email and colour), the rest as they are. */
const emit = defineEmits<{ saveSettings: [settings: Partial<Settings>] }>();
</script>

<template>
  <div data-testid="settings-you">
    <!-- A theme made or changed (0212): the rest of You hidden meanwhile, not gone, so nothing typed there is lost. -->
    <template v-if="editing">
      <div class="subpanel-head">
        <button type="button" class="subpanel-back" data-testid="subpanel-back" @click="themeDone">{{ S.person.back(S.sections.you) }}</button>
        <h4 data-testid="subpanel-title">{{ editing.editor.panel.label }}</h4>
      </div>
      <section class="settings-part">
        <ThemeEditorMount :editor="editing.editor" :start="editing.start" @done="themeDone" />
      </section>
    </template>
    <div v-show="!editing" class="settings-you-rest">
      <!-- Profile. -->
      <section class="settings-part">
        <SettingsForm :initial="settings" :shell="shell" part="profile" autosave :here="here ?? null" @change="(s) => emit('saveSettings', s)" />
      </section>
      <!-- Appearance: the language of the app's words (0269), its colours and fonts, light or dark (0196, step 4; 0302), and a
           style the host's owner added (0212, step 4). A document's fonts are its theme's (0302). -->
      <section class="settings-part">
        <LanguageChooser :api="api" />
      </section>
      <section class="settings-part">
        <ThemeChooser :key="chooserKey" :api="api" :editors="themeEditors" @edit="editTheme" />
        <StyleChooser :api="api" />
      </section>
      <!-- Typing: smart punctuation (0274, step 4), and workspace keys (0394). -->
      <section class="settings-part">
        <fieldset class="pref-group" data-testid="settings-typing">
          <legend>{{ S.smart.legend }}</legend>
          <label class="check">
            <input type="checkbox" :checked="smart" data-testid="smart-punctuation" @change="setSmart(($event.target as HTMLInputElement).checked)" />
            <span>{{ S.smart.label }}</span>
            <HelpTip :text="S.smart.about" :about="S.smart.label" />
          </label>
        </fieldset>
      </section>
      <section class="settings-part">
        <WorkspaceKeysSetting :here="here ?? null" />
      </section>
    </div>
  </div>
</template>
