<script setup lang="ts">
// Settings › You › Document font (0274): the face a document's text is drawn in, for this person in this browser,
// over their theme's. Each shown in itself, with a line of text, so it is chosen by how it looks.
import { ref } from 'vue';
import HelpTip from './HelpTip.vue';
import { FACES, chosenFace, type Face, type FaceId } from './faces.js';
import { S } from './strings.js';
import { chooseFace } from './theme.js';

const chosen = ref<FaceId | ''>(chosenFace()?.id ?? '');

function choose(id: FaceId | ''): void {
  chosen.value = id;
  chooseFace(id || null);
}

const labelOf = (f: Face) => (f.id === 'system' ? S.face.system : f.label);
</script>

<template>
  <fieldset class="pref-group" data-testid="settings-face">
    <legend>{{ S.face.legend }}<HelpTip :text="S.face.about" :about="S.face.legend" /></legend>
    <label class="check face-choice">
      <input type="radio" name="document-face" value="" :checked="chosen === ''" data-testid="face-theme" @change="choose('')" />
      <span>{{ S.face.theme }}</span>
    </label>
    <label v-for="f in FACES" :key="f.id" class="check face-choice">
      <input type="radio" name="document-face" :value="f.id" :checked="chosen === f.id" :data-testid="`face-${f.id}`" @change="choose(f.id)" />
      <span class="face-sample" :style="{ fontFamily: f.stack }">
        <span class="face-name">{{ labelOf(f) }}</span>
        <span class="face-line">{{ S.face.sample }}</span>
      </span>
    </label>
  </fieldset>
</template>

<style scoped>
.face-choice { display: flex; gap: var(--sp-8); align-items: baseline; }
.face-sample { display: grid; gap: var(--sp-2); }
.face-name { font-size: var(--fs-15); }
.face-line { font-size: var(--fs-13); color: var(--muted); }
</style>
