// Kokoro saying a passage (0254), in the host: misaki's pronunciation of its words (by their part of speech, its
// dictionaries, and its small network for a word they lack), the model run by ONNX Runtime on this computer's CPU, the
// words timed by the frames the model gave each sound (marks.ts). One passage at a time: the reader asks for the next
// while one plays, and a passage said sooner is no use to it.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SaidPassage } from '@kuraa/run-kit';
import { createBart, createG2P, createTagger, createTokenizer, Lexicon, normalize } from 'misaki-js';
import { MAX_IDS, phonemeIds, placeTokens, SAMPLE_RATE, toPcm, wordMarks, wordStarts, type G2PToken } from './marks.js';
import vocab from './vocab.json' with { type: 'json' };

type Ort = typeof import('onnxruntime-node');
type Session = Awaited<ReturnType<Ort['InferenceSession']['create']>>;

let ortLoading: Promise<Ort> | null = null;
/** ONNX Runtime, loaded when first wanted: its native library is large, and not every host speaks. */
export function onnxRuntime(): Promise<Ort> {
  ortLoading ??= import('onnxruntime-node').then((m) => ((m as { default?: Ort }).default?.InferenceSession ? (m as { default: Ort }).default : m));
  ortLoading.catch(() => (ortLoading = null));
  return ortLoading;
}

const json = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8')) as unknown;

/** What is loaded once from a folder of Kokoro's: the model, misaki by accent, the voices' styles. */
class Loaded {
  private session: Promise<Session> | null = null;
  private shared: Promise<{ tokenize: ReturnType<typeof createTokenizer>; tag: ReturnType<typeof createTagger> }> | null = null;
  private readonly accents = new Map<'us' | 'gb', Promise<(text: string) => G2PToken[]>>();
  private readonly styles = new Map<string, Promise<Float32Array>>();
  constructor(readonly dir: string) {}

  /** Let the model go (its memory the runtime's), and what misaki loaded. */
  async release(): Promise<void> {
    const s = this.session;
    this.session = null;
    this.shared = null;
    this.accents.clear();
    this.styles.clear();
    await s?.then((x) => x.release()).catch(() => undefined);
  }

  model(): Promise<Session> {
    this.session ??= onnxRuntime().then((ort) => ort.InferenceSession.create(join(this.dir, 'model_fp16.onnx')));
    this.session.catch(() => (this.session = null));
    return this.session;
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
      s = readFile(join(this.dir, 'voices', `${voice}.bin`)).then((b) => {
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

/** Say `text` with a voice ('af_heart'), from what is in `dir`. */
export function speak(dir: string, voice: string, text: string, signal?: AbortSignal): Promise<SaidPassage> {
  if (loaded?.dir !== dir) loaded = new Loaded(dir);
  const l = loaded;
  if (idle) clearTimeout(idle);
  const turn = queue.then(() => {
    signal?.throwIfAborted();
    return said(l, voice, text);
  });
  queue = turn.catch(() => undefined).finally(() => {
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

async function said(l: Loaded, voice: string, text: string): Promise<SaidPassage> {
  const [session, ort, pronounce, style] = await Promise.all([l.model(), onnxRuntime(), l.pronounce(voice.startsWith('b') ? 'gb' : 'us'), l.style(voice)]);
  // Line breaks (a block's end) as spaces, of the same length: the places found stay the passage's.
  const plain = text.replace(/\s/g, ' ');
  const tokens = pronounce(plain);
  const placed = placeTokens(plain, tokens);
  const waves: Float32Array[] = [];
  const marks: SaidPassage['marks'] = [];
  let offset = 0;
  for (const run of phonemeIds(tokens, vocab as Record<string, number>, MAX_IDS)) {
    const n = Math.min(run.ids.length, 509);
    const out = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...run.ids, 0].map(BigInt)), [1, run.ids.length + 2]),
      style: new ort.Tensor('float32', style.slice(n * 256, n * 256 + 256), [1, 256]),
      speed: new ort.Tensor('float32', new Float32Array([1]), [1]),
    });
    const wave = out.waveform!.data as Float32Array;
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
