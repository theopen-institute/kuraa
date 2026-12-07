<script setup lang="ts">
// Settings › You: your name as the author of the files you export (decision 0458), in each file's own details where the
// document names no author. On unless turned off; one of your settings, kept in step among your computers (0205).
import { inject } from 'vue';
import HelpTip from './HelpTip.vue';
import { NAME_IN_FILES } from './nameInFiles.js';
import { S } from './strings.js';

const state = inject(NAME_IN_FILES, null);
</script>

<template>
  <label v-if="state" class="pref-check" data-testid="settings-name-in-files">
    <input :checked="state.on.value" type="checkbox" data-testid="name-in-files" @change="state.set(($event.target as HTMLInputElement).checked)">
    <span>{{ S.settings.nameInFiles }}<HelpTip :text="S.settings.nameInFilesAbout" :about="S.settings.nameInFiles" /></span>
  </label>
</template>
