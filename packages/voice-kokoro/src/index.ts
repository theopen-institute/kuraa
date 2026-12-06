// Kokoro (0254): natural voices that read aloud on this computer, nothing sent away. Kokoro-82M (Apache-2.0) run by
// ONNX Runtime in the host, its words timed by how long the model made each sound. Two sources, both Kokoro to people:
//
// - English, pronounced by misaki (misaki-js: Kokoro's own, no espeak, so no GPL): its voices its maker grades C− or
//   better; its model fetched when first wanted (download.ts).
// - Its other languages (French, Spanish, Italian, Brazilian Portuguese, Hindi), pronounced by espeak-ng (GPL-3.0),
//   fetched on its own besides the model, and run in a process of its own (espeak.ts).
//
// In the desktop app ONNX Runtime itself is fetched too, with the model (0271): not carried by every copy of the app.
//
// A provider of read aloud (0427 §4): a person's feature whose person part contributes both sources to its point
// (`read-aloud.voices`). What they fetch are the feature's own downloads, declared on its `defineHost` and fetched by the
// core, once per computer, listed with the tools; each source names them as its part has them (`ctx.download(id)`). The
// part hears memory short on its own (`onMemoryLow`), and lets go of the model where it is not speaking.
//
// Sealed (0426 §3): it imports only what the host shares, its own files and its dependencies (ONNX Runtime, misaki). It
// runs under Node only (`runtimes`), so the programs that start a host under Node pass it (@kuraa-writer/run-components).
import { contribute, defineHost, type GivenDownload, type PersonContext, type PersonPart } from '@kuraa-writer/feature-kit/host';
import { saying, VOICES, type VoiceInfo, type VoiceSource } from '@kuraa-writer/read-aloud/contract';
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

/** Its English voices as a source, without its downloads (its part names them: kokoroPart). */
export const kokoroVoices: VoiceSource = {
  id: 'kokoro',
  label: 'Kokoro',
  description: 'Natural voices that read aloud on this computer: nothing is sent away.',
  version: KOKORO_VERSION,
  unusable,
  voices: () => ENGLISH,
  say: (voice, text, o) =>
    saying(() => {
      const dir = kokoroDir();
      if (!dir) return Promise.reject(new Error('Kokoro is not on this computer yet: download it first.'));
      if (!ENGLISH.some((v) => v.id === voice)) return Promise.reject(new Error(`Kokoro has no voice "${voice}".`));
      return speak(dir, voice, text, o?.signal, languagesDir());
    }),
};

/** Its other languages' voices as a source, without its downloads (its part names them: kokoroPart). */
export const kokoroLanguages: VoiceSource = {
  id: 'kokoro-languages',
  label: 'Kokoro',
  description: 'Kokoro’s voices in French, Spanish, Italian, Brazilian Portuguese and Hindi, on this computer, pronounced by espeak-ng (GPL-3.0, fetched on its own).',
  version: LANGUAGES_VERSION,
  unusable,
  voices: () => OTHERS,
  say: (voice, text, o) =>
    saying(() => {
      const dir = kokoroDir();
      const langs = languagesDir();
      if (!dir || !langs) return Promise.reject(new Error('Kokoro’s other languages are not on this computer yet: download them first.'));
      if (!OTHERS.some((v) => v.id === voice)) return Promise.reject(new Error(`Kokoro has no voice "${voice}".`));
      return speak(dir, voice, text, o?.signal, langs);
    }),
};

/** What it fetches, the feature's own downloads: ONNX Runtime first where it is fetched, the model, its other languages. */
const DOWNLOADS = [...runtimeDownloads(), kokoroDownload, languagesDownload];

/** Its person part: both sources contributed to read aloud, each naming what it needs fetched; the model let go of on memory short. */
export function kokoroPart(ctx: PersonContext): PersonPart {
  const given = (...ids: string[]): GivenDownload[] => ids.map((id) => ctx.download(id));
  const runtime = runtimeDownloads().map((d) => d.id);
  ctx.onMemoryLow(() => letGo());
  return {
    contributes: [
      contribute(VOICES, { ...kokoroVoices, downloads: given(...runtime, kokoroDownload.id) }),
      contribute(VOICES, { ...kokoroLanguages, downloads: given(...runtime, kokoroDownload.id, languagesDownload.id) }),
    ],
  };
}

export const kokoroFeature = defineHost({
  id: 'voice-kokoro',
  downloads: DOWNLOADS,
  acknowledges: [{ name: 'Kokoro', licence: 'Apache-2.0', url: 'https://huggingface.co/hexgrad/Kokoro-82M', about: 'The voice that reads aloud on your own computer, run by ONNX Runtime (MIT), with misaki (Apache-2.0) for pronunciation.', group: 'documents' }],
  person: (ctx) => kokoroPart(ctx),
});

export default kokoroFeature;
