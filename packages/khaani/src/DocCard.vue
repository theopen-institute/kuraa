<script setup lang="ts">
// A document of the project as a card (0570): its title (opened when pressed), what it was written from, what it says
// of its kind (a reading response's source, a theory memo's argument, a concept map's code and sections), and what has
// been written from it.
import { mapCode, type KhaaniDocument } from './method.js';
import { indent, type ProjectView } from './project.js';
import { S } from './strings.js';

defineProps<{ p: ProjectView; d: KhaaniDocument }>();
</script>

<template>
  <li class="khaani-card" :data-kind="d.kind">
    <button type="button" class="khaani-card-title" :title="S.open(d.title)" @click="p.open(d.path, $event)">{{ d.title }}</button>
    <p v-if="d.from.length" class="khaani-meta">
      {{ S.from }}
      <template v-for="(f, i) in d.from" :key="f"><template v-if="i">, </template><button type="button" class="khaani-link" @click="p.open(f, $event)">{{ p.titleOf(f) }}</button></template>
    </p>
    <p v-if="d.fromMissing" class="khaani-meta khaani-warn">{{ S.fromMissing(d.fromMissing) }}</p>
    <p v-if="d.argument" class="khaani-meta">{{ S.argument }}: “{{ d.argument }}”</p>
    <p v-if="d.kind === 'reading-response'" class="khaani-meta">{{ d.source ? `${S.source}: ${p.sourceLabel(d.source)}` : S.noSource }}</p>
    <p v-if="d.kind === 'concept-map' && p.root.value" class="khaani-meta" :class="{ 'khaani-warn': !mapCode(d, p.codes.value) }">
      {{ S.code }}:
      <select v-if="p.choosingCode.value === d.path || !d.code" class="khaani-kind-choice" :aria-label="S.chooseCode" @change="p.setMapCode(d.path, ($event.target as HTMLSelectElement).value)">
        <option value="">{{ S.chooseCode }}</option>
        <option v-for="c in p.codes.value" :key="c.id" :value="c.id">{{ indent(c.depth) }}{{ c.label }}</option>
      </select>
      <template v-else-if="mapCode(d, p.codes.value)">{{ mapCode(d, p.codes.value)!.label }}</template>
      <template v-else>{{ d.code }} <button type="button" class="khaani-link" @click="p.chooseCode(d.path)">{{ S.chooseCode }}</button></template>
    </p>
    <p v-else-if="d.code" class="khaani-meta">{{ S.code }}: {{ d.code }}</p>
    <p v-if="p.mapLine(d)" class="khaani-meta">{{ p.mapLine(d) }}</p>
    <p v-if="p.writtenLine(d)" class="khaani-meta khaani-written">→ {{ p.writtenLine(d) }}</p>
  </li>
</template>
