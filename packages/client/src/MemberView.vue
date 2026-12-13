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
import { computed, ref, shallowRef, watch } from 'vue';
import type { HostApi } from './api.js';
import { askConfirm, askConfirmChecked, askText } from './ask.js';
import { S } from './strings.js';
import { personShellFor } from './hostPerson.js';
import type { PersonShell } from './shell.js';
import { time } from './labels.js';
import { usePeers } from './polling.js';
import { useAction } from './actions.js';
import ErrorBanner from './ErrorBanner.vue';
import RemoveDeviceDialog from './RemoveDeviceDialog.vue';
import {
  deviceState, deviceSync, offersOf, isAdmin, kindWord, managesServers, mayBlock, mayManagePerson, memberDevices, memberName, members, memberState, nameOf, rolesFor, serverHealth, serverHolds,
  type Device, type Info, type Member, type RoleChoice, type Who,
} from './peopleView.js';

const props = defineProps<{ api: HostApi; who: Who }>();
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
  const ok = await askConfirm(S.keys.blockAsk(S.devices.on(nameOf(m.value.p), d.name)), S.keys.blockButton, true);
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
 * Whom this person may take the place of (0686), as you could give it: others here, not you, not the owner, an admin
 * only where you make admins (the owner). None where you may not.
 */
const placesOf = computed<{ id: string; name: string }[]>(() => {
  const x = i.value;
  if (!x || m.value?.kind !== 'person' || m.value.p.you || !isAdmin(x) || !x.canInvite || x.removed) return [];
  const next = m.value.p.id;
  return (x.people?.people ?? [])
    .filter((p) => p.id !== next && !p.you && p.role !== 'owner' && (p.role === 'member' || !!x.people?.assignsAdmins))
    .map((p) => ({ id: p.id, name: nameOf(p) }));
});
const lostChosen = ref('');
// Whom they say they were (0689), chosen already where you may give it: you still decide.
watch(() => (m.value?.kind === 'person' ? m.value.p.claims?.id : undefined), (id) => {
  if (id && !lostChosen.value && placesOf.value.some((p) => p.id === id)) lostChosen.value = id;
}, { immediate: true });

/** Whom you may say you were (0689), on your own page: others here, not the owner (founded again instead). */
const claimsOf = computed<{ id: string; name: string }[]>(() => {
  const x = i.value;
  if (!x || m.value?.kind !== 'person' || !m.value.p.you || !x.people?.founded || x.removed) return [];
  return (x.people.people ?? []).filter((p) => !p.you && p.role !== 'owner').map((p) => ({ id: p.id, name: nameOf(p) }));
});
const claimChosen = ref('');
async function claimPlace() {
  const lost = claimsOf.value.find((p) => p.id === claimChosen.value);
  if (!lost || !(await askConfirm(S.people.claimAsk(lost.name), S.people.claimButton.replace(/…$/, '')))) return;
  note.value = null;
  await act(() => props.api.claim(lost.id));
  claimChosen.value = '';
  if (!error.value) note.value = S.people.claimDone(lost.name);
}
async function takePlace() {
  if (m.value?.kind !== 'person') return;
  const next = m.value.p;
  const lost = placesOf.value.find((p) => p.id === lostChosen.value);
  if (!lost || !(await askConfirm(S.people.takesPlaceAsk(nameOf(next), lost.name), S.people.takesPlaceButton.replace(/…$/, ''), true))) return;
  note.value = null;
  let left = 0;
  await act(async () => {
    left = (await props.api.recognise(next.id, lost.id)).spacesLeft;
  });
  lostChosen.value = '';
  if (!error.value && left) note.value = S.people.takesPlaceLeft(left);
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
async function inviteBack() {
  if (m.value?.kind !== 'person') return;
  const p = m.value.p;
  if (!(await askConfirm(S.people.inviteBackAsk(nameOf(p)), S.people.inviteBackButton.replace(/…$/, '')))) return;
  note.value = null;
  await act(async () => {
    backLink.value = (await props.api.createLink({ hours: 24 * 7, once: true, place: p.id })).link;
  });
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
      <p class="menu-facts">{{ m.kind === 'server' ? S.servers.about : m.p.role === 'owner' ? S.people.ownerTitle : m.p.role === 'admin' ? S.people.adminTitle : S.people.memberTitle }}</p>
      <!-- Whether it holds your latest work (0112): taking it in for a moment (0459), behind after that. -->
      <p v-if="m.kind === 'server' && holding" :class="['menu-facts', { warn: holding.state === 'behind' }]" data-testid="server-holding">{{ holding.state === 'holds' ? S.servers.holdsMine : holding.state === 'taking' ? S.servers.takingMine : S.servers.behind(time(new Date(holding.since).toISOString())) }}</p>
      <!-- And how it says it stands (0121): room on its disk, when it last took in work. -->
      <p v-if="health && (health.freeBytes !== null || health.lastFetch !== null)" :class="['menu-facts', { warn: health.lowOnSpace }]" data-testid="server-health">{{ health.lowOnSpace ? S.servers.lowOnSpace : S.servers.health(health.freeBytes !== null ? S.images.bytes(health.freeBytes) : null, health.lastFetch ? time(new Date(health.lastFetch).toISOString()) : null) }}</p>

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
        <li v-for="d in devices" :key="d.key" :data-testid="`device:${d.name}`">
          <span :class="['device-dot', { online: d.online, through: !d.online && d.through.length }]" aria-hidden="true" />
          <span class="device-who">{{ d.name }}</span>
          <span v-if="d.release" class="device-tag" :title="S.devices.releaseTitle(d.release)" :data-testid="`release:${d.name}`">{{ d.release }}</span>
          <span v-if="d.related" class="device-tag" :title="S.devices.separateTitle">{{ S.devices.separate }}</span>
          <span v-if="d.thisComputer" class="device-tag" :title="S.devices.sameComputerTitle" :data-testid="`same-computer:${d.name}`">{{ S.devices.sameComputer }}</span>
          <span v-if="d.otherVersion" class="device-tag" :title="S.devices.otherVersionTitle">{{ S.devices.otherVersion }}</span>
          <span v-if="d.kuraa" class="device-tag warn" :title="d.kuraa === 'newer' ? S.devices.newerTitle : S.devices.olderTitle" :data-testid="`kuraa:${d.name}`">{{ d.kuraa === 'newer' ? S.devices.newer : S.devices.older }}</span>
          <span class="device-state" :title="deviceState(i, d).title" :data-testid="`state:${d.name}`">{{ deviceState(i, d).text }}</span>
          <span v-if="deviceSync(d)" :class="['device-synced', { behind: deviceSync(d)!.behind }]" :title="deviceSync(d)!.title" :data-testid="`synced:${d.name}`">{{ deviceSync(d)!.text }}</span>
          <span v-if="offersOf(d)" class="device-offers" :title="S.devices.offersTitle" :data-testid="`offers:${d.name}`">{{ offersOf(d) }}</span>
          <button v-if="mayBlockDevice(d)" type="button" class="lost" :disabled="busy" :title="m.kind === 'person' && m.p.you ? S.account.removeTitle(d.name) : S.keys.lostTitle" :data-testid="`lost:${d.name}`" @click="lostOrStolen(d)">{{ m.kind === 'person' && m.p.you ? S.account.remove : S.keys.lost }}</button>
        </li>
        <li v-if="!devices.length && !you" class="muted">{{ S.people.noComputers }}</li>
      </ul>
      <p v-if="note" class="menu-facts" role="status" data-testid="device-note">{{ note }}</p>
      <RemoveDeviceDialog v-if="removingOwn" :name="removingOwn.name" :seen="removingOwn.lastSeen ?? null" :remove="removeOwn" :device-key="removingOwn.key" :person="ownPerson" @cancel="removingOwn = null" @removed="ownRemoved" />

      <!-- A new identity of someone who lost theirs (0686): given their place, by an admin sure it is them. -->
      <div v-if="placesOf.length" class="member-place" data-testid="member-place">
        <h4 class="menu-subhead">{{ S.people.takesPlace }}</h4>
        <p class="menu-facts">{{ S.people.takesPlaceAbout(m.kind === 'person' ? nameOf(m.p) : '') }}</p>
        <p v-if="m.kind === 'person' && m.p.claims" class="menu-facts" data-testid="member-claims">{{ S.people.claimSays(nameOf(m.p), m.p.claims.name ?? S.people.continuesSomeone) }}</p>
        <div class="member-place-row">
          <select v-model="lostChosen" :aria-label="S.people.takesPlaceOf" :disabled="busy" data-testid="member-place-lost">
            <option value="" disabled>{{ S.people.takesPlaceChoose }}</option>
            <option v-for="p in placesOf" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <button type="button" :disabled="busy || !lostChosen" data-testid="member-place-give" @click="takePlace">{{ S.people.takesPlaceButton }}</button>
        </div>
      </div>

      <!-- Someone here who lost their identity (0738): invited back in their place, by a link whose holder takes it. -->
      <details v-if="m.kind === 'person' && mayInviteBack" class="member-place" data-testid="member-invite-back" :open="!!backLink">
        <summary class="menu-subhead">{{ S.people.inviteBack }}</summary>
        <p class="menu-facts">{{ S.people.inviteBackAbout(nameOf(m.p)) }}</p>
        <template v-if="backLink">
          <textarea class="member-place-link" readonly rows="3" spellcheck="false" :value="backLink" data-testid="member-invite-back-link" @focus="($event.target as HTMLTextAreaElement).select()" />
          <div class="menu-actions"><button type="button" data-testid="member-invite-back-copy" @click="copyBack">{{ S.common.copy }}</button></div>
        </template>
        <div v-else class="menu-actions"><button type="button" :disabled="busy" data-testid="member-invite-back-make" @click="inviteBack">{{ S.people.inviteBackButton }}</button></div>
      </details>

      <!-- Your own new identity, if you lost one (0689): say whom you were, for an admin to give you that place. -->
      <details v-if="claimsOf.length" class="member-place" data-testid="member-claim" :open="m.kind === 'person' && !!m.p.claims">
        <summary class="menu-subhead">{{ S.people.claimSummary }}</summary>
        <p class="menu-facts">{{ m.kind === 'person' && m.p.claims ? S.people.claimed(m.p.claims.name ?? S.people.continuesSomeone) : S.people.claimAbout }}</p>
        <div class="member-place-row">
          <select v-model="claimChosen" :aria-label="S.people.claimOf" :disabled="busy" data-testid="member-claim-lost">
            <option value="" disabled>{{ S.people.takesPlaceChoose }}</option>
            <option v-for="p in claimsOf" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <button type="button" :disabled="busy || !claimChosen" data-testid="member-claim-ask" @click="claimPlace">{{ S.people.claimButton }}</button>
        </div>
      </details>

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
    <p v-else-if="info" class="menu-facts" data-testid="member-gone">{{ S.people.gone }}</p>
  </div>
</template>

<style scoped>
.member-part { gap: var(--sp-10); }
.member-facts { display: flex; align-items: center; gap: var(--sp-8); font-size: var(--fs-13); }
.member-label { color: var(--muted); }
.member-dot { margin-left: 12px; }
.member-state { color: var(--muted); }
.member-view .menu-devices .device-state { margin-left: auto; }
.member-view .menu-devices li:has(.device-offers) { flex-wrap: wrap; }
.member-view .menu-devices .device-offers { flex-basis: 100%; padding-left: calc(7px + var(--sp-6)); color: var(--muted); font-size: var(--fs-12); }
.member-view .menu-devices button.lost { color: var(--warn); }
.member-place { display: grid; gap: var(--sp-4); justify-items: start; padding-top: var(--sp-10); border-top: 1px solid var(--border); }
.member-place-row { display: flex; gap: var(--sp-8); align-items: center; }
.member-place-link { width: 100%; font: inherit; font-size: var(--fs-12); resize: none; word-break: break-all; }
.member-remove { display: grid; gap: var(--sp-4); justify-items: start; padding-top: var(--sp-10); border-top: 1px solid var(--border); }
.member-remove button.danger { color: var(--warn); }
.member-remove .member-block { margin-top: 8px; }
</style>
