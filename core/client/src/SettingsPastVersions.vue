<script setup lang="ts">
// Settings › Host, beside Disk use (0756): past versions of large files kept on this device, or fetched when opened,
// one choice for the device, kept at once by its hub (nothing opened again). Under it, each workspace where it says
// something: what this device let go of, or what is being fetched back; and the versions it fetched when they were
// opened and keeps for a while, with *Let them go now* (0769). No warning here: whole copies are the
// workspace owner's to keep, and said in its Health alone (0756, *Whole copies* 9). The owner's alone, as the folders
// are (0047). *Fetched when opened* is experimental (0803): said in its option, and under it while chosen.
import { shallowRef, watch } from 'vue';
import type { HubApi, PastVersions } from './hubApi.js';
import { S } from './strings.js';
import HelpTip from './HelpTip.vue';

const props = defineProps<{ hub: HubApi }>();

const past = shallowRef<PastVersions | null>(null);
const failed = shallowRef('');
/** Not yet answered (1121). */
const waiting = shallowRef(true);
watch(() => props.hub, (hub) => {
  past.value = null;
  hub.thisDevice.pastVersions().then((p) => {
    if (hub === props.hub) past.value = p;
  }, () => undefined).finally(() => (waiting.value = false));
}, { immediate: true });

async function choose(fetched: boolean): Promise<void> {
  failed.value = '';
  try {
    past.value = await props.hub.thisDevice.setPastVersions(fetched);
  } catch (e) {
    failed.value = S.pastVersions.failed((e as Error).message);
  }
}

/** A workspace's versions fetched when opened let go of now (0769): the card as the hub then says it. */
async function letGoOpened(id: string): Promise<void> {
  failed.value = '';
  try {
    past.value = await props.hub.thisDevice.letGoOpened(id);
  } catch (e) {
    failed.value = S.pastVersions.failed((e as Error).message);
  }
}

/** What is said of a workspace, or nothing where there is nothing to say. */
function line(w: PastVersions['workspaces'][number], fetched: boolean): string {
  if (!w.versions) return '';
  const size = S.images.bytes(w.bytes);
  return fetched ? S.pastVersions.letGo(w.name, w.versions, size) : S.pastVersions.comingBack(w.name, w.versions, size);
}
</script>

<template>
  <span v-if="waiting" hidden data-waiting />
  <fieldset v-if="past" class="settings-part pref-group" data-testid="past-versions">
    <legend>{{ S.pastVersions.legend }}<HelpTip :text="S.pastVersions.hint" :about="S.pastVersions.legend" /></legend>
    <div class="pref-run-for">
      <select :value="past.fetched ? 'fetched' : 'kept'" :aria-label="S.pastVersions.legend" data-testid="past-versions-choice" @change="choose(($event.target as HTMLSelectElement).value === 'fetched')">
        <option value="kept">{{ S.pastVersions.kept }}</option>
        <option value="fetched">{{ S.pastVersions.fetched }}</option>
      </select>
    </div>
    <span v-if="past.fetched" class="pref-hint" data-testid="past-versions-experimental">{{ S.pastVersions.experimental }}</span>
    <template v-for="w in past.workspaces" :key="w.id">
      <span v-if="line(w, past.fetched)" class="pref-hint" :data-testid="`past-versions-${w.id}`">{{ line(w, past.fetched) }}</span>
      <span v-if="past.fetched && w.opened.versions" class="pref-hint" :data-testid="`past-versions-opened-${w.id}`">
        {{ S.pastVersions.opened(w.name, w.opened.versions, S.images.bytes(w.opened.bytes)) }}
        <button type="button" :data-testid="`past-versions-let-go-${w.id}`" @click="letGoOpened(w.id)">{{ S.pastVersions.letGoOpened }}</button>
      </span>
    </template>
    <span v-if="failed" class="pref-hint warn">{{ failed }}</span>
  </fieldset>
</template>
