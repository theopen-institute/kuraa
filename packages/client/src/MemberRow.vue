<script setup lang="ts">
// One line of Settings › Workspace's People or Servers (0111): a person or a
// server, whether they are online (the dot), their role or kind, and what is
// worth a glance (a name like another's, a release, a server behind). It opens
// their own view; nothing on it changes anything.
import { S } from './strings.js';
import { kindWord, kuraaOf, memberDevices, memberName, memberState, releaseOf, serverHolds, type Info, type Member, type Who } from './peopleView.js';

const props = defineProps<{ info: Info; m: Member }>();
const emit = defineEmits<{ open: [who: Who] }>();

const name = () => memberName(props.m);
/** A member's state as the dot's tooltip says it, as a sentence starts ("Offline, last seen …"). */
const stateTitle = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** A server that has not held this device's work for long (0112): flagged in the list. */
const behindLong = () => {
  const h = serverHolds(memberDevices(props.info, props.m));
  return h?.state === 'behind' && h.long;
};
</script>

<template>
  <button type="button" class="member-row" :data-testid="`${m.kind}:${name()}`" @click="emit('open', { kind: m.kind, id: m.id })">
    <!-- Online or not is the dot's to say; when last seen, its tooltip's and their own view's. -->
    <span class="member-dot" :title="stateTitle(memberState(info, m).text)" aria-hidden="true" :data-testid="`dot-of:${name()}`"><span :class="['device-dot', memberState(info, m).dot]" /></span>
    <span class="device-who">{{ name() }}<template v-if="m.kind === 'person' && m.p.you">{{ S.people.you }}</template></span>
    <span v-if="m.kind === 'person' && m.p.tag" class="device-tag id-tag" :title="S.people.tagTitle" :data-testid="`id-tag:${m.p.tag}`">{{ m.p.tag }}</span>
    <span class="device-tag" :data-testid="`role:${name()}`">{{ kindWord(m) }}</span>
    <span v-if="m.kind === 'person' && m.p.formerly" class="device-tag" :title="S.people.formerlyTitle" :data-testid="`formerly:${name()}`">{{ S.people.formerly(m.p.formerly) }}</span>
    <span v-if="m.kind === 'person' && m.p.claims && !m.p.continues" class="device-tag" :title="S.people.claimsTitle" :data-testid="`claims:${name()}`">{{ S.people.claimsTag(m.p.claims.name ?? S.people.continuesSomeone) }}</span>
    <span v-if="m.kind === 'person' && m.p.continues" class="device-tag" :title="S.people.continuesTitle" :data-testid="`continues:${name()}`">{{ S.people.continues(m.p.continues.name ?? S.people.continuesSomeone) }}</span>
    <span v-if="m.kind === 'server' && releaseOf(memberDevices(info, m))" class="device-tag" :title="S.devices.releaseTitle(releaseOf(memberDevices(info, m))!)" :data-testid="`release-of:${name()}`">{{ releaseOf(memberDevices(info, m)) }}</span>
    <span v-if="kuraaOf(memberDevices(info, m))" class="device-tag warn" :title="kuraaOf(memberDevices(info, m)) === 'newer' ? S.devices.newerTitle : S.devices.olderTitle">{{ kuraaOf(memberDevices(info, m)) === 'newer' ? S.devices.newer : S.devices.older }}</span>
    <span v-if="m.kind === 'server' && behindLong()" class="device-tag warn" :title="S.servers.behindTitle" :data-testid="`behind:${name()}`">{{ S.servers.behindTag }}</span>
    <span class="visually-hidden" :data-testid="`state-of:${name()}`">{{ memberState(info, m).text }}</span>
    <span class="member-go" aria-hidden="true">›</span>
  </button>
</template>

<style scoped>
/* The state said to screen readers alone: the dot shows it. */
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* The dot, with room around it to point at for its tooltip. */
.member-dot { display: inline-flex; padding: var(--sp-4); margin: calc(-1 * var(--sp-4)); }
</style>
