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
// it uses (its features, and their settings; its online copy) is in Settings ›
// Components, in its Workspace column (0095); which of them fills each of its slots, where more than one offers to
// (0417 §7: search, citing, compiling…), is chosen here, kept in the workspace for everyone in it (SlotChoices). Each of these is done at once,
// asking first where it should, as it always was: none waits for the window to
// close.
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { HostApi, HubApi, PeersInfo, WorkspaceInfo } from './api.js';
import { askConfirm, askTell } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import DevicesSection from './DevicesSection.vue';
import RulesSection from './RulesSection.vue';
import MemberView from './MemberView.vue';
import RemovalView from './RemovalView.vue';
import { mayClaim as mayClaimHere, type Who } from './peopleView.js';
import type { SlotOffer } from './featureHost.js';
import SlotChoices from './SlotChoices.vue';
import WorkspaceHealth from './WorkspaceHealth.vue';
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
  /** The host copies folders (its owner's): Duplicate… (0914). */
  canDuplicate?: boolean;
  /** The slots (0417 §7), the workspace's among them; whether you may choose them (as you may its features); choosing. */
  slotOffers: SlotOffer[];
  mayChooseSlots: boolean;
  setSlot: (slot: SlotOffer['slot'], chosen: string | null) => Promise<void>;
}>();
/** `you`: Settings › You, where a device removed from another of yours signs in again (0433). */
const emit = defineEmits<{ remove: []; delete: []; duplicate: []; invite: []; rejoin: []; permissions: [path: string]; open: [path: string]; you: [] }>();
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
onMounted(() => void loadPeers());
/**
 * Its health and what it is made of (0744), its owner's and admins' (anyone's where there is no policy yet): read as
 * the section opens, never kept.
 */
const { facts, load: loadHealth } = useHealthFacts(() => props.api);
const health = computed(() => seesHealth(peers.value));
onMounted(() => void loadHealth());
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

/** Sealed (0073), and whether you own it: Switch to sealed refs… (0868) is the owner's, at the foot (0876). */
const sealed = computed(() => (peers.value?.enabled ? peers.value.people?.sealed ?? null : null));
const youOwn = computed(() => {
  const i = peers.value?.enabled ? peers.value : null;
  return !!me.value && !!i?.people && me.value.id === i.people.owner;
});
const switchingRefs = ref(false);
const refsError = shallowRef<unknown>(null);
async function switchSealedRefs() {
  if (!(await askConfirm(S.rules.sealedRefsAsk, S.rules.sealedRefsButton))) return;
  switchingRefs.value = true;
  refsError.value = null;
  try {
    await props.api.switchSealedRefs();
  } catch (e) {
    refsError.value = e;
  } finally {
    switchingRefs.value = false;
    await loadPeers();
  }
}

/** Made unsealed by its owner's choice (0914), and theirs to seal: Seal…, for good. */
const unsealed = computed(() => (peers.value?.enabled ? !!peers.value.people?.unsealed : false));
const sealing = ref(false);
async function seal() {
  if (!(await askConfirm(S.rules.sealAsk, S.rules.sealButton))) return;
  sealing.value = true;
  refsError.value = null;
  try {
    await props.api.seal();
  } catch (e) {
    refsError.value = e;
  } finally {
    sealing.value = false;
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
      <WorkspaceHealth v-if="health" :api="api" :facts="facts" @changed="loadHealth" />
      <DevicesSection :api="api" :hub="hub" :hub-workspace="hubWorkspace ?? null" :workspace-name="workspace.name" @invite="emit('invite')" @rejoin="emit('rejoin')" @open="(w) => (member = w)" @removal="(op) => (removal = op)" @you="emit('you')" />
      <RulesSection :api="api" @permissions="(p) => emit('permissions', p)" @open="(p) => emit('open', p)" />
      <SlotChoices scope="workspace" :offers="slotOffers" :may-choose="mayChooseSlots" :set-slot="setSlot" />
      <WorkspaceKept v-if="health" :facts="facts" />
      <!-- The commands (0876): Claim ownership…, for anyone but the owner; Switch to sealed refs…, the owner's;
           Seal… (0914), the owner's, where they made it unsealed; Duplicate… (0914), on a computer of your own. -->
      <section v-if="mayClaim || (sealed && youOwn) || (unsealed && youOwn) || canDuplicate" class="settings-part">
        <!-- Claim ownership (0753): a fork, you its owner, which others join or not; its dialog says what it does. Not
             for the owner (0876), who has nothing to claim; a workspace waiting to begin again offers it in People. -->
        <div v-if="mayClaim" class="pref-row">
          <span><button type="button" data-testid="menu-claim" @click="claiming = true">{{ S.claim.open }}</button><HelpTip :text="S.menu.claimAbout" :about="S.claim.open" /></span>
        </div>
        <!-- Sealed refs (0868): the owner's word, for good; here among the commands, not under Permissions (0876). -->
        <div v-if="sealed && youOwn && !sealed.sealedRefs" class="pref-row">
          <span><button type="button" :disabled="switchingRefs" data-testid="sealed-refs-switch" @click="switchSealedRefs">{{ S.rules.sealedRefsSwitch }}</button><HelpTip :text="S.rules.sealedRefsAbout" :about="S.rules.sealedRefsSwitch" /></span>
        </div>
        <p v-if="sealed?.sealedRefs" class="pref-hint" data-testid="sealed-refs-line">{{ S.rules.sealedRefsLine }}</p>
        <!-- Seal… (0914): a workspace its owner made unsealed, sealed by their word, for good. -->
        <div v-if="unsealed && youOwn" class="pref-row">
          <span><button type="button" :disabled="sealing" data-testid="workspace-seal" @click="seal">{{ S.rules.seal }}</button><HelpTip :text="S.rules.sealAbout" :about="S.rules.seal" /></span>
        </div>
        <!-- Duplicate… (0914): its folder copied beside it, the copy a workspace of your own, unsealed if ticked. -->
        <div v-if="canDuplicate" class="pref-row">
          <span><button type="button" data-testid="menu-duplicate-workspace" @click="emit('duplicate')">{{ S.menu.duplicateWorkspace }}</button><HelpTip :text="S.menu.duplicateAbout" :about="S.menu.duplicateWorkspace" /></span>
        </div>
        <ErrorBanner v-if="refsError" :error="refsError" inline />
      </section>
      <ClaimOwnershipDialog v-if="claiming" :api="api" :workspace="workspace.name" @cancel="claiming = false" @claimed="claimed" />
      <section v-if="me || canRemove" class="settings-part settings-danger">
        <!-- The owner may not leave (0230): the dialog it opens says why, and what to do (0484), as it is rare. -->
        <div v-if="me" class="pref-row leave-row">
          <span class="leave-line">
            <button type="button" class="danger" :disabled="leaving" data-testid="menu-leave-workspace" @click="leave">{{ S.menu.leaveWorkspace }}</button><HelpTip :text="S.menu.leaveAbout" :about="S.menu.leaveWorkspace" />
          </span>
        </div>
        <div v-if="canRemove" class="pref-row leave-row">
          <span><button type="button" class="danger" data-testid="menu-remove-workspace" @click="emit('remove')">{{ S.menu.removeWorkspace }}</button><HelpTip :text="S.menu.removeWorkspaceAbout" :about="S.menu.removeWorkspace" /></span>
        </div>
        <!-- Deleted everywhere (0545): only where no one else is in it, and the host lets it be taken off the list. -->
        <div v-if="canRemove && hub && alone" class="pref-row leave-row">
          <span><button type="button" class="danger" data-testid="menu-delete-workspace" @click="emit('delete')">{{ S.menu.deleteWorkspace }}</button><HelpTip :text="S.menu.deleteWorkspaceAbout" :about="S.menu.deleteWorkspace" /></span>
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
