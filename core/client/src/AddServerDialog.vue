<script setup lang="ts">
// Workspace settings › People › Add a server… (0099, 0442, 0507): the two ways a server comes into the workspace, in one
// dialog. First your own servers (paired with you, Settings › You › Your servers): each not in the workspace yet has
// Add, which hands it the workspace, and it joins by itself; Pair a server… takes the four words of one not paired
// yet, which is then offered here too. Then any other server: an invite link for one server, made as the dialog opens,
// for a week, to give to `kuraa server join` on it. The owner's, as adding a server always was.
import { onMounted, ref, shallowRef } from 'vue';
import type { HostApi, HubApi, YourServer } from './api.js';
import ErrorBanner from './ErrorBanner.vue';
import { serverKeyStart } from './labels.js';
import ModalDialog from './ModalDialog.vue';
import { S } from './strings.js';

const props = defineProps<{
  api: HostApi;
  /** The hub, and this workspace's id on it: without them, no server of yours is offered (the link alone). */
  hub?: HubApi;
  hubWorkspace?: string | null;
  /** The keys of the servers in the workspace now: not offered. */
  inWorkspace: string[];
  /** Your servers handed the workspace already, not in it yet: said to be joining. */
  handed: string[];
  /** A sealed workspace (0073, 0757): a server added knows who is in it, never what is in it. */
  sealed?: boolean;
  /** Not sealed, but its private files are (0938): a server added reads the rest. */
  privateSealed?: boolean;
}>();
const emit = defineEmits<{ close: []; handed: [server: YourServer] }>();

/** Null until the hub answers, and where it has no settings of yours. */
const yours = shallowRef<YourServer[] | null>(null);
const offersYours = () => !!(props.hub && props.hubWorkspace);
const notIn = () => (yours.value ?? []).filter((s) => !props.inWorkspace.includes(s.key));

const link = ref<string | null>(null);
const copied = ref(false);
const pairing = ref(false);
const words = ref('');
/** What was just done (a server paired), said under the list. */
const said = ref('');
const busy = ref(false);
const error = shallowRef<unknown>(null);

async function act(fn: () => Promise<void>) {
  error.value = null;
  busy.value = true;
  try {
    await fn();
  } catch (e) {
    error.value = e;
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  if (offersYours()) void props.hub!.servers.yourServers().then((s) => (yours.value = s), () => (yours.value = null));
  void act(async () => {
    link.value = (await props.api.createLink({ hours: 24 * 7, once: true, role: 'server' })).link;
  });
});

/** Handed this workspace: it joins as with a link given to server join, and shows in People once its join arrives. */
function add(s: YourServer) {
  const hub = props.hub;
  const id = props.hubWorkspace;
  if (hub && id) void act(async () => {
    await hub.servers.giveToYourServer(s.key, id);
    emit('handed', s);
  });
}

function pair() {
  const code = words.value.trim();
  const hub = props.hub;
  if (!code || !hub) return;
  said.value = '';
  void act(async () => {
    const s = await hub.servers.pairYourServer(code);
    words.value = '';
    pairing.value = false;
    said.value = S.yourServers.paired(s.name, s.role ?? 'admin');
    yours.value = await hub.servers.yourServers();
  });
}

async function copy() {
  if (!link.value) return;
  try {
    await navigator.clipboard.writeText(link.value);
    copied.value = true;
  } catch {
    // No clipboard here: select the text, to copy by hand.
    (document.querySelector('[data-testid=server-link]') as HTMLTextAreaElement | null)?.select();
  }
}

/** Escape closes the words' field first, then the dialog. */
function escape() {
  if (pairing.value) pairing.value = false;
  else emit('close');
}
</script>

<template>
  <ModalDialog labelledby="add-server-title" @escape="escape" @backdrop="emit('close')">
    <div class="modal naming add-server" data-testid="add-server-dialog">
      <h2 id="add-server-title">{{ S.servers.addTitle }}</h2>
      <p class="naming-hint">{{ sealed ? S.servers.aboutSealed : privateSealed ? S.servers.aboutPrivateSealed : S.servers.about }}</p>

      <!-- Your servers (0442): handed the workspace with nothing typed on them. -->
      <section v-if="offersYours()" class="add-server-part" data-testid="add-server-yours">
        <h3>{{ S.yourServers.legend }}</h3>
        <p v-if="yours && !yours.length" class="naming-hint" data-testid="add-server-none">{{ S.servers.yoursNone }}</p>
        <p v-else-if="yours && !notIn().length" class="naming-hint" data-testid="add-server-all-in">{{ S.servers.yoursAllIn }}</p>
        <ul v-if="notIn().length" class="add-server-list">
          <li v-for="s in notIn()" :key="s.key" :data-testid="`your-server:${s.key}`">
            <span class="add-server-name">{{ s.name }}<span v-if="serverKeyStart(s, yours ?? [])" class="naming-hint" :title="S.yourServers.keyStartTitle(serverKeyStart(s, yours ?? [])!)"> {{ serverKeyStart(s, yours ?? []) }}</span></span>
            <span v-if="handed.includes(s.key)" class="naming-hint" :data-testid="`your-server-joining:${s.key}`">{{ S.addWorkspace.joining }}</span>
            <button v-else type="button" :disabled="busy" :data-testid="`add-your-server:${s.key}`" @click="add(s)">{{ S.servers.addYours }}</button>
          </li>
        </ul>
        <p v-if="said" class="naming-hint" role="status" data-testid="add-server-said">{{ said }}</p>
        <form v-if="pairing" class="add-server-pair" @submit.prevent="pair">
          <p class="naming-hint">{{ S.yourServers.pairAbout }}</p>
          <label class="field">
            <span>{{ S.yourServers.words }}</span>
            <input v-model="words" type="text" autocomplete="off" spellcheck="false" :placeholder="S.yourServers.wordsPlaceholder" data-testid="add-server-words">
          </label>
          <div class="add-server-row">
            <button type="button" @click="pairing = false">{{ S.common.cancel }}</button>
            <button type="submit" :disabled="busy || !words.trim()" data-testid="add-server-pair-go">{{ busy ? S.yourServers.pairing : S.yourServers.pairButton }}</button>
          </div>
        </form>
        <div v-else-if="yours" class="add-server-row">
          <button type="button" data-testid="add-server-pair" @click="pairing = true; said = ''">{{ S.yourServers.pair }}</button>
        </div>
      </section>

      <!-- Any other server (0099): an invite link for one server, to give to server join on it. -->
      <section class="add-server-part" data-testid="add-server-link">
        <h3 v-if="offersYours()">{{ S.servers.byLink }}</h3>
        <label class="field">
          <span>{{ S.servers.linkFor }}</span>
          <textarea :value="link ?? ''" readonly rows="3" spellcheck="false" :placeholder="link ? undefined : S.servers.making" data-testid="server-link" @focus="($event.target as HTMLTextAreaElement).select()" />
        </label>
        <p class="naming-hint">{{ S.servers.howToUse }}</p>
      </section>

      <ErrorBanner v-if="error" :error="error" inline class="naming-error" />
      <div class="modal-actions">
        <button type="button" :disabled="!link" data-testid="copy-server-link" @click="copy">{{ copied ? S.servers.copied : S.servers.copyLink }}</button>
        <button type="button" class="primary" data-testid="add-server-done" @click="emit('close')">{{ S.common.done }}</button>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.add-server-part { display: grid; gap: var(--sp-8); }
.add-server-part + .add-server-part { padding-top: var(--sp-12); border-top: 1px solid var(--border); }
.add-server-part h3 { margin: 0; font-size: var(--fs-13); }
.add-server-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-6); }
.add-server-list li { display: flex; align-items: center; gap: var(--sp-8); }
.add-server-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.add-server-pair { display: grid; gap: var(--sp-8); }
.add-server-row { display: flex; gap: var(--sp-8); }
</style>
