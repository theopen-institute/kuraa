<script setup lang="ts">
// Settings › You › Theme (0195, step 4): the app's colours and fonts, chosen in this browser for this person alone.
// The host's owner's themes (components) and this person's own, added from a file and kept in this browser. Every
// theme is checked before it is shown or kept (themeProblem): one that is not data, or that would hide text or
// warnings, is refused, saying why.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { NamedTheme } from '@kuraa/feature-kit/theme';
import type { HostApi } from './api.js';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import { addOwnTheme, chooseTheme, chosenTheme, ownThemes, removeOwnTheme } from './theme.js';

const props = defineProps<{ api: HostApi }>();

const hostThemes = shallowRef<NamedTheme[]>([]);
const own = shallowRef<NamedTheme[]>(ownThemes());
const chosen = ref(chosenTheme());
const problem = ref<string | null>(null);
const file = ref<HTMLInputElement | null>(null);

onMounted(async () => {
  try {
    hostThemes.value = await props.api.themes();
  } catch {
    hostThemes.value = [];
  }
});

/** The choice as the select shows it: '' for the app's own, else `host:<id>` or `own:<id>`. */
const value = computed(() => (chosen.value ? `${chosen.value.from}:${chosen.value.id}` : ''));
const chosenOwn = computed(() => (chosen.value?.from === 'own' ? chosen.value.id : null));
const description = computed(() => chosen.value?.theme.description ?? null);

function choose(v: string): void {
  problem.value = null;
  const [from, ...rest] = v.split(':');
  const id = rest.join(':');
  const found = from === 'host' ? hostThemes.value.find((t) => t.id === id) : from === 'own' ? own.value.find((t) => t.id === id) : undefined;
  const choice = found ? { from: from as 'host' | 'own', id, theme: found.theme } : null;
  chooseTheme(choice);
  chosen.value = choice;
}

async function added(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  const result = addOwnTheme(await f.text());
  if ('problem' in result) {
    problem.value = S.theme.notAdded(result.problem);
    return;
  }
  own.value = ownThemes();
  choose(`own:${result.id}`);
}

function remove(): void {
  if (!chosenOwn.value) return;
  removeOwnTheme(chosenOwn.value);
  own.value = ownThemes();
  chosen.value = chosenTheme();
}
</script>

<template>
  <fieldset class="pref-group" data-testid="settings-theme">
    <legend>{{ S.theme.legend }}<HelpTip :text="S.theme.about" :about="S.theme.legend" /></legend>
    <label class="theme-choice">
      <span class="sr-only">{{ S.theme.label }}</span>
      <select :value="value" data-testid="theme-choice" @change="choose(($event.target as HTMLSelectElement).value)">
        <option value="">{{ S.theme.own }}</option>
        <optgroup v-if="hostThemes.length" :label="S.theme.hostGroup">
          <option v-for="t in hostThemes" :key="t.id" :value="`host:${t.id}`">{{ t.theme.label }}</option>
        </optgroup>
        <optgroup v-if="own.length" :label="S.theme.yoursGroup">
          <option v-for="t in own" :key="t.id" :value="`own:${t.id}`">{{ S.theme.yours(t.theme.label) }}</option>
        </optgroup>
      </select>
    </label>
    <p v-if="description" class="menu-facts" data-testid="theme-description">{{ description }}</p>
    <p v-if="problem" class="theme-problem" role="alert" data-testid="theme-problem">{{ problem }}</p>
    <div class="menu-actions">
      <button type="button" data-testid="theme-add" @click="file?.click()">{{ S.theme.add }}</button>
      <button v-if="chosenOwn" type="button" data-testid="theme-remove" @click="remove">{{ S.theme.remove }}</button>
      <input ref="file" type="file" accept=".json,application/json" hidden data-testid="theme-file" @change="added" />
    </div>
  </fieldset>
</template>

<style scoped>
.theme-choice select { max-width: 100%; }
.theme-problem { margin: 0; font-size: 13px; color: var(--warn); overflow-wrap: anywhere; }
</style>
