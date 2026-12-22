<script setup lang="ts">
// Settings › Workspace's privacy (0914): who can read the workspace besides the people its files name. Three things
// are said, each changed here where it can be:
//
// - Whether it is sealed (0073). Unsealed, as a workspace is unless its owner chose otherwise: the owner and the
//   servers can read everything. Sealed (experimental): each file is read only by the people chosen for it, and
//   servers can't read it. The owner of an unsealed one seals it here, for good (Seal…).
// - Whether private files are sealed where the workspace is not (0938): the owner's box, asked about as it is turned on,
//   as what is sealed stays so when it is off again; how many of them this person can read.
// - Whether the owner can read everything. Always, unsealed (0110); sealed, by the workspace's rule (0073, step 5),
//   which is the owner's box here.
//
// Everyone sees it; the owner changes it. Nothing where the workspace has no policy yet (on this computer only).
import { computed, onMounted, shallowRef } from 'vue';
import type { HostApi, PeopleInfo } from './api.js';
import { S } from './strings.js';
import { useAction } from './actions.js';
import { askConfirm } from './ask.js';
import ErrorBanner from './ErrorBanner.vue';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ api: HostApi }>();
const emit = defineEmits<{ changed: [] }>();
const people = shallowRef<PeopleInfo | null>(null);
async function load() {
  try {
    const p = await props.api.peers();
    people.value = p.enabled ? p.people ?? null : null;
  } catch {
    people.value = null;
  }
}
onMounted(load);
// Busy while something is done, what went wrong said, the people read again after (actions.ts).
const { busy, error, act } = useAction(async () => {
  await load();
  emit('changed');
});

/** Whether you are the workspace's owner, whose word these are. */
const youOwn = computed(() => !!people.value?.owner && people.value.people.some((p) => p.you && p.id === people.value!.owner));

async function seal() {
  if (!(await askConfirm(S.privacy.sealAsk, S.privacy.sealButton))) return;
  await act(() => props.api.seal());
}
const privateFiles = computed(() => people.value?.privateSealed ?? { on: false, files: 0 });
const unsealedLine = computed(() => (privateFiles.value.on ? S.privacy.unsealedButPrivate : privateFiles.value.files ? S.privacy.unsealedButSome : S.privacy.unsealed));
async function sealPrivate(e: Event) {
  const box = e.target as HTMLInputElement;
  const on = box.checked;
  if (!on || (await askConfirm(S.privacy.privateAsk, S.privacy.privateButton))) await act(() => props.api.setPrivateSealed(on));
  // As it is, not as it was ticked: said no to, or refused.
  box.checked = privateFiles.value.on;
}
async function ownerReads(e: Event) {
  const on = (e.target as HTMLInputElement).checked;
  if (!on && !(await askConfirm(S.rules.ownerReadsOffAsk, S.rules.ownerReadsOffButton))) {
    (e.target as HTMLInputElement).checked = true;
    return;
  }
  await act(() => props.api.setOwnerReads(on));
}
</script>

<template>
  <section v-if="people?.founded" class="menu-section" data-testid="privacy">
    <h3>{{ S.privacy.title }}<HelpTip :text="S.privacy.about" :about="S.privacy.title" /></h3>
    <!-- Unsealed (0914): said, with the owner's Seal… beside what it would change. -->
    <template v-if="!people.sealed">
      <p class="menu-facts" data-testid="reading-line">{{ unsealedLine }}</p>
      <p v-if="privateFiles.files" class="menu-facts" data-testid="private-files-line">{{ S.privacy.privateFiles(privateFiles.files) }}</p>
      <p class="menu-facts" data-testid="owner-reads-line">{{ S.privacy.ownerReads(youOwn) }}</p>
      <label v-if="youOwn" class="check" data-testid="private-sealed">
        <input type="checkbox" :checked="privateFiles.on" :disabled="busy" @change="sealPrivate"> {{ S.privacy.privateBox }}<HelpTip :text="S.privacy.privateAbout" :about="S.privacy.privateBox" />
      </label>
      <div v-if="youOwn" class="pref-row">
        <span><button type="button" :disabled="busy" data-testid="workspace-seal" @click="seal">{{ S.privacy.seal }}</button><HelpTip :text="S.privacy.sealAbout" :about="S.privacy.seal" /></span>
      </div>
    </template>
    <!-- Sealed (0073): said; whether the owner reads everything is the owner's box, and a line for everyone else. -->
    <template v-else>
      <p class="menu-facts" data-testid="sealed-line">{{ S.privacy.sealed }}</p>
      <label v-if="youOwn" class="check" data-testid="owner-reads">
        <input type="checkbox" :checked="people.sealed.ownerReads" :disabled="busy" @change="ownerReads"> {{ S.rules.ownerReads }}<HelpTip :text="S.rules.ownerReadsAbout" :about="S.rules.ownerReads" />
      </label>
      <p v-else class="menu-facts" data-testid="owner-reads-line">{{ people.sealed.ownerReads ? S.privacy.ownerReads(false) : S.privacy.ownerReadsNot }}</p>
    </template>
    <ErrorBanner v-if="error" :error="error" inline />
  </section>
</template>
