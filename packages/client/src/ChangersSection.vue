<script setup lang="ts">
// Settings › Workspace › Permissions: who can change things (0508). Everyone in
// the workspace, or only the people chosen, each ticked or not; the others read
// everything and comment, and whatever they change reaches no one else. Admins
// always can (the permission names them), so theirs is ticked and fixed. Behind
// it, an ordinary group and the whole workspace's permission naming it and the
// admins (the host's changers.ts); the group is never shown by its name. Where the
// Default permission says who changes the workspace in a way of its own, this
// says so and leaves it to that.
import { computed } from 'vue';
import type { HostApi, PeopleInfo } from './api.js';
import { askConfirm } from './ask.js';
import { S } from './strings.js';
import { useAction } from './actions.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ api: HostApi; people: PeopleInfo }>();
const emit = defineEmits<{ changed: [] }>();
const { busy, error, act } = useAction(async () => emit('changed'));

const state = computed(() => props.people.changers ?? 'everyone');
const nameOf = (p: PeopleInfo['people'][number]) => `${p.name ?? `${p.id.slice(0, 8)}…`}${p.you ? S.people.you : ''}`;
const isAdmin = (p: PeopleInfo['people'][number]) => p.role === 'admin' || p.role === 'owner';

async function choose(to: 'everyone' | 'chosen') {
  if (to === state.value || busy.value) return;
  // Choosing changes no one's say yet, but whoever joins after reads only; everyone again lets those reading change.
  const ok = to === 'chosen' ? await askConfirm(S.rules.toChosenAsk, S.rules.toChosen) : await askConfirm(S.rules.toEveryoneAsk, S.rules.toEveryone);
  if (ok) void act(() => props.api.setChangers(to));
}
function setChanges(p: PeopleInfo['people'][number], may: boolean) {
  void act(() => props.api.setChanges(p.id, may));
}
</script>

<template>
  <section class="menu-section changers" data-testid="changers">
    <h3>{{ S.rules.changers }}<HelpTip :text="S.rules.changersAbout" :about="S.rules.changers" /></h3>
    <p v-if="state === 'set'" class="menu-facts" data-testid="changers-set">{{ S.rules.changersSet }}</p>
    <template v-else>
      <div v-if="people.admin && !people.held" class="segmented" role="group" :aria-label="S.rules.changers">
        <button type="button" :class="{ active: state === 'everyone' }" :aria-pressed="state === 'everyone'" :disabled="busy" data-testid="changers-everyone" @click="choose('everyone')">{{ S.rules.everyone }}</button>
        <button type="button" :class="{ active: state === 'chosen' }" :aria-pressed="state === 'chosen'" :disabled="busy" data-testid="changers-chosen" @click="choose('chosen')">{{ S.rules.chosen }}</button>
      </div>
      <p v-else-if="state === 'everyone'" class="menu-facts" data-testid="changers-anyone">{{ S.rules.anyone }}</p>
      <template v-if="state === 'chosen'">
        <ul class="menu-devices changers-list" data-testid="changers-list">
          <li v-for="p in people.people" :key="p.id" :data-testid="`changer:${p.name ?? p.id}`">
            <span class="device-who">{{ nameOf(p) }}</span>
            <label class="check" :title="isAdmin(p) ? S.rules.adminAlways : undefined">
              <input
                type="checkbox"
                :checked="!!p.changes"
                :disabled="busy || !people.admin || !!people.held || isAdmin(p)"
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
  </section>
</template>

<style scoped>
.changers .segmented { align-self: flex-start; justify-self: start; width: max-content; margin-bottom: var(--sp-8); }
.changers-list .check { display: flex; gap: var(--sp-6); align-items: center; font-size: var(--fs-13); margin-left: auto; }
</style>
