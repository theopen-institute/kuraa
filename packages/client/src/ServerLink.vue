<script setup lang="ts">
// An invite link for a server just made (0099), to give to kuraa-server join:
// shown under Add a server…, with Copy, until Done.
import { ref } from 'vue';
import { S } from './strings.js';

defineProps<{ link: string }>();
const emit = defineEmits<{ done: [] }>();

const box = ref<HTMLTextAreaElement | null>(null);
const copied = ref(false);
async function copy(link: string) {
  try {
    await navigator.clipboard.writeText(link);
    copied.value = true;
  } catch {
    // No clipboard here: select the text, to copy by hand.
    box.value?.select();
  }
}
</script>

<template>
  <div class="server-link" data-testid="server-link-box">
    <label class="field">
      <span>{{ S.servers.linkFor }}</span>
      <textarea ref="box" :value="link" readonly rows="3" spellcheck="false" data-testid="server-link" @focus="($event.target as HTMLTextAreaElement).select()" />
    </label>
    <p class="menu-facts">{{ S.servers.howToUse }}</p>
    <div class="menu-actions">
      <button type="button" data-testid="copy-server-link" @click="copy(link)">{{ copied ? S.servers.copied : S.servers.copy }}</button>
      <button type="button" @click="emit('done')">{{ S.servers.done }}</button>
    </div>
  </div>
</template>

<style scoped>
.server-link .menu-facts { margin-top: 6px; }
</style>
