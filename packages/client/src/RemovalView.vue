<script setup lang="ts">
// A removal's own view (0072), opened from Workspace settings' Recent removals in its place, with a way back: what
// was removed and by whom, who has heard of it so far and who not yet (it takes effect on a device as it hears of
// it), and, for a person taken out, inviting them again (0111).
import { computed } from 'vue';
import type { HostApi } from './api.js';
import { S } from './strings.js';
import { usePeers } from './polling.js';
import { isAdmin, memberName, members, type Info } from './peopleView.js';

const props = defineProps<{ api: HostApi; op: string }>();
const emit = defineEmits<{ back: []; invite: [] }>();
// The people and the removals, read every 3 s while shown (polling.ts).
const { info } = usePeers(() => props.api);

const i = computed<Info | null>(() => (info.value?.enabled ? info.value : null));
/** The removal, as the workspace has it now; none once it is no longer among the latest. */
const r = computed(() => i.value?.people?.removals?.find((x) => x.op === props.op) ?? null);
/** Those in the workspace now who have not heard of it: not its subject, not whoever made it. */
const waiting = computed(() => {
  if (!i.value || !r.value) return [];
  const heard = new Set([r.value.who, r.value.by, ...r.value.confirmedBy]);
  return members(i.value).map(memberName).filter((n) => !heard.has(n));
});
const mayInvite = computed(() => !!i.value && r.value?.kind === 'person' && isAdmin(i.value) && i.value.canInvite && !i.value.removed);
</script>

<template>
  <div class="removal-view" data-testid="removal-view">
    <div class="subpanel-head">
      <button type="button" class="subpanel-back" data-testid="removal-back" @click="emit('back')">{{ S.person.back(S.sections.workspace) }}</button>
      <h4 data-testid="removal-title">{{ r ? S.people.removal(r.kind, r.who, r.by) : '' }}</h4>
    </div>
    <section v-if="r" class="settings-part removal-part">
      <p class="menu-facts" data-testid="removal-heard">{{ S.people.heardBy(r.confirmedBy) }}</p>
      <p v-if="waiting.length" class="menu-facts" data-testid="removal-waiting">{{ S.people.notHeardBy(waiting) }}</p>
      <div v-if="mayInvite" class="removal-invite">
        <button type="button" data-testid="removal-invite" @click="emit('invite')">{{ S.devices.invite }}</button>
        <span class="menu-facts">{{ S.people.inviteAgain(r.who) }}</span>
      </div>
    </section>
    <p v-else-if="info" class="menu-facts" data-testid="removal-gone">{{ S.people.removalGone }}</p>
  </div>
</template>

<style scoped>
.removal-part { gap: var(--sp-10); }
.removal-invite { display: grid; gap: var(--sp-4); justify-items: start; padding-top: var(--sp-10); border-top: 1px solid var(--border); }
</style>
