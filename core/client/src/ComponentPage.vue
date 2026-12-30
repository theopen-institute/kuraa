<script lang="ts">
/** A level a component is switched at, as its page shows it (0585, step 2): never hidden; where it may not be changed here, why. */
export interface PageLevel {
  id: 'workspace' | 'you' | 'device';
  label: string;
  /** For whom it applies: everyone in it, this browser, your devices… */
  who: string;
  on: boolean;
  /** Set otherwise in some places (0657: a person's feature with exceptions): its switch mixed. */
  mixed?: boolean;
  /** Whether this person may change it here and now. */
  may: boolean;
  /** Who decides it, or what it waits for, where it may not be changed. */
  why: string | null;
  set: (on: boolean) => void;
}
/** An exception to a person's default (0657): on this device, or in one workspace; the default, on or off. */
export interface PageException {
  key: string;
  label: string;
  /** The default it would otherwise be. */
  dflt: boolean;
  value: 'default' | 'on' | 'off';
  set: (value: 'default' | 'on' | 'off') => void;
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
// to); what keeps it from working; its settings at each level, and your keys for it: where a topic of Settings has
// them (1009), the same cards as there (1027); what this computer holds of it (its downloads; its options, in the `computer` slot); and, always at
// the foot, below all that is its own, where it is on, one level under another, each with its switch, or who decides
// it where this person may not (never hidden, never a dash). Drawn only: SettingsComponents says what.
import type { CredentialView, HostApi, ToolInfo } from './api.js';
import { S } from './strings.js';
import type { OpensAsPlace, PagePanel, TopicCard } from './settingsPanels.js';
import ComponentPanel from './ComponentPanel.vue';
import ComponentTool from './ComponentTool.vue';
import CredentialRow from './CredentialRow.vue';
import HelpTip from './HelpTip.vue';
import OpensAsCard from './OpensAsCard.vue';
import SettingsCard from './SettingsCard.vue';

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
  /** A person's feature's exceptions to your default (0657), under it. */
  exceptions: PageException[];
  /** Said where no level switches it (a format: every one the host has is on, 0201). */
  noLevel?: string | null;
  panels: PagePanel[];
  /** Its cards in a topic of Settings (1009), here too (1027); none for most. */
  cards: TopicCard[];
  /** How a format's documents open (1019), Editor's too: null for anything else. */
  opensAs: { formats: { id: string; label: string }[]; places: OpensAsPlace[] } | null;
  /** It has settings, but is not in use, so they cannot be shown: said so, in these words; null where they are, or it has none. */
  panelsLater: string | null;
  credentials: CredentialView[];
  credentialNote: string;
  canConnect: boolean;
  /** A server device keeps the keys added (0385): said on each row. */
  keptOnServer: boolean;
  /** Its settings for this computer are here (the `computer` slot): its options (1000 M1), where no topic has them. */
  computer: boolean;
  tools: ToolInfo[];
  allowInstalls: boolean;
}>();
const emit = defineEmits<{ back: []; open: [id: string]; tool: [tool: ToolInfo, action: 'download' | 'remove'] }>();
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

    <!-- Its settings, where a topic has them (1009): the same cards (1027). -->
    <div v-if="cards.length || opensAs" class="settings-topic" data-testid="component-cards">
      <OpensAsCard v-if="opensAs" v-bind="opensAs" />
      <SettingsCard v-for="c in cards" :key="c.id" :card="c" :api="api" :can-connect="canConnect" :kept-on-server="keptOnServer" @open="(to) => emit('open', to)">
        <template #computer="{ id: of }"><slot name="computer" :id="of" /></template>
      </SettingsCard>
    </div>
    <!-- Its settings: the workspace's, yours; this device's. -->
    <section v-if="panels.length || panelsLater" class="settings-part" data-testid="component-settings">
      <!-- Whom its settings are for: behind a (?) where there is one panel, over each where there are two (0657). -->
      <h4>{{ S.components.page.settings }}<HelpTip v-if="panels.length === 1 && !panels[0]!.title" :text="panels[0]!.note" :about="S.components.page.settings" /></h4>
      <p v-if="panelsLater" class="pref-note" data-testid="component-settings-later">{{ panelsLater }}</p>
      <ComponentPanel v-for="p in panels" :key="p.key" :panel="p" :title="title">
        <!-- A feature's listed with this one (0667) under its name, whom it is for behind a (?). -->
        <h5 v-if="p.title">{{ p.title }}<HelpTip :text="p.note" :about="p.title" /></h5>
        <h5 v-else-if="panels.length > 1">{{ p.note }}</h5>
      </ComponentPanel>
    </section>

    <!-- Its kinds of notification, a switch each (1114 §7): yours, the same switches as under Notifications. -->
    <slot name="kinds" />
    <!-- Your keys for it (0298): yours alone, whichever level it is on at. -->
    <section v-if="credentials.length" class="settings-part" data-testid="component-keys">
      <h4>{{ S.components.page.keys }}<HelpTip :text="credentialNote" :about="S.components.page.keys" /></h4>
      <!-- Each its own row (`credential:<name>`), as Settings › You lists every one. -->
      <CredentialRow v-for="c in credentials" :key="c.name" :api="api" :view="c" :can-connect="canConnect" :kept-on-server="keptOnServer" />
    </section>

    <!-- What this computer holds of it: what its owner sets of it (1000 M1), its downloads. -->
    <section v-if="tools.length || computer" class="settings-part" data-testid="component-tools">
      <h4>{{ S.components.page.thisComputer }}</h4>
      <slot v-if="computer" name="computer" :id="id" />
      <ComponentTool v-for="t in tools" :key="t.id" :tool="t" :allow-installs="allowInstalls" @action="(a) => emit('tool', t, a)" />
    </section>

    <!-- Where it is on, always last, below what is the component's own: each level it is switched at, one under another
         (this workspace, you, this device). -->
    <section class="settings-part" data-testid="component-levels">
      <h4>{{ S.components.page.whereOn }}</h4>
      <p v-if="!levels.length" class="pref-note">{{ noLevel ?? S.components.page.noLevel }}</p>
      <div v-for="l in levels" :key="l.id" class="component-level" :data-testid="`page-level-${l.id}`">
        <label class="pref-check">
          <input type="checkbox" :checked="l.on" :indeterminate="!!l.mixed" :disabled="!l.may" @change="l.set(checked($event))">
          <span class="component-level-name">{{ l.label }}</span>
          <span v-if="l.who" class="component-col-about">{{ l.who }}</span>
        </label>
        <p v-if="l.why" class="pref-hint component-level-why" :data-testid="`page-level-why-${l.id}`">{{ l.why }}</p>
      </div>
      <!-- Its exceptions to your default (0657): on this device, in each workspace here; each the default, on or off. -->
      <div v-if="exceptions.length" class="component-exceptions" data-testid="component-exceptions">
        <h5>{{ S.components.page.except }}<HelpTip :text="S.components.page.exceptAbout" :about="S.components.page.except" /></h5>
        <label v-for="e in exceptions" :key="e.key" class="component-exception" :data-testid="e.testid">
          <span>{{ e.label }}</span>
          <select :value="e.value" :class="{ set: e.value !== 'default' }" :aria-label="S.components.page.exceptionLabel(title, e.label)" @change="e.set(($event.target as HTMLSelectElement).value as PageException['value'])">
            <option value="default">{{ S.components.page.asDefault(e.dflt) }}</option>
            <option value="on">{{ S.components.page.on }}</option>
            <option value="off">{{ S.components.page.off }}</option>
          </select>
        </label>
      </div>
    </section>
  </div>
</template>
