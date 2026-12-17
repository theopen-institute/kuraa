<script setup lang="ts">
// A claim of ownership made in the place of an owner who lost every device and their recovery key, handed back to
// their new identity (docs/decisions/0862-an-owner-who-lost-everything-and-what-comes-back.md): a link for one person, made by the
// claim's owner once they are sure who it is for, whose holder takes the places the claim kept for the owner and the
// owner's role as their join counts (members.ts, givePlacesByLinks). In the claim dialog's last step, and in People
// for as long as the claim is yours.
import { ref } from 'vue';
import type { HostApi } from './hostApi.js';
import { askConfirm } from './ask.js';
import { ago } from './labels.js';
import { S } from './strings.js';

const props = defineProps<{
  api: HostApi;
  /** The owner the claim was made in the place of, by their name. */
  owner: string;
  /** When a link of this device's for it, not used yet, was made (PeopleInfo.handBack.invited). */
  invited?: number;
}>();

const link = ref<string | null>(null);
const busy = ref(false);
const note = ref<string | null>(null);

async function make() {
  if (busy.value || !(await askConfirm(S.claim.handBackAsk(props.owner), S.claim.handBackConfirm))) return;
  busy.value = true;
  note.value = null;
  try {
    link.value = (await props.api.createLink({ hours: 24 * 7, once: true, owner: true })).link;
  } catch (e) {
    note.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(link.value ?? '');
    note.value = S.common.copied;
  } catch {
    // No clipboard here: select the text, to copy by hand.
    (document.querySelector('[data-testid=hand-back-link]') as HTMLTextAreaElement | null)?.select();
  }
}
</script>

<template>
  <details class="hand-back" data-testid="hand-back" :open="!!link || !!invited">
    <summary class="menu-subhead">{{ S.claim.handBackHead(owner) }}</summary>
    <p class="menu-facts">{{ S.claim.handBackAbout(owner) }}</p>
    <p v-if="invited && !link" class="menu-facts" data-testid="hand-back-invited">{{ S.claim.handBackInvited(ago(invited)) }}</p>
    <template v-if="link">
      <textarea class="hand-back-link" readonly rows="3" spellcheck="false" :value="link" data-testid="hand-back-link" @focus="($event.target as HTMLTextAreaElement).select()" />
      <div class="menu-actions"><button type="button" data-testid="hand-back-copy" @click="copy">{{ S.common.copy }}</button></div>
    </template>
    <div v-else class="menu-actions"><button type="button" :disabled="busy" data-testid="hand-back-make" @click="make">{{ S.claim.handBackButton(owner) }}</button></div>
    <p v-if="note" class="menu-facts" role="status">{{ note }}</p>
  </details>
</template>

<style scoped>
.hand-back { display: grid; gap: var(--sp-4); justify-items: start; }
.hand-back > * { margin: 0; }
.hand-back-link { width: 100%; font: inherit; font-size: var(--fs-12); resize: none; word-break: break-all; }
</style>
