<script setup lang="ts">
// Settings › You › Theme (0196, step 4): the app's colours and fonts, chosen in this browser for this person alone.
// The host's owner's themes (components) and this person's own, added from a file and kept in this browser. Every
// theme is checked before it is shown or kept (themeProblem): one that is not data, or that would hide text or
// warnings, is refused, saying why.
// Components' theme editors (0212) are offered here: New theme…, and Edit… for one of the person's own (Edit a copy…
// for a host's), each opening the editor in the chooser's place (SettingsYou).
// And light or dark, or as the system has it (0302), whatever the theme: each theme has both.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import type { ThemeEditorPanel } from '@kuraa-writer/feature-kit/client';
import type { NamedTheme } from '@kuraa-writer/feature-kit/theme';
import type { HostApi } from './api.js';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import { fileOf, usePlatform } from './webPlatform.js';
import { addOwnThemeFile, chooseScheme, chooseTheme, chosenScheme, chosenTheme, onThemesChanged, ownThemes, removeOwnTheme, type EditStart, type SchemeChoice } from './theme.js';

type Editor = { id: string; panel: ThemeEditorPanel };
const props = defineProps<{ api: HostApi; editors?: Editor[] }>();
const emit = defineEmits<{ edit: [editor: Editor, start: EditStart] }>();

/** Each editor's way in: New theme…, and the chosen theme edited (one of yours) or copied (a host's). Named by the editor where there are several. */
const edits = computed(() => (props.editors ?? []).map((editor) => {
  const named = (text: string) => ((props.editors?.length ?? 0) > 1 ? `${text} (${editor.panel.label})` : text);
  const c = chosen.value;
  return {
    editor,
    fresh: { label: named(S.theme.newTheme), start: { theme: { label: S.theme.newLabel }, own: null, source: null } },
    chosen: !c ? null
      : c.from === 'own' ? { label: named(S.theme.edit), testid: 'theme-edit', start: { theme: c.theme, own: c.id, source: c } }
      : { label: named(S.theme.editCopy), testid: 'theme-edit-copy', start: { theme: { ...c.theme, label: S.theme.copyOf(c.theme.label) }, own: null, source: c } },
  };
}));

const hostThemes = shallowRef<NamedTheme[]>([]);
const own = shallowRef<NamedTheme[]>(ownThemes());
const chosen = ref(chosenTheme());
const problem = ref<string | null>(null);
const scheme = ref<SchemeChoice>(chosenScheme());
const SCHEMES: SchemeChoice[] = ['light', 'dark', 'system'];
function setScheme(c: SchemeChoice): void {
  scheme.value = c;
  chooseScheme(c);
}

// A theme kept or forgotten after the chooser was drawn (the editor's last save as it was left, 0405; a theme it made, forgotten, 0409): shown as it is now.
onUnmounted(onThemesChanged(() => {
  own.value = ownThemes();
  chosen.value = chosenTheme();
}));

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

const platform = usePlatform();
/** A theme's file, chosen with the system's picker (0369). */
async function add(): Promise<void> {
  const [picked] = (await platform().get('pick')?.files({ accept: ['.json', '.zip', 'application/json', 'application/zip'] })) ?? [];
  if (!picked) return;
  const result = await addOwnThemeFile(await fileOf(picked));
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
    <div class="theme-scheme" role="radiogroup" :aria-label="S.theme.scheme" data-testid="theme-scheme">
      <label v-for="c in SCHEMES" :key="c" class="check">
        <input type="radio" name="theme-scheme" :value="c" :checked="scheme === c" :data-testid="`theme-scheme-${c}`" @change="setScheme(c)" />
        <span>{{ S.theme.schemes[c] }}</span>
      </label>
    </div>
    <p v-if="problem" class="theme-problem" role="alert" data-testid="theme-problem">{{ problem }}</p>
    <div v-if="edits.length" class="menu-actions">
      <template v-for="e in edits" :key="e.editor.id">
        <button type="button" data-testid="theme-new" @click="emit('edit', e.editor, e.fresh.start)">{{ e.fresh.label }}</button>
        <button v-if="e.chosen" type="button" :data-testid="e.chosen.testid" @click="emit('edit', e.editor, e.chosen.start)">{{ e.chosen.label }}</button>
      </template>
    </div>
    <div class="menu-actions">
      <button type="button" data-testid="theme-add" @click="add">{{ S.theme.add }}</button>
      <button v-if="chosenOwn" type="button" data-testid="theme-remove" @click="remove">{{ S.theme.remove }}</button>
    </div>
  </fieldset>
</template>

<style scoped>
.theme-choice select { max-width: 100%; }
.theme-scheme { display: flex; flex-wrap: wrap; gap: var(--sp-4) var(--sp-16); }
.theme-problem { margin: 0; font-size: var(--fs-13); color: var(--warn); overflow-wrap: anywhere; }
</style>
