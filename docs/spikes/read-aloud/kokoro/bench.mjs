// One dtype, one voice, in a process of its own (so memory is its own):
//   node bench.mjs <dtype> [voice] [--repo plain|timestamped]
// Measures load time, memory, time to first audio (first sentence) and the realtime factor over
// PARAGRAPH, writes the WAV and a JSON with each sentence's phonemes and per-token durations.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { MODEL_ID, OUT, CACHE, PARAGRAPH, words, mb, writeWav } from "./common.mjs";
import { KokoroTTS, TextSplitterStream } from "kokoro-js";

const dtype = process.argv[2] ?? "q8";
const voice = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : "af_heart";
const repo = process.argv.includes("plain") ? MODEL_ID : MODEL_ID + "-timestamped";
const FILES = { fp32: "model.onnx", fp16: "model_fp16.onnx", q8: "model_quantized.onnx", q8f16: "model_q8f16.onnx", q4: "model_q4.onnx", q4f16: "model_q4f16.onnx", uint8: "model_uint8.onnx" };

let peak = 0;
const sample = () => (peak = Math.max(peak, process.memoryUsage().rss));
const timer = setInterval(sample, 20);

const rss0 = process.memoryUsage().rss;
let t = performance.now();
const tts = await KokoroTTS.from_pretrained(repo, { dtype, device: "cpu" });
const loadMs = performance.now() - t;
sample();
const rssLoaded = process.memoryUsage().rss;

// Keep the ONNX outputs (kokoro-js keeps only the waveform).
let last;
const orig = tts.model._call.bind(tts.model);
tts.model._call = async (inputs) => (last = { inputs, out: await orig(inputs) }).out;

// kokoro-js's stream(string) never closes its splitter, so the last sentence never comes out:
// give it a splitter we close ourselves.
const splitter = new TextSplitterStream();
splitter.push(PARAGRAPH);
splitter.close();

const sentences = [];
const chunks = [];
let synthMs = 0;
let firstAudioMs = null;
t = performance.now();
let tSent = t;
for await (const { text, phonemes, audio } of tts.stream(splitter, { voice })) {
  const now = performance.now();
  if (firstAudioMs === null) firstAudioMs = now - t;
  const ms = now - tSent;
  synthMs += ms;
  const samples = audio.audio;
  sentences.push({
    text,
    phonemes,
    ids: Array.from(last.inputs.input_ids.data, Number),
    durations: last.out.durations ? Array.from(last.out.durations.data, Number) : null,
    samples: samples.length,
    synthMs: Math.round(ms),
  });
  chunks.push(samples);
  tSent = performance.now();
}
clearInterval(timer);
sample();

const total = chunks.reduce((n, c) => n + c.length, 0);
const all = new Float32Array(total);
let off = 0;
for (const c of chunks) (all.set(c, off), (off += c.length));
const audioSec = total / 24000;
const tag = `kokoro-${dtype}-${voice}`;
writeWav(path.join(OUT, `${tag}.wav`), all);
fs.writeFileSync(path.join(OUT, `${tag}.json`), JSON.stringify({ dtype, voice, sentences }, null, 1));

const file = path.join(CACHE, repo, "onnx", FILES[dtype]);
const result = {
  dtype,
  voice,
  repo,
  modelMB: fs.existsSync(file) ? +(fs.statSync(file).size / 1e6).toFixed(1) : null,
  loadMs: Math.round(loadMs),
  rssBeforeMB: mb(rss0),
  rssLoadedMB: mb(rssLoaded),
  rssPeakMB: mb(peak),
  words: words(PARAGRAPH),
  sentences: sentences.length,
  firstSentenceWords: words(sentences[0].text),
  firstAudioMs: Math.round(firstAudioMs),
  synthMs: Math.round(synthMs),
  audioSec: +audioSec.toFixed(2),
  rtf: +(synthMs / 1000 / audioSec).toFixed(3),
  perSentenceMs: sentences.map((s) => s.synthMs),
  cpus: os.cpus().length,
};
console.log(JSON.stringify(result));
fs.appendFileSync(path.join(OUT, "bench.jsonl"), JSON.stringify(result) + "\n");
