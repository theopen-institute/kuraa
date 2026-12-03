<script setup lang="ts">
// The player (0254), at the page's foot while a document is read: pause and go on, a sentence back and forward,
// the speed, the voice, back to the reading once the page was scrolled away, and stop.
import { computed, onBeforeUnmount, ref } from 'vue';
import type { FeaturePanelContext } from '@kuraa/feature-kit/client';
import { reader, type Shown } from './reader.js';
import { SPEEDS } from './prefs.js';
import { voiceGroups, type Voice } from './voices.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeaturePanelContext }>();
const shown = ref<Shown>(reader.state());
const stop = reader.onChange((s) => (shown.value = s));
onBeforeUnmount(stop);

/** The voices by provider, those of the document's language first; each named under its provider with its quality. */
const groups = computed(() => voiceGroups(shown.value.voices, reader.language(), S.own));
const voiceLabel = (v: Voice) => [v.name, S.quality[v.quality], v.language, v.sends && !v.sends.consented ? S.sendsTo(v.sends.to) : ''].filter(Boolean).join(' · ');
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
  const view = props.ctx.view();
  const surface = reader.reading() ?? (view ? reader.editorSurface(view) : reader.lastFileShown());
  if (surface) reader.toggle(surface);
}
function chooseVoice(e: Event) {
  const v = shown.value.voices.find((x) => x.id === (e.target as HTMLSelectElement).value);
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
      <span v-if="shown.asking.sends.privacy" class="ra-privacy" data-testid="read-aloud-ask-privacy">{{ shown.asking.sends.privacy }}</span>
    </p>
    <button type="button" class="ra-text" data-testid="read-aloud-ask-yes" @click="reader.answer(true)">{{ S.askYes }}</button>
    <button type="button" class="ra-text" data-testid="read-aloud-ask-no" @click="reader.answer(false)">{{ S.askNo }}</button>
  </div>
  <div class="read-aloud-player" data-testid="read-aloud-player" :data-state="shown.state">
    <button type="button" class="ra-button" :title="S.back" :aria-label="S.back" data-testid="read-aloud-back" @click="reader.sentence(-1)">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3v10M13 3 6 8l7 5z" /></svg>
    </button>
    <button
      type="button"
      class="ra-button ra-play"
      :title="shown.state === 'playing' || shown.state === 'starting' ? S.pause : S.play"
      :aria-label="shown.state === 'playing' || shown.state === 'starting' ? S.pause : S.play"
      data-testid="read-aloud-toggle"
      @click="toggle"
    >
      <svg v-if="shown.state === 'playing' || shown.state === 'starting'" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3v10M11 3v10" /></svg>
      <svg v-else viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3l9 5-9 5z" /></svg>
    </button>
    <button type="button" class="ra-button" :title="S.forward" :aria-label="S.forward" data-testid="read-aloud-forward" @click="reader.sentence(1)">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 3v10M3 3l7 5-7 5z" /></svg>
    </button>
    <span v-if="shown.state === 'starting'" class="ra-note">{{ S.starting }}</span>
    <button v-if="!shown.following && shown.state !== 'stopped'" type="button" class="ra-text" data-testid="read-aloud-follow" @click="reader.follow()">{{ S.follow }}</button>
    <span class="ra-gap" />
    <label class="ra-field">
      <span class="ra-label">{{ S.speed }}</span>
      <select :value="shown.speed" data-testid="read-aloud-speed" @change="chooseSpeed">
        <option v-for="s in SPEEDS" :key="s" :value="s">{{ s }}×</option>
      </select>
    </label>
    <label v-if="groups.length" class="ra-field">
      <span class="ra-label">{{ S.voice }}</span>
      <select :value="shown.voice?.id" :title="chosenTitle" class="ra-voice" data-testid="read-aloud-voice" @change="chooseVoice">
        <optgroup v-for="g in groups" :key="g.provider" :label="g.provider" :data-testid="`read-aloud-voices:${g.provider}`">
          <option v-for="v in g.voices" :key="v.id" :value="v.id">{{ voiceLabel(v) }}</option>
        </optgroup>
      </select>
    </label>
    <template v-for="s in offers" :key="s.id">
      <span v-if="s.download!.state === 'downloading'" class="ra-note" :data-testid="`read-aloud-fetching:${s.id}`">{{ s.download!.progress ?? S.fetching(s.label) }}</span>
      <button v-else type="button" class="ra-text" :title="s.description" :data-testid="`read-aloud-fetch:${s.id}`" @click="reader.fetchVoices(s.id)">{{ S.fetch(s.label, mb(s.download!.bytes)) }}</button>
    </template>
    <button type="button" class="ra-button" :title="S.stop" :aria-label="S.stop" data-testid="read-aloud-stop" @click="reader.stop()">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
    </button>
  </div>
</template>

<style scoped>
.read-aloud-ask {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--sp-4) var(--sp-8);
  padding: var(--sp-6) var(--sp-8) 0;
  font-size: var(--fs-12);
  color: var(--text, inherit);
}
.read-aloud-ask p {
  flex: 1 1 320px;
  margin: 0;
}
.ra-privacy {
  color: var(--muted, #666);
}
.read-aloud-player {
  display: flex;
  align-items: center;
  gap: var(--sp-4);
  padding: var(--sp-4) var(--sp-8);
  font-size: var(--fs-12);
  color: var(--muted, #666);
}
.ra-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: var(--r-6);
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.ra-button:hover {
  background: var(--hover, rgba(127, 127, 127, 0.15));
  color: var(--text, inherit);
}
.ra-play {
  color: var(--text, inherit);
}
.ra-button svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.ra-play svg path {
  fill: currentColor;
}
.ra-text {
  border: none;
  background: transparent;
  color: var(--accent, inherit);
  cursor: pointer;
  font: inherit;
}
.ra-note {
  padding: 0 var(--sp-4);
}
.ra-gap {
  flex: 1;
}
.ra-field {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-4);
  margin-left: 8px;
}
.ra-field select {
  font: inherit;
  color: inherit;
  background: transparent;
  border: 1px solid var(--border, rgba(127, 127, 127, 0.3));
  border-radius: var(--r-5);
  padding: var(--sp-1) var(--sp-4);
}
.ra-voice {
  max-width: 220px;
}
</style>
