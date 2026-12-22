<script setup lang="ts">
// Rendering's settings for this computer, on Pandoc's page in Settings › Components (1007; Settings › Host's before):
// whom this computer renders documents for (0368), and Markdown rendered where code runs instead of by Kuraa's own
// pandoc (0107), where there is somewhere it runs. The host owner's, applied as Settings closes (hostSettings.ts).
import { FLAGS, type HostSettingsForm } from './hostSettings.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ form: HostSettingsForm }>();
const { view, f, flagged } = props.form;
</script>

<template>
  <div class="run-settings pref-group" data-testid="render-settings">
    <div class="pref-run-for">
      <label for="pref-render-for" class="pref-note">{{ S.preferences.renderFor }}</label><HelpTip :text="S.preferences.renderForHint" :about="S.preferences.renderFor" />
      <select id="pref-render-for" v-model="f.renderFor" :disabled="flagged('renderFor')" data-testid="pref-render-for">
        <option value="nobody">{{ S.preferences.runForNobody }}</option>
        <option value="own">{{ S.preferences.runForOwn }}</option>
        <option value="members">{{ S.preferences.runForMembers }}</option>
      </select>
      <span v-if="flagged('renderFor')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.renderFor!) }}</span>
    </div>
    <label v-if="view?.environments.length || f.renderWhereCodeRuns" class="pref-check"><input v-model="f.renderWhereCodeRuns" type="checkbox" :disabled="flagged('renderWhereCodeRuns')" data-testid="pref-render-where-code-runs"> <span>{{ S.preferences.renderWhereCodeRuns }}<HelpTip :text="S.preferences.renderWhereCodeRunsHint" :about="S.preferences.renderWhereCodeRuns" /></span>
      <span v-if="flagged('renderWhereCodeRuns')" class="pref-hint flag">{{ S.preferences.fromFlag(FLAGS.renderWhereCodeRuns!) }}</span>
    </label>
  </div>
</template>
