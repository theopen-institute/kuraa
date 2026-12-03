// Kokoro (0254): natural voices that read aloud on this computer, nothing sent away. Kokoro-82M (Apache-2.0) run by
// ONNX Runtime in the host, its pronunciation misaki's (misaki-js: Kokoro's own, no espeak, so no GPL), its words
// timed by how long the model made each sound. Its English voices, those its maker grades C− or better; the model
// fetched when first wanted (download.ts).
import { defineRunComponent, type VoiceInfo, type VoiceSource } from '@kuraa/run-kit';
import { kokoroDir, kokoroDownload, KOKORO_VERSION } from './download.js';
import { onnxRuntime, speak } from './speak.js';

/** Its voices, by its maker's grades: A and A− the best there is here, B− and C+ good, C and C− fair. */
const VOICES: VoiceInfo[] = [
  ['af_heart', 'Heart', 'en-US', 'premium'],
  ['af_bella', 'Bella', 'en-US', 'premium'],
  ['af_nicole', 'Nicole', 'en-US', 'enhanced'],
  ['af_aoede', 'Aoede', 'en-US', 'enhanced'],
  ['af_kore', 'Kore', 'en-US', 'enhanced'],
  ['af_sarah', 'Sarah', 'en-US', 'enhanced'],
  ['am_fenrir', 'Fenrir', 'en-US', 'enhanced'],
  ['am_michael', 'Michael', 'en-US', 'enhanced'],
  ['am_puck', 'Puck', 'en-US', 'enhanced'],
  ['af_alloy', 'Alloy', 'en-US', 'default'],
  ['af_nova', 'Nova', 'en-US', 'default'],
  ['af_sky', 'Sky', 'en-US', 'default'],
  ['bf_emma', 'Emma', 'en-GB', 'enhanced'],
  ['bf_isabella', 'Isabella', 'en-GB', 'default'],
  ['bm_fable', 'Fable', 'en-GB', 'default'],
  ['bm_george', 'George', 'en-GB', 'default'],
].map(([id, name, language, quality]) => ({ id: id!, name: name!, language: language!, quality: quality as VoiceInfo['quality'] }));

export const kokoroVoices: VoiceSource = {
  id: 'kokoro',
  label: 'Kokoro',
  description: 'Natural voices that read aloud on this computer: nothing is sent away.',
  version: KOKORO_VERSION,
  downloads: [kokoroDownload],
  async unusable() {
    try {
      await onnxRuntime();
      return null;
    } catch (e) {
      return `Kokoro cannot run on this computer: ONNX Runtime, which runs it, is not here for ${process.platform} on ${process.arch} (${(e as Error).message.split('\n')[0]}).`;
    }
  },
  voices: () => VOICES,
  say(voice, text, o) {
    const dir = kokoroDir();
    if (!dir) return Promise.reject(new Error('Kokoro is not on this computer yet: download it first.'));
    if (!VOICES.some((v) => v.id === voice)) return Promise.reject(new Error(`Kokoro has no voice "${voice}".`));
    return speak(dir, voice, text, o?.signal);
  },
};

export default defineRunComponent({
  name: '@kuraa/voice-kokoro',
  voices: [kokoroVoices],
});
