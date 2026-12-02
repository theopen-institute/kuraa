// kokoro-js accepts only its 28 English voices (generate() and stream() check a fixed table), and
// its phonemizer (the `phonemizer` package) carries espeak-ng's English data only. The model has
// voices for 7 more languages; for es, fr, hi, it and pt-br Kokoro's own pipeline (misaki) uses
// espeak-ng's IPA anyway, so here the full espeak-ng (the `espeak-ng` WASM package, GPL-3.0) makes
// the IPA and the model is called through generate_from_ids, which does not check the table.
// German has no Kokoro voice at all: tried with a French voice to hear how far off it is.
//   node languages.mjs [dtype]
import path from "node:path";
import { MODEL_ID, OUT, writeWav } from "./common.mjs";
import { KokoroTTS } from "kokoro-js";
import ESpeakNg from "espeak-ng";

async function ipa(text, voice) {
  const espeak = await ESpeakNg({ arguments: ["--phonout", "out.txt", "-q", "--ipa", "-v", voice, text] });
  return espeak.FS.readFile("out.txt", { encoding: "utf8" }).trim().replace(/\s*\n\s*/g, " ");
}

const dtype = process.argv[2] ?? "fp16";
const tts = await KokoroTTS.from_pretrained(MODEL_ID + "-timestamped", { dtype, device: "cpu" });
const SAMPLES = [
  ["fr-fr", "ff_siwis", "Les archives étaient fermées depuis près de quarante ans quand Marguerite trouva enfin la clé, glissée entre deux pages d'un vieux roman."],
  ["es", "ef_dora", "El archivo llevaba casi cuarenta años cerrado cuando Margarita encontró por fin la llave, escondida entre dos páginas de una novela vieja."],
  ["it", "if_sara", "L'archivio era chiuso da quasi quarant'anni quando Margherita trovò finalmente la chiave, nascosta tra due pagine di un vecchio romanzo."],
  ["pt-br", "pf_dora", "O arquivo estava fechado havia quase quarenta anos quando Margarida finalmente encontrou a chave, escondida entre duas páginas de um romance antigo."],
  ["hi", "hf_alpha", "अभिलेखागार लगभग चालीस वर्षों से बंद था, जब मार्गरेट को आखिरकार चाबी मिली।"],
  ["de", "ff_siwis", "Das Archiv war fast vierzig Jahre lang verschlossen gewesen, als Margarete endlich den Schlüssel fand, versteckt zwischen zwei Seiten eines alten Romans."],
];
for (const [lang, voice, text] of SAMPLES) {
  try {
    // espeak drops punctuation from IPA output: put the clause breaks back so the model pauses.
    const phonemes = (await Promise.all(text.split(/(?<=[,.;:!?।])\s*/).filter(Boolean).map(async (part) => {
      const p = part.match(/[,.;:!?।]$/)?.[0];
      return (await ipa(part, lang)) + (p ? (p === "।" ? "." : p) : "");
    }))).join(" ");
    const { input_ids } = tts.tokenizer(phonemes, { truncation: true });
    const t = performance.now();
    const audio = await tts.generate_from_ids(input_ids, { voice });
    const ms = performance.now() - t;
    const file = path.join(OUT, `kokoro-${dtype}-${voice}-${lang}.wav`);
    writeWav(file, audio.audio);
    console.log(JSON.stringify({ lang, voice, phonemes, tokens: input_ids.dims.at(-1), ms: Math.round(ms), audioSec: +(audio.audio.length / 24000).toFixed(2), file }));
  } catch (e) {
    console.log(JSON.stringify({ lang, voice, error: String(e?.message ?? e).slice(0, 200) }));
  }
}
