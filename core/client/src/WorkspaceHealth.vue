<script setup lang="ts">
// Settings › Workspace, Health (0744): how the workspace stands, its first part, for its owner and admins. One line
// when all is well; else a line for each thing wrong, the failing first, each that People tells in full going there;
// and, quietly, what carried it to this version since Kuraa started (0754), and changes to the workspace itself made from
// a server someone made their device (0870).
// The facts are its section's, read as it opens (workspaceHealth.ts).
import { computed } from 'vue';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';
import { allWell, carriedLine, fromServersLines, healthLines, type HealthFacts, type HealthLine } from './workspaceHealth.js';

const props = defineProps<{ facts: HealthFacts | null }>();

const lines = computed(() => (props.facts ? healthLines(props.facts) : []));
const carried = computed(() => (props.facts ? carriedLine(props.facts) : null));
const fromServers = computed(() => (props.facts ? fromServersLines(props.facts) : []));

/** The part a line is told in full in, brought into view. */
function show(line: HealthLine) {
  if (line.where === 'people') document.querySelector('[data-testid="devices"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
</script>

<template>
  <fieldset class="settings-part pref-group" data-testid="workspace-health">
    <legend>{{ S.health.legend }}<HelpTip :text="S.health.hint" :about="S.health.legend" /></legend>
    <p v-if="!facts" class="muted">{{ S.common.loading }}</p>
    <p v-else-if="!lines.length" class="pref-hint health-well" data-testid="health-well">{{ allWell(facts) }}</p>
    <ul v-else class="health-lines" data-testid="health-lines">
      <li v-for="l in lines" :key="l.text" :class="['health-line', l.level]" :data-testid="`health-${l.level}`">
        <span>{{ l.text }}</span>
        <button v-if="l.where" type="button" class="link" @click="show(l)">{{ S.health.see }}</button>
      </li>
    </ul>
    <p v-if="carried" class="pref-hint" data-testid="health-carried">{{ carried }}</p>
    <div v-if="fromServers.length" data-testid="health-from-servers">
      <p class="pref-hint">{{ S.health.fromServers }}</p>
      <ul class="health-from">
        <li v-for="(line, i) in fromServers" :key="i" class="pref-hint">{{ line }}</li>
      </ul>
    </div>
  </fieldset>
</template>

<style scoped>
.health-well::before { content: ''; display: inline-block; width: 0.6em; height: 0.6em; margin-right: var(--sp-6); border-radius: 50%; background: var(--accent); vertical-align: 0.05em; }
.health-lines { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-6); }
.health-line { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: var(--sp-8); padding-left: var(--sp-12); position: relative; }
.health-line::before { content: ''; position: absolute; left: 0; top: 0.45em; width: 0.6em; height: 0.6em; border-radius: 50%; }
.health-line.failing::before { background: var(--warn); }
.health-line.delayed::before { background: var(--text-yellow); }
.health-from { margin: 0; padding-left: var(--sp-12); display: grid; gap: var(--sp-4); }
</style>
