<script setup lang="ts">
// Settings › You › Document font (0274): the face a document's text is drawn in, for this person in this browser,
// over their theme's; and Title font (step 8), its title's and headings', the same list (`role`). Each shown in itself, with a line of text, so it is chosen by how it looks; grouped by kind
// (step 8): monospaced for writing, then serif and sans serif for reading, the system's serif last among the serifs;
// then the fonts this person's own themes bring, each once, with the theme it comes from (the list follows them).
import { onUnmounted, ref } from 'vue';
import type { FaceKind } from '@kuraa/feature-kit/theme';
import HelpTip from './HelpTip.vue';
import { chosenFace, type Face, type FaceId, type FaceRole } from './faces.js';
import { S } from './strings.js';
import { chooseFace, documentFaces, loadListedFaces, onThemeShown, ownThemes } from './theme.js';

const props = withDefaults(defineProps<{ role?: FaceRole }>(), { role: 'text' });
const words = props.role === 'title' ? S.titleFace : S.face;
/** Test ids: the text's as they were (`face-mono`), the title's with their role (`title-face-mono`). */
const tid = (rest: string) => (props.role === 'title' ? `title-${rest}` : rest);

const faces = ref<Face[]>(documentFaces());
const chosen = ref<FaceId | ''>(chosenFace(ownThemes(), props.role)?.id ?? '');
// One's own fonts loaded while the list is open, so each is shown in itself.
void loadListedFaces(faces.value);
// A theme of one's own made, changed or removed: its fonts in the list, or out of it (the choice then the theme's).
const stop = onThemeShown(() => {
  const now = documentFaces();
  if (JSON.stringify(now) !== JSON.stringify(faces.value)) void loadListedFaces(now);
  faces.value = now;
  chosen.value = chosenFace(ownThemes(), props.role)?.id ?? '';
});
onUnmounted(() => {
  stop();
  void loadListedFaces(null);
});

function choose(id: FaceId | ''): void {
  chosen.value = id;
  chooseFace(id || null, props.role);
}

const KINDS: (FaceKind | 'own')[] = ['mono', 'serif', 'sans', 'own'];
const ofKind = (kind: FaceKind | 'own') => faces.value.filter((f) => f.kind === kind);
const labelOf = (f: Face) => (f.id === 'system' ? S.face.system : f.label);
</script>

<template>
  <fieldset class="pref-group" :data-testid="tid('settings-face')">
    <legend>{{ words.legend }}<HelpTip :text="words.about" :about="words.legend" /></legend>
    <label class="check face-choice">
      <input type="radio" :name="tid('document-face')" value="" :checked="chosen === ''" :data-testid="tid('face-theme')" @change="choose('')" />
      <span>{{ words.theme }}</span>
    </label>
    <div v-for="kind in KINDS.filter((k) => ofKind(k).length)" :key="kind" class="face-kind" role="group" :aria-labelledby="tid(`face-kind-${kind}`)" :data-testid="tid(`face-kind-${kind}`)">
      <div :id="tid(`face-kind-${kind}`)" class="face-kind-name">{{ S.face.kinds[kind] }}</div>
      <label v-for="f in ofKind(kind)" :key="f.id" class="check face-choice">
        <input type="radio" :name="tid('document-face')" :value="f.id" :checked="chosen === f.id" :data-testid="tid(`face-${f.id}`)" @change="choose(f.id)" />
        <span class="face-sample" :style="{ fontFamily: f.stack }">
          <span class="face-name">{{ labelOf(f) }}<span v-if="f.own" class="face-from">{{ S.face.from(f.own.themeLabel) }}</span></span>
          <span class="face-line">{{ words.sample }}</span>
        </span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.face-kind { display: grid; gap: var(--sp-4); margin-top: var(--sp-8); }
.face-kind-name { font-size: var(--fs-12); color: var(--muted); }
.face-choice { display: flex; gap: var(--sp-8); align-items: baseline; }
.face-sample { display: grid; gap: var(--sp-2); }
.face-name { font-size: var(--fs-15); }
.face-line { font-size: var(--fs-13); color: var(--muted); }
.face-from { margin-left: var(--sp-8); font: var(--fs-12) var(--font); color: var(--muted); }
</style>
