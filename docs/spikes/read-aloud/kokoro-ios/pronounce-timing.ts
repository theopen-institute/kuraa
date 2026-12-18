// How long misaki-js takes to load and to pronounce, as the phone's host would run it: under V8 without its JIT (Bare
// on iOS has none), tried here as node --jitless. Whether the host can pronounce for the app's Rust renderer (0812).
//   NODE_OPTIONS=--jitless pnpm exec tsx docs/spikes/read-aloud/kokoro-ios/pronounce-timing.ts
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const need = createRequire(resolve(import.meta.dirname, '../../../components/voice-kokoro/package.json'));
const misaki = need('misaki-js') as typeof import('misaki-js');
const cache = join(homedir(), 'Library', 'Caches', 'kuraa', 'render-tools');
const dir = process.env.KURAA_KOKORO ?? join(cache, readdirSync(cache).find((d) => d.startsWith('kokoro-'))!);
const jitless = process.execArgv.includes('--jitless') || (process.env.NODE_OPTIONS ?? '').includes('--jitless');

const t0 = performance.now();
const json = (f: string) => JSON.parse(readFileSync(join(dir, 'misaki', f), 'utf8')) as never;
const weights = readFileSync(join(dir, 'misaki', 'bart-us.bin'));
const floats = new Float32Array(weights.byteLength / 4);
new Uint8Array(floats.buffer).set(weights);
const tokenize = misaki.createTokenizer(json('spacy-tokenizer.json'));
const tag = misaki.createTagger(json('tagger.json'));
const bart = misaki.createBart(json('bart-us.json'), floats);
const g2p = misaki.createG2P({ lexicon: new misaki.Lexicon({ gold: json('us_gold.json'), silver: json('us_silver.json'), british: false }), fallback: bart });
const loaded = performance.now() - t0;
const pronounce = (text: string) => {
  const tokens = tokenize(misaki.normalize(text));
  const tags = tag(tokens.map((t) => t.text));
  return g2p(tokens.map((t, i) => ({ ...t, tag: tags[i] ?? '' }))).tokens;
};

// Prose, and words no dictionary has (misaki's network says those).
const prose = 'The archive had been closed for nearly forty years when Margaret finally found the key. It was tucked inside a battered copy of Middlemarch, between pages two hundred and twelve and two hundred and thirteen, as though someone had wanted it to be found only by a patient reader. She turned it over in her hand, feeling the cold weight of it, and wondered who had left it there.';
const rare = 'Okafor and Thistlewaite met Brzezinski at the Quillfeather symposium on glossolalic phenomenology in Vrandeville.';
const time = (text: string, times: number) => {
  pronounce(text);
  const t = performance.now();
  for (let i = 0; i < times; i++) pronounce(text);
  return (performance.now() - t) / times;
};
const words = (s: string) => s.split(/\s+/).length;
const p = time(prose, 5);
const r = time(rare, 5);
console.log(JSON.stringify({
  jitless,
  load_ms: Math.round(loaded),
  prose: { words: words(prose), ms: Math.round(p), ms_per_word: +(p / words(prose)).toFixed(2) },
  rare: { words: words(rare), ms: Math.round(r), ms_per_word: +(r / words(rare)).toFixed(2) },
  heap_mb: Math.round(process.memoryUsage().heapUsed / 1048576),
  rss_mb: Math.round(process.memoryUsage().rss / 1048576),
}));
