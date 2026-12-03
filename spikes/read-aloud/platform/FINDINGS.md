# Platform voices on macOS: word timings, and in which shape

Spike, 2026-12-02, macOS 27.0.1 arm64, Swift 6.4.2. Everything below was run here; iOS and Android (last section) were not. Logs and WAVs were written to the session scratchpad, which a reboot clears; rerun the scripts to get them back.

## What works

| Question | Answer | Shown by |
|---|---|---|
| Live `willSpeakRangeOfSpeechString` per word | **Yes**, for every voice family except one case (below). Ranges are UTF-16 `NSRange`s into the utterance string, correct for punctuation, numbers, abbreviations, a URL, German, French and Japanese | `live.swift` |
| Live `willSpeakMarker` (macOS 14+) | **Yes**: `.word` markers (same ranges, plus `byteSampleOffset` into the audio), `.sentence` for some voices, `.bookmark` for SSML `<mark>`. No `.paragraph` or `.phoneme` seen | `live.swift`, `ssml.swift` |
| Sentence boundaries | **Partly**: `.sentence` markers from Ava, Samantha, Anna, Thomas and Kyoko; none from Alex, Eloquence (Eddy) or Siri; never for the first sentence; "Yes: 42%, more or less." split at the colon. Do our own sentence segmentation (Intl.Segmenter / NLTokenizer) | `live.swift` |
| Offline render `write(_:toBufferCallback:toMarkerCallback:)` | **Yes**: PCM float32 mono (22.05 kHz; Eloquence 16 kHz; Siri 48 kHz) plus the same word, sentence and bookmark markers, streamed as rendered | `render.swift` |
| Render speed (RTF = render time ÷ audio time) | 686-character paragraph (37–44 s of audio): Eddy 0.011–0.013, Alex 0.015–0.017, Ava Premium 0.021–0.045, Samantha 0.022–0.028, Siri "Voice 4" 0.19–0.22. Short texts with a cold voice: 0.09–0.22, mostly voice loading | `render.swift` |
| Marker accuracy (rendered) | At each pause in the audio (≥120 ms below RMS 0.01), the nearest word marker is within ±60 ms for Ava Premium (18/18), Samantha (18/18) and Anna (3/3); within ±100 ms for Siri; Alex typically −13 to −82 ms with a few at 130–300; Eddy mostly ±60 with 3 outliers (104–461 ms) | `render.swift` (PAUSES lines) |
| Live events vs audio | Live event time minus its marker's audio offset stays constant within a 13–21 ms spread per utterance (Ava, Samantha, Anna, Thomas, Kyoko). The first word's event comes about 110 ms later than that constant | `live.swift` log, byteOffset ÷ 88200 |
| Latency to first word (live) | Cold (first use of a voice in the process): Ava Premium 1.7–2.5 s, Samantha 0.48–0.58 s, Eddy 0.06–0.21 s, Siri 1.5–1.8 s. Warm: Ava 73–82 ms, Samantha 53 ms, Eddy 53 ms, Siri 235 ms | `live.swift` with repeated pairs |
| Latency to first buffer (render) | Warm, long text: Ava 56–94 ms, Eddy 132–192 ms, Alex 220–252 ms, Samantha 418–507 ms, Siri 1.2–1.8 s. Cold Ava: 2.2–3.9 s | `render.swift` |
| Voices installed | 192 voices, 51 locales, 41 base languages: 4 premium (Ava, Zoe, Jamie, Serena), 2 enhanced (Alex, Siri "Voice 4"), 186 default, 15 of them novelty voices | `voices.swift` |
| Siri voice | `com.apple.siri.natural.Nora` ("Voice 4") **is usable** from an unsandboxed process; live and `write()` both work. At `volume = 0` it skips playback and fires all events at once. Its word markers break on an em dash (one range for the whole sentence) and on numbers ("3" and ".5" separate, "km" missing, an overlapping " in 1999.") | `live.swift --volume=0.02`, `render.swift <id> "<text>"` |
| Personal Voice | None present; `personalVoiceAuthorizationStatus` is denied for a command-line process (it needs an app with the request flow) | `voices.swift` |
| SSML | `AVSpeechUtterance(ssmlRepresentation:)` works. Ranges then index the **SSML string**. `<mark name>` comes back as `.bookmark` at the right audio offset, live and rendered. But `<emphasis>stranger</emphasis>` was **dropped**: not spoken, no marker | `ssml.swift` |
| Web Speech in Playwright WebKit (27.2) | `speechSynthesis` works headless. `boundary` events only with `name: 'word'` (no `'sentence'`), with correct `charIndex`/`charLength` and the same ranges and timing as native. `elapsedTime` came back in whole seconds | `webspeech-playwright.mjs` |
| Web Speech in a real WKWebView (system WebKit, what Tauri uses) | **Same as in Playwright**: word boundaries only, 72 voices | `wkwebview.swift` |
| Voices visible to Web Speech | **72 of 192**, all default quality (compact, super-compact, old MacinTalk). No premium, enhanced, Siri or Eloquence voices, and every one is flagged `default: true`. Asking for Ava Premium by its URI fails; the utterance then spoke with the system default voice, which here was evidently Ava Premium (boundary timing identical to native Ava, to the millisecond) | both Web Speech scripts |

### Ranges in detail (live and rendered come from the same engine)

- **Ava, Samantha, Anna, Thomas** (the "voice" family): one range per whitespace-separated word, trailing punctuation included ("then,", "stopped.", "Yes:", "42%,"). "Dr.", "3.5", "1999", "3,50", "€", "L'été" and the whole URL (spoken for 9 s) are one range each. The em dash gets its own range, at the same instant as the next word. "more or less." comes twice (12 and 13 characters), at the same instant. Japanese (Kyoko): sub-word ranges ("良", "い", "ましょ", "う") and ranges for punctuation, all within the text; fine for highlighting.
- **Eloquence (Eddy and others)**: exactly one range per NLTokenizer word, punctuation excluded ("Dr", "then", "42"). The URL is split into "https", "example", "com", "a", "b", "q", "1". But **Japanese Eddy gives no ranges at all**: it speaks, with no events.
- **Alex**: one range per token, with digits and punctuation separate ("19", "9", "9", ",", "/").
- **Siri voice**: see the table; the least reliable ranges.

### Rendered output: chunked, offsets restart per chunk

`write()` delivers a paragraph in **chunks**: 4 for the 686-character text, at sentence-group boundaries. Each chunk ends with an **empty buffer**; the synthesizer delegate's `didFinish` follows the last one. **`byteSampleOffset` restarts at 0 in each chunk**, so the absolute position is (frames rendered before the chunk) + offset ÷ bytes per frame. A chunk's markers arrive after the previous chunk's empty buffer and at most about 100 ms of audio before the buffers that contain them. A renderer can therefore stream clip and timings as it goes. An empty buffer is not the end: wait for `didFinish`.

WAVs written for listening: `render-Ava_Premium-long.wav`, `render-Ava_Premium-en.wav`, `render-Samantha-long.wav`, `render-Eddy-long.wav`, `render-Alex-long.wav`, `render-Voice_4-long.wav`, `render-Anna-de.wav`, `render-Kyoko-ja.wav`.

Numbers vary with machine load (other chats were running tests): render speed and cold latencies moved by up to 2x between runs, but the orders of magnitude did not.

## Recommendation

**Shape: rendered clips with timings**, the same shape as the cloud backends. The backend renders a span of text (a sentence group or paragraph) to PCM, with word ranges at sample offsets and our own sentence ranges. The page plays the clips and takes the highlight from the player's clock. Reasons:

- It is what the engine does anyway: live events are the render markers released at playback (13–21 ms spread), so rendering loses nothing.
- One player and one highlighter serve every backend (platform, cloud, local neural). Clicking a place seeks within a rendered clip instantly, and only text past the clip needs rendering.
- Rendering runs 5–90x faster than realtime. Rendering a paragraph ahead hides the cold voice load (2.5–4 s for premium voices) after the first clip. A voice can be prewarmed by rendering one word when the reader opens.
- Offsets are exact sample positions: no event-delivery jitter and no `volume = 0` oddities (Siri).

Live `speak()` with events stays as a fallback where rendering is unavailable; none was found on macOS 14+. Restarting live from a clicked word means a new utterance from that offset: 53–82 ms once the voice is loaded.

**Where: a native bridge in the Tauri app.** Rust, with objc2 bindings for AVFAudio's `AVSpeechSynthesizer` (probably the `objc2-avf-audio` crate; not checked here), following the pattern of `apps/tauri/src-tauri/src/spelling.rs`. It returns PCM (or a WAV/Opus clip) plus markers to the page, and the caller maps them to document positions. Not Web Speech in the page:

- It can select only the 72 default-quality voices, not the premium, enhanced or Siri voices people actually want (though the system default may happen to be one).
- It gives word boundaries only: no sentence events, a coarse `elapsedTime`, and no access to the audio, so no seeking, no caching and no clip shape.
- It behaves the same in the real WKWebView as in Playwright's WebKit, so the desktop app gains nothing over a browser.

Web Speech is still a reasonable zero-setup fallback for the plain-browser build, where word highlighting does work, within those limits.

Text handling the backend should own whatever the voice:

- Normalise or skip URLs; Ava spends 9 s spelling one out.
- Treat a range as "the stretch being spoken now", not as a word. Ranges may include punctuation, be sub-word in Japanese, repeat, or span a multiword expression.
- Keep each voice family's quirks out of the reader: Eloquence gives no Japanese ranges, and the Siri voice gives sentence-long ranges after an em dash.

## iOS and Android (from documentation, not tested)

- **iOS**: the same `AVSpeechSynthesizer`. `willSpeakRangeOfSpeechString` (iOS 7+), `write(_:toBufferCallback:)` (iOS 13) and with `toMarkerCallback` (iOS 16), `willSpeakMarker` and SSML (iOS 17), and Personal Voice with authorization (iOS 17). The rendered-clip shape should carry over unchanged. This spike can't say whether Siri voices are offered to apps there.
- **Android**: `TextToSpeech` with `UtteranceProgressListener.onRangeStart(utteranceId, start, end, frame)` (API 26) gives the character range about to be spoken and the audio frame where it starts. `onAudioAvailable(utteranceId, audio)` (API 24) streams the audio bytes during `synthesizeToFile`. So a clip plus a list of ranges at frames is possible there too. Range support depends on the engine (Google's reports ranges; others may not), so the backend has to detect "no ranges" and fall back to sentence-level highlighting.

## Scripts

All in this folder; run with `swift <file>` (or `node` for the `.mjs`).

- `voices.swift` (`--all` lists every voice): voices, qualities, languages, Personal Voice status.
- `live.swift` (`--volume=0.02`, or pairs of `<voice-id> <text-key>`): live range and marker events with timings, and a summary per utterance (alignment to NLTokenizer words, latency).
- `render.swift` (`OUT=<dir>`, or `<voice-id> <text-key-or-text>`): offline render, render speed, first buffer, marker offsets made absolute across chunks, the pause-alignment check, and WAVs.
- `ssml.swift [voice-id]`: SSML bookmarks, live and rendered.
- `webspeech-page.js`: the in-page probe. `webspeech-playwright.mjs` runs it in Playwright's WebKit (the repo's playwright-core 1.65.1); `wkwebview.swift` runs it in a real offscreen WKWebView.
