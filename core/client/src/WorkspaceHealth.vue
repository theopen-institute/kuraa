<script setup lang="ts">
// Settings › Workspace, Health (0744): how the workspace stands, its first part, for its owner and admins. Shown only
// when something is wrong (0876), as a warning: a line for each thing wrong, the failing first, each that People tells
// in full going there; and changes to the workspace itself made from a server someone made their device (0870), which
// may be meant or not. Not what carried it to this version (0754): nothing is wrong there (0923). Nothing at all when
// all is well: what the all-well line said (devices connected, versions, where the whole history is) is Statistics'.
// The facts are its section's, read as it opens (workspaceHealth.ts).
import { computed, ref, shallowRef } from 'vue';
import type { HostApi } from './api.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';
import { clashLines, fromServersLines, healthLines, type HealthFacts, type HealthLine } from './workspaceHealth.js';

/** `yours`: for someone who sees no more of it (seesHealth), their own changes that had no effect alone (1084). */
const props = defineProps<{ api: HostApi; facts: HealthFacts | null; yours?: boolean }>();
/** The facts changed by something done here: read again by whoever holds them. */
const emit = defineEmits<{ changed: []; yourServer: [key: string] }>();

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

/** A change that had no effect, its line no longer shown on this device (0937): nothing else changes. */
async function dismiss(lost: string) {
  busy.value = true;
  error.value = null;
  try {
    await props.api.dismissClash(lost);
    emit('changed');
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

const lines = computed(() => (props.facts ? (props.yours ? clashLines(props.facts, true) : healthLines(props.facts)) : []));
const fromServers = computed(() => (props.facts && !props.yours ? fromServersLines(props.facts) : []));
/** Something to warn of: a line, or a change made from a server. */
const shown = computed(() => lines.value.length > 0 || fromServers.value.length > 0);

/** What a line's button does (0924): People brought into view, or Add a server… opened, as People's own button opens it. */
function show(line: HealthLine) {
  const add = line.where === 'server' ? document.querySelector<HTMLButtonElement>('[data-testid="add-server"]') : null;
  if (add) add.click();
  else document.querySelector('[data-testid="devices"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
</script>

<template>
  <fieldset v-if="shown" class="settings-part pref-group health-warn" role="alert" data-testid="workspace-health">
    <legend><span class="health-mark" aria-hidden="true">⚠</span>{{ S.health.legend }}</legend>
    <ul v-if="lines.length" class="health-lines" data-testid="health-lines">
      <li v-for="l in lines" :key="l.text" :class="['health-line', l.level]" :data-testid="`health-${l.level}`">
        <span>{{ l.text }}</span>
        <button v-if="l.where" type="button" class="link" :data-testid="`health-${l.where}`" @click="show(l)">{{ l.where === 'server' ? S.servers.add : S.health.see }}</button>
        <button v-if="l.yourServer" type="button" class="link" data-testid="health-your-server" @click="emit('yourServer', l.yourServer)">{{ S.health.yourServers }}</button>
        <button v-if="l.redo" type="button" :disabled="busy" :title="l.redoWords ? undefined : S.rules.redoTitle" :data-testid="`redo:${l.redo}`" @click="redo(l.redo)">{{ l.redoWords ?? S.rules.redo }}</button>
        <button v-if="l.dismiss" type="button" class="link" :disabled="busy" :title="S.rules.dismissTitle" :data-testid="`dismiss:${l.dismiss}`" @click="dismiss(l.dismiss)">{{ S.rules.dismiss }}</button>
        <span v-if="l.detail" class="pref-hint health-detail" data-testid="health-detail">{{ l.detail }}</span>
      </li>
    </ul>
    <ErrorBanner v-if="error" :error="error" inline />
    <div v-if="fromServers.length" data-testid="health-from-servers">
      <p class="pref-hint">{{ S.health.fromServers }}</p>
      <ul class="health-from">
        <li v-for="(line, i) in fromServers" :key="i" class="pref-hint">{{ line }}</li>
      </ul>
    </div>
  </fieldset>
</template>

<style scoped>
/* A warning (0876): the tile stands out from the parts around it, in the warn colours. */
.health-warn { padding: var(--sp-10) var(--sp-12) var(--sp-12); background: var(--warn-soft); border: 1px solid var(--warn); border-radius: var(--r-10); }
.health-warn > legend { color: var(--warn); font-weight: 600; }
.health-mark { margin-right: var(--sp-6); }
.health-lines { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-6); }
.health-line { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: var(--sp-8); padding-left: var(--sp-12); position: relative; }
.health-line::before { content: ''; position: absolute; left: 0; top: 0.45em; width: 0.6em; height: 0.6em; border-radius: 50%; }
.health-line.failing::before { background: var(--warn); }
.health-line.delayed::before { background: var(--text-yellow); }
/* Where a change that had no effect fell, and what made it so (1013): a line of its own under it. */
.health-detail { flex-basis: 100%; }
.health-from { margin: 0; padding-left: var(--sp-12); display: grid; gap: var(--sp-4); }
</style>
