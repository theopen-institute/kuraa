<script setup lang="ts">
// A document of a line's first kind with what of its second has been written from it, embedded under it (0606): an
// observation and its field memos, a reading response and its literature memos, a concept map and its theory memos.
// On the dashboard, its title and theirs; on a line's page, more of what it says (`meta`, or the slot in place of what
// is written from it: a concept map's arguments), and ＋ one written from it, quietly, where none is (`write`).
import { computed } from 'vue';
import FavoriteStar from './FavoriteStar.vue';
import { KIND, type KhaaniDocument, type Kind } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; d: KhaaniDocument; kind: Kind; time?: string | null; meta?: string | null; warn?: boolean; write?: boolean; undated?: boolean }>();
const written = computed(() => props.p.writtenOf(props.d, props.kind));
</script>

<template>
  <li class="khaani-item" :data-kind="d.kind" :data-testid="`khaani-item:${d.path}`">
    <div class="khaani-item-head">
      <span v-if="time" class="khaani-item-time">{{ time }}</span>
      <button type="button" class="khaani-item-title" :title="S.open(d.title)" @click="p.open(d.path, $event)">{{ d.title }}</button>
      <FavoriteStar :p="p" :d="d" />
      <span v-if="undated" class="khaani-item-note" :title="S.undatedAbout">{{ S.undatedNote }}</span>
    </div>
    <p v-if="meta" class="khaani-item-meta" :class="{ 'khaani-warn': warn }">{{ meta }}</p>
    <slot :written="written">
      <ul v-if="written.length" class="khaani-item-written" :data-kind="kind">
        <li v-for="w in written" :key="w.path"><button type="button" class="khaani-item-link" :title="S.open(w.title)" @click="p.open(w.path, $event)">{{ w.title }}</button></li>
      </ul>
      <button v-else-if="write" type="button" class="khaani-link khaani-quiet khaani-item-write" :data-testid="`khaani-write:${d.path}`" @click="p.writeFrom(d, kind, $event)">＋ {{ KIND[kind].one.toLowerCase() }}</button>
    </slot>
  </li>
</template>
