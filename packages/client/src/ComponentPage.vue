<script lang="ts">
/** A level a component is switched at, as its page shows it (0585, step 2): never hidden; where it may not be changed here, why. */
export interface PageLevel {
  id: 'workspace' | 'you' | 'device' | 'editing';
  label: string;
  /** For whom it applies: everyone in it, this browser, your devices… */
  who: string;
  on: boolean;
  /** Whether this person may change it here and now. */
  may: boolean;
  /** Who decides it, or what it waits for, where it may not be changed. */
  why: string | null;
  set: (on: boolean) => void;
}
/** A settings panel of a feature's, at one level (`shell.settings`, 0417): mounted on its page. */
export interface PagePanel {
  key: string;
  note: string;
  mount: (el: HTMLElement) => () => void;
  testid: string;
}
/** A line said of a component: what it is, gives or needs, how it stands. */
export interface PageLine {
  text: string;
  testid?: string;
  /** Something keeps it from working. */
  problem?: boolean;
}
</script>

<script setup lang="ts">
// A component's page in Settings › Components (0585, step 2): everything about one component in one place, in place
// of the list. What it is and how it stands with others (the feature it is part of, its parts, what it needs and adds
// to); what keeps it from working; where it is on, one level under another, each with its switch, or who decides it
// where this person may not (never hidden, never a dash); its settings at each level, and your keys for it; and what
// this computer holds of it (its downloads; for Running code, whether code runs and where, 0585 step 3, in the
// `computer` slot). Drawn only: SettingsComponents says what.
import type { CredentialView, HostApi, ToolInfo } from './api.js';
import { S } from './strings.js';
import ComponentTool from './ComponentTool.vue';
import CredentialRow from './CredentialRow.vue';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';

defineProps<{
  api: HostApi;
  id: string;
  title: string;
  description: string;
  partOf: { id: string; label: string } | null;
  parts: { id: string; label: string }[];
  /** What it is, gives and needs: its files, its blocks, its languages… */
  about: PageLine[];
  /** How it stands with other components (0146). */
  relations: PageLine[];
  /** What keeps it from working here. */
  problems: PageLine[];
  levels: PageLevel[];
  /** Said where no level switches it (a format: every one the host has is on, 0201). */
  noLevel?: string | null;
  panels: PagePanel[];
  /** It has settings, but is not in use, so they cannot be shown. */
  panelsLater: boolean;
  /** Its settings for this device are in Settings › Host (they are not mounted twice). */
  deviceSettings: boolean;
  credentials: CredentialView[];
  credentialNote: string;
  canConnect: boolean;
  onServer: boolean;
  tools: ToolInfo[];
  allowInstalls: boolean;
}>();
const emit = defineEmits<{ back: []; open: [id: string]; host: []; tool: [tool: ToolInfo, action: 'download' | 'remove'] }>();
const checked = (e: Event) => (e.target as HTMLInputElement).checked;
</script>

<template>
  <div class="component-page" :data-testid="`component-page:${id}`">
    <div class="subpanel-head">
      <button type="button" class="subpanel-back" data-testid="subpanel-back" @click="emit('back')">{{ S.person.back(S.sections.components) }}</button>
      <h4 data-testid="subpanel-title">{{ title }}</h4>
    </div>

    <section class="settings-part component-page-about">
      <p v-if="description" class="component-page-description">{{ description }}</p>
      <p v-if="partOf" class="component-page-line" data-testid="component-part-of">
        {{ S.components.page.partOf }} <button type="button" class="link" :data-testid="`open-component-${partOf.id}`" @click="emit('open', partOf.id)">{{ partOf.label }}</button>.
      </p>
      <p v-if="parts.length" class="component-page-line" data-testid="component-parts">
        {{ S.components.page.withIt }}:
        <template v-for="(p, i) in parts" :key="p.id">{{ i ? ', ' : ' ' }}<button type="button" class="link" :data-testid="`open-component-${p.id}`" @click="emit('open', p.id)">{{ p.label }}</button></template>.
      </p>
      <p v-for="(l, i) in [...about, ...relations]" :key="`a${i}`" class="component-page-line" :data-testid="l.testid">{{ l.text }}</p>
      <p v-for="(l, i) in problems" :key="`p${i}`" class="component-page-line component-unavailable" :data-testid="l.testid">{{ l.text }}</p>
    </section>

    <!-- Where it is on: each level it is switched at, one under another (this workspace, you, this device). -->
    <section class="settings-part" data-testid="component-levels">
      <h4>{{ S.components.page.whereOn }}</h4>
      <p v-if="!levels.length" class="pref-note">{{ noLevel ?? S.components.page.noLevel }}</p>
      <div v-for="l in levels" :key="l.id" class="component-level" :data-testid="`page-level-${l.id}`">
        <label class="pref-check">
          <input type="checkbox" :checked="l.on" :disabled="!l.may" @change="l.set(checked($event))">
          <span class="component-level-name">{{ l.label }}</span>
          <span class="component-col-about">{{ l.who }}</span>
        </label>
        <p v-if="l.why" class="pref-hint component-level-why" :data-testid="`page-level-why-${l.id}`">{{ l.why }}</p>
      </div>
    </section>

    <!-- Its settings: the workspace's, yours; this device's where they are kept (Settings › Host). -->
    <section v-if="panels.length || panelsLater || deviceSettings" class="settings-part" data-testid="component-settings">
      <h4>{{ S.components.page.settings }}</h4>
      <p v-if="panelsLater" class="pref-note">{{ S.components.page.notInUse }}</p>
      <div v-for="p in panels" :key="p.key" class="component-page-panel" :data-testid="p.testid">
        <p class="pref-note">{{ p.note }}</p>
        <FeatureMount :mount="p.mount" />
      </div>
      <p v-if="deviceSettings" class="pref-note" data-testid="component-device-settings">
        {{ S.components.page.deviceSettings }} <button type="button" class="link" data-testid="component-to-host" @click="emit('host')">{{ S.components.page.toHost }}</button>
      </p>
    </section>

    <!-- Your keys for it (0298): yours alone, whichever level it is on at. -->
    <section v-if="credentials.length" class="settings-part" data-testid="component-keys">
      <h4>{{ S.components.page.keys }}</h4>
      <p class="pref-note">{{ credentialNote }}</p>
      <!-- Each its own row (`credential:<name>`), as Settings › You lists every one. -->
      <CredentialRow v-for="c in credentials" :key="c.name" :api="api" :view="c" :can-connect="canConnect" :on-server="onServer" />
    </section>

    <!-- What this computer holds of it: what its owner decides of it (whether code runs, and where: 0585, step 3), its
         downloads. -->
    <section v-if="tools.length || $slots.computer" class="settings-part" data-testid="component-tools">
      <h4>{{ S.components.page.thisComputer }}</h4>
      <slot name="computer" />
      <ComponentTool v-for="t in tools" :key="t.id" :tool="t" :allow-installs="allowInstalls" @action="(a) => emit('tool', t, a)" />
    </section>
  </div>
</template>
