<script setup lang="ts">
// Settings › Host (decisions 0064, 0083, 0084): how the host program itself
// works, for everyone using it and every workspace on it: other computers,
// running code's limits and permissions, new workspaces, saving. Its owner's to
// change (0047), the ones most people need in view and the others under
// Advanced; a setting a flag overrides says so. What the host can do, its
// components, is Settings › Components, beneath it in the window's list. To
// anyone else, what it lets code do (0201): its operator's, shown, not changed.
//
// The owner's changes, here and in Components (one form, hostSettings.ts), are
// applied once, as the window closes: every workspace reopens (writing and
// committing first), then the page reloads; a value that is wrong is refused,
// saying what (0063).
import { shallowRef, watch } from 'vue';
import type { HostAllows, HostApi, HubApi } from './api.js';
import type { NamedStyle } from '@kuraa-writer/theme-kit';
import type { FolderPurpose, Shell } from './shell.js';
import { FLAGS, type HostSettingsForm } from './hostSettings.js';
import { S } from './strings.js';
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
// Links from other apps (0391, step 2): whether those that change something are asked about, on this device.
const platform = usePlatform();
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
  /** The open workspace's host: what it lets code do, said to anyone but its owner. */
  api: HostApi;
  shell: Shell;
  /** The host's settings, as its owner changes them (shared with Settings › Components). */
  form: HostSettingsForm;
  /** Its settings may be changed here (its owner, decision 0047). */
  canChangeSettings: boolean;
  /** Why they cannot be, if they cannot. */
  ownerOff: string | null;
}>();
const { view, loadError, error, f, editable, flagged } = props.form;

/** What the host lets code do, to anyone but its owner (who sees the settings themselves). */
const allows = shallowRef<HostAllows | null>(null);
watch(() => [props.api, props.canChangeSettings] as const, ([api, owner]) => {
  allows.value = null;
  if (!owner) api.components().then((c) => {
    if (api === props.api) allows.value = c.allows ?? null;
  }, () => undefined);
}, { immediate: true });

/** The styles its owner added (0212, step 4), to say what they may do. */
const { value: styles } = useForApi<NamedStyle[]>('styles', () => props.api, (api) => api.styles(), () => []);

/** Choosing a folder: the shell's own dialog, else the page's. */
const picking = shallowRef<{ purpose: FolderPurpose; title: string; start: string | null } | null>(null);
async function choose(purpose: 'workspaces' | 'data') {
  const current = purpose === 'data' ? f.dataDir ?? view.value!.defaultDataDir : f.workspaces ?? view.value!.defaultWorkspaces;
  // The system's dialog where the app has one for its host (0369), else the page's own picker.
  const folder = props.shell.platform?.get('pick')?.folder;
  if (folder) {
    const picked = await folder(purpose);
    if (picked) chosen(purpose, picked);
  } else {
    picking.value = { purpose, title: purpose === 'data' ? S.preferences.whereData : S.preferences.whereNew, start: current };
  }
}
function chosen(purpose: FolderPurpose, path: string) {
  picking.value = null;
  if (purpose === 'data') f.dataDir = path;
  else f.workspaces = path;
}

defineExpose({ picking });
</script>

<template>
  <div class="settings-host">
    <form :data-testid="canChangeSettings ? 'preferences' : undefined" novalidate @submit.prevent>
      <div v-if="error" class="components-error" role="alert" data-testid="pref-error">{{ error }}</div>
      <div class="settings-cards" data-testid="host-settings">
        <p v-if="!canChangeSettings" class="pref-note" data-testid="settings-owner-off">{{ ownerOff ?? S.preferences.notYours }}</p>
        <fieldset v-if="!canChangeSettings && allows" class="settings-part pref-group" data-testid="host-allows">
          <legend>{{ S.preferences.allows }}</legend>
          <ul class="host-allows">
            <li data-testid="host-allows-run">{{ allows.runCode ? S.preferences.allowsRun(allows.environment?.label ?? '', allows.environment?.sandboxed ?? true) : S.preferences.allowsNoRun }}</li>
            <template v-if="allows.runCode">
              <li data-testid="host-allows-network">{{ allows.network ? S.preferences.allowsNetwork : S.preferences.allowsNoNetwork }}</li>
              <li data-testid="host-allows-write">{{ allows.write ? S.preferences.allowsWrite : S.preferences.allowsNoWrite }}</li>
              <li v-if="allows.longestRun !== undefined" data-testid="host-allows-longest">{{ S.preferences.allowsLongestRun(allows.longestRun === null ? null : Math.round(allows.longestRun / 60_000)) }}</li>
            </template>
            <li data-testid="host-allows-installs">{{ allows.installs ? S.preferences.allowsInstalls : S.preferences.allowsNoInstalls }}</li>
          </ul>
        </fieldset>
        <!-- Styles its owner added (0212, step 4): full access, said plainly, to its owner and everyone else. -->
        <fieldset v-if="styles.length" class="settings-part pref-group" data-testid="host-styles">
          <legend>{{ S.style.hostLegend }}<HelpTip :text="canChangeSettings ? S.style.hostOwner : S.style.hostOthers" :about="S.style.hostLegend" /></legend>
          <ul class="host-allows">
            <li v-for="s in styles" :key="s.id" :data-testid="`host-style-${s.id}`">{{ s.label }}</li>
          </ul>
        </fieldset>
        <template v-if="canChangeSettings">
          <ErrorBanner v-if="loadError" :error="loadError" inline />
          <p v-if="!view && !loadError" class="muted">{{ S.common.loading }}</p>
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
          <span class="pref-hint" data-testid="pref-saving-now">{{ S.preferences.savingNow(budget.budget().battery === 'save', budget.budget().data === 'save') }}</span>
          <span v-if="savingError" class="pref-hint warn">{{ savingError }}</span>
        </fieldset>
        <!-- Whether this device looks for updates on its own (0964): kept at once, as what it saves is. -->
        <SettingsUpdateLooks v-if="canChangeSettings" :hub="hub" :app="!!shell.onUpdateReady" />
        <fieldset v-if="platform().has('links')" class="settings-part pref-group" data-testid="pref-links">
          <label class="pref-check">
            <input type="checkbox" :checked="linksFree" data-testid="pref-links-allowed" @change="allowLinks(($event.target as HTMLInputElement).checked)" />
            {{ S.links.allowed }}
          </label>
          <span class="pref-hint">{{ S.links.allowedHint }}</span>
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

          <fieldset class="settings-part pref-group">
            <legend>{{ S.preferences.running }}</legend>
            <label class="pref-check"><input v-model="f.allowInstalls" type="checkbox" :disabled="flagged('allowInstalls')" data-testid="pref-installs"> <span>{{ S.preferences.installs }}<HelpTip :text="S.preferences.installsHint" :about="S.preferences.installs" /></span>
              <span v-if="flagged('allowInstalls')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.allowInstalls!) }}</span>
            </label>
            <label class="pref-check"><input v-model="f.renderWhereCodeRuns" type="checkbox" :disabled="flagged('renderWhereCodeRuns')" data-testid="pref-render-where-code-runs"> <span>{{ S.preferences.renderWhereCodeRuns }}<HelpTip :text="S.preferences.renderWhereCodeRunsHint" :about="S.preferences.renderWhereCodeRuns" /></span>
              <span v-if="flagged('renderWhereCodeRuns')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.renderWhereCodeRuns!) }}</span>
            </label>
            <div class="pref-run-for">
              <label for="pref-run-for" class="pref-note">{{ S.preferences.runFor }}</label><HelpTip :text="S.preferences.runForHint" :about="S.preferences.runFor" />
              <select id="pref-run-for" v-model="f.runFor" :disabled="flagged('runFor')" data-testid="pref-run-for">
                <option value="nobody">{{ S.preferences.runForNobody }}</option>
                <option value="own">{{ S.preferences.runForOwn }}</option>
                <option value="members">{{ S.preferences.runForMembers }}</option>
              </select>
              <span v-if="flagged('runFor')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.runFor!) }}</span>
            </div>
            <div class="pref-run-for">
              <label for="pref-render-for" class="pref-note">{{ S.preferences.renderFor }}</label><HelpTip :text="S.preferences.renderForHint" :about="S.preferences.renderFor" />
              <select id="pref-render-for" v-model="f.renderFor" :disabled="flagged('renderFor')" data-testid="pref-render-for">
                <option value="nobody">{{ S.preferences.runForNobody }}</option>
                <option value="own">{{ S.preferences.runForOwn }}</option>
                <option value="members">{{ S.preferences.runForMembers }}</option>
              </select>
              <span v-if="flagged('renderFor')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.renderFor!) }}</span>
            </div>
            <details data-testid="pref-run-advanced">
              <summary>{{ S.preferences.advanced }}</summary>
              <div>
                <div>
                  <div class="pref-note">{{ S.preferences.limits }}<HelpTip :text="S.preferences.limitsHint" :about="S.preferences.limits" /></div>
                  <div class="pref-limits">
                    <label class="field">{{ S.preferences.memory }} <input v-model="f.memory" type="text" :disabled="flagged('memory')" :placeholder="view.defaults.memory" data-testid="pref-memory" spellcheck="false"></label>
                    <label class="field">{{ S.preferences.cpus }} <input v-model="f.cpus" type="number" :disabled="flagged('cpus')" min="0.1" step="0.1" :placeholder="String(view.defaults.cpus)" data-testid="pref-cpus"></label>
                    <label class="field">{{ S.preferences.disk }} <input v-model="f.disk" type="text" :disabled="flagged('disk')" :placeholder="view.defaults.disk" data-testid="pref-disk" spellcheck="false"></label>
                  </div>
                  <span v-if="flagged('memory') || flagged('cpus') || flagged('disk')" class="pref-hint flag">{{ S.preferences.fromFlag(`${FLAGS.memory} / ${FLAGS.cpus} / ${FLAGS.disk}`) }}</span>
                </div>
                <div>
                  <div class="pref-note">{{ S.preferences.mayAsk }}<HelpTip :text="S.preferences.mayAskHelp" :about="S.preferences.mayAsk" /></div>
                  <label class="pref-check"><input v-model="f.allowWrite" type="checkbox" :disabled="flagged('allowWrite')" data-testid="pref-allow-write"> {{ S.preferences.allowWrite }}
                    <span class="pref-hint warn">{{ S.preferences.allowWriteHint }}</span>
                    <span v-if="flagged('allowWrite')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.allowWrite!) }}</span>
                  </label>
                  <label class="pref-check"><input v-model="f.allowNetwork" type="checkbox" :disabled="flagged('allowNetwork')" data-testid="pref-allow-network"> {{ S.preferences.allowNetwork }}
                    <span class="pref-hint warn">{{ S.preferences.allowNetworkHint }}</span>
                    <span v-if="flagged('allowNetwork')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.allowNetwork!) }}</span>
                  </label>
                </div>
                <div>
                  <label for="pref-images" class="pref-note">{{ S.preferences.images }}</label><HelpTip :text="S.preferences.imagesHelp" :about="S.preferences.images" />
                  <textarea id="pref-images" v-model="f.rImages" :disabled="flagged('rImages')" data-testid="pref-images" spellcheck="false" placeholder="docker.io/rocker/r-ver:4.4.2" />
                  <span v-if="flagged('rImages')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.rImages!) }}</span>
                </div>
                <div>
                  <div class="pref-note">{{ S.preferences.dataDir }}<HelpTip :text="S.preferences.dataDirHint" :about="S.preferences.dataDir" /></div>
                  <div class="pref-row">
                    <input type="text" readonly :value="f.dataDir ?? view.defaultDataDir" :aria-label="S.preferences.dataDir" data-testid="pref-data-dir">
                    <button type="button" :disabled="flagged('dataDir')" data-testid="pref-data-dir-choose" @click="choose('data')">{{ S.preferences.choose }}</button>
                    <button type="button" :disabled="flagged('dataDir')" @click="f.dataDir = null">{{ S.preferences.default }}</button>
                  </div>
                  <span v-if="flagged('dataDir')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.dataDir!) }}</span>
                </div>
              </div>
            </details>
          </fieldset>

          <fieldset v-if="view.canAdd" class="settings-part pref-group">
            <legend>{{ S.preferences.workspaces }}</legend>
            <div class="pref-row">
              <input type="text" readonly :value="f.workspaces ?? view.defaultWorkspaces" :aria-label="S.preferences.whereNew" data-testid="pref-workspaces">
              <button type="button" :disabled="flagged('workspaces')" data-testid="pref-workspaces-choose" @click="choose('workspaces')">{{ S.preferences.choose }}</button>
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
        <SettingsDiskUse v-if="canChangeSettings" :hub="hub" />
      </div>
    </form>
    <FolderPicker v-if="picking" :hub="hub" :title="picking.title" :start="picking.start" @chosen="(p) => chosen(picking!.purpose, p)" @cancel="picking = null" />
  </div>
</template>
