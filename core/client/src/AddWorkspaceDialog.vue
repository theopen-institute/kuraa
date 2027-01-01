<script setup lang="ts">
// Adding a workspace to a hub: a new one (a folder of its own, made a git
// repository), named here for everyone who joins it later, or one someone
// shared, joined with the invite link they gave (kuraa-invite:…), which is
// called what it calls itself (0061), or the four words of a pairing code
// read out from a computer showing the link (0171); or, where the host can open folders of
// its computer, a folder already there (chosen with the folder dialog: App's
// openFolder), or a repository by its address, copied here (0788: one of your backups brings that workspace back). Your
// workspaces on your other devices are not offered here (0880, which ends 0461's offer): Settings › You has them, with
// Copy here…. Under a new one's name, your servers to hand it to (0442), and a repository
// to make for its backup where a token for a site that makes them is kept (0466: GitHub's), each ticked at first.
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import type { BackupMade, BackupOffer, HubApi, HubWorkspace, JoinStatus, ServerGiven, YourServer } from './api.js';
import { useForApi } from './forApi.js';
import { serverKeyStart } from './labels.js';
import { S } from './strings.js';
import { askChoice, askConfirm } from './ask.js';
import { ApiError } from './hostApi.js';
import type { ClaimShown } from '@kuraa-writer/core-routes';
import { claimWords } from './claims.js';
import { vFocus } from './vue.js';
import ErrorBanner from './ErrorBanner.vue';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  hub: HubApi;
  /** A folder of the host's computer can be opened as a workspace (the desktop app, or a host's owner). */
  canOpenFolder?: boolean;
  /**
   * A listed workspace to join again (0730: from its People, where this device was removed or waits for a link), by its
   * id on the hub and its name: only a link for it is taken, and the copy it joins replaces a removed one on the list.
   */
  rejoin?: { id: string; name: string } | null;
  /** A new one made for something of a component's (1086: a site linked to it): this name suggested, and no other way to add one. */
  suggested?: string | null;
}>();
const emit = defineEmits<{ added: [workspace: HubWorkspace]; cancel: []; openFolder: [] }>();

const mode = ref<'new' | 'join' | 'folder' | 'repository'>(props.rejoin ? 'join' : 'new');
const name = ref(props.suggested ?? '');
/** A repository's address (0788). */
const address = ref('');
const invitation = ref('');
const busy = ref(false);
const error = shallowRef<unknown>(null);

// Your servers (0442): a box for each under the name, ticked where new workspaces go to it; read as the dialog opens.
const servers = shallowRef<YourServer[]>([]);
const ticked = ref<string[]>([]);
// Repositories to make for its backup (0466): a box for each, ticked, so that a new workspace is backed up as it is made.
const offers = shallowRef<BackupOffer[]>([]);
const backups = ref<string[]>([]);
/** The site of a repository's address, where a token for it is kept (1154): its backup may be there, where it is ticked. */
const siteKept = computed(() => {
  const host = /^(?:[a-z+]+:\/\/)?(?:[^/@\s]+@)?([^/:\s]+)/i.exec(address.value.trim())?.[1]?.toLowerCase();
  return offers.value.find((o) => o.site.toLowerCase() === host) ?? null;
});
const backUpThere = ref(false);
// Made sealed (0914): its owner's choice as it is made, off at first, said experimental; unsealed otherwise. A sealed
// one's work is on refs of its own (0868): pack logs are not offered for a new workspace.
const sealed = ref(false);
onMounted(async () => {
  void props.hub.backupOffers().catch(() => []).then((o) => {
    offers.value = o;
    backups.value = o.map((x) => x.key);
  });
  servers.value = (await props.hub.servers.yourServers().catch(() => null)) ?? [];
  ticked.value = servers.value.filter((s) => s.newWorkspaces).map((s) => s.key);
});
/** Made, but not every server ticked took it, or a repository ticked was not made: said before it opens. */
const made = shallowRef<{ workspace: HubWorkspace; failed: ServerGiven[]; unbacked: BackupMade[] } | null>(null);

/** An invite link pasted, or words, meant as a pairing code's three (the hub reads them, and says what is wrong if they are not one). */
const isLink = computed(() => invitation.value.trim().startsWith('kuraa-invite:') || /^[a-z]+([\s,.-]+[a-z]+)+$/i.test(invitation.value.trim()));

// While joining: how it is going, asked of the hub every second (through the page's query cache, 0363, 0497: once at
// a time, kept under this join), and for how long it has been looking.
const joining = shallowRef<{ id: string; started: number } | null>(null);
const seconds = ref(0);
const { value: answered } = useForApi<JoinStatus | null, HubApi>(
  () => `join:${joining.value?.id ?? ''}`,
  () => (joining.value ? props.hub : null),
  (hub) => {
    const j = joining.value!;
    // Counted as it is asked: every second, while it looks.
    seconds.value = Math.floor((Date.now() - j.started) / 1000);
    return hub.joinStatus(j.id).catch(() => null);
  },
  () => null,
  { pollMs: 1000 },
);
/** The last it said: a round it did not answer leaves what it said before. */
const status = shallowRef<JoinStatus | null>(null);
watch(answered, (s) => {
  if (s && joining.value) status.value = s;
});
const stopPolling = () => void (joining.value = null);

/** An id for the hub to tell this join's progress by (random; works where crypto.randomUUID does not, over plain http). */
function joinId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function follow(id: string) {
  status.value = null;
  seconds.value = 0;
  joining.value = { id, started: Date.now() };
}

/** When the step shown began: a step that takes more than a few seconds says for how long (what holds it up is seen). */
const stepSince = ref(0);
watch(() => `${status.value?.step}:${status.value?.from}`, () => (stepSince.value = seconds.value));
const stepText = computed(() => {
  const p = S.addWorkspace.progress;
  const s = status.value;
  switch (s?.step) {
    case 'pairing': return p.pairing;
    case 'waiting': return p.waiting;
    case 'letting-in': return p.lettingIn;
    case 'copying': {
      const far = S.addWorkspace.howFar(s.copied);
      return far ? `${p.copying(s.from)} ${far}` : p.copying(s.from);
    }
    case 'opening': return p.opening;
    case 'syncing': return p.syncing;
    case 'server': return p.server(s.from ?? '');
    case 'backup': return p.backup(s.from ?? '');
    default: return mode.value === 'new' ? p.making : mode.value === 'repository' ? p.copying() : p.looking;
  }
});
/** How long the step shown has taken, once more than a few seconds; a new workspace's alone (a join says why it waits). */
const stepTime = computed(() => {
  const n = seconds.value - stepSince.value;
  return (mode.value === 'new' || mode.value === 'repository') && n >= 3 ? S.addWorkspace.progress.seconds(n) : '';
});
/** A word on why it is taking a while: the network, or no computer of the workspace found yet. */
const slowText = computed(() => {
  // Handing it to a server takes as long as the server takes to copy it: said, once it is a while.
  if (status.value?.step === 'server') return seconds.value - stepSince.value >= 5 ? S.addWorkspace.progress.serverAbout : '';
  const step = status.value?.step ?? 'looking';
  if (step !== 'looking' && step !== 'letting-in') return '';
  if (status.value?.slowNetwork) return S.addWorkspace.slowNetwork;
  return step === 'looking' && seconds.value >= 20 ? [S.addWorkspace.stillLooking, ...(status.value?.noServer ? [S.addWorkspace.noServer] : [])].join(' ') : '';
});

function onEscape() {
  // Made already (0442: a server ticked did not take it; 0466: nor a repository): it opens, rather than being left unseen.
  if (made.value) emit('added', made.value.workspace);
  else if (!busy.value) emit('cancel');
}

async function submit() {
  error.value = null;
  // A folder already there: chosen with the folder dialog, which takes over from here.
  if (mode.value === 'folder') return emit('openFolder');
  if (mode.value === 'new' && !name.value.trim()) {
    error.value = S.addWorkspace.needsName;
    return;
  }
  if (mode.value === 'join' && !isLink.value) {
    error.value = S.addWorkspace.needsLink;
    return;
  }
  if (mode.value === 'repository' && !address.value.trim()) {
    error.value = S.addWorkspace.needsAddress;
    return;
  }
  busy.value = true;
  try {
    let w: HubWorkspace;
    if (mode.value === 'new') {
      // Followed as it goes, step by step (making it, each server, each repository), as a join is.
      const id = joinId();
      follow(id);
      const { servers: given, backups: backed, ...created } = await props.hub.create(
        name.value,
        servers.value.filter((s) => ticked.value.includes(s.key)).map((s) => s.key),
        offers.value.filter((o) => backups.value.includes(o.key)).map((o) => o.key),
        id,
        sealed.value ? { sealed: true } : {},
      );
      w = created;
      const failed = (given ?? []).filter((g) => g.error);
      const unbacked = (backed ?? []).filter((b) => b.error);
      if (failed.length || unbacked.length) {
        made.value = { workspace: w, failed, unbacked };
        return;
      }
    }
    else if (mode.value === 'repository') {
      // Followed as it goes, as a join is: copying it, then getting it ready to sync with your other devices.
      const id = joinId();
      follow(id);
      const { unbacked, ...copied } = await props.hub.fromRepository(address.value.trim(), id, !!siteKept.value && backUpThere.value);
      w = copied;
      if (unbacked) {
        made.value = { workspace: w, failed: [], unbacked: [{ key: 'repository', label: siteKept.value?.site ?? address.value.trim(), error: unbacked }] };
        return;
      }
    }
    else {
      const id = joinId();
      follow(id);
      try {
        w = await props.hub.join(invitation.value.trim(), id, undefined, props.rejoin?.id);
      } catch (e) {
        // A workspace this computer has a copy of, a claim of ownership of it (0688, 0753): that copy joins it, if they say so.
        const body = e instanceof ApiError && e.status === 409 ? (e.body as { foundedAgain?: unknown; link?: unknown; claim?: ClaimShown; keepBoth?: boolean } | undefined) : undefined;
        const here = body?.foundedAgain;
        if (typeof here !== 'string') throw e;
        const c = body?.claim;
        const ask = c ? S.addWorkspace.joinClaimAsk(c.claimant.name ?? S.claim.someone, claimWords(c)) : S.addWorkspace.goOnAsk(here);
        // Moved over, or joined beside, the copy here staying where it is (1075), where it may be.
        const how = body?.keepBoth
          ? await askChoice(`${ask} ${S.addWorkspace.keepBothAsk}`, S.addWorkspace.goOnButton, S.addWorkspace.keepBoth)
          : (await askConfirm(ask, S.addWorkspace.goOnButton)) ? 'ok' : null;
        if (!how) return;
        // Four words are spent once they have fetched the link: asked again by the link they fetched.
        w = await props.hub.join(typeof body?.link === 'string' ? body.link : invitation.value.trim(), id, how === 'ok' ? 'goOn' : 'beside', props.rejoin?.id);
      }
    }
    emit('added', w);
  } catch (e) {
    error.value = e;
  } finally {
    stopPolling();
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog labelledby="add-workspace-title" @escape="onEscape" @backdrop="onEscape">
    <form class="modal naming add-workspace" data-testid="add-workspace" @submit.prevent="submit">
      <h2 id="add-workspace-title">{{ rejoin ? S.addWorkspace.rejoinTitle(rejoin.name) : suggested != null ? S.addWorkspace.newTitle : S.addWorkspace.title }}</h2>
      <div v-if="!rejoin && suggested == null" class="segmented" role="group" :aria-label="S.addWorkspace.how">
        <button type="button" :class="{ active: mode === 'new' }" :aria-pressed="mode === 'new'" data-testid="add-workspace-new" :disabled="busy || !!made" @click="mode = 'new'; error = null">{{ S.addWorkspace.newFolder }}</button>
        <button type="button" :class="{ active: mode === 'join' }" :aria-pressed="mode === 'join'" data-testid="add-workspace-join" :disabled="busy || !!made" @click="mode = 'join'; error = null">{{ S.addWorkspace.join }}</button>
        <button v-if="canOpenFolder" type="button" :class="{ active: mode === 'folder' }" :aria-pressed="mode === 'folder'" data-testid="add-workspace-folder" :disabled="busy || !!made" @click="mode = 'folder'; error = null">{{ S.addWorkspace.folder }}</button>
        <button v-if="canOpenFolder" type="button" :class="{ active: mode === 'repository' }" :aria-pressed="mode === 'repository'" data-testid="add-workspace-repository" :disabled="busy || !!made" @click="mode = 'repository'; error = null">{{ S.addWorkspace.repository }}</button>
      </div>
      <label v-if="mode === 'join'" class="field">
        <span>{{ S.addWorkspace.link }}</span>
        <textarea
          v-model="invitation"
          v-focus
          name="invitation"
          rows="3"
          spellcheck="false"
          autocapitalize="off"
          autocorrect="off"
          :placeholder="S.addWorkspace.linkPlaceholder"
          data-testid="add-workspace-invitation"
          :disabled="busy"
          @input="error = null"
        />
      </label>
      <label v-if="mode === 'repository'" class="field">
        <span>{{ S.addWorkspace.repositoryAddress }}</span>
        <input
          v-model="address"
          v-focus
          name="address"
          inputmode="url"
          spellcheck="false"
          autocapitalize="off"
          autocorrect="off"
          :placeholder="S.addWorkspace.repositoryPlaceholder"
          data-testid="add-workspace-repository-address"
          :disabled="busy"
          @input="error = null"
        >
      </label>
      <!-- Kept as its backup too (1154): where a token for the address's site is kept, which may push. -->
      <label v-if="mode === 'repository' && siteKept && !made" class="check">
        <input v-model="backUpThere" type="checkbox" :disabled="busy" data-testid="add-workspace-repository-backup"> {{ S.addWorkspace.backUpThere }}
      </label>
      <!-- A workspace joined is called what it calls itself, the same for everyone (0061): only a new one is named here. -->
      <label v-if="mode === 'new'" class="field">
        <span>{{ S.addWorkspace.name }}</span>
        <input
          v-model="name"
          v-focus
          name="name"
          :placeholder="S.addWorkspace.namePlaceholder"
          data-testid="add-workspace-name"
          :disabled="busy"
          @input="error = null"
        >
      </label>
      <!-- Your servers (0442): ticked where new workspaces go to them; each handed the workspace as it is made. -->
      <fieldset v-if="mode === 'new' && servers.length && !made" class="add-workspace-servers" data-testid="add-workspace-servers">
        <label v-for="s in servers" :key="s.key" class="check">
          <input v-model="ticked" type="checkbox" :value="s.key" :disabled="busy" :data-testid="`add-workspace-server:${s.key}`">
          {{ S.addWorkspace.addServer(s.name) }}<span v-if="serverKeyStart(s, servers)" class="naming-hint" :title="S.yourServers.keyStartTitle(serverKeyStart(s, servers)!)"> {{ serverKeyStart(s, servers) }}</span>
        </label>
      </fieldset>
      <!-- A repository made for its backup (0466): ticked where a token for its site is kept. -->
      <fieldset v-if="mode === 'new' && offers.length && !made" class="add-workspace-servers" data-testid="add-workspace-backups">
        <template v-for="o in offers" :key="o.key">
          <label class="check">
            <input v-model="backups" type="checkbox" :value="o.key" :disabled="busy" :data-testid="`add-workspace-backup:${o.site}`">
            {{ o.label }}
          </label>
        </template>
      </fieldset>
      <fieldset v-if="mode === 'new' && !made" class="add-workspace-servers" data-testid="add-workspace-sealing">
        <!-- Sealed (0914): the owner's choice as it is made, experimental; unsealed otherwise. -->
        <label class="check">
          <input v-model="sealed" type="checkbox" :disabled="busy" data-testid="add-workspace-sealed-box">
          {{ S.addWorkspace.sealed }}
        </label>
        <p v-if="sealed" class="naming-hint">{{ S.addWorkspace.sealedAbout }}</p>
      </fieldset>
      <div v-if="made && made.failed.length" class="naming-hint" role="status" data-testid="add-workspace-servers-failed">
        <p>{{ S.addWorkspace.serversFailed }}</p>
        <ul>
          <li v-for="g in made.failed" :key="g.key">{{ S.addWorkspace.serverFailed(g.name, g.error ?? '') }}</li>
        </ul>
        <p>{{ S.addWorkspace.serversRetry }}</p>
      </div>
      <div v-if="made && made.unbacked.length" class="naming-hint" role="status" data-testid="add-workspace-backups-failed">
        <p>{{ S.addWorkspace.backupsFailed }}</p>
        <ul>
          <li v-for="b in made.unbacked" :key="b.key">{{ S.addWorkspace.backupFailed(b.label, b.error ?? '') }}</li>
        </ul>
        <p>{{ S.addWorkspace.backupsRetry }}</p>
      </div>
      <div v-if="busy && mode !== 'folder'" class="naming-hint" role="status" data-testid="add-workspace-progress">
        <p>{{ stepText }}<template v-if="stepTime"> <span class="muted">{{ stepTime }}</span></template></p>
        <p v-if="slowText" data-testid="add-workspace-slow">{{ slowText }}</p>
      </div>
      <ErrorBanner v-if="error" :error="error" inline class="naming-error" />
      <div v-if="made" class="modal-actions">
        <button type="button" class="primary" data-testid="add-workspace-open" @click="emit('added', made.workspace)">{{ suggested != null ? S.addWorkspace.goOn : S.addWorkspace.open }}</button>
      </div>
      <div v-else class="modal-actions">
        <button type="button" :disabled="busy" @click="emit('cancel')">{{ S.common.cancel }}</button>
        <button type="submit" class="primary" data-testid="add-workspace-submit" :disabled="busy">
          {{ busy ? (mode === 'new' ? S.addWorkspace.creating : mode === 'repository' ? S.addWorkspace.copyingButton : S.addWorkspace.joining) : mode === 'new' ? S.addWorkspace.create : mode === 'join' ? S.addWorkspace.joinButton : mode === 'repository' ? S.addWorkspace.copyButton : S.addWorkspace.chooseFolder }}
        </button>
      </div>
    </form>
  </ModalDialog>
</template>
