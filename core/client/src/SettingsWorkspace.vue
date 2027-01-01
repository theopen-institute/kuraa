<script setup lang="ts">
// Settings › Workspace (decision 0064): the open workspace's own settings, kept
// in the workspace, for everyone in it: its people and servers, and inviting
// people (DevicesSection), each opening a view of their own in this one's place
// (MemberView, 0111: their role, their computers, removing them, a computer lost
// or stolen); its groups and permissions (RulesSection); and, at the end, the
// two ways out (0111): Leave this workspace (you are taken out, as an admin takes
// someone out, and everyone is told; not the owner, who hands the role on first),
// and, where the host allows it, Remove this device from this workspace (local:
// this computer stops syncing it and takes it off its list; its folder stays, unless
// moved to the Trash with it, and no one is told), and, where no one else is in it,
// Delete this workspace (0545: off all your computers, each folder in the Trash). Its branch and version are not shown here (0230). Its name is
// the section's heading, renamed there (SettingsWindow, 0061). Which components
// it uses (its features, and their settings) is in Settings ›
// Components, in its Workspace tab (0095, 0614), and so is which of them does what several offer to (0417 §7, 1007).
// What a component has of yours for this workspace alone (a site linked to it, your backups of it) is here, a card each
// (1086, WorkspaceCards). Each of these is done at once,
// asking first where it should, as it always was: none waits for the window to
// close.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { FeatureStatus } from '@kuraa-writer/page-kit';
import type { HostApi, HubApi, PeersInfo, WorkspaceInfo } from './api.js';
import type { ActiveFeature } from './features.js';
import { askConfirm, askTell } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import { S } from './strings.js';
import DevicesSection from './DevicesSection.vue';
import RulesSection from './RulesSection.vue';
import PrivacySection from './PrivacySection.vue';
import MemberView from './MemberView.vue';
import RemovalView from './RemovalView.vue';
import { mayClaim as mayClaimHere, type Who } from './peopleView.js';
import WorkspaceHealth from './WorkspaceHealth.vue';
import WorkspaceCards from './WorkspaceCards.vue';
import WorkspaceFiles from './WorkspaceFiles.vue';
import WorkspaceKept from './WorkspaceKept.vue';
import ClaimOwnershipDialog from './ClaimOwnershipDialog.vue';
import { seesHealth, useHealthFacts } from './workspaceHealth.js';

const props = defineProps<{
  api: HostApi;
  workspace: WorkspaceInfo | null;
  /** The hub, and this workspace's id on it: its People hand it to a server of yours (0442). */
  hub?: HubApi;
  hubWorkspace?: string | null;
  /** The host lets people take this workspace off its list. */
  canRemove: boolean;
  /** The components' parts in use, and how each stands: those with something of yours for this workspace have a card here (1086). */
  parts: readonly ActiveFeature[];
  features: readonly FeatureStatus[];
  /** The component whose card was asked for (0183), if one was. */
  cardAt?: { id: string } | null;
  /** What a new document is made as here, and who you are: for how the workspace treats its files (1153). */
  documents: { id: string; label: string } | null;
  by: { name: string; email: string };
}>();
/** `you`: Settings › You, where a device removed from another of yours signs in again (0433). */
const emit = defineEmits<{ remove: []; delete: []; invite: []; rejoin: []; permissions: [path: string]; open: [path: string]; you: []; switch: [id: string]; component: [id: string]; yourServer: [key: string]; behaves: [] }>();
/** A person's or server's own view, open in the section's place (0111); the rest stays, hidden. */
const member = ref<Who | null>(null);
/** A recent removal's own view (0072), by its policy entry, open in the section's place the same way. */
const removal = ref<string | null>(null);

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
/** Not yet read, whether its health has anything to say, over all the rest (1121). */
const waiting = ref(true);
onMounted(() => void Promise.all([loadPeers(), loadHealth()]).finally(() => (waiting.value = false)));
/**
 * Its health and what it is made of (0744), its owner's and admins' (anyone's where there is no policy yet): read as
 * the section opens, never kept. Anyone else is told there of their own changes that had no effect alone (1084).
 */
const { facts, load: loadHealth } = useHealthFacts(() => props.api);
const health = computed(() => seesHealth(peers.value));
/** You, as a person in a workspace with a policy, on a device still in it; null otherwise (nothing to leave, or a server). */
const me = computed(() => {
  const i = peers.value?.enabled ? peers.value : null;
  if (!i?.people?.founded || i.removed) return null;
  return i.people.people.find((p) => p.you) ?? null;
});
/**
 * Claim ownership… (0753): for anyone with a copy that syncs but its owner (0902: on a device taken out too); a fork,
 * said in its own dialog of steps, so no longer a danger button among the others.
 */
const mayClaim = computed(() => !!peers.value?.enabled && mayClaimHere(peers.value));
const claiming = ref(false);
/**
 * Whether no one else is in it (0545), for Delete this workspace…: one that does not sync, or whose people are you
 * alone. Not known till its people are read. Whether a server holds it is the hub's to say, as it is asked.
 */
const alone = computed(() => {
  const i = peers.value;
  if (!i) return false;
  if (!i.enabled) return true;
  return !!i.people && !i.removed && i.people.people.every((p) => p.you);
});
async function leave() {
  const you = me.value;
  if (!you || !props.workspace) return;
  // The owner may not leave (0230): said here, when asked, not on the panel (0484).
  if (you.role === 'owner') return void (await askTell(alone.value ? S.menu.leaveAlone(props.workspace.name) : S.menu.leaveOwner(props.workspace.name)));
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

/** Claimed (0753): People read again, this copy now the claim. */
async function claimed() {
  claiming.value = false;
  await loadPeers();
}
</script>

<template>
  <div data-testid="settings-workspace">
    <template v-if="workspace">
      <MemberView v-if="member" :key="`${member.kind}:${member.id}`" :api="api" :who="member" :workspace-name="workspace.name" @back="member = null" />
      <RemovalView v-else-if="removal" :key="removal" :api="api" :op="removal" @back="removal = null" @invite="emit('invite')" />
      <div v-show="!member && !removal" class="workspace-main">
      <span v-if="waiting" hidden data-waiting />
      <WorkspaceHealth v-if="peers" :api="api" :facts="facts" :yours="!health" @changed="loadHealth" @your-server="(key) => emit('yourServer', key)" />
      <DevicesSection :api="api" :hub="hub" :hub-workspace="hubWorkspace ?? null" :workspace-name="workspace.name" @invite="emit('invite')" @rejoin="emit('rejoin')" @open="(w) => (member = w)" @removal="(op) => (removal = op)" @you="emit('you')" @switch="(id) => emit('switch', id)" />
      <RulesSection :api="api" @permissions="(p) => emit('permissions', p)" @open="(p) => emit('open', p)" />
      <!-- Privacy (0914): whether it is sealed, and whether its owner reads everything; changed there where it can be. -->
      <PrivacySection :api="api" @changed="loadPeers" />
      <!-- How it treats its files (0878, 1153), for everyone in it. -->
      <WorkspaceFiles :api="api" :workspace="workspace" :documents="documents" :by="by" @changed="emit('behaves')" />
      <!-- What components have of yours for it alone (1086): its links to your sites, your backups of it. -->
      <WorkspaceCards :api="api" :parts="parts" :features="features" :at="cardAt ?? null" @open="(id) => emit('component', id)" />
      <WorkspaceKept v-if="health" :api="api" :facts="facts" @changed="() => { void loadHealth(); void loadPeers(); }" />
      <!-- The command (0876): Claim ownership…, for anyone but the owner. Seal… is Privacy's; Duplicate… is beside
           Rename… in the heading (0953). -->
      <section v-if="mayClaim" class="settings-part">
        <!-- Claim ownership (0753): a fork, you its owner, which others join or not; its dialog says what it does. Not
             for the owner (0876), who has nothing to claim; a workspace waiting to begin again offers it in People. -->
        <div class="pref-row">
          <span><button type="button" data-testid="menu-claim" @click="claiming = true">{{ S.claim.open }}</button></span>
        </div>
      </section>
      <ClaimOwnershipDialog v-if="claiming" :api="api" :workspace="workspace.name" @cancel="claiming = false" @claimed="claimed" />
      <section v-if="me || canRemove" class="settings-part settings-danger">
        <!-- The owner may not leave (0230): the dialog it opens says why, and what to do (0484), as it is rare. -->
        <div v-if="me" class="pref-row leave-row">
          <span class="leave-line">
            <button type="button" class="danger" :disabled="leaving" data-testid="menu-leave-workspace" @click="leave">{{ S.menu.leaveWorkspace }}</button>
          </span>
        </div>
        <div v-if="canRemove" class="pref-row leave-row">
          <span><button type="button" class="danger" data-testid="menu-remove-workspace" @click="emit('remove')">{{ S.menu.removeWorkspace }}</button></span>
        </div>
        <!-- Deleted everywhere (0545): only where no one else is in it, and the host lets it be taken off the list. -->
        <div v-if="canRemove && hub && alone" class="pref-row leave-row">
          <span><button type="button" class="danger" data-testid="menu-delete-workspace" @click="emit('delete')">{{ S.menu.deleteWorkspace }}</button></span>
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
</style>
