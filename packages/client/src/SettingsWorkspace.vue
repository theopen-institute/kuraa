<script setup lang="ts">
// Settings › Workspace (decision 0064): the open workspace's own settings, kept
// in the workspace, for everyone in it: its people and servers, and inviting
// people (DevicesSection), each opening a view of their own in this one's place
// (MemberView, 0111: their role, their computers, removing them, a computer lost
// or stolen); its groups and permissions (RulesSection); and, at the end, the
// two ways out (0111): Leave this workspace (you are taken out, as an admin takes
// someone out, and everyone is told; not the owner, who hands the role on first),
// and, where the host allows it, Remove this device from this workspace (local:
// this computer stops syncing it and takes it off its list; its folder stays, and
// no one is told). Its branch and version are not shown here (0230). Its name is
// the section's heading, renamed there (SettingsWindow, 0061). Which components
// it uses (its features, and their settings; its online copy) is in Settings ›
// Components, in its Workspace column (0095); which of them fills each of its slots, where more than one offers to
// (0417 §7: search, citing, compiling…), is chosen here, kept in the workspace for everyone in it (SlotChoices). Each of these is done at once,
// asking first where it should, as it always was: none waits for the window to
// close.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { HostApi, HubApi, PeersInfo, WorkspaceInfo } from './api.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import DevicesSection from './DevicesSection.vue';
import RulesSection from './RulesSection.vue';
import MemberView from './MemberView.vue';
import type { Who } from './peopleView.js';
import type { SlotOffer } from './featureHost.js';
import SlotChoices from './SlotChoices.vue';

const props = defineProps<{
  api: HostApi;
  workspace: WorkspaceInfo | null;
  /** The hub, and this workspace's id on it: its People hand it to a server of yours (0442). */
  hub?: HubApi;
  hubWorkspace?: string | null;
  /** The host lets people take this workspace off its list. */
  canRemove: boolean;
  /** The slots (0417 §7), the workspace's among them; whether you may choose them (as you may its features); choosing. */
  slotOffers: SlotOffer[];
  mayChooseSlots: boolean;
  setSlot: (slot: SlotOffer['slot'], chosen: string | null) => Promise<void>;
}>();
/** `you`: Settings › You, where a device removed from another of yours signs in again (0433). */
const emit = defineEmits<{ remove: []; invite: []; permissions: [path: string]; you: [] }>();
/** A person's or server's own view, open in the section's place (0111); the rest stays, hidden. */
const member = ref<Who | null>(null);

/** Who you are here, for Leave this workspace (0111): read when the section opens, and again after leaving. */
const peers = shallowRef<PeersInfo | null>(null);
const leaveError = shallowRef<unknown>(null);
const leaving = ref(false);
async function loadPeers() {
  try {
    peers.value = await props.api.peers();
  } catch {
    peers.value = null;
  }
}
onMounted(() => void loadPeers());
/** You, as a person in a workspace with a policy, on a device still in it; null otherwise (nothing to leave, or a server). */
const me = computed(() => {
  const i = peers.value?.enabled ? peers.value : null;
  if (!i?.people?.founded || i.removed) return null;
  return i.people.people.find((p) => p.you) ?? null;
});
async function leave() {
  const you = me.value;
  if (!you || you.role === 'owner' || !props.workspace) return;
  if (!(await askConfirm(S.menu.leaveAsk(props.workspace.name), S.menu.leave, true))) return;
  leaving.value = true;
  leaveError.value = null;
  try {
    await props.api.removePerson(you.id);
  } catch (e) {
    leaveError.value = e;
  } finally {
    leaving.value = false;
    await loadPeers();
  }
}
</script>

<template>
  <div data-testid="settings-workspace">
    <template v-if="workspace">
      <MemberView v-if="member" :key="`${member.kind}:${member.id}`" :api="api" :who="member" @back="member = null" />
      <div v-show="!member" class="workspace-main">
      <DevicesSection :api="api" :hub="hub" :hub-workspace="hubWorkspace ?? null" @invite="emit('invite')" @open="(w) => (member = w)" @you="emit('you')" />
      <RulesSection :api="api" @permissions="(p) => emit('permissions', p)" />
      <SlotChoices scope="workspace" :offers="slotOffers" :may-choose="mayChooseSlots" :set-slot="setSlot" />
      <section v-if="me || canRemove" class="settings-part settings-danger">
        <!-- The owner's Leave is greyed out; why, and what to do, sits on its line (0230). -->
        <div v-if="me" class="pref-row leave-row">
          <span class="leave-line">
            <button type="button" class="danger" :disabled="me.role === 'owner' || leaving" :title="me.role === 'owner' ? S.menu.leaveOwnerTitle : S.menu.leaveTitle" :aria-describedby="me.role === 'owner' ? 'leave-owner-note' : undefined" data-testid="menu-leave-workspace" @click="leave">{{ S.menu.leaveWorkspace }}</button><HelpTip :text="S.menu.leaveAbout" :about="S.menu.leaveWorkspace" />
            <span v-if="me.role === 'owner'" id="leave-owner-note" class="pref-note leave-owner" :title="S.menu.leaveOwnerTitle" data-testid="leave-owner">{{ S.menu.leaveOwner }}</span>
          </span>
        </div>
        <div v-if="canRemove" class="pref-row leave-row">
          <span><button type="button" class="danger" :title="S.menu.removeWorkspaceTitle" data-testid="menu-remove-workspace" @click="emit('remove')">{{ S.menu.removeWorkspace }}</button><HelpTip :text="S.menu.removeWorkspaceAbout" :about="S.menu.removeWorkspace" /></span>
        </div>
        <ErrorBanner v-if="leaveError" :error="leaveError" inline />
      </section>
      </div>
    </template>
    <p v-else class="pref-note settings-none">{{ S.sections.noWorkspace }}</p>
  </div>
</template>

<style scoped>
.leave-row { display: grid; gap: var(--sp-4); justify-items: start; }
.leave-line { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--sp-8); row-gap: var(--sp-4); }
.leave-owner::before { content: '← ' / ''; }
</style>
