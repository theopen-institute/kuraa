<script setup lang="ts">
// Settings › Workspace, Health (0744): how the workspace stands, its first part, for its owner and admins. Shown only
// when something is wrong (0875), as a warning: a line for each thing wrong, the failing first, each that People tells
// in full going there; and changes to the workspace itself made from a server someone made their device (0870), which
// may be meant or not. With it, quietly, what carried it to this version since Kuraa started (0754). Nothing at all when
// all is well: what the all-well line said (devices connected, versions, where the whole history is) is How it is kept's.
// The facts are its section's, read as it opens (workspaceHealth.ts).
import { computed, ref, shallowRef } from 'vue';
import type { HostApi } from './api.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import { carriedLine, fromServersLines, healthLines, type HealthFacts, type HealthLine } from './workspaceHealth.js';

const props = defineProps<{ api: HostApi; facts: HealthFacts | null }>();
/** The facts changed by something done here: read again by whoever holds them. */
const emit = defineEmits<{ changed: [] }>();

/** A change that did not count made again (0078, 0504): by its line's button. */
const busy = ref(false);
const error = shallowRef<unknown>(null);
async function redo(lost: string) {
  busy.value = true;
  error.value = null;
  try {
    await props.api.redoClash(lost);
    emit('changed');
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

const lines = computed(() => (props.facts ? healthLines(props.facts) : []));
const carried = computed(() => (props.facts ? carriedLine(props.facts) : null));
const fromServers = computed(() => (props.facts ? fromServersLines(props.facts) : []));
/** Something to warn of: a line, or a change made from a server. */
const shown = computed(() => lines.value.length > 0 || fromServers.value.length > 0);

/** The part a line is told in full in, brought into view. */
function show(line: HealthLine) {
  if (line.where === 'people') document.querySelector('[data-testid="devices"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
</script>

<template>
  <fieldset v-if="shown" class="settings-part pref-group health-warn" role="alert" data-testid="workspace-health">
    <legend><span class="health-mark" aria-hidden="true">⚠</span>{{ S.health.legend }}<HelpTip :text="S.health.hint" :about="S.health.legend" /></legend>
    <ul v-if="lines.length" class="health-lines" data-testid="health-lines">
      <li v-for="l in lines" :key="l.text" :class="['health-line', l.level]" :data-testid="`health-${l.level}`">
        <span>{{ l.text }}</span>
        <button v-if="l.where" type="button" class="link" @click="show(l)">{{ S.health.see }}</button>
        <button v-if="l.redo" type="button" :disabled="busy" :title="S.rules.redoTitle" :data-testid="`redo:${l.redo}`" @click="redo(l.redo)">{{ S.rules.redo }}</button>
      </li>
    </ul>
    <ErrorBanner v-if="error" :error="error" inline />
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
/* A warning (0875): the tile stands out from the parts around it, in the warn colours. */
.health-warn { padding: var(--sp-10) var(--sp-12) var(--sp-12); background: var(--warn-soft); border: 1px solid var(--warn); border-radius: var(--radius, 8px); }
.health-warn > legend { color: var(--warn); font-weight: 600; }
.health-mark { margin-right: var(--sp-6); }
.health-lines { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-6); }
.health-line { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: var(--sp-8); padding-left: var(--sp-12); position: relative; }
.health-line::before { content: ''; position: absolute; left: 0; top: 0.45em; width: 0.6em; height: 0.6em; border-radius: 50%; }
.health-line.failing::before { background: var(--warn); }
.health-line.delayed::before { background: var(--text-yellow); }
.health-from { margin: 0; padding-left: var(--sp-12); display: grid; gap: var(--sp-4); }
</style>
