<script setup lang="ts">
// The player (0254), at the page's foot while a document is read: pause and go on, a sentence back and forward,
// the speed, back to the reading once the page was scrolled away, from the cursor once the person put it away from the
// reading (0692), and stop: one row, which a phone's width holds. The voice, chosen now and then, is folded under its
// button: its list, and the voices that could be downloaded, open in a row above, and open of themselves where a voice
// could not read. Its voices are those the person's setting lists (0721), and More voices… shows them all until it
// closes; Choose voices… opens that setting (1009).
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { SurfaceFrame } from '@kuraa-writer/page-kit';
import { reader, type Shown } from './reader.js';
import { SPEEDS } from './prefs.js';
import { voiceGroups, type Voice } from './voices.js';
import { S } from './strings.js';

const props = defineProps<{ frame: SurfaceFrame; chooseVoices: () => void }>();
const shown = ref<Shown>(reader.state());
const stop = reader.onChange((s) => (shown.value = s));
onBeforeUnmount(stop);
/** The voice's row open: by its button, and of itself when a voice could not read, so that another is chosen there. */
const voicesOpen = ref(false);
watch(
  () => shown.value.failed,
  (failed) => {
    if (failed) voicesOpen.value = true;
  },
  { immediate: true },
);
/** Ways back to the reading beside the buttons: back to it, from the cursor. */
const saying = computed(() => shown.value.state !== 'stopped' && (!shown.value.following || !!shown.value.away));

/** The voices listed (0721), or every one for now (More voices…). */
const listed = computed(() => (shown.value.everyVoice ? shown.value.voices : reader.listed(shown.value.voices)));
/** How many the setting leaves out: offered as More voices…. */
const left = computed(() => shown.value.voices.length - reader.listed(shown.value.voices).length);
/** The voices by provider, those of the document's language first; each named under its provider with its quality. */
const groups = computed(() => voiceGroups(listed.value, reader.language(), S.own));
const voiceLabel = (v: Voice) => [v.name, S.quality[v.quality], v.language, v.needs ? S.needs(v.needs) : '', v.sends && !v.sends.consented ? S.sendsTo(v.sends.to) : ''].filter(Boolean).join(' · ');
/** The voice chosen, with its provider: a closed list shows only its option. */
const chosenTitle = computed(() => {
  const id = shown.value.voice?.id;
  const g = groups.value.find((x) => x.voices.some((v) => v.id === id));
  const v = g?.voices.find((x) => x.id === id);
  return v && g ? `${v.name} · ${g.provider}` : S.voice;
});
/** The host's voices that could be fetched (Kokoro, not yet on this computer) and speak what is read, each offered. */
const offers = computed(() => {
  const base = (l: string) => l.toLowerCase().split('-')[0]!;
  const here = base(reader.language());
  return shown.value.host.filter((s) => !s.ready && !s.unusable && s.download && s.download.state !== 'ready' && s.languages.some((l) => base(l) === here));
});
const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1_000_000));

/** ▶ and ⏸: what is being read, else the open document, else the file shown. */
function toggle() {
  const view = props.frame.document?.view() ?? null;
  const surface = reader.reading() ?? (view ? reader.editorSurface(view) : reader.lastFileShown());
  if (surface) reader.toggle(surface);
}
/** The list's own items, beside the voices. */
const MORE = 'read-aloud:more';
const FEWER = 'read-aloud:fewer';
function chooseVoice(e: Event) {
  const select = e.target as HTMLSelectElement;
  if (select.value === MORE || select.value === FEWER) {
    reader.showEveryVoice(select.value === MORE);
    // The voice read with stays chosen.
    select.value = shown.value.voice?.id ?? '';
    return;
  }
  const v = shown.value.voices.find((x) => x.id === select.value);
  if (v) reader.setVoice(v);
}
function chooseSpeed(e: Event) {
  reader.setSpeed(Number((e.target as HTMLSelectElement).value));
}
</script>

<template>
  <div v-if="shown.asking?.sends" class="read-aloud-ask" role="alertdialog" :aria-label="S.askTitle(shown.asking.sends.to)" data-testid="read-aloud-ask">
    <p>
      <strong>{{ S.askTitle(shown.asking.sends.to) }}</strong>
      {{ S.ask(shown.asking.name, shown.asking.sends.to) }}
      <span v-if="shown.asking.sends.privacy" class="read-aloud-privacy" data-testid="read-aloud-ask-privacy">{{ shown.asking.sends.privacy }}</span>
    </p>
    <button type="button" class="read-aloud-text" data-testid="read-aloud-ask-yes" @click="reader.answer(true)">{{ S.askYes }}</button>
    <button type="button" class="read-aloud-text" data-testid="read-aloud-ask-no" @click="reader.answer(false)">{{ S.askNo }}</button>
  </div>
  <div v-if="shown.failed" class="read-aloud-ask read-aloud-failed" role="alert" data-testid="read-aloud-failed">
    <p>{{ S.failed(shown.failed) }} {{ S.chooseAnother }}</p>
  </div>
  <div class="read-aloud-player" data-testid="read-aloud-player" :data-state="shown.state">
    <!-- The voice: folded until its button opens it (or a voice could not read), kept in the page meanwhile. -->
    <div v-show="voicesOpen" class="read-aloud-voices" data-testid="read-aloud-voices">
      <select
        v-if="shown.voices.length"
        :value="shown.voice?.id"
        :title="chosenTitle"
        :aria-label="S.voice"
        class="read-aloud-voice"
        data-testid="read-aloud-voice"
        @change="chooseVoice"
      >
        <optgroup v-for="g in groups" :key="g.provider" :label="g.provider" :data-testid="`read-aloud-voices:${g.provider}`">
          <option v-for="v in g.voices" :key="v.id" :value="v.id">{{ voiceLabel(v) }}</option>
        </optgroup>
        <option v-if="shown.everyVoice && left > 0" :value="FEWER" data-testid="read-aloud-fewer-voices">{{ S.fewerVoices }}</option>
        <option v-else-if="left > 0" :value="MORE" data-testid="read-aloud-more-voices">{{ S.moreVoices(left) }}</option>
      </select>
      <span v-else class="read-aloud-note">{{ S.noVoice }}</span>
      <template v-for="s in offers" :key="s.id">
        <span v-if="s.download!.state === 'downloading'" class="read-aloud-note" :data-testid="`read-aloud-fetching:${s.id}`">{{ s.download!.progress ?? S.fetching(s.label) }}</span>
        <button v-else type="button" class="read-aloud-text" :title="s.description" :data-testid="`read-aloud-fetch:${s.id}`" @click="reader.fetchVoices(s.id)">{{ S.fetch(s.label, mb(s.download!.bytes)) }}</button>
      </template>
      <button type="button" class="read-aloud-text" data-testid="read-aloud-choose-voices" @click="chooseVoices()">{{ S.chooseVoices }}</button>
    </div>
    <div class="read-aloud-controls">
      <button type="button" class="read-aloud-button" :title="S.back" :aria-label="S.back" data-testid="read-aloud-back" @click="reader.sentence(-1)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3v10M13 3 6 8l7 5z" /></svg>
      </button>
      <button
        type="button"
        class="read-aloud-button read-aloud-play"
        :title="shown.state === 'playing' || shown.state === 'starting' ? S.pause : S.play"
        :aria-label="shown.state === 'playing' || shown.state === 'starting' ? S.pause : S.play"
        data-testid="read-aloud-toggle"
        @click="toggle"
      >
        <svg v-if="shown.state === 'playing' || shown.state === 'starting'" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3v10M11 3v10" /></svg>
        <svg v-else viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3l9 5-9 5z" /></svg>
      </button>
      <button type="button" class="read-aloud-button" :title="S.forward" :aria-label="S.forward" data-testid="read-aloud-forward" @click="reader.sentence(1)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 3v10M3 3l7 5-7 5z" /></svg>
      </button>
      <span v-if="shown.state === 'starting'" class="read-aloud-note read-aloud-starting">{{ S.starting }}</span>
      <!-- Beside the buttons where the window is wide; on a line of its own above them where it is narrow. -->
      <span v-if="saying" class="read-aloud-saying">
        <button v-if="!shown.following && shown.state !== 'stopped'" type="button" class="read-aloud-text" data-testid="read-aloud-follow" @click="reader.follow()">{{ S.follow }}</button>
        <!-- Pressed without taking the focus: the editor keeps it, and the person writes on (a phone's keyboard stays up). -->
        <button v-if="shown.away && shown.state !== 'stopped'" type="button" class="read-aloud-text" data-testid="read-aloud-from-cursor" @mousedown.prevent @pointerdown.prevent @click="reader.fromCursor()">{{ S.fromCursor }}</button>
      </span>
      <span class="read-aloud-gap" />
      <select :value="shown.speed" :title="S.speed" :aria-label="S.speed" class="read-aloud-speed" data-testid="read-aloud-speed" @change="chooseSpeed">
        <option v-for="s in SPEEDS" :key="s" :value="s">{{ s }}×</option>
      </select>
      <button
        type="button"
        class="read-aloud-button read-aloud-voices-button"
        :class="{ 'read-aloud-open': voicesOpen }"
        :title="`${S.voice}: ${chosenTitle}`"
        :aria-label="S.voice"
        :aria-expanded="voicesOpen"
        data-testid="read-aloud-voices-button"
        @click="voicesOpen = !voicesOpen"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="5" r="2.5" /><path d="M1.5 14c0-2.8 2-4.5 4.5-4.5s4.5 1.7 4.5 4.5M11.5 3.5c1 1 1 3 0 4M13.5 2c2 2 2 5 0 7" /></svg>
        <!-- Voices that could be downloaded: a dot while the row offering them is folded. -->
        <span v-if="offers.length && !voicesOpen" class="read-aloud-dot" data-testid="read-aloud-voices-offered" />
      </button>
      <button type="button" class="read-aloud-button" :title="S.stop" :aria-label="S.stop" data-testid="read-aloud-stop" @click="reader.stop()">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
      </button>
    </div>
  </div>
</template>
