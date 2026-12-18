// Kokoro saying a passage (0254), in the host: misaki's pronunciation of its words (by their part of speech, its
// dictionaries, and its small network for a word they lack), the model run by ONNX Runtime on this computer's CPU (in
// the host, onnxruntime-node; on an iPhone, by the app, its `platform.onnx`: 0812), the words timed by the frames the
// model gave each sound (marks.ts). One passage at a time: the reader asks for the next while one plays, and a passage
// said sooner is no use to it.
import { readFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import type { OnnxService } from '@kuraa-writer/platform-kit';
import type { SaidPassage } from '@kuraa-writer/read-aloud/contract';
import { createBart, createG2P, createTagger, createTokenizer, Lexicon, normalize } from 'misaki-js';
import { MODEL, runtimeDir, runtimeFetched } from './download.js';
import { Espeak, espeakAsk, LANGUAGES } from './espeak.js';
import { MAX_IDS, phonemeIds, placeTokens, SAMPLE_RATE, toPcm, wordMarks, wordStarts, type G2PToken, type Placed } from './marks.js';
import vocab from './vocab.json' with { type: 'json' };

type Ort = typeof import('onnxruntime-node');

/** Where the desktop app's bundle of onnxruntime-node looks for its binding (stage.mjs's patch of its binding.js, 0271). */
const RUNTIME_DIR = Symbol.for('kuraa.onnxruntime.dir');

let ortLoading: Promise<Ort> | null = null;
/**
 * ONNX Runtime, loaded when first wanted: its native library is large, and not every host speaks. Where the host
 * fetches it (the desktop app, 0271), from where it was fetched, and not before it has been.
 */
export function onnxRuntime(): Promise<Ort> {
  if (!ortLoading && runtimeFetched()) {
    const dir = runtimeDir();
    if (!dir) return Promise.reject(new Error('ONNX Runtime is not on this computer yet: download Kokoro first.'));
    (globalThis as Record<symbol, unknown>)[RUNTIME_DIR] = dir;
  }
  ortLoading ??= import('onnxruntime-node').then((m) => ((m as { default?: Ort }).default?.InferenceSession ? (m as { default: Ort }).default : m));
  ortLoading.catch(() => (ortLoading = null));
  return ortLoading;
}

/**
 * The model's threads: four, or two where there are fewer cores. ONNX Runtime 1.31.1 runs Kokoro's models into NaN for
 * some passages, every sample of them, which were said as silence, by the number of threads: q8f16 on one for a fifth
 * of 300 sentences, on two or four for none (fp16, which a computer ran before 0812, on four for a tenth, on six or more
 * for more). Four take little longer than all.
 */
const THREADS = availableParallelism() >= 4 ? 4 : 2;

/** Whether a run came out as no sound at all: any sample not a number. */
const unsound = (wave: Float32Array): boolean => wave.some(Number.isNaN);

/** The model loaded, run on a run of sounds (their ids, Kokoro's ends about them) with a voice's style for their number. */
export interface Model {
  run(ids: number[], style: Float32Array): Promise<{ wave: Float32Array; durations: Float32Array }>;
  release(): Promise<void>;
}

/**
 * What runs the model: how it loads it on so many threads; on how many it runs it, and on how many again a run it gave
 * as NaN (silence), which the model, partly in 16-bit floats, gives for some passages on some numbers of threads.
 */
export interface Runner {
  threads: number;
  careful: number;
  open(path: string, threads: number): Promise<Model>;
}

/** The model's inputs, as Kokoro's export names them: the sounds' ids between its ends, the voice's style, the speed. */
const inputs = (ids: number[], style: Float32Array) => ({
  input_ids: { dims: [1, ids.length + 2], data: BigInt64Array.from([0, ...ids, 0].map(BigInt)) },
  style: { dims: [1, 256], data: style },
  speed: { dims: [1], data: new Float32Array([1]) },
});

/** ONNX Runtime in the host (onnxruntime-node): q8f16 on four threads (see THREADS), a run given as NaN said again on two. */
export const hostRunner: Runner = {
  threads: THREADS,
  careful: THREADS === 4 ? 2 : 4,
  async open(path, threads) {
    const ort = await onnxRuntime();
    const session = await ort.InferenceSession.create(path, { intraOpNumThreads: threads });
    return {
      async run(ids, style) {
        const i = inputs(ids, style);
        const out = await session.run({
          input_ids: new ort.Tensor('int64', i.input_ids.data, i.input_ids.dims),
          style: new ort.Tensor('float32', i.style.data, i.style.dims),
          speed: new ort.Tensor('float32', i.speed.data, i.speed.dims),
        });
        return { wave: out.waveform!.data as Float32Array, durations: out.durations!.data as Float32Array };
      },
      release: () => session.release(),
    };
  },
};

/**
 * The device's app (0812: `platform.onnx`, an iPhone's ONNX Runtime in its Rust): q8f16 on two threads, paced by the app
 * while the phone is locked (iOS ends an app in the background that takes more than 80% of a core for a minute). On
 * one, ONNX Runtime 1.31.1 gave 62 of 300 sentences of the wiki as NaN; on two and on four, none (nan-survey.ts, on a
 * Mac's cores, as an iPhone's are ARM's too). A run given as NaN said again on four.
 */
export function deviceRunner(onnx: OnnxService): Runner {
  return {
    threads: 2,
    careful: 4,
    async open(path, threads) {
      const model = await onnx.open(path, { threads });
      return {
        async run(ids, style) {
          const i = inputs(ids, style);
          const [wave, durations] = await onnx.run(
            model,
            [
              { name: 'input_ids', type: 'int64', ...i.input_ids },
              { name: 'style', type: 'float32', ...i.style },
              { name: 'speed', type: 'float32', ...i.speed },
            ],
            ['waveform', 'durations'],
          );
          if (wave?.type !== 'float32' || durations?.type !== 'float32') throw new Error('The app gave Kokoro’s model back otherwise than it says.');
          return { wave: wave.data, durations: durations.data };
        },
        release: () => onnx.close(model),
      };
    },
  };
}

const json = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8')) as unknown;

/** What is loaded once from a folder of Kokoro's: the model, misaki by accent, the voices' styles; espeak, for its other languages. */
class Loaded {
  private session: Promise<Model> | null = null;
  /** On another number of threads: for a run the model gave as NaN. */
  private careful: Promise<Model> | null = null;
  private shared: Promise<{ tokenize: ReturnType<typeof createTokenizer>; tag: ReturnType<typeof createTagger> }> | null = null;
  private readonly accents = new Map<'us' | 'gb', Promise<(text: string) => G2PToken[]>>();
  private readonly styles = new Map<string, Promise<Float32Array>>();
  private espeakRunning: Espeak | null = null;
  /** The model file run: the 8-bit in Kokoro's folder, unless another is chosen (0881). */
  private modelPath: string;
  constructor(readonly dir: string, public languagesDir: string | null, readonly runner: Runner) {
    this.modelPath = join(dir, MODEL);
  }

  /** The model file to run from now on: one loaded let go of where it is another. Between passages (speak's queue). */
  use(modelPath: string): void {
    if (modelPath === this.modelPath) return;
    this.modelPath = modelPath;
    const s = this.session;
    const c = this.careful;
    this.session = null;
    this.careful = null;
    void s?.then((x) => x.release()).catch(() => undefined);
    void c?.then((x) => x.release()).catch(() => undefined);
  }

  /** Its other languages where they are now (fetched since, or removed), the model kept. */
  languages(dir: string | null): void {
    if (dir === this.languagesDir) return;
    this.languagesDir = dir;
    this.espeakRunning?.stop();
    this.espeakRunning = null;
    for (const v of [...this.styles.keys()]) if (!v.startsWith('a') && !v.startsWith('b')) this.styles.delete(v);
  }

  /** Let the model go (its memory the runtime's), what misaki loaded, and espeak. */
  async release(): Promise<void> {
    const s = this.session;
    const c = this.careful;
    this.session = null;
    this.careful = null;
    this.shared = null;
    this.accents.clear();
    this.styles.clear();
    this.espeakRunning?.stop();
    this.espeakRunning = null;
    await s?.then((x) => x.release()).catch(() => undefined);
    await c?.then((x) => x.release()).catch(() => undefined);
  }

  /** espeak, for a voice of another language: where its download is. */
  espeak(): Espeak {
    if (!this.languagesDir) throw new Error('Kokoro’s other languages are not on this computer yet: download them first.');
    this.espeakRunning ??= new Espeak(this.languagesDir);
    return this.espeakRunning;
  }

  model(): Promise<Model> {
    this.session ??= this.runner.open(this.modelPath, this.runner.threads);
    this.session.catch(() => (this.session = null));
    return this.session;
  }

  /** The model on its careful number of threads, loaded only for a run that came out as NaN. */
  carefulModel(): Promise<Model> {
    this.careful ??= this.runner.open(this.modelPath, this.runner.careful);
    this.careful.catch(() => (this.careful = null));
    return this.careful;
  }

  /** misaki for an accent: text to its words, each with its phonemes. */
  pronounce(accent: 'us' | 'gb'): Promise<(text: string) => G2PToken[]> {
    let p = this.accents.get(accent);
    if (p) return p;
    const m = join(this.dir, 'misaki');
    this.shared ??= Promise.all([json(join(m, 'spacy-tokenizer.json')), json(join(m, 'tagger.json'))]).then(([rules, model]) => ({ tokenize: createTokenizer(rules), tag: createTagger(model) }));
    p = Promise.all([this.shared, json(join(m, `${accent}_gold.json`)), json(join(m, `${accent}_silver.json`)), json(join(m, `bart-${accent}.json`)), readFile(join(m, `bart-${accent}.bin`))]).then(
      ([{ tokenize, tag }, gold, silver, manifest, weights]) => {
        const floats = new Float32Array(weights.byteLength / 4);
        new Uint8Array(floats.buffer).set(weights);
        const g2p = createG2P({ lexicon: new Lexicon({ gold, silver, british: accent === 'gb' }), fallback: createBart(manifest, floats) });
        return (text: string) => {
          const tokens = tokenize(normalize(text));
          const tags = tag(tokens.map((t) => t.text));
          return g2p(tokens.map((t, i) => ({ ...t, tag: tags[i] ?? '' }))).tokens;
        };
      },
    );
    p.catch(() => this.accents.delete(accent));
    this.accents.set(accent, p);
    return p;
  }

  /** A voice's styles: one of 256 numbers for each length of input, up to 510. */
  style(voice: string): Promise<Float32Array> {
    let s = this.styles.get(voice);
    if (!s) {
      // An English voice's in Kokoro's folder; another language's in that download's.
      const english = voice.startsWith('a') || voice.startsWith('b');
      const from = english ? this.dir : this.languagesDir;
      if (!from) return Promise.reject(new Error('Kokoro’s other languages are not on this computer yet: download them first.'));
      s = readFile(join(from, 'voices', `${voice}.bin`)).then((b) => {
        const f = new Float32Array(b.byteLength / 4);
        new Uint8Array(f.buffer).set(b);
        return f;
      });
      s.catch(() => this.styles.delete(voice));
      this.styles.set(voice, s);
    }
    return s;
  }
}

let loaded: Loaded | null = null;
let queue: Promise<unknown> = Promise.resolve();
/** Let go of after this long unused: the model holds some 450 MB, and the host runs all day. */
const IDLE_MS = 10 * 60_000;
let idle: ReturnType<typeof setTimeout> | null = null;
/** Passages being said, or waiting their turn. */
let busy = 0;

/** Memory short (0401): the model let go of now, if nothing is being said; loaded again for the next passage. */
export function letGo(): void {
  if (busy || !loaded) return;
  if (idle) clearTimeout(idle);
  idle = null;
  const l = loaded;
  loaded = null;
  void l.release();
}

/**
 * Say `text` with a voice ('af_heart'), from what is in `dir` (and, for another language, `languagesDir`), the model run
 * by `runner`: the 8-bit in `dir`, or the file `modelPath` names (0881: the 16-bit, fetched on its own).
 */
export function speak(dir: string, voice: string, text: string, signal?: AbortSignal, languagesDir: string | null = null, runner: Runner = hostRunner, modelPath: string = join(dir, MODEL)): Promise<SaidPassage> {
  if (loaded?.dir !== dir || loaded.runner !== runner) {
    void loaded?.release();
    loaded = new Loaded(dir, languagesDir, runner);
  } else loaded.languages(languagesDir);
  const l = loaded;
  if (idle) clearTimeout(idle);
  busy++;
  const turn = queue.then(() => {
    signal?.throwIfAborted();
    l.use(modelPath);
    return said(l, voice, text);
  });
  queue = turn.catch(() => undefined).finally(() => {
    busy--;
    if (idle) clearTimeout(idle);
    idle = setTimeout(() => {
      if (loaded !== l) return;
      loaded = null;
      void l.release();
    }, IDLE_MS);
    idle.unref?.();
  });
  return turn;
}

/** A passage's words and their places in it: by misaki in English, by espeak in another language. */
async function words(l: Loaded, voice: string, plain: string): Promise<{ tokens: G2PToken[]; placed: (Placed | null)[] }> {
  const other = LANGUAGES[voice[0]!];
  if (!other) {
    const tokens = (await l.pronounce(voice.startsWith('b') ? 'gb' : 'us'))(plain);
    return { tokens, placed: placeTokens(plain, tokens) };
  }
  const ask = espeakAsk(plain);
  const espeak = l.espeak();
  let lines = (await espeak.pronounce(other.espeak, ask.items)).filter(Boolean);
  // An item espeak broke in two (a number written with a comma): each asked alone.
  if (lines.length !== ask.items.length) lines = await Promise.all(ask.items.map(async (item) => (await espeak.pronounce(other.espeak, [item])).filter(Boolean).join(' ')));
  return ask.read(lines);
}

async function said(l: Loaded, voice: string, text: string): Promise<SaidPassage> {
  // Line breaks (a block's end) as spaces, of the same length: the places found stay the passage's.
  const plain = text.replace(/\s/g, ' ');
  const [model, style, { tokens, placed }] = await Promise.all([l.model(), l.style(voice), words(l, voice, plain)]);
  const waves: Float32Array[] = [];
  const marks: SaidPassage['marks'] = [];
  let offset = 0;
  for (const run of phonemeIds(tokens, vocab as Record<string, number>, MAX_IDS)) {
    const n = Math.min(run.ids.length, 509);
    const styled = style.slice(n * 256, n * 256 + 256);
    let out = await model.run(run.ids, styled);
    // NaN (see THREADS): said again on the runner's careful number of threads; a failure, not silence, if that is no better.
    if (unsound(out.wave)) out = await (await l.carefulModel()).run(run.ids, styled);
    const { wave } = out;
    if (unsound(wave)) throw new Error('Kokoro gave no sound for this passage.');
    const starts = wordStarts(run, out.durations);
    for (const [k, at] of starts) starts.set(k, at + offset / SAMPLE_RATE);
    // A word whose sounds were cut across two runs is marked from the first.
    const before = new Set(marks.map((m) => `${m.from}`));
    for (const m of wordMarks(tokens, placed, starts)) if (!before.has(`${m.from}`)) marks.push(m);
    waves.push(wave);
    offset += wave.length;
  }
  const all = new Float32Array(offset);
  let at = 0;
  for (const w of waves) {
    all.set(w, at);
    at += w.length;
  }
  marks.sort((a, b) => a.at - b.at);
  return { sampleRate: SAMPLE_RATE, pcm: toPcm(all), marks };
}
