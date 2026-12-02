# Cloud TTS backends for read-aloud: a documentation study

Spike strand, 2026-12-02. No API keys were used: everything below comes from the vendors'
current docs (fetched today), their pricing pages, and two kinds of keyless probe:

- **CORS preflights** (`OPTIONS` with `Origin: https://example.org`, `curl`) against each
  synthesis endpoint, to see whether a browser may call it directly.
- **Unauthenticated / bad-key calls** where the error tells the auth shape (Google).

Items marked **(unconfirmed)** could not be settled from current docs; **(memory)** marks a
figure taken from prior knowledge, not re-read today.

What we need from a backend, in order: (1) word timings that map back to *exact offsets in our
text*, (2) audio that starts before the whole passage is synthesized, (3) best-tier voices with
(1) and (2) together, (4) a key the person can paste, (5) a data policy we can explain.

## Comparison

| Service (best voice with timings) | Word timing | Offsets back into our text | Delivery | Streams | Per-request input | Price, standard tier | Free tier | Retention / training | Auth | Browser CORS |
|---|---|---|---|---|---|---|---|---|---|---|
| **ElevenLabs** (v3 / Multilingual v2 / Flash v2.5; v4 unconfirmed) | **Per character** (start+end) | Yes: char arrays over the *original* text, plus a normalized set | Same response (`/with-timestamps`), per chunk in `/stream/with-timestamps`, per chunk on WebSocket (`sync_alignment`) | Yes, HTTP chunked and WebSocket; Flash ~75–100 ms model latency | v4 100k, v3 5k, Multilingual v2 10k, Flash v2.5 40k chars | $80/M (v4, v3, Multilingual v2); $40/M (Flash) | 10k chars on top models, 20k on Flash | Logged (history) by default; non-enterprise data may train models unless opted out in settings; zero retention **enterprise only** | One API key (`xi-api-key`) | Yes (`*`) |
| **Speechify** (Simba 3.5 / 3.2 / 3.0) | **Per word, nested in sentence/paragraph** | Yes: `start`/`end` char indices into the input (SSML stripped) | Same response (`/v1/audio/speech`), SSE events (`/stream/with-timestamps`), WebSocket (`speech_marks=true`) | Yes; 3.2: 56 ms p50 first byte (vendor) | 2,000 chars on `/speech`, 20,000 on stream endpoints | Simba 3.5 $15/M (Starter) → $10/M (Scale); 3.2/3.0 $10→$6/M | 500k chars/month, commercial use OK | **Not documented** (no API retention/training statement found) | One API key (Bearer) | Yes (echoes origin) |
| **Azure AI Speech** (Neural; Dragon HD Omni) | **Per word**, plus punctuation and sentence boundaries | Yes: `TextOffset` + `WordLength` into text/SSML | SDK events (`WordBoundary`, `BoundaryType=Sentence`) over the SDK's WebSocket; **not** on plain REST | Yes; <300 ms (docs) | Not checked today (10 min audio per REST request, memory) | Neural $15/M; Neural HD $22/M (Azure retail price API, eastus) | 0.5M chars/month (F0) | Real-time text and audio **not stored** | Key + region (or Entra token) | REST: yes (`*`); JS SDK runs in browsers |
| **Amazon Polly** (Neural, Long-form; **not** Generative) | Word, sentence, SSML mark, viseme | Yes, but **UTF-8 byte** offsets | **Separate request** (`OutputFormat=json`) returning marks instead of audio | Audio stream, yes; marks not streamed alongside | 3,000 billed chars (6,000 total) | Neural $16/M, Long-form $100/M, Generative $30/M; marks billed like speech | Neural 1M/month for 12 months | Content may be used to improve the service unless the **AWS Organizations** AI opt-out policy is set | **IAM access key + secret** (SigV4) | Yes (`*`), but SigV4 signing needed |
| **Google Cloud TTS** (WaveNet/Neural2; **not** Chirp 3 HD, Studio, Gemini) | Only at `<mark>`s we insert (so word-level if we mark every word) | Yes, by mark name | Same response (`timepoints[]`, v1beta1 `enableTimePointing: SSML_MARK`) | Streaming exists for Chirp 3 HD / Gemini, which have no marks | 5,000 bytes text or SSML | WaveNet/Standard $4/M, Neural2 $16/M, Chirp 3 HD $30/M | 1–4M chars/month by tier | **Not logged** (stateless) | API key accepted; or service account | Yes |
| **Cartesia** (Sonic 3.6) | **Per word** (and phonemes) | **No**: words + times only; we re-align to our text | SSE `timestamps` events, WebSocket `timestamps` messages (`add_timestamps`) | Yes; "sub-90 ms" (vendor) | Not documented | ~$38–65/M (credits; 1 credit = 1 char) | 20k chars/month | ZDR **enterprise only**; training not documented | API key (Bearer / `X-API-Key`); short-lived access tokens | Yes (`*`) |
| **Inworld** (TTS-2, TTS-2 Flash) | **Per word or per character** (+ phonemes/visemes) | No offsets: word/char arrays + times; re-align | In the response / per chunk in streaming (`timestampTransportStrategy` SYNC or ASYNC) | Yes; TTS-2 ~90 ms p90, Flash ~50 ms (vendor) | 2,000 (non-stream) / 4,000 (stream) UTF-16 units | TTS-2 $25/M, Flash $15/M on demand | Not stated | ZDR toggle per org/workspace (plan limits unconfirmed) | One key (Basic) | Yes (echoes origin) |
| **OpenAI** (gpt-4o-mini-tts) | **None** | — | — | Yes (chunked) | 2,000 tokens | $0.60/M text-in + $12/M audio-out tokens (~$0.015/min, memory) | No | Not trained on; 30-day abuse logs; ZDR eligible | One key | Yes |
| Murf (Falcon 2) | Per word, WebSocket only (`add_word_timestamps`), not CJK | Not checked | WebSocket frames | Yes | Not checked | ~$10/M | Not checked | Not checked | One key | Yes |
| Unreal Speech | Word or sentence (`TimestampType`) | `text_offset` per word (third-party summary) | Separate JSON file (URI) or `/streamWithTimestamps` WebSocket | Yes | Not checked | Unclear (sources conflict) | Not checked | Not checked | One key | Yes |
| Deepgram Aura-2 | **None documented** | — | — | Yes | Model-dependent | Not checked | — | — | One key | Yes |
| Hume Octave | Word + phoneme (Octave 2) | — | — | — | — | — | — | — | — | **Shut down 2026-11-13** |
| PlayHT | — | — | — | — | — | — | — | — | — | **Shut down (Meta, 2025)** |

CORS column: result of today's preflight probes; "echoes origin" means
`Access-Control-Allow-Origin` mirrored our test origin. A preflight passing is strong evidence but
the real response was not tested with a valid key. In the Tauri app this matters less (the host
or Tauri's HTTP plugin can call out without CORS); it matters for the web build.

## Notes per service

### ElevenLabs

- **Timing**: `POST /v1/text-to-speech/{voice_id}/with-timestamps` returns `audio_base64` plus
  `alignment` and `normalized_alignment`, each `{characters[], character_start_times_seconds[],
  character_end_times_seconds[]}`. `alignment` is over the *original* input, so a word's range is
  exact: group characters between spaces. `/stream/with-timestamps` returns a stream of JSON
  chunks, each with its own base64 audio and alignment. The WebSocket (`stream-input`, with
  `sync_alignment=true`) gives `chars`, `charStartTimesMs`, `charDurationsMs`, **relative to the
  chunk**, so we must accumulate offsets.
  - https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps
  - https://elevenlabs.io/docs/api-reference/text-to-speech/stream-with-timestamps
  - https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input
  - https://elevenlabs.io/docs/api-reference/websocket
- **Models** (models page): `eleven_v4` (flagship, 90+ languages, 100k chars), `eleven_v4_turbo`
  (~100 ms, Text to Dialogue WebSocket), `eleven_v3` (70+ languages, 5k), `eleven_multilingual_v2`
  (29 languages, 10k, "most stable on long-form"), `eleven_flash_v2_5` (32 languages, 40k,
  ~100 ms). https://elevenlabs.io/docs/overview/models
- **(unconfirmed)** Whether `eleven_v4` works on the with-timestamps endpoints. The reference
  only says "model must support TTS" (default `eleven_multilingual_v2`). Indirect evidence: fal.ai
  sells "Eleven v4" with a `timestamps` option (https://fal.ai/models/elevenlabs/tts/eleven-v4/api).
  Also unconfirmed: which models the plain TTS WebSocket accepts (v3 has no WebSocket listed).
- **Continuity**: `previous_text`/`next_text` and `previous_request_ids` keep prosody consistent
  across sentence-sized requests, which suits a sentence-by-sentence pre-fetch.
- **Speed**: `voice_settings.speed` per request.
- **Price**: v4/v3/Multilingual v2 $0.08 per 1k chars; Flash/Turbo $0.04. Free: 10k chars on top
  models, 20k on Flash; library voices not usable via API on Free. https://elevenlabs.io/pricing/api
- **Data**: history is kept by default (deleted items linger in backups up to 30 days); Zero
  Retention Mode (`enable_logging=false`) is for "select enterprise customers". Training: an
  "Improve the models for everyone" toggle under Data use; Enterprise is excluded by default,
  others apparently opted in by default **(default for non-enterprise not confirmed from an
  ElevenLabs page)**.
  - https://elevenlabs.io/docs/eleven-api/resources/zero-retention-mode
  - https://elevenlabs.io/docs/help-center/legal/is-my-data-used-to-improve-eleven-labs-ai-models
- **Auth**: `xi-api-key` header; single-use tokens (`POST /v1/single-use-token/{type}`, 15 min)
  for frontends. CORS preflight: `*`.

### Speechify (Speechify AI API, Simba models)

- **Timing ("speech marks")**: word-level `NestedChunk`s (`start_time`/`end_time` ms,
  `start`/`end` character indices into the input with SSML stripped and entities decoded,
  `value`) nested in a sentence/paragraph `SpeechMarks` parent. That gives word *and* sentence
  highlighting directly, with exact offsets. Delivered on `POST /v1/audio/speech` (one JSON with
  audio), `POST /v1/audio/stream/with-timestamps` (SSE, marks as audio is generated, ends with
  `speech.done`), and the WebSocket `/v1/audio/stream/ws?speech_marks=true`. Plain
  `/v1/audio/stream` has no marks. Caveats in the docs: gaps between marks (match with
  `start >= index`), leading silence, `<sub>` marked on the original text.
  - https://docs.speechify.ai/build/guides/text-to-speech/speech-marks
  - https://docs.speechify.ai/build/api-reference/v1/audio/stream/with-timestamps
- **Models**: Simba 3.5 (recommended; 48 languages; preferred over 3.2 in 63% of blind English
  comparisons per vendor), 3.2 (English only; 56 ms p50 / 102 ms p90 first byte), 3.0 (6
  languages; the API default). Legacy `simba-english`/`simba-multilingual` retired 2026-11-21.
  The models page lists 3.2/3.0 timestamps only on the SSE endpoint and 3.5 also on the
  WebSocket. https://docs.speechify.ai/build/guides/concepts/models.md
- **Limits**: 2,000 spoken chars on `/speech`, 20,000 on the stream endpoints (SSML not counted;
  20k/32k total with markup). Free plan: 3 concurrent, 1 req/s.
  https://docs.speechify.ai/build/guides/concepts/api-limits.md
- **SSML**: pauses, rate, pitch, volume, pronunciation applied; emphasis/emotion accepted but
  ignored.
- **Price**: Simba 3.5 $15 / $12 / $10 per M (Starter / Pro / Scale); 3.2 and 3.0 $10 / $8 / $6.
  Free: 500k chars/month, no card, commercial use allowed. https://speechify.ai/text-to-speech-api
  (third-party pages quote other 3.5 list prices and a launch discount until 2026-11-21: check the
  dashboard before quoting a price to users.)
- **Data**: **(unconfirmed)** no statement found on retention of API text or training on it;
  the docs index has no privacy/retention page, and "Regions are not data residency". A DPA is
  mentioned for its voice-agent product. Would need their terms or sales.
- **Auth**: `Authorization: Bearer <key>`; the old browser access tokens are deprecated and the
  docs say to proxy through a server. For us the key is the person's own, so calling direct is
  acceptable; CORS preflight passes (origin echoed).
  https://docs.speechify.ai/build/guides/get-started/authentication.md

### Azure AI Speech

- **Timing**: `WordBoundary` events with `AudioOffset` (100-ns ticks), `Duration`, `Text`,
  `TextOffset`, `WordLength`, `BoundaryType` (Word, Punctuation, Sentence; sentence needs
  `SpeechServiceResponse_RequestSentenceBoundary=true`). Also `BookmarkReached` for SSML
  `<bookmark>`. Events arrive faster than real time, as audio is produced, so we sync to the
  playback clock. Only via the **Speech SDK** (it talks WebSocket); plain REST returns audio only.
  Batch synthesis can write `word.json` files (`wordBoundaryEnabled`), but that is async.
  https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-speech-synthesis
- **Best voices**: standard neural voices (500+) support it. HD voices: **DragonHD does not**,
  **Dragon HD Omni does** (700+ voices, multilingual; sample output shows Text + AudioOffset +
  TextOffset). HD voices are real-time only, support no `<bookmark>`, `<prosody>`, or (Omni)
  `<break>`. Latency "< 300 ms".
  https://learn.microsoft.com/en-us/azure/ai-services/speech-service/high-definition-voices
- **Price** (Azure retail price API, eastus, today): S1 Neural $15/M, Neural HD $22/M; free F0
  meter exists, 0.5M chars/month per the pricing page.
- **Data**: "Microsoft doesn't retain or store the text that you provide with the real-time
  synthesis text to speech API", nor the audio.
  https://learn.microsoft.com/en-us/legal/cognitive-services/speech-service/text-to-speech/data-privacy-security
- **Auth**: resource key + region (the person pastes two strings), or an Entra/STS token. The JS
  SDK (`microsoft-cognitiveservices-speech-sdk`, 1.53.0, Oct 2026) runs in browsers; REST
  preflight allowed `*`.
- **Languages**: 140+ languages and variants **(memory)**.

### Amazon Polly

- **Timing**: speech marks of type `word`, `sentence`, `ssml`, `viseme`, as line-delimited JSON
  `{time, type, start, end, value}` where `start`/`end` are **byte offsets (UTF-8), not
  characters**. Requested with `OutputFormat=json` + `SpeechMarkTypes`; the response is marks
  *instead of* audio, so a second request for audio is needed, and both are billed.
  - https://docs.aws.amazon.com/polly/latest/dg/speechmarks.html
  - https://docs.aws.amazon.com/polly/latest/dg/output.html
- **Engines**: marks on standard, neural, long-form; **generative: "Support for generating speech
  marks is currently not available."** Long-form: 6 voices, us-east-1 only. Generative has a
  bidirectional streaming API (`StartSpeechSynthesisStream`).
  - https://docs.aws.amazon.com/polly/latest/dg/generative-voices.html
  - https://docs.aws.amazon.com/polly/latest/dg/long-form-voices.html
- **Limits**: 3,000 billed chars (6,000 total) per `SynthesizeSpeech`; neural 8 tps.
  https://docs.aws.amazon.com/polly/latest/dg/limits.html
- **Price**: standard $4/M, neural $16/M, long-form $100/M, generative $30/M; speech marks billed
  at the same rate. Free 12 months: neural 1M/month. https://aws.amazon.com/polly/pricing/
- **Data**: Polly is among the AWS AI services that may store and use content for service
  improvement; opting out is an **AWS Organizations** policy (not available to a standalone
  account). https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_ai-opt-out.html
- **Auth**: IAM access key ID + secret, SigV4-signed per request (`@aws-sdk/client-polly` works in
  browsers). Heavier for a person to set up than a pasted key; CORS preflight allowed `*`.

### Google Cloud Text-to-Speech

- **Timing**: only `<mark name="…"/>` timepoints: v1beta1 `text:synthesize` with
  `enableTimePointing: ["SSML_MARK"]` returns `timepoints[{markName, timeSeconds}]`. Inserting a
  mark before every word gives word timing with exact offsets (we name the marks). `<mark>` is
  not billed as characters, but SSML counts toward the 5,000-byte limit.
  - https://docs.cloud.google.com/text-to-speech/docs/ssml
  - https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1beta1/text/synthesize
- **Best voices lack it**: Chirp 3 HD's SSML tag list (`speak, say-as, p, s, phoneme, sub, break,
  audio, prosody, voice`; "unlisted tags are ignored") has **no `<mark>`**, and SSML is not
  supported on streaming requests; Studio voices exclude `<mark>` (2023 release note); Gemini TTS
  returns no timing (open feature request). So word timing only on WaveNet/Neural2/Standard
  **(Chirp 3 HD / Gemini absence inferred from tag lists, not stated outright)**.
  - https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd
  - https://discuss.ai.google.dev/t/feature-request-word-character-timestamps-for-gemini-tts-output-caption-sync/186189
- **Price** (pricing page, today): Chirp 3 HD $30/M (1M free), Neural2 $16/M (1M free), WaveNet
  and Standard $4/M (4M free), Studio $160/M; Gemini TTS by tokens.
  https://cloud.google.com/text-to-speech/pricing
- **Data**: "Google does not log any customer Text-to-Speech text or audio data" (stateless).
  https://docs.cloud.google.com/text-to-speech/docs/data-logging
- **Auth**: API keys accepted (a bad key gets `API_KEY_INVALID`, so the key path exists); billing
  must be enabled on a GCP project, which is a heavier setup for a person. CORS preflight passes.
- **Quotas**: Chirp 3 HD 200 req/min/project; 100 concurrent streams.
  https://docs.cloud.google.com/text-to-speech/quotas

### OpenAI

- No timing on `/v1/audio/speech` (none in the guide or reference). `tts-1`, `tts-1-hd` and
  `gpt-4o-mini-tts` are **deprecated, shutting down 2027-01-06**; the suggested successor
  `gpt-realtime-2.1-mini` is on the Realtime API, not `/v1/audio/speech`, and no word timing was
  found for it either **(not exhaustively checked)**. Word timing would need a second pass:
  transcribe the generated audio with word timestamps.
  - https://developers.openai.com/api/docs/guides/text-to-speech
  - https://developers.openai.com/api/docs/models/gpt-4o-mini-tts
- Data: not used for training; 30-day abuse logs; ZDR-eligible.
  https://developers.openai.com/api/docs/guides/your-data

### Cartesia

- **Timing**: `add_timestamps=true` on SSE (`POST /tts/sse`) or WebSocket (`/tts/websocket`) gives
  `timestamps` events with `word_timestamps: {words[], start[], end[]}` (seconds), plus optional
  phoneme timestamps; `use_normalized_timestamps` picks original vs normalized words. **No
  character offsets**: we match `words` back to our text ourselves (usually easy, but
  normalization of numbers/abbreviations makes it fiddly). The plain `/tts/bytes` has no timing.
  - https://docs.cartesia.ai/api-reference/tts/sse
  - https://docs.cartesia.ai/api-reference/tts/websocket
- **Model**: Sonic 3.6 (default; 44 languages); speed 0.6–1.5 in `generation_config`; contexts
  with `continue` for streamed text. Version header `Cartesia-Version: 2026-08-14` required.
- **Price**: 1 credit per character; Pro $5 for 100k, Startup $49 for 1.25M, Scale $299 for 8M
  (≈ $50 / $39 / $37 per M); overage $65/$45/$38 per M. Free 20k/month. https://cartesia.ai/pricing
- **Data**: ZDR for Enterprise only; default retention period and training not stated.
  https://docs.cartesia.ai/enterprise/zero-data-retention
- **Auth**: API key (Bearer or `X-API-Key`) or short-lived access token (`access_token` query
  param for browser WebSockets). CORS preflight `*`.

### Inworld

- **Timing**: `timestampType: WORD | CHARACTER` on TTS-2 and TTS-2 Flash. WORD returns
  `timestampInfo.wordAlignment {words, wordStartTimeSeconds, wordEndTimeSeconds,
  phoneticDetails}` (phonemes and visemes); CHARACTER returns `characterAlignment`. Streaming:
  NDJSON; `SYNC` puts timestamps in each audio chunk (recommended for highlighting), `ASYNC` sends
  them after. "Available in every language the model supports." No text offsets: re-align.
  - https://docs.inworld.ai/tts/capabilities/timestamps
  - https://docs.inworld.ai/api-reference/ttsAPI/texttospeech/synthesize-speech-stream.md
- **Limits**: 2,000 UTF-16 units non-streaming, 4,000 streaming. `speakingRate` 0.5–1.5.
- **Price**: TTS-2 $25/M on demand (to $10 enterprise); Flash $15/M (to $5). Claims #1 on
  Artificial Analysis at launch and ~500 languages for TTS-2 (vendor). Free tier not stated.
  https://inworld.ai/tts
- **Data**: Zero Data Retention per organization/workspace
  (https://docs.inworld.ai/tts/resources/zero-data-retention); training not stated **(whether ZDR
  is plan-limited is unconfirmed)**.
- **Auth**: `Authorization: Basic <key>` (the portal gives the Base64 string). CORS echoes origin.

### Others

- **Murf Falcon 2**: per-word `start_s`/`end_s` frames over WebSocket with `add_word_timestamps`
  (not for Chinese, Japanese, Korean); ~$10/M. Gen2 streaming decommissioned.
  https://murf.ai/api/docs/changelog (2026-10 entries). Not studied further.
- **Unreal Speech**: `TimestampType: word | sentence`; timestamps as a JSON file URI or over
  `/streamWithTimestamps` WebSocket; pricing contradicts across sources. https://unrealspeech.com/
  (details from third-party summaries: **unconfirmed**).
- **Deepgram Aura-2**: no timing field documented. https://developers.deepgram.com/docs/text-to-speech
- **Hume (Octave)**: had word + phoneme timestamps (Octave 2), but Hume **shut down its TTS and
  EVI APIs on 2026-11-13**. Skip. https://dev.hume.ai/docs/text-to-speech-tts/timestamps
- **PlayHT**: team acquired by Meta in July 2025; service shut down. Skip.
- Not studied: Rime, Fish Audio, xAI, Mistral, Resemble.

## Libraries that abstract providers

- **`js-tts-wrapper`** (MIT; 0.1.81, last release 2026-04-21; 21 GitHub stars;
  https://github.com/willwade/js-tts-wrapper): one API over ~25 engines with a `boundary` event,
  but its own table says **real timings only for ElevenLabs and Azure**; Google, Polly, Cartesia
  and the rest are *estimated* even where the provider has real timings, and it has no Speechify
  or Inworld. ElevenLabs path uses `node-fetch@2`. Small, single-maintainer, pre-1.0. Useful as a
  reference, not as a dependency for exact highlighting.
- **Vercel AI SDK** (`ai` 7.x, `generateSpeech`/`streamSpeech`): healthy, many providers, but
  returns audio only, no alignment. Not useful for timings.
- **echogarden** (MIT and GPL-3.0; 3.4.0, Sept 2026): Node toolkit with forced alignment of
  audio to text. A possible fallback to *derive* word timings for providers without them
  (OpenAI, Gemini, Deepgram), at the cost of a local alignment pass and GPL code.
- **Official SDKs** are healthy and typed: `@elevenlabs/elevenlabs-js` (2.81.0, today),
  `@speechify/api` (5.0.0, Oct 2026), `@cartesia/cartesia-js` (5.2.0, Nov 2026),
  `microsoft-cognitiveservices-speech-sdk` (1.53.0), `@aws-sdk/client-polly`,
  `@google-cloud/text-to-speech` (Node only).

Conclusion: no library gives exact multi-provider word timings. Write our own adapters behind
one small contract, e.g. `synthesize(text, voice, opts) → { audio stream, marks: [{start, end,
tStart, tEnd, kind: word|sentence}] }` with offsets in *our* text. Each adapter is small (one
endpoint, a parse, an offset mapping); the providers differ mostly in offset mapping:

- Character offsets in our text: ElevenLabs, Speechify, Azure.
- Byte offsets: Polly (convert from UTF-8 to UTF-16).
- Mark names: Google.
- Word lists only, to align ourselves: Cartesia, Inworld.

Speed changes are best done client-side (`playbackRate` with pitch kept): the timings scale with
the playback clock, so no re-synthesis, and it works the same for every provider.

## Recommendation

**Build first: ElevenLabs, then Speechify.**

1. **ElevenLabs**, for the highest quality with exact highlighting. Character-level alignment
   over the original text is the most exact timing of any service. It comes in the same response
   or stream as the audio, on the voices people know (Multilingual v2, v3, Flash; v4 to be
   checked with a key). It has a single pasteable key, CORS allows browsers, and
   `previous_text`/`next_text` keeps the voice continuous across sentence-by-sentence pre-fetch.
   Use `/stream/with-timestamps` per sentence or paragraph. Costs to tell users about: price
   ($80/M top models, $40/M Flash), and data use (history kept, training opt-out is a setting,
   zero retention is enterprise only).
2. **Speechify**, the closest match to the Speechify-like reader we are building. Its word marks
   come nested in sentences with character offsets into our input, which gives both highlight
   levels with no re-alignment. It streams marks with audio over SSE, has low latency, costs $6–15
   per million characters, and offers a 500k/month free tier, all on a single key. The gap is the
   data-use policy, which is undocumented: we must find it (terms or sales) before recommending
   it for private manuscripts.

**Third, if a privacy-first option is wanted: Azure** (Dragon HD Omni or neural voices). Its
text is documented as not stored, and its word, punctuation and sentence boundaries come with
text offsets. The costs: it needs the Speech SDK (a WebSocket protocol, not plain fetch) and a
key plus region.

**Later or optional**: Inworld (top-ranked quality claims, word/char timing, ZDR toggle; needs
re-alignment), Cartesia (good timings, no offsets, priciest per character at low volume),
Polly (neural/long-form only; byte offsets, a second request, IAM credentials).

**Skip**: OpenAI (no timings, models retire 2027-01-06), Google (timings only through marks and
not on Chirp 3 HD/Gemini, so the best voices cannot highlight; GCP billing setup), Deepgram
(no timings), Hume and PlayHT (shut down), and `js-tts-wrapper` as a dependency.
