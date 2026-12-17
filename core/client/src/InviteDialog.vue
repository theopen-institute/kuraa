<script setup lang="ts">
// Inviting people to the workspace with an invite link: for one person (the
// first to use it) or anyone who has it, for a day, a week or with no expiry.
// Whoever joins reads and changes everything; they join as a member, or, if
// the dialog says so ("Invite as an Administrator", its (?) saying what an
// admin may do), as an admin, who may invite and remove others too (0066). Making one turns syncing on, if it was not. The links made here are
// listed on a panel of their own, opened from a row, by what each is now (still
// working, used, expired or revoked), to revoke; a link for one person says
// whether it was used, and by whom. Whoever joins may change everything, or
// only read it (0508: not among the people chosen to change it); the first link
// for someone who only reads, where everyone could change everything, asks first,
// as whoever joins by a link made before reads only after it. A link made is
// offered two ways, each saying when it serves (0515): the link, to send for
// someone to join later, and the same link as four words (0171), made at once,
// to read out to someone joining now. Once the words are used, that is said
// plainly in their place (0518): they have the link and are joining, then who
// was let in by it, as the link's record says. A link that goes through the
// workspace's server (0850) is the surer way in, now as well as later: its
// words are made only when asked for. Once made, the dialog says little (0875):
// a heading and a line for the link, a heading for the words. What may keep
// the words from getting through with no server (0867) is said only when they
// expire unused, and the joiner's dialog says it while it is still looking.
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import type { ShareService } from '@kuraa-writer/platform-kit';
import type { HostApi, InviteLinkInfo, PairingSource } from './api.js';
import { S } from './strings.js';
import { useForApi } from './forApi.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';
import ModalDialog from './ModalDialog.vue';
import PairingCode from './PairingCode.vue';

/** `share`: the system's sharing, where the device has it (0369), to send the link by mail, a message, AirDrop… */
const props = defineProps<{ api: HostApi; workspace: string; syncing: boolean; share?: ShareService | null }>();
const emit = defineEmits<{ close: [] }>();

const forWhom = ref<'one' | 'anyone'>('one');
const EXPIRY = [
  { label: S.invite.inA(S.invite.day), hours: 24 },
  { label: S.invite.inA(S.invite.week), hours: 24 * 7 },
  { label: S.invite.never, hours: null },
] as const;
const expiry = ref(1);
const asAdmin = ref(false);
/** Whether whoever joins may change the workspace, or only read it (0508). */
const may = ref<'change' | 'read'>('change');
/** Who can change the workspace now (0508); whether you are an admin; syncing not on yet (no policy to read). */
const changers = ref<'everyone' | 'chosen' | 'set'>('everyone');
const admin = ref(true);
const notSyncing = ref(true);
/** The choice offered: to an admin, where the Default permission does not say who changes the workspace its own way. */
const offersReading = computed(() => notSyncing.value || (admin.value && changers.value !== 'set'));
const reading = computed(() => offersReading.value && may.value === 'read');
/** Whether you may invite people as admins: the owner (0070). */
const assignsAdmins = ref(false);
const made = shallowRef<{ id: string; code: string; once: boolean; expires: number; throughServer: boolean } | null>(null);
const links = shallowRef<InviteLinkInfo[]>([]);
const busy = ref(false);
const copied = ref(false);
/** The link made shown as a pairing code's words (0171), for someone with Kuraa open now: at once, as it is made (0515); Stop hides them. */
const words = ref(false);
const pairing = computed<PairingSource | null>(() => {
  const line = made.value?.code;
  return line ? { start: () => props.api.offerPairing('invite', line), state: (id) => props.api.pairingState(id), cancel: (id) => props.api.cancelPairing(id) } : null;
});
/**
 * The words used (0518): the other computer has the link, and joins by it. `before`: whom the link had let in already
 * (a link for anyone), so that only someone let in since is said to be in; `by`: whom it let in since, once its record
 * says.
 */
const handed = shallowRef<{ before: string | undefined; by: string | null } | null>(null);
/** The made link, as this device's links say, while it is watched for whom it lets in (not once someone is). */
const { value: watched } = useForApi<InviteLinkInfo[] | null>(
  () => `invite-handed:${made.value?.id ?? ''}`,
  () => (handed.value ? props.api : null),
  (api) => api.peerLinks(),
  () => null,
  { pollMs: 1500, enabled: () => !!handed.value && !handed.value.by },
);
watch(watched, (list) => {
  const h = handed.value;
  const by = list?.find((x) => x.id === made.value?.id)?.by;
  if (h && !h.by && by && by !== h.before) handed.value = { ...h, by };
});
const joinedBy = computed(() => handed.value?.by ?? null);
function wordsUsed() {
  handed.value = { before: links.value.find((x) => x.id === made.value?.id)?.by, by: null };
  void loadLinks();
}
/** More words for the same link (a link for anyone), for someone else joining now. */
function moreWords() {
  handed.value = null;
  words.value = true;
}
const error = shallowRef<unknown>(null);
/** The links made here shown, in place of the rest. */
const listing = ref(false);
const SECTIONS = ['active', 'used', 'expired', 'revoked'] as const;
const sections = computed(() => SECTIONS.map((state) => ({ state, links: links.value.filter((l) => l.state === state) })).filter((s) => s.links.length));
const working = computed(() => links.value.filter((l) => l.state === 'active').length);

async function loadLinks() {
  try {
    links.value = (await props.api.peerLinks()).slice().reverse();
  } catch (e) {
    error.value = e;
  }
}
onMounted(() => {
  void loadLinks();
  // The words come with the link (0515): made ready for while the link is chosen (0837).
  void props.api.pairAhead().catch(() => undefined);
  void props.api.peers().then((p) => {
    assignsAdmins.value = p.enabled ? p.people?.assignsAdmins ?? true : true;
    notSyncing.value = !p.enabled || !p.people?.founded;
    admin.value = p.enabled ? p.people?.admin ?? true : true;
    changers.value = (p.enabled && p.people?.changers) || 'everyone';
  }, () => undefined);
});

async function create() {
  busy.value = true;
  error.value = null;
  copied.value = false;
  words.value = false;
  handed.value = null;
  try {
    const r = await props.api.createLink({ hours: EXPIRY[expiry.value]!.hours, once: forWhom.value === 'one', role: asAdmin.value && forWhom.value === 'one' && !reading.value ? 'admin' : 'member', changes: !reading.value });
    if (reading.value) changers.value = 'chosen';
    made.value = { id: r.id, code: r.link, once: r.once, expires: r.expires, throughServer: !!r.throughServer };
    // Its words at once (0515), unless the link goes through a server (0850): the surer way then, words only if asked.
    words.value = !r.throughServer;
    await loadLinks();
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

async function copy() {
  if (!made.value) return;
  try {
    await navigator.clipboard.writeText(made.value.code);
    copied.value = true;
  } catch {
    // No clipboard here: select the text, to copy by hand.
    (document.querySelector('[data-testid=invite-code]') as HTMLTextAreaElement | null)?.select();
  }
}

async function shareLink() {
  if (!made.value || !props.share) return;
  try {
    await props.share.share({ title: S.invite.title(props.workspace), text: `${S.invite.howToUse}\n\n${made.value.code}` });
  } catch (e) {
    error.value = e;
  }
}

async function revoke(id: string) {
  error.value = null;
  try {
    await props.api.revokeLink(id);
    await loadLinks();
  } catch (e) {
    error.value = e;
  }
}

const when = (ms: number) => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const until = computed(() => (made.value ? (made.value.expires ? S.invite.until(when(made.value.expires)) : S.invite.noExpiry) : ''));
/** For one person: whether it was used, and by whom. */
const usedOf = (l: InviteLinkInfo) => (!l.once ? '' : l.state === 'used' ? S.invite.usedBy(l.by) : l.state === 'active' ? S.invite.notUsed : '');
const detailOf = (l: InviteLinkInfo) =>
  S.invite.madeAt(when(l.created)) + (l.state === 'active' ? (l.expires ? S.invite.worksUntil(when(l.expires)) : S.invite.worksAlways) : l.state === 'expired' && l.expires ? S.invite.expiredAt(when(l.expires)) : '');
/** Escape on the links' panel goes back to the rest. */
function escape() {
  if (listing.value) listing.value = false;
  else emit('close');
}
</script>

<template>
  <ModalDialog labelledby="invite-title" @escape="escape" @backdrop="emit('close')">
    <!-- The links made here, by what each is now. -->
    <div v-if="listing" class="modal naming invite" data-testid="invite">
      <h2 id="invite-title">{{ S.invite.made }}</h2>
      <div class="invite-links" data-testid="invite-links">
        <section v-for="s in sections" :key="s.state" :data-testid="`invite-links-${s.state}`">
          <h3>{{ S.invite.sections[s.state] }}</h3>
          <ul>
            <li v-for="l in s.links" :key="l.id" :data-testid="`link:${l.id}`">
              <div class="invite-link-text">
                <span>{{ l.once ? S.invite.forOne : S.invite.forAnyone }}<template v-if="usedOf(l)"> · <span :class="{ 'invite-link-used': l.state === 'used' }">{{ usedOf(l) }}</span></template></span>
                <span class="invite-link-detail">{{ detailOf(l) }}</span>
              </div>
              <button v-if="l.state === 'active'" type="button" class="danger" :data-testid="`revoke:${l.id}`" @click="revoke(l.id)">{{ S.invite.revoke }}</button>
            </li>
          </ul>
        </section>
      </div>
      <ErrorBanner v-if="error" :error="error" inline class="naming-error" />
      <div class="modal-actions">
        <button type="button" class="primary" data-testid="invite-links-back" data-back @click="listing = false">{{ S.invite.back }}</button>
      </div>
    </div>
    <div v-else class="modal naming invite" data-testid="invite">
      <h2 id="invite-title">{{ S.invite.title(workspace) }}</h2>
      <!-- Said while the link is chosen; once made, the link and its words are all there is (0875). -->
      <p v-if="!made" class="naming-hint">
        {{ reading ? S.invite.aboutReading : S.invite.about }}<template v-if="!syncing">{{ S.invite.turnsOn }}</template>
      </p>

      <template v-if="!made">
        <div class="segmented" role="group" :aria-label="S.invite.forWhom">
          <button type="button" :class="{ active: forWhom === 'one' }" :aria-pressed="forWhom === 'one'" data-testid="invite-once" @click="forWhom = 'one'">{{ S.invite.one }}</button>
          <button type="button" :class="{ active: forWhom === 'anyone' }" :aria-pressed="forWhom === 'anyone'" data-testid="invite-anyone" @click="forWhom = 'anyone'">{{ S.invite.anyone }}</button>
        </div>
        <!-- Changing everything, or only reading (0508); an admin, who always can change things, only with the first. -->
        <div v-if="offersReading" class="field">
          <span id="invite-may">{{ S.invite.whatTheyDo }}</span>
          <div class="segmented" role="group" aria-labelledby="invite-may">
            <button type="button" :class="{ active: may === 'change' }" :aria-pressed="may === 'change'" data-testid="invite-can-change" @click="may = 'change'">{{ S.invite.canChange }}</button>
            <button type="button" :class="{ active: may === 'read' }" :aria-pressed="may === 'read'" data-testid="invite-only-read" @click="may = 'read'">{{ S.invite.onlyRead }}</button>
          </div>
        </div>
        <p v-else-if="admin && changers === 'set'" class="naming-hint" data-testid="invite-changers-set">{{ S.invite.changersSet }}</p>
        <label class="field">
          <span>{{ S.invite.expires }}</span>
          <select v-model="expiry" data-testid="invite-expiry">
            <option v-for="(e, i) in EXPIRY" :key="e.label" :value="i">{{ e.label }}</option>
          </select>
        </label>
        <!-- An admin by a link for one person only (0112). -->
        <label v-if="assignsAdmins && forWhom === 'one' && !reading" class="check">
          <input v-model="asAdmin" type="checkbox" data-testid="invite-admin">
          <span>{{ S.invite.asAdmin }}<HelpTip :text="S.invite.adminAbout" :about="S.invite.asAdmin" /></span>
        </label>
        <p class="naming-hint">
          <template v-if="forWhom === 'one'">{{ S.invite.oneAbout }}</template>
          <template v-else>{{ S.invite.anyoneAbout }}</template>
        </p>
      </template>

      <!-- Two ways in (0515): the link, to send; its words, read out for now. A heading and a line each (0875). -->
      <template v-else>
        <section class="invite-way" data-testid="invite-later" aria-labelledby="invite-later-title">
          <h3 id="invite-later-title">{{ S.invite.later }}</h3>
          <p class="naming-hint" data-testid="invite-made-for">{{ S.invite.madeFor(made.once, until) }}</p>
          <textarea :value="made.code" readonly rows="3" spellcheck="false" aria-labelledby="invite-later-title" data-testid="invite-code" @focus="($event.target as HTMLTextAreaElement).select()" />
          <div class="menu-actions">
            <button v-if="props.share?.can({ text: made.code })" type="button" data-testid="invite-share" @click="shareLink">{{ S.common.share }}</button>
            <button type="button" data-testid="invite-copy" @click="copy">{{ copied ? S.common.copied : S.common.copy }}</button>
          </div>
        </section>
        <section class="invite-way" data-testid="invite-now" aria-labelledby="invite-now-title">
          <h3 id="invite-now-title">{{ S.invite.now }}</h3>
          <!-- The words used (0518): said in their place, unmistakably, then who was let in. -->
          <template v-if="handed">
            <div class="invite-handed" role="status" data-testid="invite-handed" :data-state="joinedBy ? 'in' : 'joining'">
              <span class="invite-handed-mark" aria-hidden="true">✓</span>
              <div class="invite-handed-text">
                <strong>{{ joinedBy ? S.invite.handedIn(joinedBy) : S.invite.handed }}</strong>
                <span>{{ joinedBy ? S.invite.handedInAbout : S.invite.handedAbout }}</span>
              </div>
            </div>
            <div v-if="!made.once" class="menu-actions">
              <button type="button" data-testid="invite-more-words" @click="moreWords">{{ S.invite.moreWords }}</button>
            </div>
          </template>
          <!-- Expired unused with no server to go through (0867): the one time the network is spoken of (0875). -->
          <PairingCode v-else-if="words && pairing" :source="pairing" :expired-about="made.throughServer ? undefined : S.invite.noServerExpired" @close="words = false" @paired="wordsUsed" />
          <div v-else class="menu-actions">
            <button type="button" data-testid="invite-words" @click="words = true">{{ S.invite.showWords }}</button>
          </div>
        </section>
      </template>

      <button v-if="links.length" type="button" class="invite-links-open" data-testid="invite-links-open" @click="listing = true">
        <span>{{ S.invite.made }}</span>
        <span class="invite-links-count">{{ S.invite.stillWork(working) }}</span>
        <span aria-hidden="true">›</span>
      </button>

      <ErrorBanner v-if="error" :error="error" inline class="naming-error" />
      <div class="modal-actions">
        <template v-if="!made">
          <button type="button" @click="emit('close')">{{ S.common.cancel }}</button>
          <button type="button" class="primary" data-testid="invite-create" :disabled="busy" @click="create">{{ busy ? S.invite.making : S.invite.make }}</button>
        </template>
        <template v-else>
          <button type="button" @click="made = null; handed = null">{{ S.invite.another }}</button>
          <button type="button" class="primary" @click="emit('close')">{{ S.common.done }}</button>
        </template>
      </div>
    </div>
  </ModalDialog>
</template>
