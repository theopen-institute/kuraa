<script setup lang="ts">
// Beneath your sites in Settings › Connections (1086), what comes next once one is connected: a workspace of its own for
// it. A folder of the open workspace linked to it is that workspace's, in Settings › Workspace (SitesSettings).
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { ownWorkspace, type Site } from './ownWorkspace.js';
import { SITES } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext }>();

const given = shallowRef<Site[]>([]);
const busy = ref(false);
const problem = ref<string | null>(null);
const may = ref(false);

async function load() {
  may.value = props.ctx.window.mayMakeWorkspace();
  try {
    given.value = (await props.ctx.route(SITES)).sites.filter((s) => s.account);
    problem.value = null;
  } catch (e) {
    problem.value = e instanceof Error ? e.message : String(e);
  }
}
let stop: (() => void) | null = null;
onMounted(() => {
  void load();
  stop = props.ctx.onCredentialsChange(() => void load());
});
onBeforeUnmount(() => stop?.());

async function make(site: Site) {
  busy.value = true;
  problem.value = null;
  try {
    await ownWorkspace(props.ctx, site);
  } catch (e) {
    problem.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <p v-if="may && given.length" class="menu-actions sites-own">
    <button v-for="s in given" :key="s.id" type="button" :disabled="busy" :data-testid="`sites-own-workspace:${s.id}`" @click="make(s)">{{ S.ownWorkspaceFor(s.account!.name) }}</button>
  </p>
  <p v-if="problem" class="error-line" role="alert" data-testid="sites-problem">{{ problem }}</p>
</template>
