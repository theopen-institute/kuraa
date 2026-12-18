// Kokoro (0254): natural voices that read aloud on this computer, nothing sent away. Kokoro-82M (Apache-2.0) run by
// ONNX Runtime in the host, its words timed by how long the model made each sound. Two sources, both Kokoro to people:
//
// - English, pronounced by misaki (misaki-js: Kokoro's own, no espeak, so no GPL): its voices its maker grades C− or
//   better; its model fetched when first wanted (download.ts).
// - Its other languages (French, Spanish, Italian, Brazilian Portuguese, Hindi), pronounced by espeak-ng (GPL-3.0),
//   fetched on its own besides the model, and run in a process of its own (espeak.ts).
//
// In the desktop app ONNX Runtime itself is fetched too, with the model (0271): not carried by every copy of the app.
// On an iPhone the app runs the model (0812: the platform's `platform.onnx`, given to the host's side), its 8-bit
// export, misaki in the host as everywhere; English alone there, as espeak runs in a process and a phone starts none.
//
// A provider of read aloud (0427 §4): a person's feature whose person part contributes both sources to its point
// (`read-aloud.voices`). What they fetch are the feature's own downloads, declared on its `defineHost` and fetched by the
// core, once per computer, listed with the tools; each source names them as its part has them (`ctx.download(id)`). The
// part hears memory short on its own (`onMemoryLow`), and lets go of the model where it is not speaking.
//
// Sealed (0426 §3): it imports only what the host shares (host-kit, platform-kit's types), its own files and its
// dependencies (ONNX Runtime, misaki). It runs under Node and Bare (`runtimes`): under Bare on a computer with
// onnxruntime-node's binding (0367), on an iPhone with the app's runtime.
import { join } from 'node:path';
import { contribute, defineHost, servicePoint, type GivenDownload, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import type { OnnxService } from '@kuraa-writer/platform-kit';
import { saying, VOICES, type SourceChoice, type VoiceInfo, type VoiceSource } from '@kuraa-writer/read-aloud/contract';
import { kokoro16Dir, kokoro16Download, KOKORO_16_VERSION, kokoroDir, kokoroDownload, KOKORO_VERSION, languagesDir, languagesDownload, LANGUAGES_VERSION, MODEL_16, RUN_BY_THE_APP, runtimeDir, runtimeDownloads, runtimeFetched } from './download.js';
import { LANGUAGES } from './espeak.js';
import { deviceRunner, hostRunner, letGo, onnxRuntime, speak, type Runner } from './speak.js';

/** Models run by the device's app, as the platform's service for the host's side (platform-kit's `onnx`, 0812). */
const ONNX = servicePoint<OnnxService>('platform.onnx', 1);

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

/** Whether ONNX Runtime in the host can run it here, else why not. */
async function unusable(): Promise<string | null> {
  if (RUN_BY_THE_APP) return 'Kokoro cannot run on this device: its app does not run models. Update the app.';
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

/** The model file to read with, where not the 8-bit in Kokoro's folder: null for that; throws where the one chosen is not here. */
type ModelPath = () => string | null;
const defaultModel: ModelPath = () => null;

/** Its English voices as a source, the model run by `runner`, without its downloads (its part names them: kokoroPart). */
function englishVoices(runner: Runner, usable: () => Promise<string | null>, model: ModelPath = defaultModel): VoiceSource {
  return {
    id: 'kokoro',
    label: 'Kokoro',
    description: 'Natural voices that read aloud on this computer: nothing is sent away.',
    version: KOKORO_VERSION,
    unusable: usable,
    voices: () => ENGLISH,
    say: (voice, text, o) =>
      saying(() => {
        const dir = kokoroDir();
        if (!dir) return Promise.reject(new Error('Kokoro is not on this computer yet: download it first.'));
        if (!ENGLISH.some((v) => v.id === voice)) return Promise.reject(new Error(`Kokoro has no voice "${voice}".`));
        return speak(dir, voice, text, o?.signal, languagesDir(), runner, model() ?? undefined);
      }),
  };
}

/** Its English voices as a source, run by ONNX Runtime in the host. */
export const kokoroVoices: VoiceSource = englishVoices(hostRunner, unusable);

/** Its other languages' voices as a source, without its downloads (its part names them: kokoroPart). */
function languagesVoices(model: ModelPath = defaultModel): VoiceSource {
  return {
    id: 'kokoro-languages',
    label: 'Kokoro',
    description: 'Kokoro’s French, Spanish, Italian, Brazilian Portuguese and Hindi voices, on this computer, with espeak-ng (GPL-3.0) for pronunciation.',
    version: LANGUAGES_VERSION,
    unusable,
    voices: () => OTHERS,
    say: (voice, text, o) =>
      saying(() => {
        const dir = kokoroDir();
        const langs = languagesDir();
        if (!dir || !langs) return Promise.reject(new Error('Kokoro’s other languages are not on this computer yet: download them first.'));
        if (!OTHERS.some((v) => v.id === voice)) return Promise.reject(new Error(`Kokoro has no voice "${voice}".`));
        return speak(dir, voice, text, o?.signal, langs, hostRunner, model() ?? undefined);
      }),
  };
}
export const kokoroLanguages: VoiceSource = languagesVoices();

/**
 * What it fetches, the feature's own downloads: ONNX Runtime first where it is fetched, the model, the 16-bit model
 * (0881) and its other languages (not where the app runs the model: English alone there, 8-bit).
 */
const DOWNLOADS = [...runtimeDownloads(), kokoroDownload, ...(RUN_BY_THE_APP ? [] : [kokoro16Download, languagesDownload])];

/** The models a computer may read with (0881): the 8-bit by default; the 16-bit by choice, kept for this device. */
type ModelId = '8-bit' | '16-bit';
const MODELS: SourceChoice['options'] = [
  { id: '8-bit', label: '8-bit', about: 'Smaller and faster.' },
  { id: '16-bit', label: '16-bit', about: 'Fuller sound; 163 MB more, and twice as long to render.' },
];

/** The model chosen for this device, kept by the part beside the person's keys (`kept('model')`), read as it starts. */
function modelChoice(ctx: PersonContext): { current(): ModelId; chosen(): Promise<ModelId>; choose(id: string): Promise<void> } {
  const kept = ctx.kept('model');
  let current: ModelId = '8-bit';
  const read = kept
    .json()
    .then((v) => {
      if ((v as { model?: unknown } | null)?.model === '16-bit') current = '16-bit';
    })
    .catch(() => undefined);
  return {
    current: () => current,
    chosen: () => read.then(() => current),
    async choose(id) {
      if (id !== '8-bit' && id !== '16-bit') throw new Error(`Kokoro has no model "${id}".`);
      await read;
      current = id;
      await kept.setJson({ model: id });
    },
  };
}

/**
 * Its person part: both sources contributed to read aloud, each naming what it needs fetched; the model let go of on
 * memory short. Where the device's app runs models, its English voices alone, run by it.
 */
export function kokoroPart(ctx: PersonContext): PersonPart {
  const given = (...ids: string[]): GivenDownload[] => ids.map((id) => ctx.download(id));
  const runtime = runtimeDownloads().map((d) => d.id);
  ctx.onMemoryLow(() => letGo());
  if (RUN_BY_THE_APP) {
    const onnx = ctx.service(ONNX);
    const source = onnx ? englishVoices(deviceRunner(onnx), () => Promise.resolve(null)) : kokoroVoices;
    return { contributes: [contribute(VOICES, { ...source, description: 'Natural voices that read aloud on this device: nothing is sent away.', downloads: given(kokoroDownload.id) })] };
  }
  // A computer: the model chosen for it (0881), both sources reading with it. Their downloads and version are read each
  // time read aloud asks (getters: the choice may have changed), never spread.
  const model = modelChoice(ctx);
  const sixteen = () => model.current() === '16-bit';
  const modelPath: ModelPath = () => {
    if (!sixteen()) return null;
    const d = kokoro16Dir();
    if (!d) throw new Error('Kokoro’s 16-bit model is not on this computer yet: download it first.');
    return join(d, MODEL_16);
  };
  const withModel = (source: VoiceSource, version: () => string, ...own: string[]): VoiceSource =>
    Object.defineProperties(source, {
      version: { enumerable: true, get: version },
      downloads: { enumerable: true, get: () => given(...runtime, kokoroDownload.id, ...(sixteen() ? [kokoro16Download.id] : []), ...own) },
    });
  const english = withModel(englishVoices(hostRunner, unusable, modelPath), () => (sixteen() ? KOKORO_16_VERSION : KOKORO_VERSION));
  english.choice = { label: 'Model', options: MODELS, chosen: model.chosen, choose: model.choose };
  return {
    contributes: [
      contribute(VOICES, english),
      contribute(VOICES, withModel(languagesVoices(modelPath), () => (sixteen() ? `${LANGUAGES_VERSION}+fp16` : LANGUAGES_VERSION), languagesDownload.id)),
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
