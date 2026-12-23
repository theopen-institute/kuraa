<script setup lang="ts">
// Running code's settings for this computer, in Settings › Running code (1009): whether documents' code runs, and
// where; what it may install; whom this computer runs code for; its limits, what a workspace may ask for, and where
// packages and tools are kept, under Advanced. The host owner's (0047), kept in the host's settings and applied as
// Settings closes (hostSettings.ts). To anyone else, what the host lets code do (0201), said, not changed.
import { computed } from 'vue';
import type { HostAllows, HubApi } from './api.js';
import type { Shell } from './shell.js';
import { FLAGS, type HostSettingsForm } from './hostSettings.js';
import { useFolderChoice } from './folderChoice.js';
import { S } from './strings.js';
import FolderPicker from './FolderPicker.vue';
import HelpTip from './HelpTip.vue';

const props = defineProps<{
  hub: HubApi;
  shell: Shell;
  form: HostSettingsForm;
  /** What the host lets code do, for anyone but its owner. */
  allows: HostAllows | null;
}>();
const { view, f, editable, flagged } = props.form;
/** Where code runs, as the switch says it: the chosen environment, else the first. */
const shownEnvironment = computed(() => {
  const envs = view.value?.environments ?? [];
  return envs.find((e) => e.id === f.environment) ?? envs[0] ?? null;
});
/** Drawn again for a value refused as Settings closed: Advanced open, as the value may be in it. */
const advancedOpen = !!props.form.error.value;
const folder = useFolderChoice(props.form, () => props.shell, 'data');
</script>

<template>
  <div v-if="editable && view" class="run-settings pref-group" data-testid="run-settings">
    <div class="component-switches" data-testid="components-run">
      <label class="pref-check"><input v-model="f.runCode" type="checkbox" :disabled="flagged('runCode')" data-testid="pref-run"> {{ S.preferences.run }}
        <span :class="['pref-status', shownEnvironment ? (shownEnvironment.available ? 'ok' : 'no') : '']" data-testid="pref-environments">
          {{ shownEnvironment ? (shownEnvironment.available ? S.preferences.runsIn(shownEnvironment.label) : shownEnvironment.message) : S.preferences.noEnvironment }}
        </span>
        <span v-if="flagged('runCode')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.runCode!) }}</span>
      </label>
      <label v-if="view.environments.length > 1" class="field">
        <span>{{ S.preferences.where }}</span>
        <select v-model="f.environment" :disabled="flagged('environment')" data-testid="pref-environment">
          <option value="">{{ S.preferences.onlyOne }}</option>
          <option v-for="e in view.environments" :key="e.id" :value="e.id">{{ e.label }}</option>
        </select>
        <span v-if="flagged('environment')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.environment!) }}</span>
      </label>
    </div>
    <label class="pref-check"><input v-model="f.allowInstalls" type="checkbox" :disabled="flagged('allowInstalls')" data-testid="pref-installs"> <span>{{ S.preferences.installs }}<HelpTip :text="S.preferences.installsHint" :about="S.preferences.installs" /></span>
      <span v-if="flagged('allowInstalls')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.allowInstalls!) }}</span>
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
    <details :open="advancedOpen" data-testid="pref-run-advanced">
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
            <span v-if="f.allowWrite" class="pref-hint warn">{{ S.preferences.allowWriteHint }}</span>
            <span v-if="flagged('allowWrite')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.allowWrite!) }}</span>
          </label>
          <label class="pref-check"><input v-model="f.allowNetwork" type="checkbox" :disabled="flagged('allowNetwork')" data-testid="pref-allow-network"> {{ S.preferences.allowNetwork }}
            <span v-if="f.allowNetwork" class="pref-hint warn">{{ S.preferences.allowNetworkHint }}</span>
            <span v-if="flagged('allowNetwork')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.allowNetwork!) }}</span>
          </label>
        </div>
        <div>
          <div class="pref-note">{{ S.preferences.dataDir }}<HelpTip :text="S.preferences.dataDirHint" :about="S.preferences.dataDir" /></div>
          <div class="pref-row">
            <input type="text" readonly :value="f.dataDir ?? view.defaultDataDir" :aria-label="S.preferences.dataDir" data-testid="pref-data-dir">
            <button type="button" :disabled="flagged('dataDir')" data-testid="pref-data-dir-choose" @click="folder.choose()">{{ S.preferences.choose }}</button>
            <button type="button" :disabled="flagged('dataDir')" @click="f.dataDir = null">{{ S.preferences.default }}</button>
          </div>
          <span v-if="flagged('dataDir')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.dataDir!) }}</span>
        </div>
      </div>
    </details>
    <FolderPicker v-if="folder.picking.value" :hub="hub" :title="folder.title" :start="folder.start()" @chosen="folder.chosen" @cancel="folder.cancel()" />
  </div>
  <div v-else-if="allows" data-testid="host-allows">
    <p class="pref-note">{{ S.preferences.allows }}</p>
    <ul class="host-allows">
      <li data-testid="host-allows-run">{{ allows.runCode ? S.preferences.allowsRun(allows.environment?.label ?? '', allows.environment?.sandboxed ?? true) : S.preferences.allowsNoRun }}</li>
      <template v-if="allows.runCode">
        <li data-testid="host-allows-network">{{ allows.network ? S.preferences.allowsNetwork : S.preferences.allowsNoNetwork }}</li>
        <li data-testid="host-allows-write">{{ allows.write ? S.preferences.allowsWrite : S.preferences.allowsNoWrite }}</li>
        <li v-if="allows.longestRun !== undefined" data-testid="host-allows-longest">{{ S.preferences.allowsLongestRun(allows.longestRun === null ? null : Math.round(allows.longestRun / 60_000)) }}</li>
      </template>
      <li data-testid="host-allows-installs">{{ allows.installs ? S.preferences.allowsInstalls : S.preferences.allowsNoInstalls }}</li>
    </ul>
  </div>
</template>
