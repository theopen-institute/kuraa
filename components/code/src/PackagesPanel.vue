<script setup lang="ts">
// The workspace's packages for the open document's engine (0014), in a dialog
// (0092): what is installed (in the workspace's library, or used from the
// environment), and installing or removing. Installs run on the host, apart from
// the workspace; everyone sees the result. While one is under way, the dialog
// stays open.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { KURAA_CODE_2, type CodeSession, type PackageInfo, type PackageResult, type PageContext, type SurfaceFrame } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;
const code = ctx.service(KURAA_CODE_2);

// The open document's session, followed as it changes, or as another document is opened.
const session = shallowRef<CodeSession | null>(code.session());
const tick = ref(0);
let offChange = session.value?.onChange(() => tick.value++);
const offSession = code.onSession(() => {
  offChange?.();
  session.value = code.session();
  offChange = session.value?.onChange(() => tick.value++);
  tick.value++;
});
onBeforeUnmount(() => {
  offChange?.();
  offSession();
});
const status = computed(() => (void tick.value, session.value?.status() ?? null));
const engine = computed(() => status.value?.packageEngine ?? null);

const list = shallowRef<PackageInfo[] | null>(null);
const refs = ref('');
const busy = ref(false);
const result = shallowRef<{ ok: boolean; message: string; log?: string } | null>(null);
watch(busy, (b) => props.surface.hold(b));

const label = computed(() => status.value?.engines.find((e) => e.id === engine.value)?.label ?? engine.value ?? '');
const news = computed(() => status.value?.packageNews ?? null);
const ours = computed(() => (list.value ?? []).filter((p) => p.source === 'workspace'));
const theirs = computed(() => (list.value ?? []).filter((p) => p.source === 'environment'));

function failed(e: unknown) {
  const x = ctx.explain(e);
  result.value = { ok: false, message: x.text, log: x.details ?? undefined };
}
function refresh() {
  const s = session.value;
  const e = engine.value;
  if (!s || !e) return;
  s.listPackages(e).then((l) => {
    list.value = l;
  }, failed);
}
// Again whenever the host says the packages changed (someone installed, or a chunk did).
watch([session, engine, () => news.value?.at], refresh, { immediate: true });

async function act(p: Promise<PackageResult>) {
  busy.value = true;
  result.value = null;
  try {
    result.value = await p;
  } catch (e) {
    failed(e);
  } finally {
    busy.value = false;
    refresh();
  }
}

function install() {
  const names = refs.value.split(/[\s,]+/).filter(Boolean);
  if (names.length && session.value && engine.value) void act(session.value.installPackages(engine.value, names)).then(() => {
    refs.value = '';
  });
}
function remove(name: string) {
  if (session.value && engine.value) void act(session.value.removePackages(engine.value, [name]));
}
function close() {
  if (!busy.value) props.surface.close();
}

const field = useTemplateRef<HTMLInputElement>('field');
onMounted(() => field.value?.focus());
</script>

<template>
  <div class="code-packages" data-testid="packages">
    <h2>{{ S.packages.title(label) }}</h2>
    <form v-if="status?.allowInstalls" class="code-packages-install" @submit.prevent="install">
      <input ref="field" v-model="refs" :placeholder="S.packages.placeholder" :aria-label="S.packages.toInstall" :disabled="busy">
      <button type="submit" class="primary" :disabled="busy || !refs.trim()">{{ busy ? S.packages.installing : S.packages.install }}</button>
    </form>
    <p v-else class="muted">{{ S.packages.off }}</p>
    <p v-if="busy && news?.engine === engine" class="code-packages-progress muted">{{ news.message }}</p>
    <div v-if="result" :class="result.ok ? 'code-packages-result' : 'code-packages-result warn'">
      {{ result.message }}
      <details v-if="!result.ok && result.log"><summary>{{ S.common.details }}</summary><pre>{{ result.log.slice(-4000) }}</pre></details>
    </div>
    <p v-if="list === null" class="muted">{{ S.common.loading }}</p>
    <div v-else class="code-packages-list">
      <section>
        <h3>{{ S.packages.inWorkspace }}</h3>
        <p v-if="ours.length === 0" class="muted">{{ S.packages.noneYet }}</p>
        <table v-else>
          <tbody>
            <tr v-for="p in ours" :key="p.name">
              <td class="code-pkg-name">{{ p.name }}</td>
              <td class="code-pkg-version">{{ p.version }}</td>
              <td class="code-pkg-action">
                <button v-if="status?.allowInstalls" type="button" :disabled="busy" :title="S.packages.removeTitle(p.name)" @click="remove(p.name)">{{ S.common.remove }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <details v-if="theirs.length > 0">
        <summary>{{ S.packages.fromEnvironment(theirs.length) }}</summary>
        <p class="muted code-packages-env-note">{{ S.packages.environmentAbout }}</p>
        <ul class="code-pkg-chips">
          <li v-for="p in theirs" :key="p.name"><span class="code-pkg-name">{{ p.name }}</span> <span class="code-pkg-version">{{ p.version }}</span></li>
        </ul>
      </details>
    </div>
    <p class="muted code-packages-note">{{ S.packages.kept }}</p>
    <details class="code-packages-note">
      <summary>{{ S.common.details }}</summary>
      <span class="muted">{{ S.packages.keptDetails }}</span>
    </details>
    <div class="modal-actions"><button type="button" :disabled="busy" @click="close">{{ S.common.close }}</button></div>
  </div>
</template>

