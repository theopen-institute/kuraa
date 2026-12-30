<script setup lang="ts">
// A card of a component's settings (1009): in its topic of Settings, with the component it is from (1027), and the same
// card on that component's page. What is in it is its component's, but for your keys (0298) and what this computer's
// owner sets (1007, the `computer` slot), the core's to draw; what serves it and has only a key is at its foot, or in
// Connections, where that is what one comes for, at its head (1086), each key one line till it is opened.
import { useTemplateRef } from 'vue';
import type { TopicCard } from './settingsPanels.js';
import type { CredentialView, HostApi } from './api.js';
import ComponentPanel from './ComponentPanel.vue';
import CredentialRow from './CredentialRow.vue';
import { S } from './strings.js';
import TopicOff from './TopicOff.vue';

const props = defineProps<{
  card: TopicCard;
  /** Said whose it is, with the way to its page: in a topic, not on that page. */
  from?: boolean;
  api: HostApi;
  /** Credentials are added here, and are kept on a server (CredentialRow's). */
  canConnect: boolean;
  keptOnServer: boolean;
}>();
const emit = defineEmits<{ open: [id: string] }>();
const rows = useTemplateRef<InstanceType<typeof CredentialRow>[]>('rows');
/** A component's key asked for by a place (0183): its line opened, ready to be typed. */
function openKey(id: string): boolean {
  const keys = [...props.card.keys, ...props.card.parts.flatMap((p) => p.keys)];
  const key: CredentialView | undefined = keys.find((k) => k.component === id);
  const row = key && rows.value?.find((r) => r.name() === key.name);
  if (!row || key.account) return false;
  void row.open();
  return true;
}
defineExpose({ openKey });
</script>

<template>
  <section class="settings-part" :data-card="card.id" :data-testid="`topic-card-${card.id}`">
    <!-- Off, one line: its name, and its switch, for whoever may turn it on. -->
    <TopicOff v-if="card.off" :id="card.id" :title="card.title" :off="card.off" @open="emit('open', card.id)" />
    <template v-else>
      <header class="settings-card-head">
        <h4>{{ card.title }}</h4>
        <span v-if="from" class="settings-card-from">{{ S.components.topic.from }} <button type="button" class="link" :data-testid="`topic-from-${card.id}`" @click="emit('open', card.from.id)">{{ card.from.label }}</button></span>
      </header>
      <p v-if="card.who" class="pref-note">{{ card.who }}</p>
    </template>
    <slot v-if="card.computer" name="computer" :id="card.components[0]!" />
    <template v-for="what in card.keysFirst ? ['keys', 'panels'] : ['panels', 'keys']" :key="what">
      <template v-if="what === 'panels'">
        <ComponentPanel v-for="panel in card.panels" :key="panel.key" :panel="panel" :title="card.title">
          <h5 v-if="card.panels.length > 1">{{ panel.note }}</h5>
        </ComponentPanel>
      </template>
      <template v-else>
        <CredentialRow v-for="c in card.keys" :key="c.name" ref="rows" folded :api="api" :view="c" :can-connect="canConnect" :kept-on-server="keptOnServer" />
        <!-- What serves it and has only a key: its key, or that it is off. -->
        <div v-for="part in card.parts" :key="part.id" class="topic-part" :data-card="part.id" :data-testid="`topic-card-${part.id}`">
          <TopicOff v-if="part.off" :id="part.id" :title="part.title" :off="part.off" @open="emit('open', part.id)" />
          <CredentialRow v-for="c in part.keys" :key="c.name" ref="rows" folded :api="api" :view="c" :can-connect="canConnect" :kept-on-server="keptOnServer" />
        </div>
      </template>
    </template>
  </section>
</template>
