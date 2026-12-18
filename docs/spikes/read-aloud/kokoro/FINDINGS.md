# Read aloud spike: Kokoro-82M on device (kokoro-js)

Kokoro v1.0 (82M parameters, Apache-2.0 weights) through kokoro-js 1.2.1 (Transformers.js 3.8.1, onnxruntime-node 1.21.0) in Node. Also kokoro-js's web build (which bundles Transformers.js 3.5.1) in a plain WKWebView. Measured on an M2 Pro (12 cores, 16 GB), macOS 27.0.1, on 2026-12-02. **The machine was shared with other chats' test runs (load average 4 to 50), so single runs vary by ±50%.** Outputs (WAVs, logs) and the model cache went to the session scratchpad; `KOKORO_SCRATCH` sets where.

## 1. Runs in Node

The scripts:
- `bench.mjs <dtype> [voice]`: one dtype per process (load, memory, first sentence, the paragraph, WAV, durations).
- `bench-repeat.mjs`: medians of 3 runs after a warm-up.
- `ttfa.mjs`: a short first chunk.

The paragraph has 115 words in 5 sentences; kokoro-js's splitter made 4 chunks of them. It gives about 38.4 s of audio with `af_heart`. The q8f16 file is on Hugging Face, but Transformers.js 3.x rejects it as a dtype.

| dtype (file) | size | load from cache | RSS after load | RSS peak | realtime factor, median (range) | first sentence (15 words, 5.4 s audio) | clause (3.2 s audio), warm |
|---|---|---|---|---|---|---|---|
| fp32 `model.onnx` | 326 MB | 0.5–1.1 s | 742–783 MB | 742–1050 MB | 0.32 (0.22–0.42) | 1.3–1.75 s | 1.0–1.4 s |
| fp16 `model_fp16.onnx` | 163 MB | 0.5 s | 452 MB | 535–872 MB | 0.24 (0.23–0.29) | 1.3–2.0 s | 0.65–1.0 s |
| q8 `model_quantized.onnx` | 92 MB | 0.3–0.5 s | 332–343 MB | 378–630 MB | **0.60** (0.49–0.74) | 2.7–3.1 s | 1.9 s |
| q4 `model_q4.onnx` | 305 MB | 0.4 s | 776 MB | 806–920 MB | 0.28 (0.20–0.32) | 1.2 s | 0.6–1.3 s |
| q4f16 `model_q4f16.onnx` | 155 MB | 0.5–1.1 s | 470 MB | 724–785 MB | 0.24 (0.19–0.31) | 1.3 s | 0.8–2.0 s |

- RSS includes about 87 MB of Node itself.
- Downloads from Hugging Face took 25 to 50 s per file.
- **fp16 and q4f16 are the sweet spot**: half the size of fp32, the fastest, and moderate memory.
- **q8 runs at half speed** on onnxruntime's CPU provider.
- **q4 is barely smaller than fp32**: only its MatMuls are 4-bit, and Kokoro is mostly convolutions.
- Synthesis is per chunk; the first sound waits for the whole first chunk, so a short first chunk roughly halves the wait.
- **Quality by dtype was not judged by ear.** The WAVs were written to compare.

**kokoro-js bugs and limits:**
- `tts.stream(string)` never closes its splitter, so **the last sentence never comes out**. Workaround: pass a `TextSplitterStream` and `close()` it.
- The splitter doesn't end a sentence after a closing quote. `…waiting." Outside…` became one 275-token chunk.
- Input is **silently truncated at 510 tokens** (about 60 to 80 words).
- The tokenizer silently drops characters outside its 115-symbol vocabulary.
- espeak mispronounces some words: "Middlemarch" came out as `mˈɪdəlmˌɑːɹk`.
- There is no upstream support for timestamps (hexgrad/kokoro `kokoro.js/src` reads only `waveform`).

## 2. Word timings

- The default export has one output, `waveform`.
- **`onnx-community/Kokoro-82M-v1.0-ONNX-timestamped`** has `waveform` and `durations`: float32, one per token, pads included. Its files have the same sizes as the default export's, and kokoro-js loads it unchanged. kokoro-js throws `durations` away; wrapping `tts.model._call` gets them back.
- Each token becomes `max(1, round(d))` frames of 600 samples (25 ms). **Σframes × 600 equals the sample count exactly**, for every sentence and every dtype. This is the alignment that drove the decoder.
- Kokoro-FastAPI's "captioned speech" and Rust Kokoros `--timestamps` use the same output.

Mapping phonemes to words (`words.mjs`):
- Tokens are phoneme characters, read back from the ids.
- espeak merges some words ("had been" became `hɐdbɪn`, "to be" became `təbi`). A small dynamic program aligns text words to phoneme words by the lengths of each word's solo phonemization, and splits a merged group in proportion.
- In production it is simpler to phonemize word by word, with our own normalizer keeping word indices. The map is then exact 1:1.

Excerpt (fp32, af_heart; start and end in seconds):

| word | phonemes | start | end | Whisper start | character-estimate start |
|---|---|---|---|---|---|
| The | ðɪ | 0.33 | 0.42 | 0.00 | 0.00 |
| archive | ˈɑːɹkaɪv | 0.47 | 0.95 | 0.36 | 0.25 |
| had | hɐdbɪn (merged) | 1.00 | 1.14 | 0.62 | 0.74 |
| been | hɐdbɪn (merged) | 1.14 | 1.27 | 1.02 | 0.99 |
| closed | klˈoʊzd | 1.32 | 1.73 | 1.16 | 1.30 |
| years | jˈɪɹz | 2.55 | 3.13 | 2.32 | 2.79 |
| when | wɛn | 3.20 | 3.27 | 2.68 | 3.17 |
| key | kˈiː | 4.65 | 5.22 | 4.54 | 5.15 |
| It | ɪt | 5.75 | 5.83 | 5.68 | 5.40 |
| Middlemarch | mˈɪdəlmˌɑːɹk | 8.00 | 8.82 | – | 7.91 |
| between | bᵻtwˌiːn | 8.95 | 9.22 | – | 8.66 |
| to / be | təbi (merged) | 14.47 / 14.56 | 14.56 / 14.65 | – | 14.81 / 14.99 |
| hand | hˈænd | 18.43 | 19.03 | 18.30 | 18.58 |
| feeling | fˈiːlɪŋ | 19.20 | 19.47 | 19.00 | 18.86 |
| there | ðˈɛɹ | 21.80 | 22.33 | 21.68 | 22.16 |

How plausible the times are, checked against the WAV itself (`silences.py`):
- **Levels:** −30.7 dBFS inside the derived words, −63 dBFS in the 17 gaps of 100 ms or more between them.
- **Pauses:** all 19 silences of 150 ms or more fall on a derived word boundary.
- **Starts:** the next word starts 20 to 110 ms after a silence ends (median about 45 ms).
- **Ends** overshoot into the pause by 70 to 585 ms (median about 240 ms), because the pause is folded into the last phoneme's duration. Cap word-final phonemes (around 4 frames) or trim at the energy drop.
- **Whisper** (base.en, word timestamps by DTW, `whisper.mjs`) is a weaker reference. Its words are contiguous, and here they run about 175 ms early.
  - After removing that bias, the duration-derived starts agree within 100 ms for 76% of words (mean absolute error 85 ms).
  - A character estimate agrees within 100 ms for only 28% (mean absolute error 247 ms).
- **Fallback for a backend without durations:** share each sentence's audio by characters per word. That is about 3× worse, which is fine for a sentence highlight but visibly loose for a word highlight.

## 3. In the page (WKWebView)

`wkwebview-webgpu.swift` probes a bare WKWebView in a Swift app, which is how Tauri runs on macOS:
- **WebGPU is on**: `navigator.gpu` is present, an adapter and device are granted, `shader-f16` is available, and the maximum buffer is 2 GB. WebKit turned WebGPU on by default from macOS 26 / iOS 26, and features on by default reach WKWebView.
- **SharedArrayBuffer is not available** (the page is not cross-origin isolated), so WASM runs single-threaded unless the app sends COOP/COEP headers.

`web/index.html` and `web/wkrun.swift` run kokoro-js's web build in a WKWebView, with the model served from the local cache. These numbers were taken at load average 28 to 50, so they are pessimistic.

| route | load | first clause, cold | clause, warm | realtime factor | durations output |
|---|---|---|---|---|---|
| WebGPU fp32 | 5.9–22 s | 2.2–3.2 s | 1.9 s | 0.95 | yes |
| WebGPU fp16 | 5.2 s | 6.2 s | 1.8 s | 0.42 | yes |
| WASM q8 (1 thread) | 15 s | 8.3 s | 7.4 s | **2.25 (slower than realtime)** | yes |

- **A never-shown (hidden) WKWebView stalled WebGPU inference at 0% CPU** after the model loaded. Showing the window (nearly transparent) made it run. Seen once and not isolated further, but a hidden or minimized window could pause in-page speech.
- Downloads from Hugging Face inside WKWebView ran at about 100 KB/s here, so the test served the model files locally.

## 4. Languages and voices

**Kokoro v1.0 has 54 voices:**
- American English 20, British English 8, Japanese 5, Mandarin 8, Spanish 3, French 1, Hindi 4, Italian 2, Brazilian Portuguese 3.
- Grades from the model card: af_heart A, af_bella A−, af_nicole and bf_emma B−, bm_george and bm_fable C, Mandarin D, the rest mostly C or ungraded.

**kokoro-js is English only.**
- Its voice table holds the 28 English voices.
- Its phonemizer package carries only espeak's English data; "fr", "es", "de" are rejected as "Invalid language identifier".
- All 54 voice `.bin` files ship in the package, though.

**Other languages from JS** (`languages.mjs`):
- Phonemized with the full espeak-ng WASM (npm `espeak-ng`, GPL), then `generate_from_ids`, which skips the voice check.
- French, Spanish, Italian, Portuguese (BR) and Hindi each made about 8 s of audio in about 2 s.
- That is how misaki itself handles those five languages, though misaki's IPA post-processing was not applied.
- Japanese and Chinese need misaki's own G2P, which is Python only.
- **There is no German voice.** A sample of the French voice reading German IPA was written to hear how far off it is.

## 5. Alternatives

- **Piper** (OHF-Voice/piper1-gpl):
  - About 40 languages, including German, at 15 to 60 MB per voice; very fast on CPU; quality a notch below Kokoro's best English voices.
  - **Timings: yes, experimentally.** `docs/ALIGNMENTS.md` patches the ONNX graph to add per-phoneme sample counts (`python3 -m piper.patch_voice_with_alignment`, or the patch done in memory), exposed as `phoneme_id_samples`.
  - The engine is **GPL-3.0-or-later**; each voice's licence is its dataset's (many CC-BY, some non-commercial). In the browser it runs through piper-tts-web or sherpa-onnx WASM.
- **sherpa-onnx** (Apache-2.0):
  - Node addon, WASM, iOS and Android builds. It runs Piper/VITS, Kokoro (English, and en+zh in v1.1), Matcha and Kitten models, which makes it strong for phones.
  - **No word timings found** in its TTS API: `GeneratedAudio` is samples plus a sample rate, and a React Native wrapper estimates timings.
  - It uses espeak-ng (GPL) too.
- **Kitten TTS 0.x**: 15M to 80M parameters, 25 to 80 MB, Apache-2.0, English only, quality below Kokoro. KittenTTS 2 is far larger (hundreds of MB to GBs) and its weights carry a separate community licence.
- **Larger models**: Chatterbox (about 0.5B, MIT), F5-TTS (about 0.3B, weights CC-BY-NC), XTTS-v2 (CPML, non-commercial), Orpheus (3B). Better prosody and voice cloning, but 5 to 40× bigger and mostly needing a GPU. None fits an on-device reader today.

**Licences:**
- Kokoro weights: Apache-2.0. kokoro-js: Apache-2.0.
- **The `phonemizer` npm package is labelled Apache-2.0, but it is espeak-ng (GPL-3.0-or-later) compiled to WASM with its data inlined.** Bundling kokoro-js as it is ships GPL code.
- misaki (Kokoro's own G2P) is MIT; it falls back to espeak only for out-of-vocabulary words.

## Recommendation

1. **Run it in the host** (onnxruntime-node, timestamped export, **fp16 or q4f16**), and stream PCM plus per-chunk word times to the page. Reasons:
   - It runs at about 0.25 realtime factor on CPU with prebuilt binaries for every desktop.
   - The host owns the document, the chunking and the cache.
   - In the page it costs 0.5 to 1 GB per window, WASM is single-threaded in WKWebView, WebGPU stalled in a hidden view, and it measured slower.
   - Streaming is cheap: 24 kHz 16-bit mono is 48 KB/s.
2. **Phones:** the same ONNX file runs under onnxruntime-mobile or sherpa-onnx in the phone's own host. 155 to 163 MB is a plausible optional download. In-page WebGPU is a fallback.
3. **Word times from `durations`:**
   - Use our own normalizer and phonemize word by word, so the token-to-word map is exact.
   - Clamp word-final phonemes before pauses.
4. **Our own chunker:**
   - Cap chunks at about 400 tokens.
   - End sentences after closing quotes.
   - Keep the first chunk short (a clause) and synthesize one chunk ahead.
   - When the user clicks a place, restart from that sentence.
5. **Before shipping:** replace espeak-ng with a lexicon-based English G2P in the style of misaki, or keep espeak as an optional, separately distributed component (a component kind fits that).
6. **Languages Kokoro lacks (German and the rest):** use Piper with the alignment patch, or the platform voices as the baseline in every script.

## Files

Run from `docs/spikes/read-aloud/kokoro` after `pnpm install --ignore-workspace`.

| file | what it does |
|---|---|
| `common.mjs` | shared setup: cache location, paragraph, WAV writer |
| `inspect.mjs` | an export's ONNX inputs and outputs |
| `probe-durations.mjs` | the durations output on a short text |
| `bench.mjs`, `bench-repeat.mjs`, `ttfa.mjs` | the section 1 numbers |
| `words.mjs` | word times from durations, the character estimate, the Whisper comparison |
| `whisper.mjs` | Whisper word timestamps on a WAV, as a reference |
| `silences.py` | word times against the WAV's own pauses |
| `languages.mjs` | the non-English voices |
| `wkwebview-webgpu.swift` | the WKWebView WebGPU probe |
| `web/index.html`, `web/wkrun.swift` | kokoro-js's web build in a WKWebView |
