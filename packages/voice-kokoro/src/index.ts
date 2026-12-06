// Kokoro (0254): natural voices that read aloud on this computer, nothing sent away. Kokoro-82M (Apache-2.0) run by
// ONNX Runtime in the host, its words timed by how long the model made each sound. Two sources, both Kokoro to people:
//
// - English, pronounced by misaki (misaki-js: Kokoro's own, no espeak, so no GPL): its voices its maker grades C− or
//   better; its model fetched when first wanted (download.ts).
// - Its other languages (French, Spanish, Italian, Brazilian Portuguese, Hindi), pronounced by espeak-ng (GPL-3.0),
//   fetched on its own besides the model, and run in a process of its own (espeak.ts).
//
// In the desktop app ONNX Runtime itself is fetched too, with the model (0271): not carried by every copy of the app.
import { defineRunComponent, type VoiceInfo, type VoiceSource } from '@kuraa-writer/run-kit';
import { kokoroDir, kokoroDownload, KOKORO_VERSION, languagesDir, languagesDownload, LANGUAGES_VERSION, runtimeDir, runtimeDownloads, runtimeFetched } from './download.js';
import { LANGUAGES } from './espeak.js';
import { letGo, onnxRuntime, speak } from './speak.js';

const voice = ([id, name, language, quality]: string[]): VoiceInfo => ({ id: id!, name: name!, language: language!, quality: quality as VoiceInfo['quality'] });

/** Its English voices, by its maker's grades: A and A− the best there is here, B− and C+ good, C and C− fair. */
const ENGLISH: VoiceInfo[] = [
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
].map(voice);

/** Its other languages' voices: Siwis graded B−, the rest C or not graded. */
const OTHERS: VoiceInfo[] = [
  ['ff_siwis', 'Siwis'],
  ['ef_dora', 'Dora'],
  ['em_alex', 'Alex'],
  ['if_sara', 'Sara'],
  ['im_nicola', 'Nicola'],
  ['pf_dora', 'Dora'],
  ['pm_alex', 'Alex'],
  ['hf_alpha', 'Alpha'],
  ['hf_beta', 'Beta'],
  ['hm_omega', 'Omega'],
  ['hm_psi', 'Psi'],
].map(([id, name]) => voice([id!, name!, LANGUAGES[id![0]!]!.language, id === 'ff_siwis' ? 'enhanced' : 'default']));

const cannotRun = (why: string) => `Kokoro cannot run on this computer: ONNX Runtime, which runs it, is not here for ${process.platform} on ${process.arch} (${why}).`;

async function unusable(): Promise<string | null> {
  if (runtimeFetched() && !runtimeDir()) {
    // Fetched with the model where there is one for this platform: usable once downloaded.
    return runtimeDownloads().length ? null : cannotRun('there is no build of it for this platform');
  }
  try {
    await onnxRuntime();
    return null;
  } catch (e) {
    return cannotRun((e as Error).message.split('\n')[0]!);
  }
}

export const kokoroVoices: VoiceSource = {
  id: 'kokoro',
  label: 'Kokoro',
  description: 'Natural voices that read aloud on this computer: nothing is sent away.',
  version: KOKORO_VERSION,
  // ONNX Runtime first where it is fetched, then the model.
  downloads: [...runtimeDownloads(), kokoroDownload],
  unusable,
  voices: () => ENGLISH,
  say(voice, text, o) {
    const dir = kokoroDir();
    if (!dir) return Promise.reject(new Error('Kokoro is not on this computer yet: download it first.'));
    if (!ENGLISH.some((v) => v.id === voice)) return Promise.reject(new Error(`Kokoro has no voice "${voice}".`));
    return speak(dir, voice, text, o?.signal, languagesDir());
  },
  letGo,
};

export const kokoroLanguages: VoiceSource = {
  id: 'kokoro-languages',
  label: 'Kokoro',
  description: 'Kokoro’s voices in French, Spanish, Italian, Brazilian Portuguese and Hindi, on this computer, pronounced by espeak-ng (GPL-3.0, fetched on its own).',
  version: LANGUAGES_VERSION,
  // ONNX Runtime where it is fetched, its model, then its other languages.
  downloads: [...runtimeDownloads(), kokoroDownload, languagesDownload],
  unusable,
  voices: () => OTHERS,
  say(voice, text, o) {
    const dir = kokoroDir();
    const langs = languagesDir();
    if (!dir || !langs) return Promise.reject(new Error('Kokoro’s other languages are not on this computer yet: download them first.'));
    if (!OTHERS.some((v) => v.id === voice)) return Promise.reject(new Error(`Kokoro has no voice "${voice}".`));
    return speak(dir, voice, text, o?.signal, langs);
  },
  letGo,
};

export default defineRunComponent({
  name: '@kuraa-writer/voice-kokoro',
  voices: [kokoroVoices, kokoroLanguages],
  acknowledges: [{ name: 'Kokoro', licence: 'Apache-2.0', url: 'https://huggingface.co/hexgrad/Kokoro-82M', about: 'The voice that reads aloud on your own computer, run by ONNX Runtime (MIT), with misaki (Apache-2.0) for pronunciation.', group: 'documents' }],
});
