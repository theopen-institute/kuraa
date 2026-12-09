<script setup lang="ts">
// A line's or a kind's page's heading (0570): where it is in the project (the dashboard, and a kind's line, a press
// away), its name, and what the method says it is.
import { KIND, lineOf, type Kind, type Line } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

defineProps<{ p: ProjectView; line: Line; kind?: Kind; filter: string }>();
const emit = defineEmits<{ 'update:filter': [string] }>();
</script>

<template>
  <header class="khaani-page-head" :data-line="line.id">
    <nav class="khaani-crumbs" :aria-label="S.where">
      <button type="button" class="khaani-link" data-testid="khaani-crumb:dashboard" @click="p.showDashboard($event)">{{ p.name }}</button>
      <template v-if="kind">
        <span aria-hidden="true">›</span>
        <button type="button" class="khaani-link" :data-testid="`khaani-crumb:${lineOf(kind).id}`" @click="p.showLine(lineOf(kind).id, $event)">{{ line.label }}</button>
      </template>
    </nav>
    <div class="khaani-head">
      <h2 :data-kind="kind">{{ kind ? KIND[kind].many : line.label }}</h2>
      <input class="khaani-filter" type="search" :value="filter" :placeholder="S.filter" :aria-label="S.filter" @input="emit('update:filter', ($event.target as HTMLInputElement).value)" />
    </div>
    <p class="khaani-about">{{ kind ? KIND[kind].about : line.about }}</p>
  </header>
</template>
