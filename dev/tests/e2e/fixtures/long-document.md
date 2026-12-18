---
title: Languages, and reading aloud
---

## 0269 · Languages as components

**Status: going ahead; step 1 built** (the framework, Kuraa's own English as a component, Settings › You › Language, and three tables translated: Words, the theme editor, and the core's `common`, `theme` and `language`).

The owner: *"I'd like to set up a framework for making Kuraa multilingual. We'll just use English for now, but it should be possible to define other language packs as components. English should also be a component, but built in."* Asked how much of the app to move onto it now, *framework and a few tables*, the rest a table at a time; who may add a pack, *the host's owner and a person for themselves*, as with themes; whether changing language reloads the page or switches in place, *reload*.

[0044](0044-polish.md) put every word the client shows in one catalogue per package (`strings.ts`: plain strings, and small functions for words that take values), "laid out to be translated later … a translation would be another object of the same shape, chosen at start". A function is code, though, and a language pack from elsewhere must be data (0196 §0: declarative, checked, never run). So this record keeps 0044's layout, and makes each table's words data.

### What is decided

#### A language is a kind of component, with no code

A **language pack** is a JSON file: a language, its name in itself, and messages by component and key.

```json
{ "locale": "fr", "label": "Français", "description": "…",
  "messages": {
    "core":  { "theme.legend": "Thème", "common.cancel": "Annuler" },
    "words": { "footer": "Nombre de mots : {words, number} (aujourd’hui : {today, number, ::sign-except-zero})" } } }
```

- **A component brings packs** in its manifest, as it brings a theme: `"languages": ["./fr.json", "./de.json"]`, with `"contracts": { "language": "1.0" }`. A package may bring only packs (a translation of Kuraa), or packs beside its code (a component's own words in several languages). One pack for each language in a component; two components' packs for one language are both used, the first named winning for a message both give.
- **By component and key**: `core` for the app's own words, else a component's id (`words`, `acme.cloud`), and keys as its table has them, nested ones joined by dots (`theme.legend`). A pack may cover any component, so a community's translation of Kuraa is one package.
- **Checked** (`languagePackProblem`, `@kuraa/feature-kit/language`) wherever it comes from, before it is kept or used: a BCP 47 tag in its usual form, a name of up to 60 characters, messages that are text (at most 4000 characters each, 2 MB the pack), ids and keys of the shapes components use. By the host as it starts, for its owner's (one that fails stops it, saying why, as any component does); by the page for a person's own.

#### Messages: ICU MessageFormat, through FormatJS

A message that takes values is **ICU MessageFormat**, the format translators' tools (Weblate, Crowdin, Lokalise) know, with plurals, selects and numbers by each language's own rules: `{count, plural, one {# file} other {# files}}`. Formatted by **`intl-messageformat`** (FormatJS, 12.1.5), the established library for it, framework-free (ProseMirror plugins and plain-DOM code use the same tables as Vue does), interpreting a parsed message without `eval`, so the page's policy stays as it is. Markup in a message is text (`ignoreTag`): never drawn as markup.

A component's table is made with `messages(component, english)` and `message(text, ...names)`:

```ts
export const S = messages('words', {
  panel: 'Words',
  footer: message('Word count: {words, number} (Total today: {today, number, ::sign-except-zero})', 'words', 'today'),
});
S.panel;            // 'Words', or the chosen language's
S.footer(1234, 5);  // 'Word count: 1,234 (Total today: +5)'
```

- **Call sites do not change.** A plain string stays a property (read each time, so it is the language's); a message with values stays a function, called with its values in the order named. Moving a table onto the framework changes only its `strings.ts`.
- **A plain string is text**, in English and in a translation: braces in it are braces. Only `message()` is parsed.
- **Code may stay among the words**, untranslated, while a table is moved a part at a time; `messages(…, under)` makes one section of a table (the core's is one table of many sections: `messages('core', {…}, 'theme')`).

#### A translation is checked against the English, and the English shown where it fails

A pack can make the app's words say anything: *Delete* written as *Keep*. No check can see meaning. What can be checked is checked, each translation against its English as it is first used (`messageProblem`):

- not empty where the English is not;
- a message with values: it parses, and names **exactly** the values the English names, in some branch. None dropped (*"Delete {name}?"* must still say which document), none it is not given.

One that fails is not used: the English is shown in its place, given the same values. Settings › You lists each one not used, by component and key, with why, so a translator sees what to mend. A message a pack does not give is the English too: a partial pack is a usable one, and the app never shows a key.

#### Kuraa's own English is a component, built in

`@kuraa/language-en` is a language component laid out as any other: its manifest names `en.json`, and the host offers it (`GET /api/languages`) beside the packs its owner added, so English is listed as every language is. It is passed to the host by the programs that start one (the command line, the desktop app, the server), as `@kuraa/features` is: the host imports none.

- **Written from the code.** The English stays where 0044 put it, beside the code that uses it, typed: what a translation is checked against and falls back to. `pnpm english` writes `en.json` from every table made with `messages()`, keys in order; a test fails until it is the same as the code.
- **What a translator starts from**: a copy of `en.json`, its `locale` and `label` changed, each message put in their language, any left out.
- **The page has English in its code**, so it fetches no pack for English; `en.json` is what the host lists and what translations are made from.

#### Chosen by each person, in Settings › You

**Settings › You › Language**, above Theme: English (built in), each language the host offers, and the person's own.

- **Their own, from a file**: **Add a language pack from a file…**, checked in the page, refused saying why, else kept in this browser for them alone (0173), never in a workspace and never sent anywhere; added, it is chosen. One of theirs for a language replaces the one before; **Remove your pack for this language**. A pack is safe to add in the sense a theme is (nothing in it runs), but not in the sense that it cannot mislead, which the (?) beside Language says: add one only from someone you trust. A person's own misleads only them; a translator needs to see their work before they give it to anyone.
- **A language is its packs together**: for each tag from the most particular (`pt-BR`, then `pt`), the person's own before the host's. The page's `lang` and `dir` are set from it (`dir` from the pack's `direction`, else its script).
- **Installed as the page starts**, before anything reads a word (`@kuraa/client/language-start`, imported by the shell's entry after whose storage this is). Choosing another **loads the page again**: the words in ProseMirror's plugins, the plain-DOM code and every component are read as they are drawn, so a page drawn in one language is redrawn whole in another.
- **Kept with its packs as they were**, so the page opens in it at once, with no request first; brought up to date from the host once it has said what it offers, for the next time the page opens (`refreshLanguage`). On a shared computer, where nothing is kept past the page (0173), the choice and one's own packs are kept for the tab until they sign out, as a language is shown only once the page loads again.
- **What Settings shows of it**: how many of the messages loaded are translated, and the translations not used.

### Steps

1. **The framework** (built, below): the contract, the host's packs, `@kuraa/language-en`, Settings › You › Language, and three tables moved as proof.
2. **The core's other sections**, a section or a few at a time (one merge each, as other chats work in `strings.ts`): each function a `message()`, each `count(n, 'file', 'files')` a plural, `listOf` and dates through `Intl` in the language's locale.
3. **Every component's table**, a table at a time, each its own merge.
4. **Words that reach the page from the host**: a feature's label and description, a format's, the host's errors. The host has no language (several people, several languages, one host): it sends English, and the page shows it. Either the host sends a key and values with its English, or a component's client half registers its label's messages and the page looks them up by component. To be decided when step 3 reaches it.
5. **Later, if wanted**: following the system's language when nothing is chosen (needs a pack the page has without asking, or a start that waits for the host); the shells' own words (the desktop app's menus, the launcher); a layout mirrored for right-to-left languages (the page's styles are written left and right, so `dir="rtl"` sets the text's direction only); packs bundled with the app.

### Built

**Step 1: the framework** (`@kuraa/feature-kit/language`, `@kuraa/language-en`, the client's `language.ts` and `LanguageChooser.vue`).

- **The contract** (`language` 1.0, published with feature-kit and shared through the page's import map, its state one for the page however many copies components bring): `LanguagePack`, `languagePackProblem`, `messageProblem`, `message`, `messages`, `useLanguage`, `currentLanguage`, `refusedMessages`, `coverage`, `sourcePack`, `directionOf`, `canonicalLocale`.
- **The host**: a manifest's `languages` read as JSON and checked as it starts, one pack for each language in a component (`component-packages.ts`); the host's option `languages`; `GET /api/languages` (each pack's component, language, name and description) and `GET /api/languages/<component>/<locale>` (a pack whole); a component an author is making is loaded again as its packs change, as its other files do.
- **Tables moved**: Words (its signed totals `{net, number, ::sign-except-zero}`), the theme editor (its sizes as numbers, percentages and `=0 {square}`, its plural of pairs), and the core's `common`, `theme` and the new `language`: 167 messages.
- **The proof**: `contracts/feature-kit/test/language.test.ts` (packs and translations checked; a translation used, the English where none is given or one fails; plurals by the language's rules; a regional pack before its language's; English written out as a pack); `components/language-en/test/en.test.ts` (`en.json` the same as the code; a pack like any other); `core/host/test/component-packages.test.ts` (a package's packs loaded, refused where they are not packs or two for one language; offered and served); `dev/tests/e2e/languages.spec.ts` (the host's French chosen, the page opening in it, a translation that drops a value not used and listed; one's own from a file, refused where it is not a pack, else chosen; removed, English again).

## 0254 · Read aloud, and voices as a kind of component

**Status: going ahead; steps 1 to 4 built** (the reader in the editor, with the system's voices: *Step 1, as built*; the voices kind, with Kokoro: *Step 2, as built*; PDFs: *Step 3, as built*; cloud voices, ElevenLabs and Speechify: *Step 4, as built*); the spike run (*The spike, as run*; its scripts and findings in [spikes/read-aloud/](../../spikes/read-aloud/)).

The owner:

> "I'd like Kuraa to have first-class text to speech, with multiple backends providing TTS services.
> There are many TTS services, but I'm especially interested in putting together a really
> high-quality experience. Right now, speechify is very high achieving in this space. Automatic
> highlights as the speach goes, touching/clicking a location moves the speaking cursor, etc."

Offered a kind of component for the voices and one reading feature over them, begun with a spike, the owner: *"go ahead with the spike, PDFs too"*. Having read this record: *"merge it, then start step 1"*.

### Why a kind, and one reader

What makes reading aloud good is mostly not the voice. It is the reading itself:
- the word and the sentence lit as they are said;
- a click or a touch moving the reading there;
- speed changed without a pause;
- sentence by sentence, the next one ready before it is needed.

That is one piece of work, done once: the **reader**, a feature (`@kuraa/read-aloud`). What a voice adds is how it sounds. So the voices are a **kind of component**, **voices**, as reference libraries ([0177](0177-reference-libraries.md)) and devices ([0181](0181-devices.md)) are. Several parts of Kuraa would use a voice without knowing each other: the editor, composition mode ([0120](0120-composition-mode.md)), a PDF, a library item's PDF. And voices come from places that have nothing in common:
- the system's own;
- a model run on this computer;
- a service reached with the person's own key.

The spike asked one question of every kind of voice: **can it say when each word is spoken, as places in the text it was given?** Without that, there is no highlight to follow and no word to move to.

### What the spike found

| Voice | Word times | Shape | Where it runs best |
| --- | --- | --- | --- |
| The system's (macOS `AVSpeechSynthesizer`) | yes, per word, as places in the text; within ±60 ms of the audio's own pauses for the better voices | rendered as audio with its marks, 5–90× faster than it plays | the desktop app's shell (Rust, as spell check is: [0127](0127-a-tauri-shell.md)) |
| The system's, through the page (Web Speech) | words only, no sentences, no audio to keep | spoken live | only a browser with nothing better: in the app's WebKit it sees 72 lesser voices of 192 |
| Kokoro 82M, on this computer | yes, exact: the model's own durations (the *timestamped* ONNX export) | audio with marks, about 4× faster than it plays (fp16) | the host (onnxruntime-node); in the page it was slower and costs 0.5–1 GB a window |
| ElevenLabs | per character, as places in the text | audio with marks, streamed | the host, with the person's key |
| Speechify's API | per word inside each sentence, as places in the text | audio with marks, streamed | the host, with the person's key |
| Azure | per word and sentence, as places in the text | audio with marks (its SDK) | the host, with key and region |
| OpenAI, Google's best voices, Deepgram | none | | not offered |

So **every voice worth having can give the same thing**: a passage's audio, with marks saying which part of the passage is heard at which moment. One player and one highlighter then serve them all. A click jumps within audio already made, at once, and only what lies past it needs making.

For PDFs (most of the papers people listen to), the order pdf.js already gives the text in is the reading order for papers born digital, two columns included: re-sorting by position made it worse. A short pass decides what is said:
- it leaves out running heads, page numbers, footnotes, captions, tables, equations, references and numeric citations;
- it joins words broken at a line's end.

Every character said maps back to the places the PDF view already counts ([0202](0202-highlights-and-comments-on-pdfs.md)), and back again, with no loss. 61,862 of 61,862 were checked.

### What is proposed

#### The reader (`@kuraa/read-aloud`, a feature)

- **Read aloud** in a document's ⋯ menu and by a key: it starts from the cursor (or the click), and a small player shows pause, back and forward a sentence, speed and the voice.
- **The sentence being said is shaded, and the word being said is marked in it.** In the editor these are decorations; in a PDF they are the view's own marks (`PdfMark`). The view follows the reading, unless the person has scrolled away, when a button brings it back.
- **A click on a word while reading moves the reading there.** In the editor the cursor goes there too, so writing is never in the way (see *Not decided*).
- **Speed** is the player's (`playbackRate`, pitch kept), not the voice's: the marks keep their times, and nothing is made again.
- **What is said** is a **speech text**: the document's prose as words to say, with a map from every place in it back to the document. The reader asks a voice for one sentence group at a time, and keeps the next one made ahead.
  - In the editor it is the same walk as the word count's ([0094](0094-word-counts-and-document-details.md)): prose blocks only, code left out. Citations, links to documents, maths, footnote marks and images each have a rule: a citation said as its text, a link as its words, maths and footnote marks left out, an image by its description.
  - In a PDF it is the spike's pass, beside `pdfFileText` in `@kuraa/format-pdf`, shared with the page so that a click and a mark meet in the same places. A tagged PDF's tags are used for what is left out, where it has them.
  - What a PDF leaves out by default can be turned back on, one kind at a time: footnotes, captions, references, citations.
  - Sentences are found with `Intl.Segmenter` and a small pass after it, for "Mr.", "e.g.", "et al." and initials. On 1,900 sentences it took the false breaks from 29 to 1.

#### Voices (a kind of component)

A voice component offers voices, each with its languages, whether it runs on this computer or sends the text away, and how fine its marks are: word, sentence or none. Asked to say a passage, it gives back the audio and the marks as they come. **Every mark is a range of the passage it was given**, so the reader never has to match a voice's own words back to the text. A voice that gives only words (Cartesia, Inworld) matches them in its own component.

- **The system's voices** come from the desktop app's shell, as spell check does: on a Mac, `AVSpeechSynthesizer`'s `write(_:toBufferCallback:toMarkerCallback:)`, rendered ahead. In a browser, Web Speech, spoken live with its word marks, is the fallback.
- **Kokoro** is a component in the host (onnxruntime-node, the timestamped export, fp16), its model downloaded on request and kept once per computer, as tools are ([0045](0045-tools.md)). The model is 163 MB.
- **Cloud voices** are components in the host, each with the person's own key, kept as their settings ([0177](0177-reference-libraries.md)'s way): ElevenLabs first, Speechify after it.
- **A voice that sends the text away says so** where it is chosen. It is used for a workspace only once the person has said yes there.
- **What a voice made is kept on this computer**, by passage, voice and settings, so reading a passage again costs nothing, and never in the workspace.

### The build order

1. **The reader in the editor, with the system's voices**: the speech text and its map, the shell's voice on a Mac, Web Speech in a browser, the player, both marks, a click to move, speed and skipping. It needs no key and no download, and reads every language the system has voices for (as search does every script: [0154](0154-search-by-words.md)). This is where the reading is got right.
2. **The kind, in the host**: the `voices` contract in run-kit, the host's route that streams audio and marks to the page, the clips kept, and **Kokoro** as its first component.
3. **PDFs**: the spike's pass into `@kuraa/format-pdf`, the marks drawn in the PDF view, a click on its text moving the reading.
4. **Cloud voices**: ElevenLabs, then Speechify once what it does with the text is known, and Azure if a voice that keeps nothing is wanted.
5. **Phones**: the same `AVSpeechSynthesizer` on iOS; Android's `TextToSpeech`, whose `onRangeStart` gives ranges at audio frames; Kokoro as an optional download.

### Not decided

- **A click while reading, in a document that can be written in.** Proposed: a click moves the reading *and* the cursor, so it is also an ordinary click. Alternatives: the reading moves only on a click in its shaded sentence, or only in a reading mode where the document can't be changed.
- ~~**Kokoro's pronunciation.**~~ Decided (*Step 2, as built*): misaki's, built in (misaki-js), and espeak as an optional download for Kokoro's other languages. kokoro-js reached it through an espeak-ng build, the `phonemizer` package, labelled Apache-2.0 though espeak-ng is GPL-3.0.

  Kokoro has no German; Piper (GPL, word times by a patch) or the system's voices would cover the languages it lacks.
- ~~**Speechify's API** says nothing found about keeping or learning from the text it is sent. It is not offered for private work until it does.~~ Decided: offered. Shown its provider built and held back, the owner: *"you can include speechify"*. What it says of the text it is sent (nothing found; processed in the United States) is what the person is told as they are asked, for each workspace, before any of it is sent.
- **Scanned PDFs** (no text, or OCR that reads badly): later, by the system's OCR (Vision on a Mac) giving text in pdf.js's shape, so the map is unchanged.
- **Reading in the background** (the screen locked on a phone, the window hidden), and **saving a reading as an audio file**: later.

### The spike, as run

Four strands, on 2026-12-02, each with its scripts and findings in [spikes/read-aloud/](../../spikes/read-aloud/). Its WAVs and downloads were kept outside the repository.

- **platform/**: `AVSpeechSynthesizer` spoken live and rendered, on 192 voices in 41 languages.
  - Its live word events are the rendered marks released as the audio plays, within 13–21 ms of each other, so rendering loses nothing.
  - Rendered audio comes in chunks whose sample offsets restart at 0; the end is `didFinish`, not an empty buffer.
  - Ranges differ by family: punctuation included or not, Japanese in pieces. Eloquence voices give no ranges for Japanese, and the Siri voice's ranges break on an em dash and on numbers. So a mark is "the part being said now", not "a word".
  - Web Speech in Playwright's WebKit and in a real `WKWebView` behaved the same: words only.
- **kokoro/**: kokoro-js 1.2.1 in Node.
  - fp16 and q4f16 are the best trade, at about 0.24 of real time and 450–870 MB. q8 is smallest and half as fast.
  - The timestamped export's durations, times 600 samples, add up to the audio's length exactly. Word starts come about 45 ms after a pause ends; word ends run into a pause unless the last sound is capped.
  - kokoro-js drops the last sentence of `stream(string)` and cuts input silently at 510 tokens, so the reader makes its own passages.
- **cloud/**: the vendors' current documentation and pricing, and checks of which accept a page's requests. No key was used. ElevenLabs gives the most exact marks. Speechify's are closest to what the reader needs, word inside sentence, and it is the cheapest with a free allowance. Azure keeps no text.
- **pdf/**: 8 PDFs (arXiv two-column and mathematical, PLOS, two French humanities articles with footnotes, two tagged PDFs, an OCR'd newspaper).
  - In a hand check of 150 lines read and 150 left out, 6% were read that should have been left out (mostly bits of formulas) and 3% left out that should have been read (an abstract in small type).
  - Words broken at a line's end were joined rightly 336 times in 338, with the document as its own dictionary, so in any language.
  - Only 2 of 8 were tagged; tags help where present, and are not depended on.
  - The OCR'd newspaper's order is broken beyond what a pass can mend.

### Step 1, as built

The reader in the editor, with the system's voices: `@kuraa/read-aloud`, a feature on by default.

- **Starting.** **Read Aloud** in a document's ⋯ menu, or ⌥⌘R in the editor, reads from the cursor (from the start where the cursor is at the end). Again pauses, and again goes on. The cursor is read as the page shows it, so a key pressed at once after a click starts where the click put it.
- **What is said** (`text.ts`): the walk of the word count, as proposed. Inline code is said: it is part of its sentence. Maths, citations, footnote marks, notes, raw text and links to documents are left out for now, since saying their source would be worse than nothing. Each block ends a sentence, and a passage.
- **Passages**: the first from where the reading starts is one sentence, so the voice starts soon. After it, sentences are grouped up to about 400 characters, never across a block. The next passage is made while one is said.
- **Marks**: the sentence being said is shaded and the word in it marked (`.read-aloud-sentence`, `.read-aloud-word`, in the accent's colour), as editor decorations. They are moved with every edit. A passage that ends after the document changed is followed by the passages found again from where it ended, in the document as it is then.
- **A click** on a word while reading moves the reading there and puts the cursor there too, as the record proposed; it was not asked again. Within the passage being said, a system voice's audio jumps there at once; elsewhere the reading begins anew from the word.
- **The player**, at the page's foot while reading: a sentence back (to this one's start, once past its first word) and forward, pause and go on, speed (0.75× to 3×), the voice, and stop. **Back to the reading** shows once the page is scrolled away from it (by the wheel, a touch, or Page Up and Down); until then the page keeps the word being said in sight.
- **The voice and speed** are kept in this browser, the voice by a language's first part. The document's language is its header's `lang`, else the browser's. Without one chosen, the best voice of that language is taken: premium, then enhanced.
- **The system's voices, through the desktop app's shell** (`apps/tauri/src-tauri/src/speech.rs`): `system_voices` and `system_speak`, offered to the page as `window.kuraa`'s `systemVoices` and `systemSpeak`, and to components as the context's `systemSpeech()` (the feature contract's 3.2). `system_speak` renders a passage with `AVSpeechSynthesizer`'s `writeUtterance:toBufferCallback:toMarkerCallback:` to 16-bit PCM with its word and sentence marks. Novelty voices and Personal Voice are left out (171 voices on the Mac it was built on), as is any Mac before macOS 14, whose synthesizer cannot render with marks.
  - The synthesizer calls back on the main thread only, and only while the main thread's run loop runs, whichever thread asked. A render therefore waits on a thread of its own, and the main thread only takes its buffers (about 300 small ones for 3.6 s of audio). The window stays responsive while a cold voice loads.
  - A render of "Dr. Smith paid 3.5 dollars. Then he left." took 0.1–0.7 s warm and 0.3–3.4 s cold, by voice. Its test (`tests/speech.rs`) runs the main run loop itself, so it runs only when asked: `cargo test --test speech -- --ignored`.
  - The page plays each passage as a WAV file it makes, its speed the audio's own (`playbackRate`, pitch kept), each word marked as the audio's clock reaches it. The page's policy now lets in audio it makes itself (`media-src 'self' blob:`); without it, no passage could be played.
- **In a browser**, Web Speech, spoken live: a word marked as the browser says it, its speed set as an utterance starts. A move within a passage is said anew from the word.
- **A page not seen** (its window hidden or covered, the screen locked) plays no audio on and draws no frames, in the desktop app's WebKit: the reading waits there until it is seen again. Reading on in the background is left for later, as proposed. The marks follow the audio's own clock as well as the frames, so a covered window whose audio plays on still marks its words.
- **Tests**: the speech text and its map through edits, sentences, passages and the choice of voice (`text.test.ts`). `read-aloud.spec.ts` (web, webkit) has the browser's speech and the shell's system voices both stood in for: words marked in turn, the code block never said, a click moving the reading, pause, stop, ⌥⌘R; and, with the system's, the next passage made ahead and a click within the passage jumping in its audio without making it again. In the desktop app (`tauri.spec.ts`, a Mac): its voices listed, and a passage rendered with a mark at each word, in order, within its audio; and, where its window is seen (`KURAA_SHOW_WINDOWS=1`, the screen not locked), a document read from the ⋯ menu with its words marked in turn.

### Step 3, as built

PDFs, before step 2 (which waits on how Kokoro's words are pronounced, *Not decided*); with the voices step 1 built.

- **What is said**: the spike's pass, as `pdfSpeechOf` in `@kuraa/feature-ui` (`pdfSpeech.ts`), beside the text places are counted in (`pdfTextOf`, 0202). It is worked out in the page, by the PDF's view, from the text it has read already, with each item's place and size; no route of the host's. Running heads and page numbers, footnotes, figure and table text, captions, display equations, the references and numeric citations are left out; words broken at a line's end are joined; the lines of a paragraph are one. A PDF's tags are not used yet, nor the toggles to read what is left out: both later.
- **The format contract's 2.2**: a view's places (`FilePlaces`) may say what of the file is read aloud (`speech()`, its text with each stretch's place in the file's text) and tell of a click on its text that selected nothing (`onPoint`). The PDF view does both: a click's place is the character of the text drawn over the page under it.
- **Reading a PDF**: **Read Aloud** beside a passage selected in it reads from there. The sentence and the word being said are marked over the page (the layer `read-aloud`, in the editor's colours), and the page is brought to the word where it is out of sight. A click on its text while it is read moves the reading there.
- **The player** is shown at the foot of a PDF too: panels that say they are shown beside a file (`shown`) now have the page's foot there as well as beside it.
- **The reader** reads a *surface*: a document in the editor (its positions, its edits) or a file shown as it is (its view's places). Passages, voices, the player and following are the same for both.
- **Tests**: the pass on pages made for it (a running head, a page number, a footnote, a citation, a word broken at a line's end, each character said where it is in the PDF's text: `pdfSpeech.test.ts`); `read-aloud.spec.ts` (web, webkit): a PDF read from a passage selected, its citation left out, the word and the sentence marked over it, a click on its last line moving the reading there.

### Step 2, as built

Offered the two ways to Kokoro's pronunciation (*Not decided*), and both together (the dictionary built in, espeak an optional download for what it lacks), the owner: *"go with both, start step 2"*.

- **misaki-js** turned up: an Apache-2.0 port of misaki itself (0.2.0, 2026-12-01), the whole of it in JavaScript: spaCy's tokenizer, a tagger trained to give spaCy's parts of speech (so *wind the rope* and *the wind* are said apart), misaki's dictionaries and rules for numbers, currencies and acronyms, and misaki's small network for a word the dictionaries lack, in plain JavaScript. So English needs no espeak at all, not even for words it lacks; its tests against Python's misaki agree on 99.5% of words. It is new, and checked here: *Middlemarch*, *Dr.*, *3:30*, *wound the clock* and *wind the rope* come out right where espeak had them wrong. espeak's download is left for Kokoro's other languages (below).
- **The kind** (the run contract's 2.2): a component's `voices` are voice sources (`VoiceSource`): their voices, what they fetch first (`downloads`, listed with the tools in Settings › Components as pandoc's are), whether they can run here at all (`unusable`), and `say(voice, text)`, giving a passage's 16-bit PCM and its marks as ranges of the passage given, a word said that the passage does not have as written (*dot* in an address) unmarked. A `version` (model and pronunciation) keys what is kept.
- **The core's `voices` service**, for the reader's host half, only where the host is its person's own (as devices are): a server reads aloud for nobody it serves. It says each source's state (ready, what it would download and how far that has come), lists the voices of those ready, starts a fetch, and says a passage. **What was said is kept on this computer** (the cache folder's `kuraa/voices`, 200 MB at most, the least lately used dropped), by source, version, voice and text, so a passage read again costs nothing; a passage asked for while it is being said joins it (the reader gets the next ready, then asks for it).
- **The reader's routes** (its host half, until now a name only): `voices`, `say` and `fetch`. A passage comes whole, as JSON with its audio as base64, not streamed as proposed: a passage is a sentence or a few, the first one sentence, and Kokoro says one in about a fifth of its length, so the first sound waits about a second. Streaming within a passage is for a voice whose wait is the network's (step 4).
- **In the page**, the host's voices come first, beside the system's (or the browser's): each `host:<source>:<voice>`, rendered and played as the system's are, named with their source (*Heart · Kokoro · Premium · en-US*). Where Kokoro is not here yet, the player offers it while it reads (*Kokoro voices: download (200 MB)*), shows its progress, and, once it is here, reads on with its best voice for the language.
- **Kokoro** (`@kuraa/voice-kokoro`): the timestamped export at fp16, run by ONNX Runtime (onnxruntime-node) in the host, one passage at a time, let go of after ten minutes unused (it holds some 450 MB). misaki gives each word's phonemes; each phoneme is one of the model's ids; the model says how many frames of 600 samples each lasted, and a word is marked from its first. A passage longer than the model takes at once (508 ids) is said in runs cut at a clause's end. Its 16 English voices graded C− or better by its maker (Heart and Bella premium; 12 American, 4 British).
- **What is downloaded**: 200 MB, each file checked against its sha256: the model (163 MB) and the voices (8 MB) from Hugging Face at a fixed revision, and misaki's data (28 MB) from its npm package (jsDelivr), into the cache folder pandoc's go to (`render-tools/kokoro-…`).
- **Kokoro's other languages** (French, Spanish, Italian, Brazilian Portuguese, Hindi: 11 voices, Siwis the best, graded B−; not its two novelty *Santa* voices; Japanese and Chinese need misaki's own pronunciation, which is Python's alone) are a second source, Kokoro to people (`kokoro-languages`), with a download of their own besides the model: their voices and espeak-ng (the npm package's WebAssembly build, GPL-3.0; 24 MB). espeak is fetched only at the person's asking and runs in a process of its own (Node, on a script Kuraa writes beside it), told what to pronounce and answering in lines: never part of Kuraa's code, nor shipped with it. Its sounds are rewritten as Kokoro's own pipeline does for these languages (misaki's `EspeakG2P`, as Kokoro v1.0 calls it). One call a passage asks for its clauses (so that words run together as said, *les‿archives*) and each word alone; a clause's sounds are shared out among its words by espeak's words where they come out even, else by how long each word is alone (espeak runs some together). The player offers a source only where its voices speak the language read: Kokoro in English for English, its other languages for those.
- **ONNX Runtime ships in the app**, not downloaded (*changed by [0271](0271-onnx-runtime-fetched-with-kokoro.md): fetched with the model, from a release of Kuraa's own whose Mac library Kuraa signs*): the WASM build in Node ran at 0.52–0.65 of real time against native's 0.20–0.28 (the first sentence about 2.5 s against 1 s), so native; and the desktop app's Node runs under the hardened runtime, which loads no library of another team's, so the library cannot come later as the model does. Its binding and library go beside the app's other native addons (`native/<platform>`, signed with it): 45 MB on a Mac. onnxruntime-node has none for an Intel Mac, where Kokoro says it cannot run; nor does the server's build carry it (some 250 MB for all its platforms). Its install script, which fetches only CUDA's libraries, is not run.
- **Tests**: words laid over the passage, ids and runs, times and marks; clauses, sounds shared out and rewritten for another language (`kokoro.test.ts`); and, with `KURAA_KOKORO` naming a folder of Kokoro's (and `KURAA_KOKORO_LANGUAGES` its other languages'), the model saying a passage in English and one in French, espeak in its own process, with every word marked in order; the service (a source fetched, its voices, passages kept and joined, the oldest dropped: `voices-service.test.ts`); the routes on a host (`voices-routes.test.ts`); `read-aloud.spec.ts` (web, webkit): Kokoro offered in the player, downloaded there, then read with, the host's routes stood in for. Kokoro bundled as the desktop app bundles the host, its runtime beside it, said a passage (by hand).
- **Not yet**: Kokoro in a released desktop app (a local build is signed ad hoc, without the hardened runtime, so it shows nothing of that); the first passage after the host starts waits for the model and misaki to load (about two seconds); the other languages listened to by someone who speaks them.

### Step 4, as built

The owner: *"start step 4, focused on keeping the provider backend as generic as possible, so it can be used easily for many different apis."*

- **One generic voice source over any service** (`@kuraa/voice-cloud`: `cloudVoices(provider)`). A service is a *provider*, a module of a few dozen lines that says only what is the service's own:
  - who it is, and what it says it does with what it is sent (`privacy`), in words shown to the person;
  - its key (what it is called, an example, where to get one), and how a key is checked (`account`: whose it is and what it allows, in words);
  - its voices, as the key's account has them (each with the other languages it speaks, for multilingual ones);
  - how one chunk is said (`synthesize`): the request, and the answer's audio and timing as the service gives them;
  - how many characters it takes at once.
- **Everything else is done once, for every service**:
  - the person's key comes with each call (the host keeps it); voices listed by key, kept a while;
  - a passage longer than the service takes is said in chunks, split at sentences (else clauses, else words), each told the text around it (the reader's neighbouring passages too), so a voice that can keeps its tone;
  - requests are given a time limit; a service busy (429, with its Retry-After) or failing (5xx) is asked again; a refusal is said in words with the service's own message, read from the shapes services use (`{error: {message}}`, `{detail: …}`, `{message}`), and a key refused, an account that cannot pay or a quota used up are each said as such;
  - the audio is decoded (16-bit or float PCM, WAV, streamed WAV included) and the chunks joined;
  - **the timing is turned into a mark at every word of the passage as written** (`marksFrom`), from whichever of the shapes services give, the one thing they differ in most:
    - a time for each character of the text sent (ElevenLabs);
    - words as offsets into the text sent, in UTF-16 units, code points or UTF-8 bytes (Speechify, Azure, Polly);
    - words as heard, with no offsets (Cartesia, Inworld): found among the next few of the text, as written;
    - times at marks put before each word (Google's `<mark>`s), by the word's index (`wordsOf` gives the words);
    - none at all (OpenAI): each word timed by where it is in the passage, the audio's length shared out.

    The words marked are Intl.Segmenter's (any script); a word the service said otherwise (a number spelled out, a word it did not mark) is timed between its neighbours, never earlier than the word before.
  - **Adding a service** is a file in `components/voice-cloud/src/providers/` and its line in `PROVIDERS`; a third party's is a run component of its own, `voices: [cloudVoices(theirProvider)]`.
- **The contract** (the run contract's 2.2, not yet released, so amended rather than added to): a voice source may say it sends the text away (`sendsTo`) and what the service does with it (`privacy`), take a key (`credential`, `connect`, `travels`), list its voices with the key (`voices({ credential })`), and be told the text around a passage (`say(…, { credential, around })`). The core's `voices` service keeps the keys and asks.
- **The person's key** is their setting, as a reference library's: kept on this computer beside their key (`voices/<id>.json`, readable by them alone), never in a workspace or shown again, and, where the service lets it travel (ElevenLabs' may), on all their computers when they say so (0206). It is added under **Settings › Components › Voices** (You), checked with the service first: ElevenLabs says the plan and how much of it is used. The routes are the core's (`/api/voices`, `/api/voices/key`, `/api/voices/share`), as references' are.
- **The text is sent away only once the person says yes, for that workspace** (as proposed above). The reader never chooses such a voice for them; the player lists it (*… · sends to ElevenLabs*), and choosing it asks: *Send this workspace's text to ElevenLabs?*, what the service says it does with it, *Send it* or *Not here*. The answer is kept beside their keys, by the workspace's first commit (so it holds in every copy of it on this computer); the host refuses to say a passage with that voice until it is yes.
- **ElevenLabs**, offered: Multilingual v2 (its most stable model for long reading, 29 languages), a time for each character over the text as sent (`/with-timestamps`), PCM at 24 kHz, the text before and after each chunk sent with it (`previous_text`, `next_text`); 5,000 characters a request. What it does with what it is sent, as its documentation says: kept in the account's history; learned from unless turned off in its settings; nothing kept only for enterprise customers.
- **Speechify**, offered at the owner's word (*Not decided*, now decided): still nothing found of what it does with what it is sent, and its consent says so. Simba 3.5, its words as offsets into the text (sent as SSML, escaped, so its offsets are into the text as written), PCM at 24 kHz, 2,000 characters a request.
- **Tests**: every timing shape on text with a number, a currency, a time, a dash, an emoji, accents and Japanese; audio of each format; chunks; retries and refusals in words; a provider of a few lines said through the generic layer; ElevenLabs and Speechify against stand-ins answering as their documentation says (`cloud.test.ts`); keys and consent on a host (`voices-routes.test.ts`); `cloud-voices.spec.ts` (web, webkit): a key added under Components (refused, then kept, never shown), the voice asked about when chosen, nothing sent before the yes, then read with, the text around each passage sent with it.
- **Not yet**: no real key was used: ElevenLabs and Speechify are as their documentation says, not tried against them; streaming within a passage (each passage comes whole, as Kokoro's); Azure (its SDK's own protocol), Cartesia, Inworld, Polly and Google (each a provider, their timing shapes already read); a price shown before reading.
