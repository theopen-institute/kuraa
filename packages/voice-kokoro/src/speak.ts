// Kokoro saying a passage (0254), in the host: misaki's pronunciation of its words (by their part of speech, its
// dictionaries, and its small network for a word they lack), the model run by ONNX Runtime on this computer's CPU, the
// words timed by the frames the model gave each sound (marks.ts). One passage at a time: the reader asks for the next
// while one plays, and a passage said sooner is no use to it.
import { readFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import type { SaidPassage } from '@kuraa-writer/read-aloud/contract';
import { createBart, createG2P, createTagger, createTokenizer, Lexicon, normalize } from 'misaki-js';
import { runtimeDir, runtimeFetched } from './download.js';
import { Espeak, espeakAsk, LANGUAGES } from './espeak.js';
import { MAX_IDS, phonemeIds, placeTokens, SAMPLE_RATE, toPcm, wordMarks, wordStarts, type G2PToken, type Placed } from './marks.js';
import vocab from './vocab.json' with { type: 'json' };

type Ort = typeof import('onnxruntime-node');
type Session = Awaited<ReturnType<Ort['InferenceSession']['create']>>;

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
 * The model's threads: at most four. ONNX Runtime 1.31.1 runs the fp16 model on six or more into NaN for some passages,
 * every sample of them, which were said as silence (on a Mac of 12 cores, by default all of them); on one, two or four
 * it says them. Four take little longer than all.
 */
const THREADS = Math.min(4, availableParallelism());

/** Whether a run came out as no sound at all: any sample not a number. */
const unsound = (wave: Float32Array): boolean => wave.some(Number.isNaN);

const json = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8')) as unknown;

/** What is loaded once from a folder of Kokoro's: the model, misaki by accent, the voices' styles; espeak, for its other languages. */
class Loaded {
  private session: Promise<Session> | null = null;
  /** On one thread: for a run the model gave as NaN on more, which it has not on one. */
  private careful: Promise<Session> | null = null;
  private shared: Promise<{ tokenize: ReturnType<typeof createTokenizer>; tag: ReturnType<typeof createTagger> }> | null = null;
  private readonly accents = new Map<'us' | 'gb', Promise<(text: string) => G2PToken[]>>();
  private readonly styles = new Map<string, Promise<Float32Array>>();
  private espeakRunning: Espeak | null = null;
  constructor(readonly dir: string, public languagesDir: string | null) {}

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

  model(): Promise<Session> {
    this.session ??= onnxRuntime().then((ort) => ort.InferenceSession.create(join(this.dir, 'model_fp16.onnx'), { intraOpNumThreads: THREADS }));
    this.session.catch(() => (this.session = null));
    return this.session;
  }

  /** The model on one thread, loaded only for a run that came out as NaN. */
  carefulModel(): Promise<Session> {
    this.careful ??= onnxRuntime().then((ort) => ort.InferenceSession.create(join(this.dir, 'model_fp16.onnx'), { intraOpNumThreads: 1 }));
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

/** Say `text` with a voice ('af_heart'), from what is in `dir` (and, for another language, `languagesDir`). */
export function speak(dir: string, voice: string, text: string, signal?: AbortSignal, languagesDir: string | null = null): Promise<SaidPassage> {
  if (loaded?.dir !== dir) {
    void loaded?.release();
    loaded = new Loaded(dir, languagesDir);
  } else loaded.languages(languagesDir);
  const l = loaded;
  if (idle) clearTimeout(idle);
  busy++;
  const turn = queue.then(() => {
    signal?.throwIfAborted();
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
  const [session, ort, style, { tokens, placed }] = await Promise.all([l.model(), onnxRuntime(), l.style(voice), words(l, voice, plain)]);
  const waves: Float32Array[] = [];
  const marks: SaidPassage['marks'] = [];
  let offset = 0;
  for (const run of phonemeIds(tokens, vocab as Record<string, number>, MAX_IDS)) {
    const n = Math.min(run.ids.length, 509);
    const feeds = {
      input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...run.ids, 0].map(BigInt)), [1, run.ids.length + 2]),
      style: new ort.Tensor('float32', style.slice(n * 256, n * 256 + 256), [1, 256]),
      speed: new ort.Tensor('float32', new Float32Array([1]), [1]),
    };
    let out = await session.run(feeds);
    // NaN (see THREADS): said again on one thread; a failure, not silence, if that is no better.
    if (unsound(out.waveform!.data as Float32Array)) out = await (await l.carefulModel()).run(feeds);
    const wave = out.waveform!.data as Float32Array;
    if (unsound(wave)) throw new Error('Kokoro gave no sound for this passage.');
    const starts = wordStarts(run, out.durations!.data as Float32Array);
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
