<script setup lang="ts">
// What this device signed (0743, step 5; a card in this device's view, 0767): its signer's log, of this device's key and your identity's, since the signer
// started (the app, a server, or the host where it has none). The device's signatures are not asked one by one (they
// come many a minute): here they can be looked at, by what they are, with any refused and why.
import { computed, onMounted, ref } from 'vue';
import type { HostApi } from './api.js';
import type { SignedLogInfo } from '@kuraa-writer/core-routes';
import { ago } from './labels.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ api: HostApi }>();
const log = ref<SignedLogInfo | null | undefined>(undefined);
const failed = ref<string | null>(null);

onMounted(async () => {
  log.value = await props.api.personSigned().catch((e: Error) => {
    failed.value = e.message;
    return null;
  });
});

/** What a kind of signed text is, in words: as the signer names it where it has no words here. */
const KINDS: [RegExp, string][] = [
  [/^SSHSIG$/, S.account.signedKinds.versions],
  [/^kuraa-(record|signs|signs-2|continues|founded)$/, S.account.signedKinds.records],
  [/^kuraa-policy$/, S.account.signedKinds.policy],
  [/^kuraa-(space-epoch|space-lockbox|pack-log)$/, S.account.signedKinds.spaces],
  [/^kuraa-(identity|vouch|vouch-held|device|device-2)$/, S.account.signedKinds.devices],
  [/^kuraa-key-name$/, S.account.signedKinds.names],
  [/^kuraa-(revoke-key|account-gone)$/, S.account.signedKinds.removed],
  [/^kuraa-setting/, S.account.signedKinds.settings],
  [/^kuraa-(box|sealed-for)$/, S.account.signedKinds.sealed],
  [/^kuraa-(account-|server-|yours-ask)/, S.account.signedKinds.servers],
  [/^kuraa-(invite|link-proof|link-holder|grant\/4)$/, S.account.signedKinds.invitations],
  [/^kuraa-(whose|room-lead|room-pass)$/, S.account.signedKinds.rooms],
];
const kindWords = (kind: string) => KINDS.find(([k]) => k.test(kind))?.[1] ?? S.account.signedKinds.other(kind);

/** By your identity, then by this device: what each signed, by what it is, most first. */
const groups = computed(() => {
  const l = log.value;
  if (!l) return [];
  return (['identity', 'device'] as const)
    .map((role) => {
      const by = new Map<string, { words: string; signed: number; refused: number }>();
      for (const c of l.counts.filter((c) => c.role === role)) {
        const words = kindWords(c.kind);
        const g = by.get(words) ?? { words, signed: 0, refused: 0 };
        g.signed += c.signed;
        g.refused += c.refused;
        by.set(words, g);
      }
      return { role, rows: [...by.values()].sort((a, b) => b.signed + b.refused - (a.signed + a.refused)) };
    })
    .filter((g) => g.rows.length);
});
/** The last refused, latest first. */
const refused = computed(() => (log.value?.recent ?? []).filter((e) => e.refused).reverse().slice(0, 20));
</script>

<template>
  <section class="settings-part" data-testid="signed-by-device">
    <fieldset class="pref-group">
      <legend>{{ S.account.signedTitle }}<HelpTip :text="S.account.signedAbout" :about="S.account.signedTitle" /></legend>
      <p v-if="log === undefined" class="menu-facts">{{ S.account.signedLoading }}</p>
      <p v-else-if="failed" class="menu-facts person-error" role="alert">{{ failed }}</p>
      <p v-else-if="log === null" class="menu-facts" data-testid="signed-none">{{ S.account.signedNotKept }}</p>
      <template v-else>
        <p class="menu-facts" data-testid="signed-since">{{ S.account.signedSince(ago(log.since)) }}</p>
        <p v-if="!groups.length" class="menu-facts" data-testid="signed-nothing">{{ S.account.signedNothing }}</p>
        <div v-for="g in groups" :key="g.role" class="signed-group" :data-testid="`signed-${g.role}`">
          <h5>{{ g.role === 'identity' ? S.account.signedByIdentity : S.account.signedByDevice }}</h5>
          <ul class="signed-rows">
            <li v-for="r in g.rows" :key="r.words" class="signed-row">
              <span>{{ r.words }}</span>
              <span class="menu-facts">{{ S.account.signedCount(r.signed, r.refused) }}</span>
            </li>
          </ul>
        </div>
        <div v-if="refused.length" class="signed-group" data-testid="signed-refused">
          <h5>{{ S.account.signedRefusedHead }}</h5>
          <ul class="signed-rows">
            <li v-for="(e, i) in refused" :key="i" class="signed-refused">
              <span>{{ kindWords(e.kind) }}</span>
              <span class="menu-facts">{{ e.refused }} · {{ ago(e.at) }}</span>
            </li>
          </ul>
        </div>
      </template>
    </fieldset>
  </section>
</template>

<style scoped>
.signed-group h5 { margin: 12px 0 4px; }
.signed-rows { list-style: none; margin: 0; padding: 0; }
.signed-row, .signed-refused { display: flex; justify-content: space-between; gap: var(--sp-12); padding: var(--sp-2) 0; }
.signed-refused { flex-direction: column; gap: 0; }
</style>
