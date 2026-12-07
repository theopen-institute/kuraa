<script setup lang="ts">
// What to do about your credentials after a device of yours was lost or stolen (0454: a recovery's clean-up, its list
// to end with): each credential kept here travels to your devices (0440), so the lost one had it too. Listed by the
// component that keeps it and its account, each with what to do where it was made. Kuraa cannot revoke them; it says which.
import { onMounted, shallowRef } from 'vue';
import type { PersonShell } from './shell.js';
import { S } from './strings.js';

const props = defineProps<{ person: PersonShell }>();
const list = shallowRef<{ name: string; account: string | null }[]>([]);
onMounted(async () => {
  list.value = await props.person.credentials();
});
</script>

<template>
  <section v-if="list.length" class="lost-credentials" data-testid="lost-credentials">
    <p class="menu-facts">{{ S.account.lostCredentials }}</p>
    <ul>
      <li v-for="c in list" :key="c.name" class="menu-facts" :data-testid="`lost-credential:${c.name}`">{{ S.account.credentialAdvice(c.name, c.account) }}</li>
    </ul>
  </section>
</template>

<style scoped>
.lost-credentials ul { margin: 4px 0 8px; padding-left: 1.2em; }
</style>
