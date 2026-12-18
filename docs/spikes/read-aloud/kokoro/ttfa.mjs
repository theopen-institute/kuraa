// Time to first audio when the first chunk is kept short (a clause, not the whole sentence),
// cold (first inference after load) and warm.   node ttfa.mjs <dtype>
import { MODEL_ID } from "./common.mjs";
import { KokoroTTS } from "kokoro-js";

const dtype = process.argv[2] ?? "fp32";
let t = performance.now();
const tts = await KokoroTTS.from_pretrained(MODEL_ID + "-timestamped", { dtype, device: "cpu" });
const load = performance.now() - t;
const clause = "The archive had been closed for nearly forty years,";
const sentence = "The archive had been closed for nearly forty years when Margaret finally found the key.";
const run = async (text) => {
  const t0 = performance.now();
  const a = await tts.generate(text, { voice: "af_heart" });
  return { ms: Math.round(performance.now() - t0), audioSec: +(a.audio.length / 24000).toFixed(2) };
};
const r = { dtype, loadMs: Math.round(load), clauseCold: await run(clause), clauseWarm: await run(clause), sentenceWarm: await run(sentence) };
console.log(JSON.stringify(r));
