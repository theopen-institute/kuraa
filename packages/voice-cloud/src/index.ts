// Cloud voices (0254, step 4): services that read aloud with the person's own key, the text sent to them. One
// generic voice source (cloud.ts) over any service a provider module describes (provider.ts): a provider says only
// who it is, how a key is checked, its voices, and how a chunk is said; how its timing comes back is one of the
// shapes timing.ts reads. To add a service: a file in providers/, and its line below.
import { defineRunComponent } from '@kuraa/run-kit';
import { cloudVoices } from './cloud.js';
import { elevenlabs } from './providers/elevenlabs.js';
import { speechify } from './providers/speechify.js';

export { cloudVoices, chunksOf } from './cloud.js';
export { defineProvider, type CloudProvider, type Synthesized } from './provider.js';
export { http, serviceMessage, VoiceServiceError, type Http } from './http.js';
export { marksFrom, wordsOf, type Timing, type Mark } from './timing.js';
export { toPcm, joinPcm, fromBase64, type Audio, type Pcm } from './audio.js';
export { elevenlabs, speechify };

/**
 * The services offered, in the order they are listed. Not Speechify yet: what it does with the text it is sent is not
 * said anywhere found, and 0254 offers it only once it is (or the owner decides otherwise); its provider is here,
 * tested, for then.
 */
export const PROVIDERS = [elevenlabs];

export default defineRunComponent({
  name: '@kuraa/voice-cloud',
  voices: PROVIDERS.map((p) => cloudVoices(p)),
});
