<script setup lang="ts">
// Servers taken out before (0121): the owner may still block one whose key went
// astray since. Closed, beneath Servers (or People, while no server is in it).
import { S } from './strings.js';

type Former = { key: string; name: string };
defineProps<{ formers: Former[]; busy: boolean }>();
const emit = defineEmits<{ block: [f: Former] }>();
</script>

<template>
  <details class="menu-details removals-details" data-testid="former-servers">
    <summary>{{ S.servers.former }} ({{ formers.length }})</summary>
    <div class="removals-body">
      <p class="menu-facts">{{ S.servers.formerAbout }}</p>
      <ul class="menu-devices">
        <li v-for="f in formers" :key="f.key" :data-testid="`former-server:${f.name}`">
          <span class="device-who">{{ f.name }}</span>
          <button type="button" class="danger" :disabled="busy" :data-testid="`block-former:${f.name}`" @click="emit('block', f)">{{ S.servers.block }}</button>
        </li>
      </ul>
    </div>
  </details>
</template>

<style scoped>
.removals-details summary { font-size: var(--fs-13); }
.removals-body { display: grid; gap: var(--sp-8); margin: 8px 0 0 14px; color: var(--text); }
</style>
