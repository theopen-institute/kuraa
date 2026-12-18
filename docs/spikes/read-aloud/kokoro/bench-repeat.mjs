// Medians over repeats, as the machine is shared and single runs vary by ±50%:
//   node bench-repeat.mjs <dtype> [reps=3]
// After one warm-up: the paragraph sentence by sentence (RTF), a short clause (warm time to first audio).
import { MODEL_ID, PARAGRAPH, mb } from "./common.mjs";
import { KokoroTTS, TextSplitterStream } from "kokoro-js";

const dtype = process.argv[2] ?? "fp32";
const reps = +(process.argv[3] ?? 3);
const tts = await KokoroTTS.from_pretrained(MODEL_ID + "-timestamped", { dtype, device: "cpu" });
const clause = "The archive had been closed for nearly forty years,";
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

let peak = 0;
const timer = setInterval(() => (peak = Math.max(peak, process.memoryUsage().rss)), 20);

const t0 = performance.now();
await tts.generate(clause, { voice: "af_heart" });
const cold = performance.now() - t0;

const rtfs = [], clauses = [];
for (let r = 0; r < reps; r++) {
  const splitter = new TextSplitterStream();
  splitter.push(PARAGRAPH);
  splitter.close();
  let samples = 0;
  const t = performance.now();
  for await (const { audio } of tts.stream(splitter, { voice: "af_heart" })) samples += audio.audio.length;
  rtfs.push((performance.now() - t) / 1000 / (samples / 24000));
  const tc = performance.now();
  await tts.generate(clause, { voice: "af_heart" });
  clauses.push(performance.now() - tc);
}
clearInterval(timer);
console.log(JSON.stringify({ dtype, reps, coldClauseMs: Math.round(cold), warmClauseMsMedian: Math.round(median(clauses)), rtfMedian: +median(rtfs).toFixed(3), rtfs: rtfs.map((x) => +x.toFixed(3)), rssPeakMB: mb(peak) }));
