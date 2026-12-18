// The spike's input (0812, step 1): a few passages pronounced as Kuraa's Kokoro pronounces them on a computer (misaki,
// then marks.ts's phonemeIds), each run's ids written out with the voice's styles, so that the phone runs what the Mac
// runs; and the Mac's own run of them with onnxruntime-node (the host's), written as the reference the phone's audio and
// durations are held to.
//
//   pnpm exec tsx docs/spikes/read-aloud/kokoro-ios/make-fixture.ts <out dir>
//
// Kokoro's folder: KURAA_KOKORO, else where the host downloads it (~/Library/Caches/kuraa/render-tools/kokoro-…).
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { phonemeIds, wordStarts, MAX_IDS } from '../../../components/voice-kokoro/src/marks.js';
import vocab from '../../../components/voice-kokoro/src/vocab.json' with { type: 'json' };

const kokoro = resolve(import.meta.dirname, '../../../components/voice-kokoro/package.json');
const need = createRequire(kokoro);
const misaki = need('misaki-js') as typeof import('misaki-js');
const ort = need('onnxruntime-node') as typeof import('onnxruntime-node');

const out = resolve(process.argv[2] ?? 'kokoro-fixture');
const cache = join(homedir(), 'Library', 'Caches', 'kuraa', 'render-tools');
const dir = process.env.KURAA_KOKORO ?? join(cache, readdirSync(cache).find((d) => d.startsWith('kokoro-'))!);
const VOICE = 'af_heart';

// The old spike's paragraph (docs/spikes/read-aloud/kokoro/common.mjs), sentence by sentence as the reader makes passages,
// then a short clause (the first sound's wait) and the whole paragraph (a long passage, more than one run).
const SENTENCES = [
  'The archive had been closed for nearly forty years when Margaret finally found the key.',
  'It was tucked inside a battered copy of Middlemarch, between pages two hundred and twelve and two hundred and thirteen, as though someone had wanted it to be found only by a patient reader.',
  'She turned it over in her hand, feeling the cold weight of it, and wondered who had left it there.',
  '"Some doors," her grandmother used to say, "are better left alone, but most of them are simply waiting."',
  'Outside, the rain had softened into a fine grey mist, and the streetlights were beginning to flicker on, one after another, all the way down to the harbour.',
];
const PASSAGES = [
  { name: 'clause', text: 'She turned it over in her hand.' },
  ...SENTENCES.map((text, i) => ({ name: `sentence-${i + 1}`, text })),
  { name: 'paragraph', text: SENTENCES.join(' ') },
];

const json = (f: string) => JSON.parse(readFileSync(join(dir, 'misaki', f), 'utf8')) as unknown;
const weights = readFileSync(join(dir, 'misaki', 'bart-us.bin'));
const floats = new Float32Array(weights.byteLength / 4);
new Uint8Array(floats.buffer).set(weights);
const tokenize = misaki.createTokenizer(json('spacy-tokenizer.json') as never);
const tag = misaki.createTagger(json('tagger.json') as never);
const g2p = misaki.createG2P({ lexicon: new misaki.Lexicon({ gold: json('us_gold.json') as never, silver: json('us_silver.json') as never, british: false }), fallback: misaki.createBart(json('bart-us.json') as never, floats) });
const pronounce = (text: string) => {
  const tokens = tokenize(misaki.normalize(text));
  const tags = tag(tokens.map((t) => t.text));
  return g2p(tokens.map((t, i) => ({ ...t, tag: tags[i] ?? '' }))).tokens;
};

const style = readFileSync(join(dir, 'voices', `${VOICE}.bin`));
const styles = new Float32Array(style.byteLength / 4);
new Uint8Array(styles.buffer).set(style);

mkdirSync(out, { recursive: true });
const session = await ort.InferenceSession.create(join(dir, 'model_fp16.onnx'));
const fixture = { voice: VOICE, maxIds: MAX_IDS, passages: [] as { name: string; text: string; runs: number[][] }[] };
const reference: { name: string; runs: { samples: number; durations: number[]; ms: number; firstWord: number | null }[] }[] = [];
for (const p of PASSAGES) {
  const tokens = pronounce(p.text);
  const runs = phonemeIds(tokens, vocab as Record<string, number>, MAX_IDS);
  fixture.passages.push({ name: p.name, text: p.text, runs: runs.map((r) => r.ids) });
  const said = [];
  for (const run of runs) {
    const n = Math.min(run.ids.length, 509);
    const began = performance.now();
    const o = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...run.ids, 0].map(BigInt)), [1, run.ids.length + 2]),
      style: new ort.Tensor('float32', styles.slice(n * 256, n * 256 + 256), [1, 256]),
      speed: new ort.Tensor('float32', new Float32Array([1]), [1]),
    });
    const ms = performance.now() - began;
    const durations = Array.from(o.durations!.data as Float32Array, Number);
    const starts = wordStarts(run, durations);
    said.push({ samples: (o.waveform!.data as Float32Array).length, durations, ms, firstWord: starts.get(0) ?? null });
  }
  reference.push({ name: p.name, runs: said });
  const secs = said.reduce((s, r) => s + r.samples, 0) / 24_000;
  console.log(`${p.name}: ${runs.length} run(s), ${runs.map((r) => r.ids.length).join('+')} ids, ${secs.toFixed(2)} s said in ${said.reduce((s, r) => s + r.ms, 0).toFixed(0)} ms (Mac, onnxruntime-node)`);
}
writeFileSync(join(out, 'fixture.json'), JSON.stringify(fixture));
writeFileSync(join(out, 'reference.json'), JSON.stringify(reference));
copyFileSync(join(dir, 'voices', `${VOICE}.bin`), join(out, `${VOICE}.bin`));
console.log(`written to ${out}; the model: ${join(dir, 'model_fp16.onnx')}`);
