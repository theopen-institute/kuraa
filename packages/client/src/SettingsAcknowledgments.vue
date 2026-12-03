<script setup lang="ts">
// Settings › Acknowledgments (decision 0267): the larger open-source projects Kuraa is built on, in groups by what
// they do in it (acknowledgments.ts), each with what it does here, its licence, and a link to it. Nothing to set.
import { ACKNOWLEDGED } from './acknowledgments.js';
import { S } from './strings.js';
</script>

<template>
  <div data-testid="settings-acknowledgments">
    <section v-for="g in ACKNOWLEDGED" :key="g.group" class="settings-part acknowledged" :data-testid="`acknowledged-${g.group}`">
      <h3>{{ S.acknowledgments.groups[g.group] }}</h3>
      <p v-if="S.acknowledgments.groupNote[g.group]" class="pref-note">{{ S.acknowledgments.groupNote[g.group] }}</p>
      <ul>
        <li v-for="a in g.items" :key="a.id" :data-testid="`acknowledged-${a.id}`">
          <div class="acknowledged-head">
            <a :href="a.url" target="_blank" rel="noopener noreferrer">{{ a.name }}</a>
            <span class="acknowledged-licence" :title="S.acknowledgments.licence"><span class="sr-only">{{ S.acknowledgments.licence }}: </span>{{ a.licence }}</span>
          </div>
          <p>{{ S.acknowledgments.about[a.id] }}</p>
        </li>
      </ul>
    </section>
  </div>
</template>
