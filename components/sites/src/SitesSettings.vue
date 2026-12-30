<script setup lang="ts">
// The open workspace's linked sites (decision 0873), a card in Settings › Workspace (1086): the places of it linked to a
// site, how each stands, kept in step now, or unlinked, its documents kept, or deleted with it where ticked; and a site
// of yours linked to a folder of it, or, while it is empty, to all of it (1085: never among a workspace's own writing),
// or given a new workspace of its own. Left out while there is neither a site of yours nor a link.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { SiteLinkView } from './contract.js';
import { ownWorkspace, type Site } from './ownWorkspace.js';
import { DRAFTS, KEEP, LINK, LINKS, SITES, UNLINK } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; show?: (on: boolean) => void }>();

const sites = shallowRef<Site[]>([]);
const links = shallowRef<SiteLinkView[] | null>(null);
const failed = ref<string | null>(null);
const busy = ref<string | null>(null);
const problem = ref<string | null>(null);
const done = ref<string | null>(null);
const mayMake = ref(false);

const kind = ref('');
/** The workspace holds nothing yet: all of it may be linked. */
const empty = ref(false);
const where = ref<'whole' | 'folder'>('folder');
const folder = ref('');

/** Your sites not linked here yet: a site is linked to one place of a workspace. */
const free = computed(() => sites.value.filter((s) => s.account && !links.value?.some((l) => l.kind.id === s.id && l.site === s.account!.address)));
const chosen = computed(() => free.value.find((s) => s.id === kind.value) ?? null);

async function load() {
  mayMake.value = props.ctx.window.mayMakeWorkspace();
  try {
    const [yours, here] = await Promise.all([props.ctx.route(SITES), props.ctx.route(LINKS)]);
    sites.value = yours.sites;
    links.value = here.links;
    failed.value = null;
    empty.value = here.empty;
    if (!here.empty) where.value = 'folder';
    else if (!folder.value) where.value = 'whole';
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
  if (!free.value.some((s) => s.id === kind.value)) kind.value = free.value[0]?.id ?? '';
  if (!folder.value) folder.value = chosen.value?.account?.name ?? '';
  props.show?.(!!links.value?.length || free.value.length > 0);
}
let stop: (() => void) | null = null;
onMounted(() => {
  // Nothing to say until it is known that there is.
  props.show?.(false);
  void load();
  // A site connected or removed (its provider's row, in Connections): looked at again.
  stop = props.ctx.onCredentialsChange(() => void load());
});
onBeforeUnmount(() => stop?.());

const place = (path: string) => (path ? S.folder(path) : S.whole);
const when = (at: string | null) => (at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

async function act(what: string, fn: () => Promise<void>) {
  busy.value = what;
  problem.value = null;
  done.value = null;
  try {
    await fn();
  } catch (e) {
    problem.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = null;
  }
}

const link = () => act('link', async () => {
  const path = where.value === 'whole' ? '' : folder.value.trim();
  const made = await props.ctx.route(LINK, { body: { kind: kind.value, path } });
  done.value = S.linked(place(made.path));
  await load();
});
const own = (site: Site) => act('own', () => ownWorkspace(props.ctx, site));
const keep = () => act('keep', async () => {
  links.value = (await props.ctx.route(KEEP)).links;
});

/** The site's drafts brought to a place too, or no longer (1108): said again as it is where that fails. */
const setDrafts = (l: SiteLinkView, on: boolean) => act('drafts', async () => {
  try {
    await props.ctx.route(DRAFTS, { body: { path: l.path, drafts: on } });
  } finally {
    await load();
  }
});

/** The link asked about, by its place, and whether its documents go with it: unticked each time. */
const asking = ref<string | null>(null);
const remove = ref(false);
function ask(l: SiteLinkView) {
  asking.value = l.path;
  remove.value = false;
}
const unlink = (l: SiteLinkView) => act('unlink', async () => {
  await props.ctx.route(UNLINK, { body: { path: l.path, documents: remove.value ? 'delete' : 'keep' } });
  asking.value = null;
  await load();
});
</script>

<template>
  <div class="sites-settings" data-testid="sites-settings">
    <p v-if="failed" class="sites-note warn" role="alert">{{ failed }}</p>
    <p v-else-if="!links" class="sites-note">{{ S.loading }}</p>
    <template v-else>
      <p v-if="!links.length && !free.length" class="sites-note">{{ S.noneHere }}</p>
      <div v-for="l in links" :key="l.path" class="sites-link" :data-testid="`sites-link:${l.path}`">
        <div><strong>{{ place(l.path) }}</strong> · {{ l.name || l.site }} ({{ l.kind.label }})</div>
        <div class="sites-note">
          <template v-if="l.by">{{ S.by(l.by.name, l.by.you) }}. </template>
          <span data-testid="sites-state">
            <template v-if="l.state === 'in-step'">{{ S.states['in-step'](l.documents) }}</template>
            <template v-else-if="l.state === 'filling'">{{ S.states.filling(l.documents, l.waiting) }}</template>
            <template v-else-if="l.state === 'problem'">{{ S.states.problem }}</template>
            <template v-else>{{ S.states[l.state] }}</template>
          </span>
          <template v-if="l.at"> {{ S.at(when(l.at)) }}</template>
        </div>
        <ul v-if="l.why.length" class="sites-why" :class="{ warn: l.state === 'problem' }">
          <li v-for="w in l.why" :key="w">{{ w }}</li>
        </ul>
        <label v-if="l.state !== 'elsewhere'" class="pref-check"><input :checked="l.drafts" type="checkbox" :disabled="!!busy" data-testid="sites-drafts" @change="setDrafts(l, ($event.target as HTMLInputElement).checked)"><span>{{ S.drafts }}</span></label>
        <!-- Unlinking asked first, here; its documents deleted only where ticked (1086). -->
        <div v-if="asking === l.path" class="sites-ask" role="group" :aria-label="S.unlink" data-testid="sites-unlink-ask">
          <p>{{ S.unlinkAsk(place(l.path), l.name || l.site) }}</p>
          <label class="pref-check"><input v-model="remove" type="checkbox" :disabled="!!busy" data-testid="sites-unlink-delete"><span>{{ S.alsoDelete }}</span></label>
          <div class="menu-actions">
            <button type="button" :disabled="!!busy" @click="asking = null">{{ S.cancel }}</button>
            <button type="button" class="danger" :disabled="!!busy" data-testid="sites-unlink-confirmed" @click="unlink(l)">{{ busy === 'unlink' ? S.unlinking : remove ? S.unlinkAndDelete : S.unlink }}</button>
          </div>
        </div>
        <div v-else class="menu-actions">
          <button type="button" :disabled="!!busy || l.state === 'elsewhere'" data-testid="sites-keep" @click="keep">{{ busy === 'keep' ? S.keeping : S.keep }}</button>
          <button type="button" class="danger" :disabled="!!busy" data-testid="sites-unlink" @click="ask(l)">{{ S.unlink }}</button>
        </div>
      </div>

      <form v-if="free.length" class="sites-form" data-testid="sites-link-form" @submit.prevent="link">
        <h4>{{ S.link }}</h4>
        <p class="sites-note">{{ S.linkAbout }}</p>
        <label class="field">
          <span>{{ S.which }}</span>
          <select v-model="kind" data-testid="sites-kind">
            <option v-for="s in free" :key="s.id" :value="s.id">{{ s.account!.name }} ({{ s.label }})</option>
          </select>
        </label>
        <label v-if="!empty" class="field">
          <span>{{ S.folderName }}</span>
          <input v-model="folder" type="text" data-testid="sites-folder">
        </label>
        <fieldset v-else class="sites-where">
          <legend>{{ S.where }}</legend>
          <label class="pref-check"><input v-model="where" type="radio" value="whole" data-testid="sites-whole"><span>{{ S.whereWhole }}</span></label>
          <label class="pref-check"><input v-model="where" type="radio" value="folder" data-testid="sites-in-folder"><span>{{ S.whereFolder }}</span></label>
          <input v-if="where === 'folder'" v-model="folder" type="text" :aria-label="S.folderName" data-testid="sites-folder">
        </fieldset>
        <div class="menu-actions">
          <button type="submit" class="primary" :disabled="!!busy || !kind || (where === 'folder' && !folder.trim())" data-testid="sites-link">{{ busy === 'link' ? S.linking : S.linkIt }}</button>
          <button v-if="mayMake && !empty && chosen" type="button" :disabled="!!busy" data-testid="sites-own-workspace" @click="own(chosen)">{{ S.ownWorkspace }}</button>
        </div>
      </form>
      <p v-if="problem" class="error-line" role="alert" data-testid="sites-problem">{{ problem }}</p>
      <p v-if="done" class="sites-note" data-testid="sites-done">{{ done }}</p>
    </template>
  </div>
</template>
