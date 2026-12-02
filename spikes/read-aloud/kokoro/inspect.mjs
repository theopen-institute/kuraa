// Loads one dtype and prints the ONNX session's input and output names: do durations come out?
import { CACHE, MODEL_ID } from "./common.mjs";
import { KokoroTTS } from "kokoro-js";

const dtype = process.argv[2] ?? "q8";
const tts = await KokoroTTS.from_pretrained(process.argv[3] ?? MODEL_ID, { dtype, device: "cpu" });
for (const [name, s] of Object.entries(tts.model.sessions)) {
  console.log(dtype, name, "inputs:", s.inputNames, "outputs:", s.outputNames);
}
console.log("cache:", CACHE);
