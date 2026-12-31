<script setup lang="ts">
// Settings › You › Style (0212, step 4): a style the host's owner added, chosen by this person to show, or none (the
// default). Shown only where the host offers one. A style is CSS, full access, as code is: said plainly beside it.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { NamedStyle } from '@kuraa-writer/theme-kit';
import type { HostApi } from './api.js';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import { chooseStyle, chosenStyle } from './style.js';

const props = defineProps<{ api: HostApi }>();

const offered = shallowRef<NamedStyle[]>([]);
const chosen = ref(chosenStyle());
const problem = ref<string | null>(null);
/** Not yet answered: whether there is anything here to choose (1121). */
const waiting = ref(true);

onMounted(async () => {
  try {
    offered.value = await props.api.styles();
  } catch {
    offered.value = [];
  }
  waiting.value = false;
});

const description = computed(() => offered.value.find((s) => s.id === chosen.value?.id)?.description ?? null);

async function choose(id: string): Promise<void> {
  problem.value = null;
  const style = offered.value.find((s) => s.id === id);
  if (!style) {
    chooseStyle(null);
    chosen.value = null;
    return;
  }
  try {
    const choice = { id, label: style.label, css: await props.api.styleCss(id) };
    chooseStyle(choice);
    chosen.value = choice;
  } catch (e) {
    problem.value = S.style.notHad((e as Error).message);
  }
}
</script>

<template>
  <span v-if="waiting" hidden data-waiting />
  <fieldset v-if="offered.length || chosen" class="pref-group" data-testid="settings-style">
    <legend>{{ S.style.legend }}<HelpTip :text="S.style.about" :about="S.style.legend" /></legend>
    <label class="style-choice">
      <span class="sr-only">{{ S.style.label }}</span>
      <select :value="chosen?.id ?? ''" data-testid="style-choice" @change="choose(($event.target as HTMLSelectElement).value)">
        <option value="">{{ S.style.none }}</option>
        <option v-for="s in offered" :key="s.id" :value="s.id">{{ s.label }}</option>
      </select>
    </label>
    <p v-if="description" class="menu-facts" data-testid="style-description">{{ description }}</p>
    <p v-if="chosen" class="style-warning" data-testid="style-warning">{{ S.style.chosen }}</p>
    <p v-if="problem" class="style-warning" role="alert" data-testid="style-problem">{{ problem }}</p>
  </fieldset>
</template>

<style scoped>
.style-choice select { max-width: 100%; }
.style-warning { margin: 0; font-size: var(--fs-13); color: var(--warn); overflow-wrap: anywhere; }
</style>
