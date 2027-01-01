<script setup lang="ts">
// Settings › Acknowledgments (decision 0267): the larger open-source projects Kuraa is built on, in groups by what
// they do in it, each with what it does here, its licence, and a link to it. Nothing to set. The core's
// (acknowledgments.ts), and beside them those of the components loaded: the hub's features and devices, and
// the page's block renderers, each in its own words. Above them, Kuraa's own licence in a line, and a link to its
// source (0707, 0964), and to the licences of all it carries, where this copy has them (0965).
import { computed, onBeforeUnmount, ref } from 'vue';
import { acknowledgmentsOf, type Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import { KURAA_SOURCE, SOURCE_META } from '@kuraa-writer/kernel/source';
import type { HubApi } from './api.js';
import { acknowledgmentGroups } from './acknowledgments.js';
import { blockRenderers, onBlockRenderers } from './blockDrawings.js';
import { S } from './strings.js';

const props = defineProps<{ hub: HubApi }>();

const fromHub = ref<Acknowledgment[]>([]);
// Where the hub cannot say (an older one), the core's and the page's alone.
props.hub.hostSettings.acknowledgments().then((r) => (fromHub.value = acknowledgmentsOf(r.acknowledgments)), () => undefined);

const blocks = ref(blockRenderers().flatMap((r) => acknowledgmentsOf(r.acknowledges)));
onBeforeUnmount(onBlockRenderers(() => (blocks.value = blockRenderers().flatMap((r) => acknowledgmentsOf(r.acknowledges)))));

// Where its source is: Kuraa's repository, or a changed Kuraa's, as the server whose page this is says (1153).
const source = document.querySelector<HTMLMetaElement>(`meta[name="${SOURCE_META}"]`)?.content || KURAA_SOURCE;

// The list of every licence (0965) is in a built copy alone, beside the page: shown where asking for it gives a text, not
// under `pnpm dev` or from a host that has none.
const licences = new URL('LICENSES.txt', document.baseURI).href;
const hasLicences = ref(false);
fetch(licences, { method: 'HEAD' })
  .then((r) => (hasLicences.value = r.ok && (r.headers.get('content-type') ?? '').startsWith('text/plain')), () => undefined);

const groups = computed(() => acknowledgmentGroups([...fromHub.value, ...blocks.value]));
</script>

<template>
  <div data-testid="settings-acknowledgments">
    <p class="pref-note acknowledged-own" data-testid="acknowledged-own">{{ S.acknowledgments.own }} <a :href="source" target="_blank" rel="noopener noreferrer" data-testid="kuraa-source">{{ S.acknowledgments.source }}</a><template v-if="hasLicences"> · <a :href="licences" target="_blank" rel="noopener noreferrer" data-testid="kuraa-licences">{{ S.acknowledgments.licences }}</a></template></p>
    <section v-for="g in groups" :key="g.group" class="settings-part acknowledged" :data-testid="`acknowledged-${g.group}`">
      <h3>{{ S.acknowledgments.groups[g.group] }}</h3>
      <p v-if="S.acknowledgments.groupNote[g.group]" class="pref-note">{{ S.acknowledgments.groupNote[g.group] }}</p>
      <ul>
        <li v-for="a in g.items" :key="a.key" :data-testid="`acknowledged-${a.key}`">
          <div class="acknowledged-head">
            <a :href="a.url" target="_blank" rel="noopener noreferrer">{{ a.name }}</a>
            <span class="acknowledged-licence" :title="S.acknowledgments.licence"><span class="sr-only">{{ S.acknowledgments.licence }}: </span>{{ a.licence }}</span>
          </div>
          <p>{{ a.about }}</p>
        </li>
      </ul>
    </section>
  </div>
</template>
