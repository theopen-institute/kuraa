// Shared setup: the model cache lives in the session scratchpad, never in the repo.
import { env } from "@huggingface/transformers";
import fs from "node:fs";
import path from "node:path";

export const SCRATCH =
  process.env.KOKORO_SCRATCH ??
  "/private/tmp/claude-502/-Users-petergraif-kuraa/971befd6-1b2a-434f-9dcb-73cfc2ccb428/scratchpad/kokoro";
export const CACHE = path.join(SCRATCH, "hf-cache");
export const OUT = path.join(SCRATCH, "out");
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
env.cacheDir = CACHE;
env.allowLocalModels = false;

export const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

// ~120 words, five sentences of mixed length, with a number, a name and a quotation.
export const PARAGRAPH =
  "The archive had been closed for nearly forty years when Margaret finally found the key. " +
  "It was tucked inside a battered copy of Middlemarch, between pages two hundred and twelve and two hundred and thirteen, as though someone had wanted it to be found only by a patient reader. " +
  "She turned it over in her hand, feeling the cold weight of it, and wondered who had left it there. " +
  "\"Some doors,\" her grandmother used to say, \"are better left alone, but most of them are simply waiting.\" " +
  "Outside, the rain had softened into a fine grey mist, and the streetlights were beginning to flicker on, one after another, all the way down to the harbour.";

export function words(s) {
  return s.trim().split(/\s+/).length;
}

export function mb(n) {
  return Math.round(n / 1024 / 1024);
}

export function dirSize(p) {
  if (!fs.existsSync(p)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name);
    total += e.isDirectory() ? dirSize(q) : fs.statSync(q).size;
  }
  return total;
}

// Writes mono float32 PCM as 16-bit WAV.
export function writeWav(file, samples, rate = 24000) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
}
