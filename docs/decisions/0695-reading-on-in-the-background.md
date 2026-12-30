---
status: done
area: research
---
# 0695 · Reading on in the background

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0811](0811-cloud-voices-on-an-iphone.md).
<!-- /made -->

> Decides what [0254](0254-read-aloud-and-voices.md) left for later (*Reading in the background (the screen locked on
> a phone, the window hidden)*), and builds the system's voices on an iPhone (0254's step 5, as far as Apple's voices go).
> Adds a member to a platform service ([0369](0369-what-the-platform-offers.md)): `platform.speech` 1.1, the app's player.

**Status: asked for by the owner (2026-12-12); built, not yet tried on an iPhone.** The owner: *"can we make it so
text-to-speech keeps playing on ios (and android?) even when the application is not at the front of the screen? Are
there any tradeoffs to this?"* Offered two ways (below), what Zotero's and Speechify's apps do, and the arguments for
each, they said: *"go ahead with B, in Rust for Mac and iPhone"*.

## What was there

The page read aloud. It asked a voice for one passage at a time and played each as a clip of its own (`new Audio()`),
asking for the next as one ended. On a Mac the system's voices were rendered by the app (speech.rs) and played by the
page; Kokoro's and the cloud voices by the host, played by the page too. On an iPhone the app offered no voices, so
the page spoke with the web view's own (Web Speech). The iPhone's host has no voices of its own: no Kokoro, no cloud
voices (`@kuraa-writer/run-components` brings them only to a host under Node).

So the reading stopped where the page could not go on. On an iPhone, iOS suspends the web view's page, and the app
with it, soon after it leaves the screen: the app had no `audio` background mode, and its host is suspended on purpose
there (Host.swift). On a Mac, a hidden or covered window's page plays no audio (0254, *Step 1, as built*): the reading
waited until it was seen again.

## Two ways

- **A, the page in charge**: the `audio` background mode, the audio session set for spoken audio, the host kept
  running while it reads; the page's player as it is. Small, and one player everywhere. Against it: it relies on the
  web view playing in the background, which Apple does not promise and developers report failing; between passages
  the page must run to start the next clip, just when nothing plays and iOS suspends; the web view's own speech, the
  iPhone's only voices, is the likeliest to stop; and Android, when it comes, needs a native player anyway.
- **B, a native player**: the page hands the reading to the app, which plays it. More code, in each platform's own
  terms, and harder to test. What Zotero's iOS app does (read from its source: an `audio` background mode, the
  system's voices and its own cloud voices played natively, Now Playing and the lock screen's controls, two passages
  fetched ahead, background time asked at each passage's end, silence played under the speech so that the lock screen
  does not flip to paused in the gaps). Speechify's is a native Swift app; how it plays was not found.

The owner chose B, in Rust, for a Mac and an iPhone alike.

## What is decided

1. **The app's own player** (`src-tauri/src/player.rs`), one for a Mac and an iPhone: the same AVFoundation on both,
   called from Rust (objc2), as speech.rs already did on a Mac. A reading is handed to it **whole**: the text of
   every passage, the voice, where to start, the speed, and a title for the lock screen. It plays the passages one
   after another and tells the page what it does: a passage begun, each word said, a passage it wants (below),
   paused or playing again from elsewhere, its end, or why it stopped.
2. **The system's voices it renders itself** (speech.rs, now built for iOS 17 as for macOS 14), a few passages ahead,
   so that a reading needs nothing of the page once handed over. That is what makes the iPhone read on with its page
   suspended: its voices are the system's. The last few passages rendered are kept, so that a reading handed over
   again (after an edit, as below) starts at once.
3. **Other voices the page gives it** (Kokoro and the cloud voices, the host's), asked for a few passages ahead as
   the player wants them. A Mac's page goes on running in a hidden window, slowed but running, so that is enough
   there; the iPhone has none of these voices.
4. **One audio engine from a reading's start to its end** (AVAudioEngine: a player node, then a time-pitch unit for
   the speed, which keeps the pitch). Each passage is scheduled at a known place in the player node's time, so that
   where it is, and the word being said, are read from the node's own clock; passages follow one another without a
   gap, and the engine running throughout keeps the system taking the app as playing, between passages too, without
   Zotero's silence.
5. **The lock screen, Control Center and the media keys** (MediaPlayer's Now Playing): the document's title (else its
   name), "Kuraa", playing or paused; play, pause, and next and previous, which go a passage on or back (back to this
   passage's start once two seconds into it). A Mac's media keys and Control Center have them too.
6. **On an iPhone**: the `audio` background mode (apps/ios/build.mjs); the audio session set for spoken audio
   (`.playback`, `.spokenAudio`) and active only while a reading is, let go after with other apps told they may go on;
   a call or Siri pauses the reading and, where the system says to, it goes on after, from the word it was at;
   headphones taken out pause it. The host is suspended in the background as before: the reading does not need it.
7. **The page follows** (read-aloud's reader). Where the app offers the player (`platform.speech` 1.1) and the voice
   is the system's or the host's, the reader hands the reading over instead of playing it; it marks the word it is
   told, moves the reading by telling the player where (⌥-click, a sentence back or on, Read from the cursor), and
   pauses, goes on, stops and changes the speed through it. Paused from the lock screen, the player at the page's
   foot says so. A document edited while it is read is handed over again from where the passage said ended, as the
   page's own player begins again there (0254). While the page is not seen, the player tells no words (no one would
   see them marked); seen again, it tells the passage and the word at once.
8. **`platform.speech` 1.1** ([0403](0403-one-manifest-versioned-points.md)): `player`, offered where the app reports
   1.1 and can tell the page of its events; a browser has none, and its page plays as before. Read aloud's manifest
   uses `platform.speech` 1.1, so an app reporting 1.0 would give it no system voices: none does once this is
   released, as the change to the app's shell makes the next update a whole one (a code-only update never brings this
   page to an older shell, [0145](0145-code-only-updates.md)), and the iPhone's app ships its page with it.

## What it costs

- **Battery**: the app runs while it reads, as a podcast app does, and only then. The host is not kept running for it.
- **Other audio**: reading stops music or a podcast rather than mixing with it, and plays with the silent switch on,
  as spoken audio does.
- **App Review**: Apple allows the `audio` mode for audible playback, which reading aloud is; it is never used to keep
  the app awake for anything else.
- **A second player** beside the page's (which a browser, Windows and Linux keep), in Rust, tried on a Mac by its own
  test (`cargo test --test player -- --ignored`, aloud) and on a phone only by hand.

## Not decided

- **Android**: a foreground service of the media-playback kind (a notification shown while it reads, and the Play
  Store's declaration), the system's `TextToSpeech` rendering, MediaSession; this contract unchanged. When the Android
  app is built (0221's step 11).
- **Windows and Linux**: the page's player, as before. Whether their web views play on in a hidden window is not known.
- **Kokoro on an iPhone** (0254's step 5): the player takes any voice's passages, so it would read in the background
  once the phone's host has it. *Done in [0812](0812-kokoro-on-an-iphone.md).*
- **The lock screen's progress bar**: no length is given, as a reading's is not known until it is rendered.
  *Known limit.*

## As built

- **Rust** (`apps/tauri/src-tauri`): `player.rs`, one thread holding the engine and the reading's state (Objective-C
  objects stay on it), a thread rendering one passage at a time, commands sent to it; `speech.rs` built for iOS, its
  render apart from its JSON; `bridge.rs` (a Mac) and `mobile.rs` (an iPhone) give the page `speech_read`,
  `speech_give` and `speech_control`, and on an iPhone `system_voices` and `system_speak`, which were a Mac's alone;
  each page's events through its webview (`__kuraaShell.emit('platform', …)`). The capabilities give them to the pages
  given the system's voices.
- **The contract** (platform-kit): `SpeechPlayer`, `SpeechReading`, `SpeechReadingEvent`; the catalog passes each
  service the version the app offers, so that a member an older app lacks is not offered.
- **Tests**: platform-kit's (the player only at 1.1 with events; its calls and events as they go); read-aloud.spec's
  stand-in for the app's player (the reading handed over whole, words marked as told, ⌥-click told to it, paused from
  the lock screen and gone on with, the speed, the end); `tests/player.rs` with a Mac's system voice (each passage
  begun in turn, its words in order, the end; nothing told while paused; moved to another passage).
- **Not tried**: an iPhone (the lock screen, a call, headphones, the screen locked for a long reading); a Mac's media
  keys and Control Center; Kokoro given to the player in a hidden window.
