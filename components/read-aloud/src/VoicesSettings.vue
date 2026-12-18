<script setup lang="ts">
// Voices in the list (0721): read aloud's panel of your settings, on its page in Settings › Components. Two rules (only
// your languages, only the better voices), then every voice this computer has now, by provider, each ticked where the
// player lists it: ticking or unticking one is the person's choice for it, which the rules no longer decide. Then
// each choice a host source offers for this device (0881: Kokoro's model), with the download it needs where not here.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { PageYou } from '@kuraa-writer/page-kit';
import { choose, keepListing, listedVoices, readListing, yourLanguages, type VoiceListing } from './listing.js';
import { prefs } from './prefs.js';
import { reader } from './reader.js';
import { voiceGroups, type HostVoiceSource, type Voice } from './voices.js';
import { S } from './strings.js';

const props = defineProps<{ you: PageYou }>();

const listing = ref<VoiceListing>(readListing(props.you.get()));
const voices = shallowRef<Voice[] | null>(null);
const host = shallowRef<HostVoiceSource[]>(reader.state().host);
let stop: (() => void) | null = null;
let stopReader: (() => void) | null = null;
onMounted(() => {
  stop = props.you.onChanged((settings) => (listing.value = readListing(settings)));
  // Its sources as they stand, and the voices again as a download ends (a group of them new).
  stopReader = reader.onChange((s) => {
    host.value = s.host;
    if (voices.value !== null && s.voices !== voices.value) voices.value = s.voices;
  });
  void reader.voices(true).then((vs) => (voices.value = vs));
  void reader.refreshHost();
});
onBeforeUnmount(() => {
  stop?.();
  stopReader?.();
});

const browser = typeof navigator === 'undefined' ? [] : navigator.languages;
const languages = computed(() => yourLanguages({ browser, chosen: prefs().voices }));
/** Your languages, named in the browser's own. */
const languageNames = computed(() => {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(browser.length ? [...browser] : undefined, { type: 'language' });
  } catch {
    // Named by their codes.
  }
  return [...languages.value].map((l) => names?.of(l) ?? l).join(', ');
});

const groups = computed(() => voiceGroups(voices.value ?? [], browser[0] ?? 'en', S.own));
/** The voices the player lists, of a document in one of your languages: a language's voice chosen before among them. */
const on = computed(() => new Set(listedVoices(voices.value ?? [], listing.value, languages.value, { chosen: Object.values(prefs().voices) }).map((v) => v.id)));
const chose = computed(() => listing.value.shown.length > 0 || listing.value.hidden.length > 0);

function keep(next: VoiceListing) {
  listing.value = next;
  keepListing(props.you, next);
}
const setRule = (rule: 'yourLanguages' | 'better', value: boolean) => keep({ ...listing.value, [rule]: value });
const setVoices = (vs: Voice[], listed: boolean) => keep(choose(listing.value, vs.map((v) => v.id), listed));
const facts = (v: Voice) => [S.quality[v.quality], v.language, v.needs ? S.needs(v.needs) : ''].filter(Boolean).join(' · ');
/** The host sources with a choice for this device, usable here. */
const choices = computed(() => host.value.flatMap((s) => (s.choice && !s.unusable ? [{ ...s, choice: s.choice }] : [])));
const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1_000_000));
</script>

<template>
  <div class="read-aloud-list" data-testid="read-aloud-list">
    <p class="pref-hint">{{ S.list.about }}</p>
    <label class="pref-check">
      <input type="checkbox" data-testid="read-aloud-list-languages" :checked="listing.yourLanguages" @change="setRule('yourLanguages', ($event.target as HTMLInputElement).checked)" />
      {{ S.list.yourLanguages }}
      <span class="pref-hint">{{ languageNames ? S.list.yourLanguagesAbout(languageNames) : S.list.yourLanguagesNone }}</span>
    </label>
    <label class="pref-check">
      <input type="checkbox" data-testid="read-aloud-list-better" :checked="listing.better" @change="setRule('better', ($event.target as HTMLInputElement).checked)" />
      {{ S.list.better }}
      <span class="pref-hint">{{ S.list.betterAbout }}</span>
    </label>
    <p v-if="voices === null" class="pref-hint">{{ S.list.loading }}</p>
    <p v-else-if="!voices.length" class="pref-hint">{{ S.list.empty }}</p>
    <details v-for="g in groups" :key="g.provider" class="read-aloud-list-group" :data-testid="`read-aloud-list:${g.provider}`">
      <summary>
        <span class="read-aloud-list-provider">{{ g.provider }}</span>
        <span class="read-aloud-list-count" data-testid="read-aloud-list-count">{{ S.list.count(g.voices.filter((v) => on.has(v.id)).length, g.voices.length) }}</span>
      </summary>
      <div class="read-aloud-list-actions">
        <button type="button" class="muted" data-testid="read-aloud-list-all" @click="setVoices(g.voices, true)">{{ S.list.all }}</button>
        <button type="button" class="muted" data-testid="read-aloud-list-none" @click="setVoices(g.voices, false)">{{ S.list.none }}</button>
      </div>
      <label v-for="v in g.voices" :key="v.id" class="read-aloud-list-voice">
        <input type="checkbox" :checked="on.has(v.id)" :data-testid="`read-aloud-list-voice:${v.id}`" @change="setVoices([v], ($event.target as HTMLInputElement).checked)" />
        <span>{{ v.name }}</span>
        <span class="read-aloud-list-facts">{{ facts(v) }}</span>
      </label>
    </details>
    <div v-for="s in choices" :key="s.id" class="read-aloud-list-choice" :data-testid="`read-aloud-list-choice:${s.id}`">
      <span class="read-aloud-list-provider">{{ S.list.choiceOf(s.label, s.choice.label) }}</span>
      <label v-for="o in s.choice.options" :key="o.id" class="pref-check">
        <input type="radio" :name="`read-aloud-list-choice-${s.id}`" :value="o.id" :checked="o.id === s.choice.chosen" :data-testid="`read-aloud-list-option:${s.id}:${o.id}`" @change="reader.choose(s.id, o.id)" />
        {{ o.label }}
        <span class="pref-hint">{{ o.about }}</span>
      </label>
      <p v-if="s.download && s.download.state !== 'ready'" class="pref-hint" :data-testid="`read-aloud-list-choice-state:${s.id}`">
        <template v-if="s.download.state === 'downloading'">{{ s.download.progress ?? S.fetching(s.label) }}</template>
        <template v-else-if="s.download.error">{{ s.download.error }}</template>
        <button v-else type="button" class="muted" @click="reader.fetchVoices(s.id)">{{ S.fetch(s.label, mb(s.download.bytes)) }}</button>
      </p>
    </div>
    <p v-if="voices !== null" class="pref-hint">{{ S.list.later }}</p>
    <button v-if="chose" type="button" class="muted" :title="S.list.rulesAbout" data-testid="read-aloud-list-rules" @click="keep({ ...listing, shown: [], hidden: [] })">{{ S.list.rules }}</button>
  </div>
</template>
