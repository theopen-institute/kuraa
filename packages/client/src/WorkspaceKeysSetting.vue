<script setup lang="ts">
// Settings › You › Workspace keys (decision 0394): each workspace on this computer's list, with the number its key has,
// or none (as each is at first). Giving a number that is taken moves it. Numbers given to workspaces not on this
// computer are listed apart, each to be freed. Where workspaces have no keys (a browser off a Mac, whose tabs have
// them), it says so. One of your settings, kept in step among your computers (0205); set differently on this device,
// where they are (0241).
import { inject } from 'vue';
import type { HubWorkspace } from './api.js';
import DeviceOverride from './DeviceOverride.vue';
import HelpTip from './HelpTip.vue';
import { keyLabel, WORKSPACE_NUMBERS } from './keys.js';
import { S } from './strings.js';
import { WORKSPACE_KEYS } from './workspaceKeys.js';
import type { DeviceOverrides } from './you.js';

defineProps<{ here?: DeviceOverrides | null }>();

const wk = inject(WORKSPACE_KEYS, null);
const label = (n: number) => keyLabel(wk!.spec(n)!);
const numberOf = (w: HubWorkspace) => wk!.numberOf(w) ?? 0;
function choose(w: HubWorkspace, value: string) {
  const n = Number(value);
  wk!.set(w, n ? n : null);
}
</script>

<template>
  <fieldset v-if="wk && wk.workspaces.value.length" class="pref-group" data-testid="settings-workspace-keys">
    <legend>
      {{ S.workspaceKeys.legend }}<HelpTip :text="S.workspaceKeys.about" :about="S.workspaceKeys.legend" />
      <DeviceOverride v-if="here && wk.available" setting="workspaceKeys" :overrides="here" part="offer" offered />
    </legend>
    <p v-if="!wk.available" class="muted" data-testid="workspace-keys-none">{{ S.workspaceKeys.notHere }}</p>
    <template v-else>
      <div class="workspace-keys">
        <template v-for="w in wk.workspaces.value" :key="w.id">
          <label :for="`workspace-key:${w.id}`">{{ w.name }}</label>
          <select :id="`workspace-key:${w.id}`" :value="String(numberOf(w))" :data-testid="`workspace-key:${w.id}`" @change="choose(w, ($event.target as HTMLSelectElement).value)">
            <option value="0">{{ S.workspaceKeys.none }}</option>
            <option v-for="n in WORKSPACE_NUMBERS" :key="n" :value="String(n)">{{ label(n) }}</option>
          </select>
        </template>
        <template v-for="n in wk.elsewhere.value" :key="`elsewhere:${n}`">
          <span class="muted">{{ S.workspaceKeys.elsewhere(label(n)) }}</span>
          <button type="button" class="link" :data-testid="`workspace-key-free:${n}`" @click="wk.clear(n)">{{ S.workspaceKeys.free }}</button>
        </template>
      </div>
      <DeviceOverride v-if="here" setting="workspaceKeys" :overrides="here" part="note" kind="choices" />
    </template>
  </fieldset>
</template>
