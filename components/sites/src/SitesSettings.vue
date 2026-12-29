<script setup lang="ts">
// Your sites (decision 0873): for each kind of site its providers give, the site you have given, or, where its address
// and key are not entered in the same card (1009), a link to where they are; and, with a workspace open, the places of it linked to a site:
// how each stands, kept in step now, or unlinked; and a site linked to a folder of it, or, while it is empty, to all of
// it (1084: never among a workspace's own writing).
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { SiteLinkView } from './contract.js';
import { KEEP, LINK, LINKS, SITES, UNLINK } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; keyHere?: (feature: string) => boolean }>();

interface Site { id: string; label: string; feature: string; account: { name: string; address: string } | null }

const sites = shallowRef<Site[] | null>(null);
const links = shallowRef<SiteLinkView[] | null>(null);
const noWorkspace = ref(false);
const failed = ref<string | null>(null);
const busy = ref<string | null>(null);
const problem = ref<string | null>(null);
const done = ref<string | null>(null);

const kind = ref('');
/** The workspace holds nothing yet: all of it may be linked. */
const empty = ref(false);
const where = ref<'whole' | 'folder'>('folder');
const folder = ref('');

async function load() {
  try {
    sites.value = (await props.ctx.route(SITES)).sites;
    failed.value = null;
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
  try {
    const here = await props.ctx.route(LINKS);
    links.value = here.links;
    if (here.empty !== empty.value) {
      empty.value = here.empty;
      where.value = here.empty ? 'whole' : 'folder';
    }
    noWorkspace.value = false;
  } catch {
    // No workspace open (Settings with none), or none here this feature runs in.
    links.value = null;
    noWorkspace.value = true;
  }
  const given = (sites.value ?? []).filter((s) => s.account);
  if (!given.some((s) => s.id === kind.value)) kind.value = given[0]?.id ?? '';
  if (!folder.value) folder.value = given[0]?.account?.name ?? '';
}
let stop: (() => void) | null = null;
onMounted(() => {
  void load();
  // A site's key given or taken away (its provider's row): looked at again.
  stop = props.ctx.onCredentialsChange(() => void load());
});
onBeforeUnmount(() => stop?.());

/** A kind with no site given is left out where its fields are in the same card: they say it. */
const listed = computed(() => (sites.value ?? []).filter((s) => s.account || !props.keyHere?.(s.feature)));
const given = computed(() => (sites.value ?? []).filter((s) => s.account));
const place = (path: string) => (path ? S.folder(path) : S.whole);
const when = (at: string | null) => (at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

function give(s: Site) {
  props.ctx.window.openSettings({ section: 'components', kind: 'features', id: s.feature });
}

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
const keep = () => act('keep', async () => {
  links.value = (await props.ctx.route(KEEP)).links;
});
const unlink = (l: SiteLinkView) => act(`unlink:${l.path}`, async () => {
  if (!(await props.ctx.window.confirm(S.unlinkAsk(place(l.path), l.name || l.site), S.unlink, true))) return;
  await props.ctx.route(UNLINK, { body: { path: l.path } });
  await load();
});
</script>

<template>
  <div class="sites-settings" data-testid="sites-settings">
    <p v-if="failed" class="sites-note warn" role="alert">{{ failed }}</p>
    <p v-else-if="!sites" class="sites-note">{{ S.loading }}</p>
    <p v-else-if="!sites.length" class="sites-note">{{ S.none }}</p>
    <template v-else>
      <h3 v-if="listed.length">{{ S.yours }}</h3>
      <ul v-if="listed.length" class="sites-list">
        <li v-for="s in listed" :key="s.id" :data-testid="`sites:${s.id}`">
          <strong>{{ s.label }}</strong>
          <span v-if="s.account" class="sites-note">{{ S.site(s.account.name, s.account.address) }}</span>
          <template v-else>
            <span class="sites-note">{{ S.notGiven(s.label) }}</span>
            <button type="button" class="sites-inline" data-testid="sites-give" @click="give(s)">{{ S.give(s.label) }}</button>
          </template>
        </li>
      </ul>

      <h3>{{ S.here }}</h3>
      <p v-if="noWorkspace" class="sites-note">{{ S.noWorkspace }}</p>
      <template v-else-if="links">
        <p v-if="!links.length" class="sites-note">{{ S.noneHere }}</p>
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
          <div class="menu-actions">
            <button type="button" :disabled="!!busy || l.state === 'elsewhere'" data-testid="sites-keep" @click="keep">{{ busy === 'keep' ? S.keeping : S.keep }}</button>
            <button type="button" class="danger" :disabled="!!busy" data-testid="sites-unlink" @click="unlink(l)">{{ S.unlink }}</button>
          </div>
        </div>

        <form v-if="given.length" class="sites-form" data-testid="sites-link-form" @submit.prevent="link">
          <h4>{{ S.link }}</h4>
          <p class="sites-note">{{ S.linkAbout }}</p>
          <label class="field">
            <span>{{ S.which }}</span>
            <select v-model="kind" data-testid="sites-kind">
              <option v-for="s in given" :key="s.id" :value="s.id">{{ s.account!.name }} ({{ s.label }})</option>
            </select>
          </label>
          <label v-if="!empty" class="field">
            <span>{{ S.folderName }}</span>
            <input v-model="folder" type="text" data-testid="sites-folder">
          </label>
          <p v-if="!empty" class="sites-note" data-testid="sites-own-workspace">{{ S.ownWorkspace }}</p>
          <fieldset v-else class="sites-where">
            <legend>{{ S.where }}</legend>
            <label class="pref-check"><input v-model="where" type="radio" value="whole" data-testid="sites-whole"><span>{{ S.whereWhole }}</span></label>
            <label class="pref-check"><input v-model="where" type="radio" value="folder" data-testid="sites-in-folder"><span>{{ S.whereFolder }}</span></label>
            <input v-if="where === 'folder'" v-model="folder" type="text" :aria-label="S.folderName" data-testid="sites-folder">
          </fieldset>
          <button type="submit" class="primary" :disabled="!!busy || !kind || (where === 'folder' && !folder.trim())" data-testid="sites-link">{{ busy === 'link' ? S.linking : S.linkIt }}</button>
        </form>
      </template>
      <p v-if="problem" class="error-line" role="alert" data-testid="sites-problem">{{ problem }}</p>
      <p v-if="done" class="sites-note" data-testid="sites-done">{{ done }}</p>
    </template>
  </div>
</template>
