<script setup lang="ts">
// A server's workspaces (decision 0718), in its own view in Settings › You › Your servers: each of this device's
// workspaces with a box, to add the server to several at once.
//
// - Those it holds already: named in a line above the boxes (1002), not boxes (taken out under Workspace settings ›
//   People, as before).
// - Greyed, saying why: you may not add a server to it (only its owner does, 0099), or it is not open here.
// - Add to N workspaces hands it each ticked in turn, as Add a server… does one; one refused stops none, and says why.
//   One handed it stays ticked, saying so, until it has joined (it joins once it has the link).
import { computed, onMounted, ref, shallowRef } from 'vue';
import ErrorBanner from './ErrorBanner.vue';
import type { HubApi, ServerWorkspace, YourServer } from './hubApi.js';
import { S } from './strings.js';

const props = defineProps<{ hub: HubApi; server: YourServer }>();

const T = S.yourServers;
const list = shallowRef<ServerWorkspace[] | null>(null);
const ticked = ref<Set<string>>(new Set());
const busy = ref(false);
/** The workspace being added to, while it is. */
const now = ref('');
const said = ref('');
const failed = ref<string[]>([]);
/** Handed to it here: ticked and greyed until it is in them, as it joins once it has the link. */
const added = ref<Set<string>>(new Set());
const error = ref<unknown>(null);

const open = (w: ServerWorkspace) => w.may && !added.value.has(w.id);
/** Those it holds already, named in a line; the rest with their boxes. */
const held = computed(() => (list.value ?? []).filter((w) => w.holds));
const rows = computed(() => (list.value ?? []).filter((w) => !w.holds));
const toAdd = computed(() => (list.value ?? []).filter((w) => open(w) && ticked.value.has(w.id)));

function why(w: ServerWorkspace): string {
  if (added.value.has(w.id)) return T.workspaceAdded;
  if (w.why === 'closed') return T.workspaceClosed;
  if (w.why === 'owner') return T.workspaceNotOwner(w.owner);
  return w.error ?? '';
}

async function load(): Promise<void> {
  try {
    list.value = await props.hub.servers.workspacesForServer(props.server.key);
  } catch (e) {
    error.value = e;
  }
}

function tick(w: ServerWorkspace, on: boolean): void {
  const next = new Set(ticked.value);
  if (on) next.add(w.id);
  else next.delete(w.id);
  ticked.value = next;
}

async function add(): Promise<void> {
  const these = toAdd.value;
  if (!these.length) return;
  busy.value = true;
  said.value = '';
  failed.value = [];
  error.value = null;
  let n = 0;
  for (const w of these) {
    now.value = w.name;
    try {
      await props.hub.servers.giveToYourServer(props.server.key, w.id);
      added.value = new Set([...added.value, w.id]);
      n++;
    } catch (e) {
      failed.value = [...failed.value, T.notAddedTo(w.name, (e as Error).message)];
    }
  }
  now.value = '';
  ticked.value = new Set();
  if (n) said.value = T.addedTo(props.server.name, n);
  await load();
  busy.value = false;
}

onMounted(load);
</script>

<template>
  <section class="server-workspaces" :data-testid="`server-workspaces:${server.key}`">
    <p v-if="held.length" class="server-workspaces-held" data-testid="server-workspaces-held"><span class="server-workspaces-held-mark" aria-hidden="true">✓</span> {{ T.workspacesHeld(held.map((w) => w.name)) }}</p>
    <p v-if="!list || rows.length" class="muted">{{ T.workspacesAbout(server.name) }}</p>
    <p v-if="!list && !error" class="muted">{{ T.workspacesLoading }}</p>
    <p v-else-if="list && !list.length" class="muted">{{ T.workspacesNone }}</p>
    <ul v-if="rows.length">
      <li v-for="w in rows" :key="w.id" :class="{ off: !open(w) }">
        <label class="check">
          <input
            type="checkbox"
            :checked="added.has(w.id) || ticked.has(w.id)"
            :disabled="!open(w) || busy"
            :data-testid="`server-workspace:${w.name}`"
            @change="tick(w, ($event.target as HTMLInputElement).checked)"
          >
          <span>{{ w.name }} <span v-if="!open(w)" class="muted" :data-testid="`server-workspace-why:${w.name}`">{{ why(w) }}</span></span>
        </label>
      </li>
    </ul>
    <div v-if="list?.some(open)" class="menu-actions">
      <button type="button" :disabled="busy || !toAdd.length" data-testid="server-workspaces-add" @click="add">{{ T.addTicked(toAdd.length) }}</button>
      <span v-if="now" class="muted" role="status">{{ T.addingTo(now) }}</span>
    </div>
    <p v-if="said" class="muted" role="status" data-testid="server-workspaces-said">{{ said }}</p>
    <p v-for="f in failed" :key="f" class="menu-facts warn" data-testid="server-workspaces-failed">{{ f }}</p>
    <p v-if="held.length" class="muted">{{ T.workspacesTakeOut }}</p>
    <ErrorBanner v-if="error" :error="error" inline />
  </section>
</template>
