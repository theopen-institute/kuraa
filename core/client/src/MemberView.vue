<script setup lang="ts">
// A person's or a server's own view (decision 0111), opened from Workspace
// settings' People in its place, with a way back: their role (a menu for whoever
// may change it), whether they are online, and each of their computers (a
// server: its device here), how each is connected; this computer renamed here.
// Each computer may be said to be lost or stolen, which blocks its key (0072),
// for good; and the person, or the server, removed from the workspace, which
// can be undone by inviting them again. A server is not lost or stolen, its key
// goes astray: its access is blocked, beside removing it. Neither is offered in the list, where a
// click is easily made. One of your own computers is not blocked but removed (0433), by the dialog Settings › You
// uses: asked, named, and able to come back by signing in again on it.
import { computed, ref, shallowRef } from 'vue';
import type { HostApi } from './api.js';
import { askConfirm, askConfirmChecked, askText } from './ask.js';
import { S } from './strings.js';
import { personShellFor } from './hostPerson.js';
import type { PersonShell } from './shell.js';
import { ago, time } from './labels.js';
import { usePeers } from './polling.js';
import { useAction } from './actions.js';
import ErrorBanner from './ErrorBanner.vue';
import RemoveDeviceDialog from './RemoveDeviceDialog.vue';
import ClaimOwnershipDialog from './ClaimOwnershipDialog.vue';
import { serversYouRun } from './serversYouRun.js';
import {
  deviceName, deviceState, deviceSync, label, offersOf, onServer, isAdmin, kindWord, managesServers, mayBlock, mayManagePerson, memberDevices, memberName, members, memberState, nameOf, rolesFor, serverHealth, serverHolds,
  type Device, type Info, type Member, type RoleChoice, type Who,
} from './peopleView.js';

/** `workspaceName`: typed to confirm a claim of ownership, from the owner's page (0753). */
const props = defineProps<{ api: HostApi; who: Who; workspaceName?: string }>();
const emit = defineEmits<{ back: [] }>();
// The people and their computers, read every 3 s while shown (polling.ts).
const { info, load } = usePeers(() => props.api);
// Busy while something is done, what went wrong said, the people read again after (actions.ts).
const { busy, error, act } = useAction(load);
/** What was done last, to say (a computer blocked, and whether its key was revoked everywhere). */
const note = ref<string | null>(null);

const i = computed<Info | null>(() => (info.value?.enabled ? info.value : null));
/** The one this view is of, as the workspace has them now; none once they are out. */
const m = computed<Member | null>(() => (i.value ? members(i.value).find((x) => x.kind === props.who.kind && x.id === props.who.id) ?? null : null));
const devices = computed<Device[]>(() => (i.value && m.value ? memberDevices(i.value, m.value) : []));
const you = computed(() => !!m.value && (m.value.kind === 'person' ? m.value.p.you : m.value.s.you));
/** A server's: whether it holds this device's latest work (0112). */
const holding = computed(() => (m.value?.kind === 'server' && !you.value ? serverHolds(devices.value) : null));
/** Whether this person runs the server (owner or admin in Your servers, 0995): its trouble said with what to do there. */
const runsIt = computed(() => devices.value.some((d) => serversYouRun.value.has(d.key)));
/** And how it says it stands (0121). */
const health = computed(() => (m.value?.kind === 'server' && !you.value ? serverHealth(devices.value) : null));

/** A role chosen from the menu: made at once, but the owner's, which asks first (handing it over). */
async function chooseRole(e: Event) {
  if (m.value?.kind !== 'person') return;
  const p = m.value.p;
  const menu = e.target as HTMLSelectElement;
  const role = menu.value as RoleChoice;
  if (role === 'owner') {
    const ok = await askConfirm(S.people.makeOwnerAsk(nameOf(p), (i.value?.people?.servers ?? []).map((s) => s.name)), S.people.makeOwner, true);
    if (ok) await act(() => props.api.makeOwner(p.id));
    else menu.value = p.role;
  } else if (role !== p.role) {
    await act(() => props.api.setRole(p.id, role));
  }
}

/** Whether this computer (or server's device) may be said to be lost or stolen here. */
const mayBlockDevice = (d: Device) => {
  if (!i.value || !m.value) return false;
  return m.value.kind === 'person' && mayBlock(i.value, m.value.p, d);
};
/** Whether you may block this server's access (its key): the owner's (0099). */
const mayBlockServer = computed(() => !!i.value && m.value?.kind === 'server' && managesServers(i.value) && !m.value.s.you);
async function blockServer() {
  if (m.value?.kind !== 'server') return;
  const s = m.value.s;
  if (await askConfirm(S.keys.blockServerAsk(s.name), S.servers.blockButton, true)) await act(() => props.api.removeServer(s.key, true));
}
async function lostOrStolen(d: Device) {
  if (m.value?.kind !== 'person') return;
  // One of yours (0433): removed, not blocked, by Account's dialog.
  if (m.value.p.you) {
    note.value = null;
    // You on this device, for the dialog to recover your identity where the device is lost or stolen (0435).
    ownPerson.value ??= await personShellFor(props.api).catch(() => null);
    removingOwn.value = d;
    return;
  }
  const ok = await askConfirm(S.keys.blockAsk(label({ ...d, person: nameOf(m.value.p) })), S.keys.blockButton, true);
  if (!ok) return;
  note.value = null;
  // Lost or stolen: every invite link still open closed too (0676), as whoever has it may hold any.
  await act(() => props.api.removeDevice(d.key, undefined, true));
}

/** One of your own computers being removed (0433), in RemoveDeviceDialog. */
const removingOwn = shallowRef<Device | null>(null);
const ownPerson = shallowRef<PersonShell | null>(null);
async function removeOwn(elsewhere: boolean): Promise<string | null> {
  const d = removingOwn.value;
  if (!d) return null;
  try {
    // Lost or stolen (`elsewhere`): every invite link still open closed too (0676); retired, only the one it joined by.
    const r = await props.api.removeDevice(d.key, elsewhere, elsewhere);
    note.value = r.revoked ? (elsewhere ? S.account.removedElsewhere(d.name) : S.account.removed(d.name)) : S.keys.blockedNotRevoked(d.name);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
async function ownRemoved(_elsewhere: boolean, recovered: boolean) {
  if (recovered && removingOwn.value) note.value = S.account.removedRecovered(removingOwn.value.name);
  removingOwn.value = null;
  await load();
}

const mayRemove = computed(() => !!i.value && !!m.value && (m.value.kind === 'person' ? mayManagePerson(i.value, m.value.p) : managesServers(i.value) && !m.value.s.you));
async function remove() {
  if (!m.value) return;
  const target = m.value;
  // A person: the link they joined by closed in any case (0659); every other link still open too, where ticked (0676).
  const { yes, checked } = target.kind === 'person'
    ? await askConfirmChecked(S.people.removeAsk(nameOf(target.p)), S.common.remove, S.people.removeCloseLinks, true)
    : { yes: await askConfirm(S.servers.removeAsk(target.s.name), S.common.remove, true), checked: false };
  if (!yes) return;
  await act(() => (target.kind === 'person' ? props.api.removePerson(target.p.id, checked) : props.api.removeServer(target.s.key, false)));
  if (!error.value) emit('back');
}

/**
 * Invited back in their place (0738): a link for one person, made by you, an admin who may give this place (never the
 * owner's: founded again instead), whose holder takes it as their join counts. Shown once made, to copy.
 */
const mayInviteBack = computed(() => {
  const x = i.value;
  if (!x || m.value?.kind !== 'person' || m.value.p.you || !isAdmin(x) || !x.canInvite || x.removed) return false;
  const p = m.value.p;
  return p.role !== 'owner' && (p.role === 'member' || !!x.people?.assignsAdmins);
});
const backLink = ref<string | null>(null);
/**
 * The owner's page, for anyone else (0753): their place is never given; the workspace goes on without them, and anyone
 * may claim ownership where what is the owner's alone is needed.
 */
const ownerLost = computed(() => m.value?.kind === 'person' && m.value.p.role === 'owner' && !m.value.p.you && !!i.value && !i.value.removed);
const claiming = ref(false);
async function inviteBack() {
  if (m.value?.kind !== 'person') return;
  const p = m.value.p;
  if (!(await askConfirm(S.people.inviteBackAsk(nameOf(p)), S.people.inviteBackButton.replace(/…$/, '')))) return;
  note.value = null;
  await act(async () => {
    backLink.value = (await props.api.createLink({ hours: 24 * 7, once: true, place: p.id })).link;
  });
}
/**
 * Or given to their new identity, already here (0686, 0752): on the lost one's page too, beside the link, so both ways of
 * giving a place are in one spot. Anyone here but them, you and the owner, may be the new identity.
 */
const newIdentities = computed<{ id: string; name: string }[]>(() => {
  const x = i.value;
  if (!mayInviteBack.value || m.value?.kind !== 'person') return [];
  const lost = m.value.p.id;
  return (x?.people?.people ?? []).filter((p) => p.id !== lost && !p.you && p.role !== 'owner').map((p) => ({ id: p.id, name: nameOf(p) }));
});
const nextChosen = ref('');
/** Someone who says they go on as another identity of theirs (1010): their place given to it, no one taken out. */
async function giveGoesOn() {
  if (m.value?.kind !== 'person' || !m.value.p.goesOn) return;
  const { p } = m.value;
  const next = p.goesOn!;
  if (!(await askConfirm(S.people.goesOnAsk(nameOf(p), next.name ?? S.people.continuesSomeone), S.people.givePlaceButton.replace(/…$/, '')))) return;
  note.value = null;
  let left = 0;
  await act(async () => {
    left = (await props.api.recognise(next.id, p.id)).spacesLeft;
  });
  if (!error.value && left) note.value = S.people.takesPlaceLeft(left);
}
async function givePlace() {
  if (m.value?.kind !== 'person') return;
  const lost = m.value.p;
  const next = newIdentities.value.find((p) => p.id === nextChosen.value);
  if (!next || !(await askConfirm(S.people.takesPlaceAsk(next.name, nameOf(lost)), S.people.givePlaceButton.replace(/…$/, ''), true))) return;
  note.value = null;
  let left = 0;
  await act(async () => {
    left = (await props.api.recognise(next.id, lost.id)).spacesLeft;
  });
  nextChosen.value = '';
  if (!error.value && left) note.value = S.people.takesPlaceLeft(left);
}

async function copyBack() {
  try {
    await navigator.clipboard.writeText(backLink.value ?? '');
    note.value = S.common.copied;
  } catch {
    // No clipboard here: select the text, to copy by hand.
    (document.querySelector('[data-testid=member-invite-back-link]') as HTMLTextAreaElement | null)?.select();
  }
}

async function rename(current: string) {
  const name = (await askText(S.devices.renameAsk, current, S.common.rename))?.trim();
  if (name && name !== current) await act(() => props.api.renameDevice(name));
}
</script>

<template>
  <div class="member-view" :data-testid="`member-view:${m ? memberName(m) : who.id}`">
    <div class="subpanel-head">
      <button type="button" class="subpanel-back" data-testid="member-back" @click="emit('back')">{{ S.person.back(S.sections.workspace) }}</button>
      <h4 data-testid="member-title">{{ m ? memberName(m) : '' }}<template v-if="m?.kind === 'person' && m.p.you">{{ S.people.you }}</template></h4>
      <span v-if="m?.kind === 'person' && m.p.tag" class="device-tag id-tag" :title="S.people.tagTitle">{{ m.p.tag }}</span>
      <span v-if="m?.kind === 'person' && m.p.formerly" class="device-tag" :title="S.people.formerlyTitle">{{ S.people.formerly(m.p.formerly) }}</span>
      <span v-if="m?.kind === 'person' && m.p.continues" class="device-tag" :title="S.people.continuesTitle" data-testid="member-continues">{{ S.people.continues(m.p.continues.name ?? S.people.continuesSomeone) }}</span>
    </div>
    <section v-if="i && m" class="settings-part member-part">
      <div class="member-facts">
        <span class="member-label">{{ S.people.role }}</span>
        <!-- Their role: a menu for whoever may change it, else said (0070). -->
        <select
          v-if="m.kind === 'person' && rolesFor(i, m.p).length"
          class="role-menu"
          :value="m.p.role"
          :disabled="busy"
          :aria-label="S.people.roleOf(nameOf(m.p))"
          data-testid="member-role"
          @change="chooseRole"
        >
          <option v-for="r in rolesFor(i, m.p)" :key="r" :value="r">{{ S.people.roleChoice[r] }}</option>
        </select>
        <span v-else class="device-tag" data-testid="member-role">{{ kindWord(m) }}</span>
        <span :class="['device-dot', 'member-dot', memberState(i, m).dot]" aria-hidden="true" />
        <span class="member-state" data-testid="member-state">{{ memberState(i, m).text }}</span>
      </div>
      <p class="menu-facts">{{ m.kind === 'server' ? (i.people?.sealed ? S.servers.aboutSealed : i.people?.privateSealed?.on ? S.servers.aboutPrivateSealed : S.servers.about) : m.p.role === 'owner' ? S.people.ownerTitle : m.p.role === 'admin' ? S.people.adminTitle : S.people.memberTitle }}</p>
      <!-- Whether it holds your latest work (0112): taking it in for a moment (0459), behind after that. -->
      <p v-if="m.kind === 'server' && holding" :class="['menu-facts', { warn: holding.state === 'behind' }]" data-testid="server-holding">{{ holding.state === 'holds' ? S.servers.holdsMine : holding.state === 'taking' ? S.servers.takingMine : S.servers.behind(time(new Date(holding.since).toISOString()), runsIt) }}</p>
      <!-- And how it says it stands (0121): room on its disk, when it last took in work. -->
      <p v-if="health && (health.freeBytes !== null || health.lastFetch !== null)" :class="['menu-facts', { warn: health.lowOnSpace }]" data-testid="server-health">{{ health.lowOnSpace ? S.servers.lowOnSpace(runsIt) : S.servers.health(health.freeBytes !== null ? S.images.bytes(health.freeBytes) : null, health.lastFetch ? time(new Date(health.lastFetch).toISOString()) : null) }}</p>

      <h4 class="menu-subhead">{{ m.kind === 'server' ? S.people.serverDevices : S.people.computersOf }}</h4>
      <ul class="menu-devices" data-testid="member-devices">
        <li v-if="you && m.kind === 'person'" data-testid="device-self">
          <span class="device-dot online" aria-hidden="true" />
          <span class="device-who">{{ i.device.name }}</span>
          <span v-if="i.device.release" class="device-tag" :title="S.devices.ownReleaseTitle(i.device.release)" data-testid="release-self">{{ i.device.release }}</span>
          <span class="device-state">{{ S.devices.thisComputer }}</span>
          <button v-if="i.canInvite && !i.removed" type="button" :disabled="busy" data-testid="rename-device" @click="rename(i.device.name)">{{ S.devices.renameShort }}</button>
        </li>
        <li v-if="you && m.kind === 'server'">
          <span class="device-dot online" aria-hidden="true" />
          <span class="device-who">{{ i.device.name }}</span>
          <span v-if="i.device.release" class="device-tag" :title="S.devices.ownReleaseTitle(i.device.release)">{{ i.device.release }}</span>
          <span class="device-state">{{ S.devices.thisComputer }}</span>
        </li>
        <!-- One row each (0900): what it can do in the row's tooltip, how it is and Remove… on the row's right. -->
        <li v-for="d in devices" :key="d.key" :title="offersOf(d) || undefined" :data-testid="`device:${d.name}`">
          <span :class="['device-dot', { online: d.online, through: !d.online && d.through.length }]" aria-hidden="true" />
          <span class="device-who" :title="onServer(d) ? S.devices.onServerTitle(onServer(d)!, you) : undefined">{{ deviceName(d, you) }}</span>
          <span v-if="d.release" class="device-tag" :title="S.devices.releaseTitle(d.release)" :data-testid="`release:${d.name}`">{{ d.release }}</span>
          <span v-if="d.related" class="device-tag" :title="S.devices.separateTitle">{{ S.devices.separate }}</span>
          <span v-if="d.thisComputer" class="device-tag" :title="S.devices.sameComputerTitle" :data-testid="`same-computer:${d.name}`">{{ S.devices.sameComputer }}</span>
          <span v-if="d.otherVersion" class="device-tag" :title="S.devices.otherVersionTitle">{{ S.devices.otherVersion }}</span>
          <span v-if="d.kuraa" class="device-tag warn" :title="d.kuraa === 'newer' ? S.devices.newerTitle : S.devices.olderTitle" :data-testid="`kuraa:${d.name}`">{{ d.kuraa === 'newer' ? S.devices.newer : S.devices.older }}</span>
          <span class="device-status">
            <span class="device-state" :title="deviceState(i, d).title" :data-testid="`state:${d.name}`">{{ deviceState(i, d).text }}</span>
            <span v-if="deviceSync(d)" :class="['device-synced', { behind: deviceSync(d)!.behind }]" :title="deviceSync(d)!.title" :data-testid="`synced:${d.name}`">{{ deviceSync(d)!.text }}</span>
          </span>
          <button v-if="mayBlockDevice(d)" type="button" class="lost" :disabled="busy" :title="m.kind === 'person' && m.p.you ? S.account.removeTitle(d.name) : S.keys.lostTitle" :data-testid="`lost:${d.name}`" @click="lostOrStolen(d)">{{ m.kind === 'person' && m.p.you ? S.account.remove : S.keys.lost }}</button>
        </li>
        <li v-if="!devices.length && !you" class="muted">{{ S.people.noComputers }}</li>
      </ul>
      <p v-if="note" class="menu-facts" role="status" data-testid="device-note">{{ note }}</p>
      <RemoveDeviceDialog v-if="removingOwn" :name="removingOwn.name" :seen="removingOwn.lastSeen ?? null" :remove="removeOwn" :device-key="removingOwn.key" :person="ownPerson" @cancel="removingOwn = null" @removed="ownRemoved" />

      <!-- Someone who goes on as another identity of theirs, by their own word (1010): its place given here. -->
      <div v-if="m.kind === 'person' && m.p.goesOn" class="member-place" data-testid="member-goes-on">
        <p class="menu-facts">{{ m.p.you ? S.people.goesOnYou(m.p.goesOn.name ?? S.people.continuesSomeone) : S.people.goesOn(nameOf(m.p), m.p.goesOn.name ?? S.people.continuesSomeone) }}</p>
        <div v-if="m.p.goesOn.may" class="menu-actions"><button type="button" class="primary" :disabled="busy" data-testid="member-goes-on-give" @click="giveGoesOn">{{ S.people.givePlaceButton }}</button></div>
        <p v-else-if="!m.p.you && isAdmin(i)" class="menu-facts">{{ S.people.goesOnOwner }}</p>
      </div>
      <!-- Someone here who lost their identity: invited back in their place by a link whose holder takes it (0738), or
           their place given to their new identity already here (0686). Both on their page, in one place (0752). -->
      <details v-if="m.kind === 'person' && mayInviteBack && !m.p.goesOn" class="member-place" data-testid="member-invite-back" :open="!!backLink || !!m.p.invitedBack">
        <summary class="menu-subhead">{{ S.people.inviteBack }}</summary>
        <p class="menu-facts">{{ S.people.inviteBackAbout(nameOf(m.p)) }}</p>
        <!-- A link already made for it, not used yet (0740): said, so that another is made only when it is meant. -->
        <p v-if="m.p.invitedBack && !backLink" class="menu-facts" data-testid="member-invited-back">{{ S.people.invitedBack(ago(m.p.invitedBack)) }}</p>
        <template v-if="backLink">
          <textarea class="member-place-link" readonly rows="3" spellcheck="false" :value="backLink" data-testid="member-invite-back-link" @focus="($event.target as HTMLTextAreaElement).select()" />
          <div class="menu-actions"><button type="button" data-testid="member-invite-back-copy" @click="copyBack">{{ S.common.copy }}</button></div>
        </template>
        <div v-else class="menu-actions"><button type="button" :disabled="busy" data-testid="member-invite-back-make" @click="inviteBack">{{ S.people.inviteBackButton }}</button></div>
        <template v-if="newIdentities.length">
          <p class="menu-facts">{{ S.people.givePlaceAbout(nameOf(m.p)) }}</p>
          <div class="member-place-row" data-testid="member-place">
            <select v-model="nextChosen" :aria-label="S.people.givePlaceTo" :disabled="busy" data-testid="member-place-next">
              <option value="" disabled>{{ S.people.givePlaceChoose }}</option>
              <option v-for="p in newIdentities" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
            <button type="button" :disabled="busy || !nextChosen" data-testid="member-place-give" @click="givePlace">{{ S.people.givePlaceButton }}</button>
          </div>
        </template>
      </details>

      <details v-if="m.kind === 'person' && ownerLost" class="member-place" data-testid="member-owner-lost">
        <summary class="menu-subhead">{{ S.people.inviteBack }}</summary>
        <p class="menu-facts">{{ S.people.ownerLost(nameOf(m.p)) }}</p>
        <div class="menu-actions"><button type="button" data-testid="member-claim" @click="claiming = true">{{ S.claim.open }}</button></div>
      </details>
      <ClaimOwnershipDialog v-if="claiming" :api="api" :workspace="workspaceName ?? ''" @cancel="claiming = false" @claimed="claiming = false; emit('back')" />

      <div v-if="mayRemove || mayBlockServer" class="member-remove">
        <template v-if="mayRemove">
          <button type="button" class="danger" :disabled="busy" data-testid="member-remove" @click="remove">{{ m.kind === 'server' ? S.servers.removeFromWorkspace : S.people.removeFromWorkspace }}</button>
          <span class="menu-facts">{{ m.kind === 'server' ? S.servers.removeAbout : S.people.removeAbout }}</span>
        </template>
        <template v-if="mayBlockServer">
          <button type="button" class="danger member-block" :disabled="busy" data-testid="server-block" @click="blockServer">{{ S.servers.block }}</button>
          <span class="menu-facts">{{ S.servers.blockAbout }}</span>
        </template>
      </div>
      <ErrorBanner v-if="error" :error="error" inline />
    </section>
    <template v-else-if="info">
      <p class="menu-facts" data-testid="member-gone">{{ S.people.gone }}</p>
      <!-- Their place just given to their new identity (0752): what is left to carry over, said here as they go. -->
      <p v-if="note" class="menu-facts" role="status" data-testid="device-note">{{ note }}</p>
    </template>
  </div>
</template>

<style scoped>
.member-part { gap: var(--sp-10); }
.member-facts { display: flex; align-items: center; gap: var(--sp-8); font-size: var(--fs-13); }
.member-label { color: var(--muted); }
.member-dot { margin-left: 12px; }
.member-state { color: var(--muted); }
/* How it is, and whether it has your work, as one run of text at the row's right: it wraps there, the button stays on the row. */
.member-view .menu-devices li { flex-wrap: nowrap; }
.member-view .menu-devices .device-status { margin-left: auto; min-width: 0; text-align: right; }
.member-view .menu-devices .device-synced { margin-left: var(--sp-4); }
.member-view .menu-devices button { flex: none; white-space: nowrap; }
.member-view .menu-devices button.lost { color: var(--warn); }
.member-place { display: grid; gap: var(--sp-4); justify-items: start; padding-top: var(--sp-10); border-top: 1px solid var(--border); }
.member-place > .menu-actions { margin-top: var(--sp-6); }
.member-place-row { display: flex; gap: var(--sp-8); align-items: center; }
.member-place-link { width: 100%; font: inherit; font-size: var(--fs-12); resize: none; word-break: break-all; }
.member-remove { display: grid; gap: var(--sp-4); justify-items: start; padding-top: var(--sp-10); border-top: 1px solid var(--border); }
.member-remove button.danger { color: var(--warn); }
.member-remove .member-block { margin-top: 8px; }
</style>
