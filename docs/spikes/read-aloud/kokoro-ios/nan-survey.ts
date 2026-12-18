// How often Kokoro's models give a run as NaN (silence), by model and threads, over many sentences of prose (the wiki's
// pages): the spike found fp16 silent for some passages on six threads or more, and q8f16 for one on one thread. Each
// sentence pronounced as the reader does (misaki-js, marks.ts's runs), run by onnxruntime-node (ONNX Runtime 1.31.1).
//   pnpm exec tsx docs/spikes/read-aloud/kokoro-ios/nan-survey.ts <Kokoro's folder, with the models beside> <how many sentences> <model:threads>...
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { phonemeIds, MAX_IDS } from '../../../components/voice-kokoro/src/marks.js';
import vocab from '../../../components/voice-kokoro/src/vocab.json' with { type: 'json' };

const need = createRequire(resolve(import.meta.dirname, '../../../components/voice-kokoro/package.json'));
const misaki = need('misaki-js') as typeof import('misaki-js');
const ort = need('onnxruntime-node') as typeof import('onnxruntime-node');
const [dirArg, countArg, ...configs] = process.argv.slice(2);
const dir = resolve(dirArg!);
const count = Number(countArg ?? 100);

const json = (f: string) => JSON.parse(readFileSync(join(dir, 'misaki', f), 'utf8')) as never;
const weights = readFileSync(join(dir, 'misaki', 'bart-us.bin'));
const floats = new Float32Array(weights.byteLength / 4);
new Uint8Array(floats.buffer).set(weights);
const tokenize = misaki.createTokenizer(json('spacy-tokenizer.json'));
const tag = misaki.createTagger(json('tagger.json'));
const g2p = misaki.createG2P({ lexicon: new misaki.Lexicon({ gold: json('us_gold.json'), silver: json('us_silver.json'), british: false }), fallback: misaki.createBart(json('bart-us.json'), floats) });
const pronounce = (text: string) => {
  const tokens = tokenize(misaki.normalize(text));
  const tags = tag(tokens.map((t) => t.text));
  return g2p(tokens.map((t, i) => ({ ...t, tag: tags[i] ?? '' }))).tokens;
};
const style = readFileSync(join(dir, 'voices', 'af_heart.bin'));
const styles = new Float32Array(style.buffer, style.byteOffset, style.byteLength / 4);

// Prose from the wiki: lines of text, markup taken away, cut into sentences of four words or more.
const wiki = resolve(import.meta.dirname, '../../../docs/wiki');
const sentences: string[] = [];
for (const f of readdirSync(wiki).filter((n) => n.endsWith('.md')).sort()) {
  for (const line of readFileSync(join(wiki, f), 'utf8').split('\n')) {
    if (/^\s*(#|\||```|<|!\[)/.test(line)) continue;
    const plain = line.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>]/g, '').replace(/^\s*[-\d.]+\s+/, '').trim();
    for (const s of plain.split(/(?<=[.!?])\s+/)) if (s.split(/\s+/).length >= 4) sentences.push(s);
  }
}
const chosen = sentences.slice(0, count);
const runs = chosen.map((s) => phonemeIds(pronounce(s) as never, vocab as Record<string, number>, MAX_IDS).map((r) => r.ids));

const report: Record<string, { runs: number; nan: number; silent: number[]; ms: number }> = {};
for (const config of configs) {
  const [model, threads] = config.split(':');
  const session = await ort.InferenceSession.create(join(dir, model!), { intraOpNumThreads: Number(threads) || 1 });
  const r = { runs: 0, nan: 0, silent: [] as number[], ms: 0 };
  const began = performance.now();
  for (const [i, sentence] of runs.entries()) {
    for (const ids of sentence) {
      const n = Math.min(ids.length, 509);
      const o = await session.run({
        input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0].map(BigInt)), [1, ids.length + 2]),
        style: new ort.Tensor('float32', styles.slice(n * 256, n * 256 + 256), [1, 256]),
        speed: new ort.Tensor('float32', new Float32Array([1]), [1]),
      });
      r.runs++;
      if ((o.waveform!.data as Float32Array).some(Number.isNaN)) {
        r.nan++;
        r.silent.push(i);
      }
    }
  }
  r.ms = Math.round(performance.now() - began);
  report[config] = r;
  await session.release();
  console.log(`${config}: ${r.nan} of ${r.runs} runs NaN, sentences ${JSON.stringify(r.silent)} (${r.ms} ms)`);
}
