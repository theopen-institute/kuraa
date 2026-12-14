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
import { ref } from 'vue';
import type { HostApi, HubApi, YourServer } from './api.js';
import { askConfirm, askText } from './ask.js';
import { time } from './labels.js';
import { usePeers } from './polling.js';
import { useAction } from './actions.js';
import { S } from './strings.js';
import AddServerDialog from './AddServerDialog.vue';
import ErrorBanner from './ErrorBanner.vue';
import FormerServers from './FormerServers.vue';
import HelpTip from './HelpTip.vue';
import MemberRow from './MemberRow.vue';
import { deviceState, deviceSync, isAdmin, label, managesServers, members, NO_CONTACT_MS, others, type Info, type Who } from './peopleView.js';

const props = defineProps<{
  api: HostApi;
  /** The hub, and this workspace's id on it: a server of yours is handed it from here (0442). */
  hub?: HubApi;
  hubWorkspace?: string | null;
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

/** Add a server… open (0507): your servers, and an invite link for any other. */
const addingServer = ref(false);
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

/** Out of the workspace with no way back in (0138): this copy founded again alone (0740), a workspace of its own, asked first. */
async function foundAlone() {
  if (await askConfirm(S.devices.foundAloneAsk, S.devices.foundAloneButton, true)) await act(() => props.api.foundAgain());
}

/** Waiting, its last fresh start this person's and not followed (0747): founded again by them, from nothing, asked first. */
async function foundAgainYours() {
  if (await askConfirm(S.devices.foundAgainYoursAsk, S.devices.foundAgainYoursButton, true)) await act(() => props.api.foundAgain());
}

/** Never started (0712): begun again by its owner, from nothing, asked first. */
async function beginAgain() {
  if (await askConfirm(S.devices.beginAgainAsk, S.devices.beginAgainButton, true)) await act(() => props.api.foundAgain());
}

/** How long the policy's changes may go unsettled before it is said (0504): an hour. */
const UNSETTLED_MS = 60 * 60_000;
/** Since when, as words, changes to who is in have not settled, once that is long or settling has stopped for good. */
const unsettled = (i: Info) => {
  const s = i.removed ? null : i.settling;
  if (!s || s.unmovedSince === null || (!s.stopped && Date.now() - s.unmovedSince < UNSETTLED_MS)) return null;
  return time(new Date(s.unmovedSince).toISOString());
};
/** Settling begun again (0504, step 4): the owner's, asked first. */
async function settleAgain() {
  if (await askConfirm(S.devices.settleAgainAsk, S.devices.settleAgainButton)) await act(() => props.api.settleAgain());
}

/** What People proposes (0702, H5): yours to do, asked first. */
async function acceptProposals(p: { spaces: number; places: number }) {
  if (await askConfirm(S.people.proposedAsk(p.spaces, p.places), S.people.proposedButton)) await act(() => props.api.acceptProposals());
}

/**
 * Whether this copy is joined again by a new invite link (0730): removed, with no other way back (signing in again,
 * 0433) nor any at all (0138: founded again alone), or waiting for an owner who is not this person (0712).
 */
/** Waiting for its owner (0712), who is you, but not on this device until it signs in again (0433, 0727). */
const waitingSignIn = (i: Info) => !!i.waiting && !i.waiting.mayBegin && !!i.removed && !!i.mayComeBack && !!i.people?.people.some((p) => p.you && p.role === 'owner');
const rejoins = (i: Info) => !!props.hub && !!props.hubWorkspace && !i.mayComeBack && !i.mayFoundAlone && (i.removed || (!!i.waiting && !i.waiting.mayBegin));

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
    <p class="menu-facts">{{ S.devices.alone }}<HelpTip :text="S.devices.aloneHelp" /></p>
    <div class="menu-actions"><button type="button" data-testid="invite-button" @click="emit('invite')">{{ S.devices.invite }}</button></div>
  </section>
  <section v-if="info?.enabled" class="menu-section" data-testid="devices">
    <h3>{{ S.people.title }}</h3>
    <template v-if="info.removed && info.mayComeBack">
      <p class="menu-facts warn" role="status" data-testid="device-removed">{{ info.addedBefore ? S.devices.addedBeforeComeBack : S.devices.removedComeBack }}</p>
      <div class="menu-actions"><button type="button" class="primary" data-testid="come-back" @click="emit('you')">{{ S.devices.comeBack }}</button></div>
    </template>
    <p v-else-if="info.removed" class="menu-facts warn" role="status" data-testid="device-removed">{{ S.devices.removed }}</p>
    <template v-if="info.removed && info.mayFoundAlone">
      <p class="menu-facts" data-testid="found-alone-about">{{ S.devices.foundAloneAbout }}</p>
      <div class="menu-actions"><button type="button" :disabled="busy" data-testid="found-alone" @click="foundAlone">{{ S.devices.foundAlone }}</button></div>
    </template>
    <template v-if="info.waiting?.mayBegin">
      <p class="menu-facts warn" role="status" data-testid="waiting">{{ S.devices.waitingOwner }}</p>
      <div class="menu-actions"><button type="button" class="primary" :disabled="busy" data-testid="begin-again" @click="beginAgain">{{ S.devices.beginAgain }}</button></div>
    </template>
    <!-- Its last fresh start yours, not followed (0747): founded again here, not waited for from anyone. -->
    <template v-else-if="info.waiting?.startedBy?.you">
      <p class="menu-facts warn" role="status" data-testid="waiting">{{ S.devices.waitingYours }}</p>
      <div class="menu-actions"><button type="button" class="primary" :disabled="busy" data-testid="found-again-yours" @click="foundAgainYours">{{ S.devices.foundAgainYours }}</button></div>
    </template>
    <!-- Someone else's, by name (0747): their new link waited for. -->
    <p v-else-if="info.waiting?.startedBy" class="menu-facts warn" role="status" data-testid="waiting">{{ S.devices.waitingStartedBy(info.waiting.startedBy.name) }}</p>
    <!-- Yours, from before 0712 (0730): begun again once this device signs in again; else by a new link, Join again where offered. -->
    <p v-else-if="info.waiting" class="menu-facts warn" role="status" data-testid="waiting">{{ waitingSignIn(info) ? S.devices.waitingSignIn : rejoins(info) ? S.devices.waiting : S.devices.waitingLink }}</p>
    <!-- Out, or waiting for its owner (0730): joined again here by the new link they are sent, not from Add a workspace…. -->
    <div v-if="rejoins(info)" class="menu-actions"><button type="button" class="primary" data-testid="rejoin" @click="emit('rejoin')">{{ S.devices.rejoin }}</button></div>
    <p v-if="info.tooLarge" class="menu-facts warn" role="status" data-testid="policy-too-large">{{ S.devices.tooLarge }}</p>
    <p v-else-if="noContact(info)" class="menu-facts warn" data-testid="no-contact">{{ noContact(info) }}</p>
    <!-- Written too often by itself lately, held back (0745): for anyone, as any device may. -->
    <p v-for="h in info.writesHeld ?? []" :key="`${h.settings ? 's' : 'r'}:${h.kind}`" class="menu-facts warn" role="status" data-testid="writes-held">{{ S.devices.writesHeld(h.made, S.devices.writesHeldWhat(h.kind, !!h.settings)) }}</p>
    <template v-if="unsettled(info)">
      <p class="menu-facts warn" role="status" data-testid="unsettled">{{ info.people?.assignsAdmins ? S.devices.unsettledOwner(unsettled(info)!) : S.devices.unsettled(unsettled(info)!) }}<HelpTip :text="S.devices.unsettledHelp" /></p>
      <!-- Not begun again by itself: too often lately (0733), or a new base would not count this device either (0735). -->
      <p v-if="info.people?.assignsAdmins && info.settling?.heldBack" class="menu-facts warn" data-testid="settling-held-back">{{ info.settling.heldBack === 'uncounted' ? S.devices.settlingUncounted : S.devices.settlingHeldBack }}</p>
      <div v-if="info.people?.assignsAdmins" class="menu-actions"><button type="button" :disabled="busy" data-testid="settle-again" @click="settleAgain">{{ S.devices.settleAgain }}</button></div>
    </template>
    <p v-if="!info.removed && info.network && S.devices.network[info.network.kind]" class="menu-facts warn" data-testid="this-network">{{ S.devices.network[info.network.kind] }}</p>

    <!-- Founded again elsewhere (0689): its owner lost their identity, so someone took their place in a new beginning. -->
    <p v-if="info.people?.foundedAgain" class="menu-facts warn" role="status" data-testid="founded-elsewhere">{{ S.people.foundedElsewhere(info.people.foundedAgain.by.name, info.people.foundedAgain.owner.name) }}</p>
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
          <span class="device-who">{{ label(d) }}</span>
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
    <p v-if="info.people?.founded && !isAdmin(info) && !info.removed && !info.people?.servers?.some((s) => s.you)" class="menu-facts" data-testid="not-admin">{{ S.devices.notAdmin }}</p>
    <!-- A removed device's invitations are refused by the others: none offered. -->
    <div v-if="info.canInvite && !info.removed" class="menu-actions">
      <button v-if="isAdmin(info)" type="button" data-testid="invite-button" @click="emit('invite')">{{ S.devices.invite }}</button>
      <button v-if="!hasServers(info) && addsServers(info)" type="button" :disabled="busy" data-testid="add-server" @click="addingServer = true">{{ S.servers.add }}</button>
      <button v-if="!info.people?.founded" type="button" :disabled="busy" data-testid="rename-device" @click="rename(info.device.name)">{{ S.devices.rename }}</button>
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
    @handed="handOver"
    @close="addingServer = false"
  />
</template>

<style scoped>
.member-list { list-style: none; margin: 0; padding: 0; display: grid; font-size: var(--fs-13); }
.removals-details summary { font-size: var(--fs-13); }
.removals-list { margin: 4px 0 0 14px; }
</style>
