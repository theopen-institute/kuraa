<script setup lang="ts">
// Settings › You › Theme (0196, step 4): the app's colours and fonts, chosen in this browser for this person alone.
// The host's owner's themes (components) and this person's own, added from a file and kept in this browser. Every
// theme is checked before it is shown or kept (themeProblem): one that is not data, or that would hide text or
// warnings, is refused, saying why.
// Edit… opens a component's theme editor (0212) in the chooser's place (SettingsYou), where one of the person's own is
// removed too (ThemeEditorMount): one of theirs, itself; any other (Kuraa's, a host's), which cannot be changed, a
// theme of their own based on it (0565), made as they change it, the editor saying so. A theme saved as a file is
// opened by a button of its own beside it (0565: New theme… and its dialog gone).
// And light or dark, or as the system has it (0302), whatever the theme: each theme has both. A menu button beside
// Edit…, saying which, as a set's Sort is: radio buttons of their own cluttered the section.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import type { ThemeEditorPanel } from '@kuraa-writer/page-kit';
import type { NamedTheme } from '@kuraa-writer/theme-kit';
import type { HostApi } from './api.js';
import ContextMenu, { type ContextItem } from './ContextMenu.vue';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import { fileOf, usePlatform } from './webPlatform.js';
import { themeProblem, withDraft } from '@kuraa-writer/theme-kit';
import { addOwnThemeFile, baseOf, chooseScheme, chooseTheme, chosenScheme, chosenTheme, kuraaThemes, onThemesChanged, ownThemes, type EditStart, type OwnTheme, type SchemeChoice, type ThemeChoice } from './theme.js';

type Editor = { id: string; panel: ThemeEditorPanel };
const props = defineProps<{ api: HostApi; editors?: Editor[] }>();
const emit = defineEmits<{ edit: [editor: Editor, start: EditStart] }>();

/** Every theme listed, as a theme of one's own may be based on it (0565): Kuraa's others, a host's, one's own. */
const bases = computed<ThemeChoice[]>(() => [
  ...kuraa.map((t) => ({ from: 'kuraa' as const, id: t.id, theme: t.theme })),
  ...hostThemes.value.map((t) => ({ from: 'host' as const, id: t.id, theme: t.theme })),
  ...own.value.map((t) => ({ from: 'own' as const, id: t.id, theme: t.theme })),
]);
/**
 * Each editor's way into the chosen theme, Edit… (0565): one of yours, itself; any other, which cannot be changed, a
 * copy of it, based on it, made one of yours as it is changed. Named by the editor where there are several.
 */
const edits = computed(() => {
  const c = chosen.value;
  return (props.editors ?? []).map((editor): { editor: Editor; label: string; title?: string; testid: string; start: EditStart } => {
    const label = (props.editors?.length ?? 0) > 1 ? `${S.theme.edit} (${editor.panel.label})` : S.theme.edit;
    // One of yours with a draft (0559): edited from its draft, as it was last changed.
    if (c?.from === 'own') return { editor, label, testid: 'theme-edit', start: { theme: withDraft(c.theme, draftOf(c.id)), own: c.id, source: c, base: own.value.find((t) => t.id === c.id)?.base ?? null, bases: bases.value } };
    const name = c?.theme.label ?? S.theme.own;
    return { editor, label, title: S.theme.editNotYours(name), testid: 'theme-edit-copy', start: { theme: { ...(c?.theme ?? {}), label: S.theme.copyOf(name) }, own: null, source: c, base: baseOf(c), bases: bases.value } };
  });
});

/** The colours one of yours waits on (0559), as the list here has it. */
const draftOf = (id: string) => own.value.find((t) => t.id === id)?.draft ?? null;
/** The chosen theme's draft, why it is not in use: said under the choice. */
const draftWhy = computed(() => {
  const c = chosen.value;
  const draft = c?.from === 'own' ? draftOf(c.id) : null;
  return c && draft ? themeProblem(withDraft(c.theme, draft)) : null;
});

const hostThemes = shallowRef<NamedTheme[]>([]);
const own = shallowRef<OwnTheme[]>(ownThemes());
const chosen = ref(chosenTheme());
const problem = ref<string | null>(null);
const scheme = ref<SchemeChoice>(chosenScheme());
const SCHEMES: SchemeChoice[] = ['light', 'dark', 'system'];
function setScheme(c: SchemeChoice): void {
  scheme.value = c;
  chooseScheme(c);
}
/** The scheme's menu, under its button while open. */
const schemeButton = ref<HTMLButtonElement | null>(null);
const schemeMenu = shallowRef<{ x: number; y: number; items: ContextItem[] } | null>(null);
function showSchemes(): void {
  const box = schemeButton.value!.getBoundingClientRect();
  const items = SCHEMES.map((c) => ({ label: S.theme.schemes[c], checked: scheme.value === c, testid: `theme-scheme-${c}`, run: () => setScheme(c) }));
  schemeMenu.value = { x: box.left, y: box.bottom + 4, items };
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

/** The themes that come with Kuraa beside its own (0558). */
const kuraa = kuraaThemes();
/** The choice as the select shows it: '' for the app's own, else `kuraa:<id>`, `host:<id>` or `own:<id>`. */
const value = computed(() => (chosen.value ? `${chosen.value.from}:${chosen.value.id}` : ''));
const description = computed(() => (chosen.value ? (chosen.value.theme.description ?? null) : S.theme.ownAbout));

function choose(v: string): void {
  problem.value = null;
  const [from, ...rest] = v.split(':');
  const id = rest.join(':');
  const found = (from === 'host' ? hostThemes.value : from === 'own' ? own.value : from === 'kuraa' ? kuraa : []).find((t) => t.id === id);
  const choice = found ? { from: from as ThemeChoice['from'], id, theme: found.theme } : null;
  chooseTheme(choice);
  chosen.value = choice;
}

const platform = usePlatform();
/** A theme's file, chosen with the system's picker (0369). */
async function add(): Promise<void> {
  problem.value = null;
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
</script>

<template>
  <fieldset class="pref-group" data-testid="settings-theme">
    <legend>{{ S.theme.legend }}<HelpTip :text="S.theme.about" :about="S.theme.legend" /></legend>
    <label class="theme-choice">
      <span class="sr-only">{{ S.theme.label }}</span>
      <select :value="value" data-testid="theme-choice" @change="choose(($event.target as HTMLSelectElement).value)">
        <option value="">{{ S.theme.own }}</option>
        <option v-for="t in kuraa" :key="t.id" :value="`kuraa:${t.id}`">{{ t.theme.label }}</option>
        <optgroup v-if="hostThemes.length" :label="S.theme.hostGroup">
          <option v-for="t in hostThemes" :key="t.id" :value="`host:${t.id}`">{{ t.theme.label }}</option>
        </optgroup>
        <optgroup v-if="own.length" :label="S.theme.yoursGroup">
          <option v-for="t in own" :key="t.id" :value="`own:${t.id}`">{{ S.theme.yours(t.theme.label) }}</option>
        </optgroup>
      </select>
    </label>
    <p v-if="description" class="menu-facts" data-testid="theme-description">{{ description }}</p>
    <p v-if="draftWhy" class="menu-facts" data-testid="theme-draft">{{ S.theme.draftNotInUse(draftWhy) }}</p>
    <p v-if="problem" class="theme-problem" role="alert" data-testid="theme-problem">{{ problem }}</p>
    <div class="menu-actions">
      <button v-for="e in edits" :key="e.editor.id" type="button" :title="e.title" :data-testid="e.testid" @click="emit('edit', e.editor, e.start)">{{ e.label }}</button>
      <button type="button" data-testid="theme-from-file" @click="add">{{ S.theme.fromFile }}</button>
      <button ref="schemeButton" type="button" aria-haspopup="menu" :aria-expanded="!!schemeMenu" data-testid="theme-scheme" @click="showSchemes">{{ S.theme.schemeButton(S.theme.schemes[scheme]) }}</button>
    </div>
    <ContextMenu v-if="schemeMenu" :x="schemeMenu.x" :y="schemeMenu.y" :items="schemeMenu.items" @close="schemeMenu = null" />
  </fieldset>
</template>

<style scoped>
.theme-choice select { max-width: 100%; }
.theme-problem { margin: 0; font-size: var(--fs-13); color: var(--warn); overflow-wrap: anywhere; }
</style>
