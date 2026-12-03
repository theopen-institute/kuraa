// An independent reference for word times: Whisper's word timestamps (cross-attention DTW) on the
// WAV Kokoro wrote.   node whisper.mjs <tag>   (reads out/<tag>.wav, writes out/<tag>.whisper.json)
import fs from "node:fs";
import path from "node:path";
import { OUT } from "./common.mjs";
import { pipeline } from "@huggingface/transformers";

const tag = process.argv[2] ?? "kokoro-fp32-af_heart";
const wav = fs.readFileSync(path.join(OUT, `${tag}.wav`));
const pcm = new Float32Array((wav.length - 44) / 2);
for (let i = 0; i < pcm.length; i++) pcm[i] = wav.readInt16LE(44 + i * 2) / 32768;
// Whisper wants 16 kHz: linear resampling from 24 kHz is good enough for timing.
const n = Math.floor((pcm.length * 16000) / 24000);
const pcm16 = new Float32Array(n);
for (let i = 0; i < n; i++) {
  const x = (i * 24000) / 16000, j = Math.floor(x), f = x - j;
  pcm16[i] = pcm[j] * (1 - f) + (pcm[j + 1] ?? 0) * f;
}
const asr = await pipeline("automatic-speech-recognition", "onnx-community/whisper-base.en_timestamped", { dtype: "fp32", device: "cpu" });
const out = await asr(pcm16, { return_timestamps: "word", chunk_length_s: 30, stride_length_s: 5 });
fs.writeFileSync(path.join(OUT, `${tag}.whisper.json`), JSON.stringify(out, null, 1));
console.log(out.text);
console.log(out.chunks.length, "words");
