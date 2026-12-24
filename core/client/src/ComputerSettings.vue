<script setup lang="ts">
// What this computer's owner sets of a component (0585, step 3; 1007): Running code's switches, whom Pandoc renders for,
// a device's component's options (1000 M1: an engine's images); in its topic's card (1009), or on its page. To anyone
// else, what the host lets code do, said and not changed.
import type { HostAllows, HubApi } from './api.js';
import type { ComponentOption, ComponentOptionValue } from './hubDevice.js';
import type { HostSettingsForm } from './hostSettings.js';
import type { Shell } from './shell.js';
import ComponentOptions from './ComponentOptions.vue';
import RenderSettings from './RenderSettings.vue';
import RunSettings from './RunSettings.vue';

defineProps<{
  id: string;
  /** Whether it is Running code, or Pandoc, whose settings are the core's to draw; null: options alone. */
  is: 'run' | 'render' | null;
  hub: HubApi;
  shell: Shell;
  form: HostSettingsForm;
  /** What the host lets code do, for anyone but its owner. */
  allows: HostAllows | null;
  options: { id: string; options: Record<string, ComponentOption>; set: Record<string, ComponentOptionValue>; given: Record<string, ComponentOptionValue> } | null;
}>();
</script>

<template>
  <ComponentOptions v-if="options" v-bind="options" :set-option="(name, value) => form.setOption(id, name, value)" />
  <RunSettings v-if="is === 'run'" :hub="hub" :shell="shell" :form="form" :allows="allows" />
  <RenderSettings v-if="is === 'render'" :form="form" />
</template>
