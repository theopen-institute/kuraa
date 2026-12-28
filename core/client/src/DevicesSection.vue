<script setup lang="ts">
// Settings › Workspace's People and Servers (decisions 0064, 0068, 0111): the
// people by role (the owner, admins, members), then the servers in a section of
// their own, each on a line with whether they are online (from their
// computers). A line opens their own view (MemberView: their role, their
// computers, removing them, a computer lost or stolen); nothing on the list
// itself changes anything, so nothing is done by a click gone astray. Admins
// invite people, at the foot of People; the owner adds a server (AddServerDialog:
// one of theirs, or any by an invite link) at the foot of Servers, or beside
// Invite while there is no server yet to make that section. With no
// policy yet, everyone has the same say (0038), there are no people to list,
// and the computers are listed instead.
import { computed, ref } from 'vue';
import { browserStorage } from '@kuraa-writer/page-kit';
import type { HostApi, HubApi, YourServer } from './api.js';
import { askConfirm, askText } from './ask.js';
import { time } from './labels.js';
import { usePeers } from './polling.js';
import { useAction } from './actions.js';
import { S } from './strings.js';
import AddServerDialog from './AddServerDialog.vue';
import ClaimOwnershipDialog from './ClaimOwnershipDialog.vue';
import { claimWords, joinedWords } from './claims.js';
import ErrorBanner from './ErrorBanner.vue';
import FormerServers from './FormerServers.vue';
import HandBackOwner from './HandBackOwner.vue';
import HelpTip from './HelpTip.vue';
import MemberRow from './MemberRow.vue';
import { deviceState, deviceSync, isAdmin, label, onServer, managesServers, members, networkSaid, NO_CONTACT_MS, others, type Info, type Who } from './peopleView.js';

const props = defineProps<{
  api: HostApi;
  /** The hub, and this workspace's id on it: a server of yours is handed it from here (0442). */
  hub?: HubApi;
  hubWorkspace?: string | null;
  /** The workspace's name: typed to confirm a claim of ownership (0753). */
  workspaceName?: string;
}>();
/**
 * `you`: Settings › You, to sign in again on a device removed from another of yours (0433). `rejoin`: Add a workspace…
 * opened to join this one again by a new invite link (0730), where this device was removed or waits for a link.
 */
const emit = defineEmits<{ invite: []; open: [who: Who]; removal: [op: string]; you: []; rejoin: [] }>();
// The people and their computers, read every 3 s while shown (polling.ts).
const { info, load } = usePeers(() => props.api);
// Busy while something is done, what went wrong said, the people read again after (actions.ts).
const { busy, error, act } = useAction(load);

/**
 * The primary device taken from an earlier sign-in of one of this person's devices (1044): that sign-in signed out by
 * their identity, as any device of theirs is in Settings › You (it asks that it is them), which leaves no primary
 * device to wait for; then this device made it.
 */
async function takeFromGone() {
  const i = info.value;
  const key = i?.enabled ? i.settling?.writerGone : undefined;
  if (!key) return;
  await props.api.revokeKey(key);
  await props.api.orderHere(true);
}

/** Add a server… open (0507): your servers, and an invite link for any other. */
const addingServer = ref(false);
/** Go back to an earlier point… (1020) is open. */
/** Your servers handed the workspace there, said to be joining until they are in it. */
const handed = ref<YourServer[]>([]);
const joining = (i: Info) => handed.value.filter((s) => !i.people?.servers?.some((x) => x.key === s.key));
const handOver = (s: YourServer) => {
  if (!handed.value.some((x) => x.key === s.key)) handed.value = [...handed.value, s];
};

/** A server taken out before, blocked (0121): its key shut out of the workspace for good. */
async function blockFormer(f: { key: string; name: string }) {
  if (await askConfirm(S.keys.blockServerAsk(f.name), S.servers.blockButton, true)) await act(() => props.api.removeServer(f.key, true));
}

/**
 * Claim ownership… (0753), suggested where this copy can take part no more: out with no way back (0138), or waiting for
 * its owner, you (0712, 0747). The dialog says what it does; People read again once it is done.
 */
const claiming = ref(false);
async function claimed() {
  claiming.value = false;
  await load();
}

/**
 * The claims of ownership made here (0753), each shown until you join one or dismiss it, then folded under Claims of
 * ownership. Dismissed in this browser, for you (0173), by the claim's genesis: what you have read, not what the workspace keeps.
 */
const DISMISSED = 'kuraa.claimsDismissed';
const dismissed = ref<string[]>((() => {
  try {
    return JSON.parse(browserStorage().local.get(DISMISSED) ?? '[]') as string[];
  } catch {
    return [];
  }
})());
function dismiss(genesis: string) {
  dismissed.value = [...new Set([...dismissed.value, genesis])];
  browserStorage().local.set(DISMISSED, JSON.stringify(dismissed.value));
}
const peopleHere = computed(() => (info.value?.enabled ? info.value.people : undefined));
const you = computed(() => peopleHere.value?.people.find((p) => p.you)?.id ?? null);
const claims = computed(() => peopleHere.value?.claims ?? []);
const shownClaims = computed(() => claims.value.filter((c) => !dismissed.value.includes(c.genesis)));
const foldedClaims = computed(() => claims.value.filter((c) => dismissed.value.includes(c.genesis)));

/** How long the policy's changes may go unsettled before it is said (0504, 0903): an hour. */
const UNSETTLED_MS = 60 * 60_000;
/** Since when, as words, changes to who is in have not settled, once that is long. */
const unsettled = (i: Info) => {
  const s = i.removed ? null : i.settling;
  // Said at once where it waits for this person to choose which of their devices is the primary one (1026).
  // And where the primary device is an earlier sign-in of theirs that no device uses (1044): theirs to end, here.
  if (!s || s.unmovedSince === null || (!s.canTake && !s.writerGone && Date.now() - s.unmovedSince < UNSETTLED_MS)) return null;
  return time(new Date(s.unmovedSince).toISOString());
};

/** What People proposes (0702, H5): yours to do, asked first. */
async function acceptProposals(p: { spaces: number; places: number }) {
  if (await askConfirm(S.people.proposedAsk(p.spaces, p.places), S.people.proposedButton)) await act(() => props.api.acceptProposals());
}

/**
 * Whether this copy is joined again by a new invite link (0730): removed, with no other way back (signing in again,
 * 0433) nor any at all (0138: founded again alone).
 */
const rejoins = (i: Info) => !!props.hub && !!props.hubWorkspace && !i.mayComeBack && !i.mayFoundAlone && i.removed;

/** Where there is no policy yet, this computer is renamed from the list of computers (else from your own view). */
async function rename(current: string) {
  const name = (await askText(S.devices.renameAsk, current, S.common.rename))?.trim();
  if (name && name !== current) await act(() => props.api.renameDevice(name));
}

/** The people, and the servers: each listed in a section of its own. */
const people = (i: Info) => members(i).filter((m) => m.kind === 'person');
const servers = (i: Info) => members(i).filter((m) => m.kind === 'server');
/** Whether there are servers to make a section of; until there are, a server is added beside Invite. */
const hasServers = (i: Info) => !!i.people?.founded && !!i.people.servers?.length;
/** Whether this one may add a server (the owner, once there is a policy; not on a device removed). */
const addsServers = (i: Info) => !!i.people?.founded && managesServers(i);
/** Since when no device has connected, as words, once that is long enough to mention (and the network is not the reason). */
const noContact = (i: Info) =>
  !i.removed && i.noContactSince && Date.now() - i.noContactSince >= NO_CONTACT_MS && i.network?.kind !== 'unreachable'
    ? S.devices.noContact(time(new Date(i.noContactSince).toISOString()))
    : null;
</script>

<template>
  <!-- Not known yet (the workspace still opening): its place held and said, not a section that looked empty. -->
  <section v-if="info === null" class="menu-section" data-testid="devices-loading">
    <h3>{{ S.people.title }}</h3>
    <p class="muted">{{ S.common.loading }}</p>
  </section>
  <section v-if="info && !info.enabled && info.canInvite" class="menu-section" data-testid="devices">
    <h3>{{ S.people.title }}</h3>
    <p class="menu-facts">{{ S.devices.alone }}</p>
    <div class="menu-actions"><button type="button" data-testid="invite-button" @click="emit('invite')">{{ S.devices.invite }}</button></div>
  </section>
  <section v-if="info?.enabled" class="menu-section" data-testid="devices">
    <h3>{{ S.people.title }}</h3>
    <template v-if="info.removed && info.mayComeBack">
      <p class="menu-facts warn" role="status" data-testid="device-removed">{{ S.devices.removedComeBack }}</p>
      <div class="menu-actions"><button type="button" class="primary" data-testid="come-back" @click="emit('you')">{{ S.devices.comeBack }}</button></div>
    </template>
    <p v-else-if="info.joinRefused" class="menu-facts warn" role="status" data-testid="join-refused">{{ info.joinRefused === 'used' ? S.devices.joinUsed : S.devices.joinRefused }}</p>
    <p v-else-if="info.removed" class="menu-facts warn" role="status" data-testid="device-removed">{{ S.devices.removed }}</p>
    <template v-if="info.removed && info.mayFoundAlone">
      <p class="menu-facts" data-testid="found-alone-about">{{ S.devices.foundAloneAbout }}</p>
      <div class="menu-actions"><button type="button" :disabled="busy" data-testid="found-alone" @click="claiming = true">{{ S.claim.open }}</button></div>
    </template>
    <!-- Out (0730): joined again here by the new link they are sent, not from Add a workspace…. -->
    <div v-if="rejoins(info)" class="menu-actions"><button type="button" class="primary" data-testid="rejoin" @click="emit('rejoin')">{{ S.devices.rejoin }}</button></div>
    <p v-if="info.tooLarge" class="menu-facts warn" role="status" data-testid="policy-too-large">{{ S.devices.tooLarge }}</p>
    <p v-else-if="noContact(info)" class="menu-facts warn" data-testid="no-contact">{{ noContact(info) }}</p>
    <!-- Written too often by itself lately, held back (0745): for anyone, as any device may. -->
    <p v-for="h in info.writesHeld ?? []" :key="`${h.settings ? 's' : 'r'}:${h.kind}`" class="menu-facts warn" role="status" data-testid="writes-held">{{ S.devices.writesHeld(h.made, S.devices.writesHeldWhat(h.kind, !!h.settings)) }}</p>
    <p v-if="unsettled(info)" class="menu-facts warn" role="status" data-testid="unsettled">{{ info.settling?.waitingFor ? S.devices.unsettledAwaiting(unsettled(info)!) : info.settling?.canTake ? S.devices.unsettledChoose : info.settling?.writerGone ? S.devices.unsettledGone : info.settling?.ownersOther ? S.devices.unsettledYours(unsettled(info)!) : info.settling?.notBegun ? S.devices.unsettledNotBegun : S.devices.unsettled(unsettled(info)!) }}<HelpTip :text="S.devices.unsettledHelp" /></p>
    <p v-if="!info.removed && info.settling?.disagrees" class="menu-facts warn" role="status" data-testid="disagrees">{{ S.devices.disagrees }}</p>
    <p v-if="!info.removed && networkSaid(info)" class="menu-facts warn" data-testid="this-network">{{ networkSaid(info) }}</p>

    <!-- Claims of ownership (0753): each a new beginning someone made, which you join by their link or not. -->
    <div v-if="shownClaims.length" class="claims" role="status" data-testid="claims">
      <p v-if="shownClaims.length > 1" class="menu-facts warn">{{ S.claim.several(shownClaims.length) }}</p>
      <div v-for="c in shownClaims" :key="c.genesis" class="claim-notice" :data-testid="`claim:${c.claimant.name ?? c.claimant.id}`">
        <p class="menu-facts warn">{{ claimWords(c) }} {{ joinedWords(c, you) }}</p>
        <button type="button" class="link" :data-testid="`claim-dismiss:${c.claimant.name ?? c.claimant.id}`" @click="dismiss(c.genesis)">{{ S.common.dismiss }}</button>
      </div>
      <p class="menu-facts">{{ S.claim.join }}</p>
    </div>
    <!-- In a claim (0753): who has not joined yet, to send links to. -->
    <!-- A claim you made in the place of an owner who lost everything, to hand back to their new identity (0862). -->
    <HandBackOwner v-if="peopleHere?.handBack" :api="api" :owner="peopleHere.handBack.owner.name ?? S.claim.someone" :invited="peopleHere.handBack.invited" />
    <p v-if="peopleHere?.stillBefore?.length" class="menu-facts" data-testid="still-before">{{ S.claim.stillBefore(peopleHere.stillBefore.map((p) => p.name ?? S.claim.someone)) }}</p>
    <!-- Yours to decide (0702, H5): spaces to carry over to a new identity, places to give back. -->
    <template v-if="info.people?.proposed">
      <p class="menu-facts" role="status" data-testid="proposed">{{ S.people.proposed(info.people.proposed.spaces, info.people.proposed.places) }}</p>
      <div class="menu-actions"><button type="button" :disabled="busy" data-testid="accept-proposed" @click="acceptProposals(info.people.proposed)">{{ S.people.proposedButton }}</button></div>
    </template>
    <!-- The people (0111): by role; a line opens their own view, where anything is changed. -->
    <ul v-if="info.people?.founded" class="member-list" data-testid="people">
      <li v-for="m in people(info)" :key="m.id"><MemberRow :info="info" :m="m" @open="(w) => emit('open', w)" /></li>
    </ul>

    <!-- Computers no identity here says whose (all of them, with no policy yet: there are no people to list). -->
    <template v-if="others(info).length || !info.people?.founded">
      <h4 v-if="info.people?.founded" class="menu-subhead">{{ S.devices.others }}</h4>
      <ul class="menu-devices">
        <li v-if="!info.people?.founded" data-testid="device-self">
          <span class="device-dot online" aria-hidden="true" />
          <span class="device-who">{{ info.device.name }}</span>
          <span v-if="info.device.release" class="device-tag" :title="S.devices.ownReleaseTitle(info.device.release)">{{ info.device.release }}</span>
          <span class="device-state">{{ S.devices.thisComputer }}</span>
        </li>
        <li v-for="d in others(info)" :key="d.key" :data-testid="`device:${d.name}`">
          <span :class="['device-dot', { online: d.online, through: !d.online && d.through.length }]" aria-hidden="true" />
          <span class="device-who" :title="onServer(d) ? S.devices.onServerTitle(onServer(d)!, false) : undefined">{{ label(d) }}</span>
          <span v-if="d.release" class="device-tag" :title="S.devices.releaseTitle(d.release)" :data-testid="`release:${d.name}`">{{ d.release }}</span>
          <span v-if="d.kuraa" class="device-tag warn" :title="d.kuraa === 'newer' ? S.devices.newerTitle : S.devices.olderTitle" :data-testid="`kuraa:${d.name}`">{{ d.kuraa === 'newer' ? S.devices.newer : S.devices.older }}</span>
          <span class="device-state" :title="deviceState(info, d).title" :data-testid="`state:${d.name}`">{{ deviceState(info, d).text }}</span>
          <span v-if="deviceSync(d)" :class="['device-synced', { behind: deviceSync(d)!.behind }]" :title="deviceSync(d)!.title" :data-testid="`synced:${d.name}`">{{ deviceSync(d)!.text }}</span>
        </li>
      </ul>
    </template>

    <!-- No server yet, so no Servers section: one is added here, beside Invite. -->
    <template v-if="!hasServers(info)">
      <p v-for="s in joining(info)" :key="s.key" class="menu-facts" :data-testid="`your-server-joining:${s.key}`">{{ S.yourServers.joining(s.name) }}</p>
    </template>
    <!-- A removed device's invitations are refused by the others: none offered. -->
    <div v-if="info.canInvite && !info.removed" class="menu-actions">
      <button v-if="isAdmin(info)" type="button" data-testid="invite-button" @click="emit('invite')">{{ S.devices.invite }}</button>
      <button v-if="!hasServers(info) && addsServers(info)" type="button" :disabled="busy" data-testid="add-server" @click="addingServer = true">{{ S.servers.add }}</button>
      <button v-if="!info.people?.founded" type="button" :disabled="busy" data-testid="rename-device" @click="rename(info.device.name)">{{ S.devices.rename }}</button>
      <!-- The owner's device, where none of theirs is the primary one, settling the changes to who is in (1013, 1021): made so here. Moving
           it off the device that does, and tidying the record, are How it is kept's (WorkspaceKept; the owner, 25 December). -->
      <button v-if="info.settling?.canTake" type="button" :disabled="busy" data-testid="order-here" @click="act(() => api.orderHere(true))">{{ S.devices.orderHere }}</button>
      <!-- The primary device an earlier sign-in of theirs that no device uses (1044): signed out by their identity, then this one made it. -->
      <button v-else-if="info.settling?.writerGone" type="button" :disabled="busy" data-testid="order-here-gone" @click="act(takeFromGone)">{{ S.devices.orderHere }}</button>
    </div>

    <FormerServers v-if="!hasServers(info) && info.people?.formerServers?.length && managesServers(info)" :formers="info.people.formerServers" :busy="busy" @block="blockFormer" />

    <!-- Removals not yet heard everywhere (0072): closed, beneath. -->
    <details v-if="info.people?.removals?.length" class="menu-details removals-details" data-testid="removals-details">
      <summary>{{ S.people.removals }} ({{ info.people.removals.length }})</summary>
      <!-- Each opens its own view (who has heard of it, and what may be done), as a member's line does. -->
      <ul class="member-list removals-list" data-testid="removals">
        <li v-for="(r, n) in info.people.removals" :key="r.op">
          <button type="button" class="member-row" :data-testid="`removal:${n}`" @click="emit('removal', r.op)">
            <span class="device-who">{{ S.people.removal(r.kind, r.who, r.by) }}</span>
            <span class="member-go" aria-hidden="true">›</span>
          </button>
        </li>
      </ul>
    </details>
    <!-- Claims of ownership dismissed (0753): folded, beneath. -->
    <details v-if="foldedClaims.length" class="menu-details removals-details" data-testid="claims-folded">
      <summary>{{ S.claim.folded(foldedClaims.length) }}</summary>
      <ul class="removals-list">
        <li v-for="c in foldedClaims" :key="c.genesis" class="menu-facts">{{ claimWords(c) }} {{ joinedWords(c, you) }}</li>
      </ul>
    </details>
    <!-- What went wrong, at the foot of the last section shown. -->
    <ErrorBanner v-if="error && !hasServers(info)" :error="error" inline />
  </section>

  <!-- The servers (0111), once there is one: a section of their own, a server added at its foot. -->
  <section v-if="info?.enabled && hasServers(info)" class="menu-section" data-testid="servers">
    <h3>{{ S.servers.title }}</h3>
    <ul class="member-list" data-testid="server-list">
      <li v-for="m in servers(info)" :key="m.id"><MemberRow :info="info" :m="m" @open="(w) => emit('open', w)" /></li>
    </ul>
    <p v-if="info.people?.servers?.some((s) => s.you)" class="menu-facts" data-testid="this-is-a-server">{{ S.servers.youAre }}</p>
    <p v-for="s in joining(info)" :key="s.key" class="menu-facts" :data-testid="`your-server-joining:${s.key}`">{{ S.yourServers.joining(s.name) }}</p>
    <div v-if="addsServers(info)" class="menu-actions">
      <button type="button" :disabled="busy" data-testid="add-server" @click="addingServer = true">{{ S.servers.add }}</button>
    </div>
    <FormerServers v-if="info.people?.formerServers?.length && managesServers(info)" :formers="info.people.formerServers" :busy="busy" @block="blockFormer" />
    <ErrorBanner v-if="error" :error="error" inline />
  </section>
  <AddServerDialog
    v-if="addingServer && info?.enabled"
    :api="api"
    :hub="hub"
    :hub-workspace="hubWorkspace"
    :in-workspace="info.people?.servers?.map((s) => s.key) ?? []"
    :handed="handed.map((s) => s.key)"
    :sealed="!!info.people?.sealed"
    :private-sealed="!!info.people?.privateSealed?.on"
    @handed="handOver"
    @close="addingServer = false"
  />
  <!-- Outside the sections, which go while syncing starts again after a claim: the dialog stays to say it is made. -->
  <ClaimOwnershipDialog v-if="claiming" :api="api" :workspace="workspaceName ?? ''" @cancel="claiming = false" @claimed="claimed" />
</template>

<style scoped>
.member-list { list-style: none; margin: 0; padding: 0; display: grid; font-size: var(--fs-13); }
.removals-details summary { font-size: var(--fs-13); }
.removals-list { margin: 4px 0 0 14px; }
.claim-notice { display: flex; gap: var(--sp-8); align-items: baseline; }
.claim-notice p { margin: 0; }
</style>
