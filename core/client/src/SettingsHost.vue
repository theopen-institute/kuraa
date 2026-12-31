<script setup lang="ts">
// Settings › Host (decisions 0064, 0083, 0084): how the host program itself
// works, for everyone using it and every workspace on it: battery and data,
// updates, other computers, new workspaces, saving, disk use. Its owner's to
// change (0047), the ones most people need in view and the others under
// Advanced; a setting a flag overrides says so. The core's settings alone
// (1007): a component's, running code's and rendering's among them, are on its
// page in Settings › Components.
//
// The owner's changes, here and in Components (one form, hostSettings.ts), are
// applied once, as the window closes: every workspace reopens (writing and
// committing first), then the page reloads; a value that is wrong is refused,
// saying what (0063).
import { shallowRef } from 'vue';
import type { HostApi, HubApi } from './api.js';
import type { NamedStyle } from '@kuraa-writer/theme-kit';
import type { Shell } from './shell.js';
import { FLAGS, type HostSettingsForm } from './hostSettings.js';
import { S } from './strings.js';
import { useFolderChoice } from './folderChoice.js';
import { useForApi } from './forApi.js';
import ErrorBanner from './ErrorBanner.vue';
import FolderPicker from './FolderPicker.vue';
import HelpTip from './HelpTip.vue';
import SettingsDiskUse from './SettingsDiskUse.vue';
import SettingsPastVersions from './SettingsPastVersions.vue';
import SettingsUpdateLooks from './SettingsUpdateLooks.vue';
import { useBudget } from './budget.js';
import { linksAllowed, setLinksAllowed } from './appLinks.js';
import { usePlatform } from './webPlatform.js';
import { isMac } from './keys.js';
import type { SaveChoice, SaveChoices } from '@kuraa-writer/page-kit';

/** What this device saves (0389), changed here at once. */
const budget = useBudget();
/** A Mac or an iPhone, whose system names the modes that save (0895). */
const apple = isMac();
// Links from other apps (0391, step 2): whether those that change something are asked about, on this device. Here only
// where one's question was answered Don't ask again, to take that back (1015): before it, nothing here says what it is for.
const platform = usePlatform();
const linksWereFree = linksAllowed();
const linksFree = shallowRef(linksAllowed());
function allowLinks(allowed: boolean) {
  setLinksAllowed(allowed);
  linksFree.value = linksAllowed();
}
const savingError = shallowRef('');
function chooseSaving(key: keyof SaveChoices, value: SaveChoice) {
  savingError.value = '';
  budget.choose({ [key]: value }).catch((e: Error) => (savingError.value = S.preferences.savingFailed(e.message)));
}

const props = defineProps<{
  hub: HubApi;
  /** The open workspace's host. */
  api: HostApi;
  shell: Shell;
  /** The host's settings, as its owner changes them (shared with Settings › Components). */
  form: HostSettingsForm;
  /** Its settings may be changed here (its owner, decision 0047). */
  canChangeSettings: boolean;
  /** Why they cannot be, if they cannot. */
  ownerOff: string | null;
}>();
const { view, loadError, f, editable, flagged } = props.form;

/** The styles its owner added (0212, step 4), to say what they may do. */
const { value: styles } = useForApi<NamedStyle[]>('styles', () => props.api, (api) => api.styles(), () => []);

const emit = defineEmits<{
  /** A workspace was put on the list (1068). */
  listed: [];
}>();

/** Where a history whose folder is gone (1068), or a workspace deleted (1131), is put back, asked in the page's picker: from where it was, if known, till answered. */
const placing = shallowRef<{ name: string; start: string; answer: (path: string | null) => void } | null>(null);
async function choosePlace(name: string, was: string | null): Promise<string | null | undefined> {
  // Kept in one place here (a phone's): put there.
  if (view.value?.workspacesFixed) return undefined;
  const folder = props.shell.platform?.get('pick')?.folder;
  if (folder) return folder('workspaces');
  return new Promise((resolve) => {
    placing.value = {
      name, start: (was ?? '').replace(/[\\/][^\\/]*$/, ''),
      answer: (path) => {
        placing.value = null;
        resolve(path);
      },
    };
  });
}

/** Choosing where new workspaces go. */
const folder = useFolderChoice(props.form, () => props.shell, 'workspaces');
</script>

<template>
  <div class="settings-host">
    <form :data-testid="canChangeSettings ? 'preferences' : undefined" novalidate @submit.prevent>
      <div class="settings-cards" data-testid="host-settings">
        <p v-if="!canChangeSettings" class="pref-note" data-testid="settings-owner-off">{{ ownerOff ?? S.preferences.notYours }}</p>
        <!-- Styles its owner added (0212, step 4): full access, said plainly, to its owner and everyone else. -->
        <fieldset v-if="styles.length" class="settings-part pref-group" data-testid="host-styles">
          <legend>{{ S.style.hostLegend }}<HelpTip :text="canChangeSettings ? S.style.hostOwner : S.style.hostOthers" :about="S.style.hostLegend" /></legend>
          <ul class="host-allows">
            <li v-for="s in styles" :key="s.id" :data-testid="`host-style-${s.id}`">{{ s.label }}</li>
          </ul>
        </fieldset>
        <template v-if="canChangeSettings">
          <ErrorBanner v-if="loadError" :error="loadError" inline />
          <p v-if="!view && !loadError" class="muted" data-waiting>{{ S.common.loading }}</p>
        </template>
        <!-- What this device saves (0389): kept at once by its hub, apart from the settings that open workspaces again. -->
        <fieldset v-if="budget.choices()" class="settings-part pref-group" data-testid="pref-battery-data">
          <legend>{{ S.preferences.batteryAndData }}<HelpTip :text="S.preferences.batteryAndDataHint" :about="S.preferences.batteryAndData" /></legend>
          <div v-for="key in (['saveBattery', 'saveData'] as const)" :key="key" class="pref-run-for">
            <label :for="`pref-${key}`" class="pref-note">{{ S.preferences[key] }}</label>
            <select :id="`pref-${key}`" :value="budget.choices()![key]" :data-testid="`pref-${key}`" @change="chooseSaving(key, ($event.target as HTMLSelectElement).value as SaveChoice)">
              <option value="system">{{ S.preferences.saveWhenAsked(key, apple) }}</option>
              <option value="always">{{ S.preferences.saveAlways }}</option>
              <option value="never">{{ S.preferences.saveNever }}</option>
            </select>
          </div>
          <span v-if="budget.budget().battery === 'save' || budget.budget().data === 'save'" class="pref-hint" data-testid="pref-saving-now">{{ S.preferences.savingNow(budget.budget().battery === 'save', budget.budget().data === 'save') }}</span>
          <span v-if="savingError" class="pref-hint warn">{{ savingError }}</span>
        </fieldset>
        <!-- Whether this device looks for updates on its own (0964): kept at once, as what it saves is. -->
        <SettingsUpdateLooks v-if="canChangeSettings" :hub="hub" :app="!!shell.onUpdateReady" />
        <fieldset v-if="linksWereFree && platform().has('links')" class="settings-part pref-group" data-testid="pref-links">
          <label class="pref-check">
            <input type="checkbox" :checked="linksFree" data-testid="pref-links-allowed" @change="allowLinks(($event.target as HTMLInputElement).checked)" />
            {{ S.links.allowed }}
          </label>
          <span v-if="linksFree" class="pref-hint">{{ S.links.allowedHint }}</span>
        </fieldset>
        <template v-if="editable && view">
          <fieldset class="settings-part pref-group">
            <legend>{{ S.preferences.network }}<HelpTip :text="S.preferences.syncHint" :about="S.preferences.network" /></legend>
            <details data-testid="pref-network-advanced">
              <summary>{{ S.preferences.advanced }}</summary>
              <div>
                <div>
                  <label for="pref-bootstrap" class="pref-note">{{ S.preferences.bootstrap }}</label><HelpTip :text="S.preferences.bootstrapHelp" :about="S.preferences.bootstrap" />
                  <textarea id="pref-bootstrap" v-model="f.bootstrap" :disabled="flagged('bootstrap')" data-testid="pref-bootstrap" spellcheck="false" placeholder="node.example.org:49737" />
                  <span v-if="flagged('bootstrap')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.bootstrap!) }}</span>
                </div>
                <div>
                  <label for="pref-relays" class="pref-note">{{ S.preferences.relays }}</label><HelpTip :text="S.preferences.relaysHelp" :about="S.preferences.relays" />
                  <textarea id="pref-relays" v-model="f.relays" :disabled="flagged('relays')" data-testid="pref-relays" spellcheck="false" />
                  <span v-if="flagged('relays')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.relays!) }}</span>
                </div>
              </div>
            </details>
          </fieldset>

          <fieldset v-if="view.canAdd && !view.workspacesFixed" class="settings-part pref-group">
            <legend>{{ S.preferences.workspaces }}</legend>
            <div class="pref-row">
              <input type="text" readonly :value="f.workspaces ?? view.defaultWorkspaces" :aria-label="S.preferences.whereNew" data-testid="pref-workspaces">
              <button type="button" :disabled="flagged('workspaces')" data-testid="pref-workspaces-choose" @click="folder.choose()">{{ S.preferences.choose }}</button>
              <button type="button" :disabled="flagged('workspaces')" @click="f.workspaces = null">{{ S.preferences.default }}</button>
            </div>
            <span v-if="flagged('workspaces')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.workspaces!) }}</span>
          </fieldset>

          <fieldset class="settings-part pref-group">
            <legend>{{ S.preferences.saving }}</legend>
            <details data-testid="pref-saving-advanced">
              <summary>{{ S.preferences.advanced }}</summary>
              <div class="pref-timing">
                <label for="pref-save-seconds">{{ S.preferences.saveSeconds }}</label>
                <input id="pref-save-seconds" v-model="f.saveSeconds" type="number" :disabled="flagged('saveSeconds')" min="0.2" max="3600" step="0.1" :placeholder="String(view.defaults.saveSeconds)" data-testid="pref-save-seconds">
                <label for="pref-version-seconds">{{ S.preferences.versionSeconds }}</label>
                <input id="pref-version-seconds" v-model="f.versionSeconds" type="number" :disabled="flagged('versionSeconds')" min="1" max="3600" step="1" :placeholder="String(view.defaults.versionSeconds)" data-testid="pref-version-seconds">
              </div>
              <span v-if="flagged('saveSeconds') || flagged('versionSeconds')" class="pref-hint flag">{{ S.preferences.fromFlag(`${FLAGS.saveSeconds} / ${FLAGS.versionSeconds}`) }}</span>
              <!-- The git program beside Kuraa's own (0283): off, libgit2 alone, as on a phone. -->
              <label class="pref-check"><input v-model="f.gitProgram" type="checkbox" :disabled="flagged('gitProgram') || !view.git.libgit2" data-testid="pref-git-program"> <span>{{ S.preferences.gitProgram }}<HelpTip :text="S.preferences.gitProgramHint" :about="S.preferences.gitProgram" /></span>
                <span v-if="!view.git.libgit2" class="pref-hint">{{ S.preferences.gitNoLibgit }}</span>
                <span v-if="flagged('gitProgram')" class="pref-hint flag">{{ S.preferences.fromEnv(FLAGS.gitProgram!) }}</span>
                <span class="pref-hint" data-testid="pref-git-in-use">{{ S.preferences.gitInUse(view.git.inUse) }}</span>
              </label>
            </details>
          </fieldset>
        </template>
        <!-- Past versions of large files kept here or fetched when opened (0756), beside what the workspaces take. -->
        <SettingsPastVersions v-if="canChangeSettings" :hub="hub" />
        <!-- What the workspaces here take on the disk (0742): read as Settings opens, the owner's, as the folders are. -->
        <SettingsDiskUse v-if="canChangeSettings" :hub="hub" :choose-place="view?.canAdd ? choosePlace : undefined" @listed="emit('listed')" />
      </div>
    </form>
    <FolderPicker v-if="folder.picking.value" :hub="hub" :title="folder.title" :start="folder.start()" @chosen="folder.chosen" @cancel="folder.cancel()" />
    <FolderPicker v-if="placing" :hub="hub" :title="S.diskUse.leftWhere(placing.name)" :start="placing.start" @chosen="placing.answer" @cancel="placing.answer(null)" />
  </div>
</template>
