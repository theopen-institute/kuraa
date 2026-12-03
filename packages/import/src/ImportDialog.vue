<script setup lang="ts">
// Import's dialog (0116): what to import, dropped or chosen; for a Word
// document, where to split it; then sent, a part at a time, and made into a
// folder by the host half, which says what it made and what it could not bring.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { FeaturePanelContext } from '@kuraa/feature-kit/client';
import { fromDrop, fromFile, fromFolder, toBase64, type Choice, type Chosen, type Sources } from './choose.js';
import { SOURCES } from './contract.js';
import { into } from './store.js';
import { S } from './strings.js';
import type { CaptureView } from '@kuraa/devices/contract';
import { DEVICE_SERVICE, type DeviceService } from '@kuraa/devices/contract';

const props = defineProps<{ ctx: FeaturePanelContext }>();
const ctx = props.ctx;

// The kinds other components bring (0194), as they are now: read as the dialog opens.
const sources: Sources = ctx.contributions(SOURCES);
const labels = sources.map((s) => s.value.label);
const accept = ['.docx', '.odt', '.rtf', '.epub', '.html', '.htm', '.zip', ...sources.flatMap((s) => s.value.accept ?? [])];
const intro = [S.intro, ...sources.map((s) => s.value.about)].join(' ');
const kinds = [S.kinds, ...sources.map((s) => `${s.value.hint[0]!.toUpperCase()}${s.value.hint.slice(1)}.`)].join(' ');

/** The most one import may send; a part of a file sent at a time. */
const MAX = 1024 * 1024 * 1024;
const PART = 8 * 1024 * 1024;

type Result = { folder: string; first: string | null; documents: number; folders: number; images: number; others: number; comments?: number; left: string[] };
const chosen = shallowRef<Chosen | null>(null);
const split = ref<'chapters' | 'sections' | 'none'>('chapters');
const stage = ref<'choose' | 'sending' | 'importing' | 'done'>('choose');
const sent = ref({ done: 0, total: 0 });
const result = shallowRef<Result | null>(null);
const error = ref<string | null>(null);
const over = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const folderInput = ref<HTMLInputElement | null>(null);
let session = '';
let stopped = false;

const where = computed(() => (into.value ? into.value.split('/').pop()! : null));
const busy = computed(() => stage.value === 'sending' || stage.value === 'importing');

function take(c: Choice) {
  error.value = null;
  if (!c) {
    error.value = S.notOne(labels);
    return;
  }
  if ('problem' in c) {
    error.value = c.problem;
    return;
  }
  if (c.size > MAX) {
    error.value = S.big;
    return;
  }
  chosen.value = c;
}
async function dropped(e: DragEvent) {
  over.value = false;
  if (busy.value || !e.dataTransfer) return;
  take(await fromDrop(e.dataTransfer, sources).catch(() => null));
}
async function pickedFile() {
  const f = fileInput.value?.files?.[0];
  if (f) take(await fromFile(f, sources).catch(() => null));
  if (fileInput.value) fileInput.value.value = '';
}
async function pickedFolder() {
  const fs = [...(folderInput.value?.files ?? [])];
  if (folderInput.value) folderInput.value.value = '';
  if (fs.length) take(await fromFolder(fs, sources).catch(() => null));
}

async function run() {
  const c = chosen.value;
  if (!c || busy.value) return;
  error.value = null;
  stopped = false;
  session = crypto.randomUUID();
  ctx.holdOpen(true);
  try {
    stage.value = 'sending';
    sent.value = { done: 0, total: c.files.length };
    for (const f of c.files) {
      const bytes = await f.bytes();
      for (let start = 0; start === 0 || start < bytes.length; start += PART) {
        if (stopped) return;
        await ctx.request('POST', 'upload', { session, path: f.path, data: toBase64(bytes.subarray(start, start + PART)), start });
        if (bytes.length === 0) break;
      }
      sent.value = { ...sent.value, done: sent.value.done + 1 };
    }
    stage.value = 'importing';
    const r = (await ctx.request('POST', 'run', { session, kind: c.kind, ...(c.source ? { source: c.source } : {}), into: into.value ?? '', name: c.name, split: split.value, snapshots: c.snapshots })) as unknown as Result;
    result.value = r;
    stage.value = 'done';
  } catch (e) {
    if (!stopped) error.value = ctx.explain(e).text;
    stage.value = 'choose';
    void ctx.request('POST', 'cancel', { session }).catch(() => undefined);
  } finally {
    ctx.holdOpen(false);
  }
}

function cancel() {
  if (busy.value) {
    stopped = true;
    void ctx.request('POST', 'cancel', { session }).catch(() => undefined);
    stage.value = 'choose';
    ctx.holdOpen(false);
  } else ctx.close();
}
// ── From a device (0181, step 5): notebooks in the Kuraa folder on a tablet paired here, each brought in as a document.
const captures = shallowRef<CaptureView[] | null>(null);
const devicesWith = ref<string[]>([]);
const bringing = ref<string | null>(null);
const brought = ref<string | null>(null);
// The Devices feature's (0298), while it is in use: none, and nothing is brought in from a device.
const devices: DeviceService | undefined = ctx.service<DeviceService>(DEVICE_SERVICE) ?? undefined;
void (async () => {
  try {
    const paired = (await devices?.list()) ?? [];
    devicesWith.value = paired.map((d) => d.label);
    if (paired.length && devices?.captures) captures.value = await devices.captures();
  } catch {
    captures.value = null;
  }
})();
async function bringIn(c: CaptureView) {
  if (!devices?.take) return;
  bringing.value = `${c.device.id}:${c.id}`;
  error.value = null;
  try {
    const r = await devices.take(c.device.id, c.id, into.value ?? '');
    brought.value = r.path;
  } catch (e) {
    error.value = ctx.explain(e).text;
  } finally {
    bringing.value = null;
  }
}
function openBrought() {
  if (brought.value) ctx.openFile(brought.value);
  ctx.close();
}

function openIt() {
  if (result.value?.first) ctx.openFile(result.value.first);
  ctx.close();
}
onBeforeUnmount(() => {
  if (busy.value) {
    stopped = true;
    void ctx.request('POST', 'cancel', { session }).catch(() => undefined);
  }
});
</script>

<template>
  <div class="import-dialog" data-testid="import-dialog">
    <h3 class="import-heading">{{ S.heading(where) }}</h3>
    <template v-if="stage === 'done' && result">
      <p class="import-made" data-testid="import-made"><strong>{{ S.made(result.folder.split('/').pop()!) }}</strong>: {{ S.counts(result) }}</p>
      <p v-if="result.comments" class="import-note">{{ S.commentsShown }}</p>
      <template v-if="result.left.length">
        <p class="import-note">{{ S.left }}</p>
        <ul class="import-left" data-testid="import-left"><li v-for="l in result.left" :key="l">{{ l }}</li></ul>
      </template>
      <div class="import-actions">
        <button type="button" class="primary" data-testid="import-open" :disabled="!result.first" @click="openIt">{{ S.open }}</button>
        <button type="button" @click="ctx.close()">{{ S.close }}</button>
      </div>
    </template>
    <template v-else>
      <p class="import-note">{{ intro }}</p>
      <div
        v-if="!chosen"
        :class="['import-drop', { over }]"
        data-testid="import-drop"
        @dragover.prevent="over = true"
        @dragleave="over = false"
        @drop.prevent="dropped"
      >
        <p>{{ S.drop(labels) }}</p>
        <p class="import-note">{{ S.or }}</p>
        <div class="import-actions">
          <button type="button" data-testid="import-choose-file" @click="fileInput?.click()">{{ S.chooseFile }}</button>
          <button type="button" data-testid="import-choose-project" @click="folderInput?.click()">{{ sources.length ? S.chooseFolder : S.chooseProject }}</button>
        </div>
        <p class="import-note">{{ kinds }}</p>
        <input ref="fileInput" type="file" hidden :accept="[...new Set(accept)].join(',')" data-testid="import-file" @change="pickedFile" />
        <input ref="folderInput" type="file" hidden webkitdirectory data-testid="import-folder" @change="pickedFolder" />
      </div>
      <template v-else>
        <p class="import-chosen" data-testid="import-chosen">
          {{ chosen.kind === 'word' ? S.chosenWord(chosen.name) : chosen.kind === 'source' ? S.chosenSource(chosen.name, chosen.label ?? '', chosen.files.length) : S.chosenProject(chosen.name, chosen.files.length) }}
          <button v-if="!busy" type="button" class="link" @click="chosen = null">{{ S.other }}</button>
        </p>
        <label v-if="chosen.kind === 'word'" class="import-field">
          <span>{{ S.split }}</span>
          <select v-model="split" :disabled="busy" data-testid="import-split">
            <option v-for="(label, k) in S.splits" :key="k" :value="k">{{ label }}</option>
          </select>
        </label>
        <p v-if="stage === 'sending'" class="import-status" data-testid="import-status">{{ S.sending(sent.done, sent.total) }}</p>
        <p v-else-if="stage === 'importing'" class="import-status" data-testid="import-status">{{ S.importing }}</p>
        <div class="import-actions">
          <button type="button" class="primary" data-testid="import-run" :disabled="busy" @click="run">{{ S.import }}</button>
          <button type="button" @click="cancel">{{ S.cancel }}</button>
        </div>
      </template>
      <p v-if="error" class="import-warn" data-testid="import-error">{{ error }}</p>
      <!-- From a device paired here (0181, step 5): its notebooks in the Kuraa folder. -->
      <section v-if="!chosen && devicesWith.length" class="import-device" data-testid="import-device">
        <h4>{{ S.fromDevice(devicesWith.join(' / ')) }}</h4>
        <p class="import-note">{{ S.fromDeviceAbout(devicesWith.join(' / ')) }}</p>
        <p v-if="captures && !captures.length" class="import-note" data-testid="import-device-none">{{ S.noneOnDevice(devicesWith.join(' / ')) }}</p>
        <ul v-if="captures?.length" class="import-captures">
          <li v-for="c in captures" :key="`${c.device.id}:${c.id}`" data-testid="import-capture">
            <span>{{ [...c.folder, c.name].join(' / ') }}</span>
            <button type="button" :disabled="!!bringing" data-testid="import-bring-in" @click="bringIn(c)">{{ bringing === `${c.device.id}:${c.id}` ? S.bringing : S.bringIn }}</button>
          </li>
        </ul>
        <p v-if="brought" class="import-made" data-testid="import-brought">
          {{ S.broughtIn(brought) }}
          <button type="button" class="link" data-testid="import-open-brought" @click="openBrought">{{ S.open }}</button>
        </p>
      </section>
    </template>
  </div>
</template>

<style>
.import-dialog { display: grid; gap: var(--sp-10); padding: var(--sp-14) var(--sp-16); width: min(460px, 90vw); }
.import-heading { margin: 0; font-size: var(--fs-15); }
.import-note { margin: 0; color: var(--muted); font-size: var(--fs-12); }
.import-drop { display: grid; gap: var(--sp-8); justify-items: center; text-align: center; padding: var(--sp-18) var(--sp-12); border: 1.5px dashed var(--border); border-radius: var(--r-8); }
.import-drop.over { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
.import-drop > p { margin: 0; }
.import-actions { display: flex; gap: var(--sp-8); flex-wrap: wrap; }
.import-chosen { margin: 0; }
.import-chosen .link { margin-left: 6px; border: 0; background: none; color: var(--accent); cursor: pointer; padding: 0; font: inherit; }
.import-field { display: grid; gap: var(--sp-3); }
.import-field > span { color: var(--muted); font-size: var(--fs-12); }
.import-status { margin: 0; font-size: var(--fs-13); }
.import-made { margin: 0; }
.import-left { margin: 0; padding-left: var(--sp-18); font-size: var(--fs-13); }
.import-warn { margin: 0; color: var(--warn); font-size: var(--fs-13); }
.import-device { display: grid; gap: var(--sp-6); border-top: 1px solid var(--border); padding-top: var(--sp-10); }
.import-device h4 { margin: 0; font-size: var(--fs-13); }
.import-captures { margin: 0; padding: 0; list-style: none; display: grid; gap: var(--sp-4); }
.import-captures li { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-8); font-size: var(--fs-13); }
.import-made .link { margin-left: 6px; border: 0; background: none; color: var(--accent); cursor: pointer; padding: 0; font: inherit; }
</style>
