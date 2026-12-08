<script setup lang="ts">
// Settings › Workspace's People (decisions 0064, 0068, 0111): everyone in the
// workspace, by kind (the owner, admins, members, then servers), each on a line
// with whether they are online (from their computers). A line opens their own
// view (MemberView: their role, their computers, removing them, a computer lost
// or stolen); nothing on the list itself changes anything, so nothing is done
// by a click gone astray. Admins invite people; the owner adds a server (an
// invite link for one server, to give to kuraa-server join). With no policy yet,
// everyone has the same say (0038), there are no people to list, and the
// computers are listed instead.
import { onMounted, ref, shallowRef } from 'vue';
import type { HostApi, HubApi, YourServer } from './api.js';
import { askConfirm, askText } from './ask.js';
import { time } from './labels.js';
import { usePeers } from './polling.js';
import { useAction } from './actions.js';
import { S } from './strings.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import { deviceState, isAdmin, kindWord, kuraaOf, label, managesServers, memberDevices, memberName, members, memberState, NO_CONTACT_MS, others, releaseOf, serverHolds, type Info, type Member, type Who } from './peopleView.js';

const props = defineProps<{
  api: HostApi;
  /** The hub, and this workspace's id on it: a server of yours is handed it from here (0442). */
  hub?: HubApi;
  hubWorkspace?: string | null;
}>();
/** `you`: Settings › You, to sign in again on a device removed from another of yours (0433). */
const emit = defineEmits<{ invite: []; open: [who: Who]; removal: [op: string]; you: [] }>();
// The people and their computers, read every 3 s while shown (polling.ts).
const { info, load } = usePeers(() => props.api);
// Busy while something is done, what went wrong said, the people read again after (actions.ts).
const { busy, error, act } = useAction(load);

/** An invite link for a server just made (0099), to give to kuraa-server join. */
const serverLink = ref<string | null>(null);
const copiedLink = ref(false);
async function addServer() {
  copiedLink.value = false;
  await act(async () => {
    serverLink.value = (await props.api.createLink({ hours: 24 * 7, once: true, role: 'server' })).link;
  });
}
async function copyServerLink() {
  if (!serverLink.value) return;
  try {
    await navigator.clipboard.writeText(serverLink.value);
    copiedLink.value = true;
  } catch {
    // No clipboard here: select the text, to copy by hand.
    (document.querySelector('[data-testid=server-link]') as HTMLTextAreaElement | null)?.select();
  }
}

/** Your servers (0442), read as the section opens: each not in this workspace is offered, Add “…”, to the owner. */
const yourServers = shallowRef<YourServer[]>([]);
onMounted(async () => {
  if (props.hub && props.hubWorkspace) yourServers.value = (await props.hub.yourServers().catch(() => null)) ?? [];
});
/** Those not in it, nor taken out of it before (blocking one is the owner's, as before). */
const notIn = (i: Info) => yourServers.value.filter((s) => !i.people?.servers?.some((x) => x.key === s.key));
/** Handed it here, and not in the list yet: said, not offered again. */
const handed = ref<string[]>([]);
/** Handed this workspace: it joins as with a link given to server join, and shows in the list once its join arrives. */
async function giveTo(s: YourServer) {
  const hub = props.hub;
  const id = props.hubWorkspace;
  if (hub && id) await act(async () => {
    await hub.giveToYourServer(s.key, id);
    handed.value = [...handed.value, s.key];
  });
}

/** A server taken out before, blocked (0121): its key shut out of the workspace for good. */
async function blockFormer(f: { key: string; name: string }) {
  if (await askConfirm(S.keys.blockServerAsk(f.name), S.servers.blockButton, true)) await act(() => props.api.removeServer(f.key, true));
}

/** Out of the workspace with no way back in (0138): this copy goes on as a workspace of its own, asked first. */
async function startAfresh() {
  if (await askConfirm(S.devices.startAfreshAsk, S.devices.startAfreshButton, true)) await act(() => props.api.startAfresh());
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

/** Where there is no policy yet, this computer is renamed from the list of computers (else from your own view). */
async function rename(current: string) {
  const name = (await askText(S.devices.renameAsk, current, S.common.rename))?.trim();
  if (name && name !== current) await act(() => props.api.renameDevice(name));
}

const testid = (m: Member) => `${m.kind}:${memberName(m)}`;
/** A member's state as the dot's tooltip says it, as a sentence starts ("Offline, last seen …"). */
const stateTitle = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** The first server after the people: a line between them, in the one list. */
const startsServers = (list: Member[], n: number) => list[n]!.kind === 'server' && n > 0 && list[n - 1]!.kind === 'person';
/** A server that has not held this device's work for long (0112): flagged in the list. */
const behindLong = (i: Info, m: Member) => {
  const h = serverHolds(memberDevices(i, m));
  return h?.state === 'behind' && h.long;
};
/** Since when no device has connected, as words, once that is long enough to mention (and the network is not the reason). */
const noContact = (i: Info) =>
  !i.removed && i.noContactSince && Date.now() - i.noContactSince >= NO_CONTACT_MS && i.network?.kind !== 'unreachable'
    ? S.devices.noContact(time(new Date(i.noContactSince).toISOString()))
    : null;
</script>

<template>
  <section v-if="info && !info.enabled && info.canInvite" class="menu-section" data-testid="devices">
    <h3>{{ S.people.title }}</h3>
    <p class="menu-facts">{{ S.devices.alone }}<HelpTip :text="S.devices.aloneHelp" /></p>
    <div class="menu-actions"><button type="button" data-testid="invite-button" @click="emit('invite')">{{ S.devices.invite }}</button></div>
  </section>
  <section v-if="info?.enabled" class="menu-section" data-testid="devices">
    <h3>{{ S.people.title }}</h3>
    <template v-if="info.removed && info.mayComeBack">
      <p class="menu-facts warn" role="status" data-testid="device-removed">{{ S.devices.removedComeBack }}</p>
      <div class="menu-actions"><button type="button" class="primary" data-testid="come-back" @click="emit('you')">{{ S.devices.comeBack }}</button></div>
    </template>
    <p v-else-if="info.removed" class="menu-facts warn" role="status" data-testid="device-removed">{{ S.devices.removed }}</p>
    <template v-if="info.removed && info.mayStartAfresh">
      <p class="menu-facts" data-testid="afresh-about">{{ S.devices.startAfreshAbout }}</p>
      <div class="menu-actions"><button type="button" :disabled="busy" data-testid="start-afresh" @click="startAfresh">{{ S.devices.startAfresh }}</button></div>
    </template>
    <p v-if="info.tooLarge" class="menu-facts warn" role="status" data-testid="policy-too-large">{{ S.devices.tooLarge }}</p>
    <p v-else-if="noContact(info)" class="menu-facts warn" data-testid="no-contact">{{ noContact(info) }}</p>
    <template v-if="unsettled(info)">
      <p class="menu-facts warn" role="status" data-testid="unsettled">{{ info.people?.assignsAdmins ? S.devices.unsettledOwner(unsettled(info)!) : S.devices.unsettled(unsettled(info)!) }}<HelpTip :text="S.devices.unsettledHelp" /></p>
      <div v-if="info.people?.assignsAdmins" class="menu-actions"><button type="button" :disabled="busy" data-testid="settle-again" @click="settleAgain">{{ S.devices.settleAgain }}</button></div>
    </template>
    <p v-if="!info.removed && info.network && S.devices.network[info.network.kind]" class="menu-facts warn" data-testid="this-network">{{ S.devices.network[info.network.kind] }}</p>

    <!-- Everyone (0111): by kind; a line opens their own view, where anything is changed. -->
    <ul v-if="info.people?.founded" class="member-list" data-testid="people">
      <li v-for="(m, n) in members(info)" :key="`${m.kind}:${m.id}`" :class="{ 'servers-start': startsServers(members(info), n) }">
        <button type="button" class="member-row" :data-testid="testid(m)" @click="emit('open', { kind: m.kind, id: m.id })">
          <!-- Online or not is the dot's to say; when last seen, its tooltip's and their own view's. -->
          <span class="member-dot" :title="stateTitle(memberState(info, m).text)" aria-hidden="true" :data-testid="`dot-of:${memberName(m)}`"><span :class="['device-dot', memberState(info, m).dot]" /></span>
          <span class="device-who">{{ memberName(m) }}<template v-if="m.kind === 'person' && m.p.you">{{ S.people.you }}</template></span>
          <span v-if="m.kind === 'person' && m.p.tag" class="device-tag id-tag" :title="S.people.tagTitle" :data-testid="`id-tag:${m.p.tag}`">{{ m.p.tag }}</span>
          <span class="device-tag" :data-testid="`role:${memberName(m)}`">{{ kindWord(m) }}</span>
          <span v-if="m.kind === 'person' && m.p.formerly" class="device-tag" :title="S.people.formerlyTitle" :data-testid="`formerly:${memberName(m)}`">{{ S.people.formerly(m.p.formerly) }}</span>
          <span v-if="m.kind === 'server' && releaseOf(memberDevices(info, m))" class="device-tag" :title="S.devices.releaseTitle(releaseOf(memberDevices(info, m))!)" :data-testid="`release-of:${memberName(m)}`">{{ releaseOf(memberDevices(info, m)) }}</span>
          <span v-if="kuraaOf(memberDevices(info, m))" class="device-tag warn" :title="kuraaOf(memberDevices(info, m)) === 'newer' ? S.devices.newerTitle : S.devices.olderTitle">{{ kuraaOf(memberDevices(info, m)) === 'newer' ? S.devices.newer : S.devices.older }}</span>
          <span v-if="m.kind === 'server' && behindLong(info, m)" class="device-tag warn" :title="S.servers.behindTitle" :data-testid="`behind:${memberName(m)}`">{{ S.servers.behindTag }}</span>
          <span class="visually-hidden" :data-testid="`state-of:${memberName(m)}`">{{ memberState(info, m).text }}</span>
          <span class="member-go" aria-hidden="true">›</span>
        </button>
      </li>
    </ul>
    <p v-if="info.people?.servers?.some((s) => s.you)" class="menu-facts" data-testid="this-is-a-server">{{ S.servers.youAre }}</p>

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
        </li>
      </ul>
    </template>

    <div v-if="serverLink" class="server-link" data-testid="server-link-box">
      <label class="field">
        <span>{{ S.servers.linkFor }}</span>
        <textarea :value="serverLink" readonly rows="3" spellcheck="false" data-testid="server-link" @focus="($event.target as HTMLTextAreaElement).select()" />
      </label>
      <p class="menu-facts">{{ S.servers.howToUse }}</p>
      <div class="menu-actions">
        <button type="button" data-testid="copy-server-link" @click="copyServerLink">{{ copiedLink ? S.servers.copied : S.servers.copy }}</button>
        <button type="button" @click="serverLink = null">{{ S.servers.done }}</button>
      </div>
    </div>

    <p v-for="s in notIn(info).filter((x) => handed.includes(x.key))" :key="s.key" class="menu-facts" :data-testid="`your-server-joining:${s.name}`">{{ S.yourServers.joining(s.name) }}</p>
    <p v-if="info.people?.held && !info.removed" class="menu-facts" data-testid="held-here">{{ S.devices.heldHere }}</p>
    <p v-else-if="info.people?.founded && !isAdmin(info) && !info.removed && !info.people?.servers?.some((s) => s.you)" class="menu-facts" data-testid="not-admin">{{ S.devices.notAdmin }}</p>
    <!-- A removed device's invitations are refused by the others: none offered. -->
    <div v-if="info.canInvite && !info.removed" class="menu-actions">
      <button v-if="isAdmin(info)" type="button" data-testid="invite-button" @click="emit('invite')">{{ S.devices.invite }}</button>
      <template v-if="info.people?.founded && managesServers(info)">
        <button v-for="s in notIn(info).filter((x) => !handed.includes(x.key))" :key="s.key" type="button" :disabled="busy" :data-testid="`add-your-server:${s.name}`" @click="giveTo(s)">{{ S.addWorkspace.addServer(s.name) }}</button>
      </template>
      <button v-if="info.people?.founded && managesServers(info) && !serverLink" type="button" :disabled="busy" data-testid="add-server" @click="addServer">{{ S.servers.add }}</button>
      <button v-if="!info.people?.founded" type="button" :disabled="busy" data-testid="rename-device" @click="rename(info.device.name)">{{ S.devices.rename }}</button>
    </div>

    <!-- Servers taken out before (0121): the owner may still block one whose key went astray since. Closed, beneath. -->
    <details v-if="info.people?.formerServers?.length && managesServers(info)" class="menu-details removals-details" data-testid="former-servers">
      <summary>{{ S.servers.former }} ({{ info.people.formerServers.length }})</summary>
      <div class="removals-body">
        <p class="menu-facts">{{ S.servers.formerAbout }}</p>
        <ul class="menu-devices">
          <li v-for="f in info.people.formerServers" :key="f.key" :data-testid="`former-server:${f.name}`">
            <span class="device-who">{{ f.name }}</span>
            <button type="button" class="danger" :disabled="busy" :data-testid="`block-former:${f.name}`" @click="blockFormer(f)">{{ S.servers.block }}</button>
          </li>
        </ul>
      </div>
    </details>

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
    <ErrorBanner v-if="error" :error="error" inline />
  </section>
</template>

<style scoped>
.server-link .menu-facts { margin-top: 6px; }
.member-list { list-style: none; margin: 0; padding: 0; display: grid; font-size: var(--fs-13); }
.member-row {
  display: flex; align-items: center; gap: var(--sp-6); width: calc(100% + 16px); text-align: left; padding: var(--sp-6) var(--sp-8); margin: 0 -8px;
  box-sizing: border-box; border: 0; border-radius: var(--r-6); background: none; color: var(--text); font: inherit; cursor: pointer;
}
.member-row:hover, .member-row:focus-visible { background: var(--selected); }
/* The state said to screen readers alone: the dot shows it. */
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* The dot, with room around it to point at for its tooltip. */
.member-dot { display: inline-flex; padding: var(--sp-4); margin: calc(-1 * var(--sp-4)); }
.member-go { margin-left: auto; color: var(--muted); font-size: var(--fs-16); line-height: 1; }
/* The servers apart from the people, in the same list. */
.member-list .servers-start { margin-top: var(--sp-6); padding-top: var(--sp-6); border-top: 1px solid var(--border); }
.removals-details summary { font-size: var(--fs-13); }
.removals-body { display: grid; gap: var(--sp-8); margin: 8px 0 0 14px; color: var(--text); }
.removals-list { margin: 4px 0 0 14px; }
</style>
