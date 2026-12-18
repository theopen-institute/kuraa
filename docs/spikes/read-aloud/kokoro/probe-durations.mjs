// What do the timestamped export's durations look like? Per token, frames of how many samples?
import { MODEL_ID } from "./common.mjs";
import { KokoroTTS } from "kokoro-js";

const tts = await KokoroTTS.from_pretrained(MODEL_ID + "-timestamped", { dtype: "q8", device: "cpu" });
let last;
const orig = tts.model._call.bind(tts.model);
tts.model._call = async (inputs) => (last = { inputs, out: await orig(inputs) }).out;

for await (const { text, phonemes, audio } of tts.stream("Hello there, world. How are you today?", { voice: "af_heart" })) {
  const ids = Array.from(last.inputs.input_ids.data, Number);
  const d = last.out.durations;
  console.log({ text, phonemes, nTokens: ids.length, durType: d.type, durDims: d.dims, samples: audio.audio.length });
  const dur = Array.from(d.data, Number);
  const sum = dur.reduce((a, b) => a + b, 0);
  console.log("durations", dur.join(" "), "sum", sum, "samples/sum", audio.audio.length / sum);
  console.log("chars", [..."$" + phonemes + "$"].map((c, i) => `${c}:${dur[i]}`).join(" "));
}
