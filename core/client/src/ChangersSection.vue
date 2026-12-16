<script setup lang="ts">
// Settings › Workspace › Permissions: who can change things (0508), its first row,
// the whole workspace's say on editing, as the line beneath it is on reading. Everyone in
// the workspace, or only the people chosen, each ticked or not; the others read
// everything and comment, and whatever they change reaches no one else. Admins
// always can (the permission names them), so theirs is ticked and fixed. Behind
// it, an ordinary group and the whole workspace's permission naming it and the
// admins (the host's changers.ts); the group is never shown by its name. Where the
// whole workspace's permission says who changes it in a way of its own, this says
// whom, with Change… opening that permission (no Default row of its own beside it).
import { computed } from 'vue';
import type { HostApi, PeopleInfo } from './api.js';
import { askConfirm } from './ask.js';
import { S } from './strings.js';
import { useAction } from './actions.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ api: HostApi; people: PeopleInfo; /** Whom the workspace's permission names, where set in a way of its own. */ setWords: string }>();
const emit = defineEmits<{ changed: []; changeSet: [] }>();
const { busy, error, act } = useAction(async () => emit('changed'));

const state = computed(() => props.people.changers ?? 'everyone');
const nameOf = (p: PeopleInfo['people'][number]) => `${p.name ?? `${p.id.slice(0, 8)}…`}${p.you ? S.people.you : ''}`;
const isAdmin = (p: PeopleInfo['people'][number]) => p.role === 'admin' || p.role === 'owner';

async function choose(to: 'everyone' | 'chosen') {
  if (to === state.value || busy.value) return;
  // Choosing takes no one's say, nor that of whoever joins by a link letting them change things (0729): not asked.
  // Everyone again lets those reading change: asked.
  if (to === 'everyone' && !(await askConfirm(S.rules.toEveryoneAsk, S.rules.toEveryone))) return;
  void act(() => props.api.setChangers(to));
}
function setChanges(p: PeopleInfo['people'][number], may: boolean) {
  void act(() => props.api.setChanges(p.id, may));
}
</script>

<template>
  <div class="changers" data-testid="changers">
    <div v-if="state === 'set'" class="changers-row">
      <span>{{ S.rules.changers }}<HelpTip :text="S.rules.changersSetAbout" :about="S.rules.changers" /></span>
      <span class="device-state" data-testid="changers-set">{{ setWords }}</span>
      <button v-if="people.admin" type="button" data-testid="changers-change" @click="emit('changeSet')">{{ S.rules.change }}</button>
    </div>
    <template v-else>
      <!-- A row of its own, the choice beside its name; read only where not an admin's to make. -->
      <div class="changers-row">
        <span>{{ S.rules.changers }}<HelpTip :text="S.rules.changersAbout" :about="S.rules.changers" /></span>
        <div v-if="people.admin" class="segmented" role="group" :aria-label="S.rules.changers">
          <button type="button" :class="{ active: state === 'everyone' }" :aria-pressed="state === 'everyone'" :disabled="busy" data-testid="changers-everyone" @click="choose('everyone')">{{ S.rules.everyone }}</button>
          <button type="button" :class="{ active: state === 'chosen' }" :aria-pressed="state === 'chosen'" :disabled="busy" data-testid="changers-chosen" @click="choose('chosen')">{{ S.rules.chosen }}</button>
        </div>
        <span v-else class="device-state" data-testid="changers-anyone">{{ state === 'everyone' ? S.rules.everyone : S.rules.chosen }}</span>
      </div>
      <template v-if="state === 'chosen'">
        <ul class="menu-devices changers-list" data-testid="changers-list">
          <li v-for="p in people.people" :key="p.id" :data-testid="`changer:${p.name ?? p.id}`">
            <span class="device-who">{{ nameOf(p) }}</span>
            <label class="check" :title="isAdmin(p) ? S.rules.adminAlways : undefined">
              <input
                type="checkbox"
                :checked="!!p.changes"
                :disabled="busy || !people.admin || isAdmin(p)"
                :data-testid="`changes:${p.name ?? p.id}`"
                @change="setChanges(p, ($event.target as HTMLInputElement).checked)"
              >
              <span>{{ p.changes ? S.rules.canChange : S.rules.readsOnly }}</span>
            </label>
          </li>
        </ul>
        <p class="menu-facts">{{ S.rules.chosenAbout }} {{ S.rules.adminAlways }}</p>
      </template>
    </template>
    <ErrorBanner v-if="error" :error="error" inline />
  </div>
</template>

<style scoped>
.changers { display: grid; gap: var(--sp-8); }
.changers-row { display: flex; flex-wrap: wrap; gap: var(--sp-8); align-items: center; justify-content: space-between; }
.changers .segmented { width: max-content; }
.changers-list .check { display: flex; gap: var(--sp-6); align-items: center; font-size: var(--fs-13); margin-left: auto; }
</style>
