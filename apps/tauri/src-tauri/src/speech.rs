// The system's voices, for reading aloud (decision 0254). On a Mac and an iPhone,
// AVSpeechSynthesizer renders a passage to audio with its marks (which part of
// the passage is heard when), rather than speaking it live: the page plays the
// audio, or the app's own player does (player.rs, 0694), seeking in it and
// changing its speed. Elsewhere none yet: the page then speaks with the
// webview's Web Speech.
//
// The synthesizer calls back on the main thread, whichever thread asked, and
// only while the main thread's run loop runs (the app's always does). So a
// render waits on another thread, and the main thread only takes its buffers
// as they come: the window stays responsive while a cold voice loads.
//
// An Objective-C exception from AVFAudio is caught where it is called and said as
// an error (0280): uncaught, it unwound into Rust, which aborts (the app ended
// as a workspace opened and its page asked for the voices, now and then, in CI).

use serde_json::Value;

/// Whether the app offers the system's voices to the page (0369): a Mac's from macOS 14, an iPhone's from iOS 17,
/// which render with marks.
#[cfg(not(any(target_os = "macos", target_os = "ios")))]
pub fn offered() -> bool {
    false
}

#[cfg(not(any(target_os = "macos", target_os = "ios")))]
pub fn voices() -> Vec<Value> {
    Vec::new()
}

#[cfg(not(any(target_os = "macos", target_os = "ios")))]
pub fn speak(_voice: &str, _text: &str) -> Result<Value, String> {
    Err("There are no system voices here.".into())
}

#[cfg(any(target_os = "macos", target_os = "ios"))]
pub use apple::{render, speak, voices, Rendered};

#[cfg(any(target_os = "macos", target_os = "ios"))]
pub fn offered() -> bool {
    apple::can_render()
}

#[cfg(any(target_os = "macos", target_os = "ios"))]
mod apple {
    use super::Value;
    use base64::Engine;
    use block2::RcBlock;
    use objc2::rc::{autoreleasepool, Retained};
    use objc2::runtime::{NSObject, NSObjectProtocol, ProtocolObject};
    use objc2::{available, define_class, msg_send, AllocAnyThread, DefinedClass, MainThreadMarker};
    use objc2_avf_audio::{
        AVAudioBuffer, AVAudioCommonFormat, AVAudioPCMBuffer, AVSpeechBoundary, AVSpeechSynthesisMarker, AVSpeechSynthesisMarkerMark, AVSpeechSynthesisVoice,
        AVSpeechSynthesisVoiceQuality, AVSpeechSynthesisVoiceTraits, AVSpeechSynthesizer, AVSpeechSynthesizerDelegate, AVSpeechUtterance,
        AVSpeechUtteranceDefaultSpeechRate,
    };
    use objc2_foundation::{NSArray, NSString};
    use serde_json::json;
    use std::ptr::NonNull;
    use std::sync::{mpsc, Arc, Mutex};
    use std::time::Duration;

    /// The most of a passage said at once, in UTF-16 units: the page asks for a sentence group at a time.
    const MOST: usize = 20_000;

    /// Rendering with marks is macOS 14's and iOS 17's (`writeUtterance:toBufferCallback:toMarkerCallback:`): before
    /// them, no voices are offered.
    pub(super) fn can_render() -> bool {
        available!(macos = 14.0, ios = 17.0)
    }

    /// What AVFAudio is asked, its Objective-C exception (if it throws one) an error.
    fn guarded<R>(what: &str, f: impl FnOnce() -> R) -> Result<R, String> {
        #[allow(unused_unsafe)]
        let caught = unsafe { objc2::exception::catch(std::panic::AssertUnwindSafe(f)) };
        caught.map_err(|e| format!("The system's voices failed ({what}): {}", e.map(|e| e.to_string()).unwrap_or_else(|| "no reason given".into())))
    }

    /// The installed voices, without the novelty voices (Bells, Bubbles…) and Personal Voice (which needs the person's
    /// leave). Asked on the main thread (bridge.rs), as spelling is; none if AVFAudio fails.
    pub fn voices() -> Vec<Value> {
        if !can_render() {
            return Vec::new();
        }
        let listed = guarded("listing them", || autoreleasepool(|_| {
            let all = unsafe { AVSpeechSynthesisVoice::speechVoices() };
            let left_out = AVSpeechSynthesisVoiceTraits::IsNoveltyVoice | AVSpeechSynthesisVoiceTraits::IsPersonalVoice;
            all.iter()
                .filter(|v| !unsafe { v.voiceTraits() }.intersects(left_out))
                .map(|v| {
                    let quality = match unsafe { v.quality() } {
                        AVSpeechSynthesisVoiceQuality::Premium => "premium",
                        AVSpeechSynthesisVoiceQuality::Enhanced => "enhanced",
                        _ => "default",
                    };
                    json!({
                        "id": unsafe { v.identifier() }.to_string(),
                        "name": unsafe { v.name() }.to_string(),
                        "language": unsafe { v.language() }.to_string(),
                        "quality": quality,
                    })
                })
                .collect()
        }));
        listed.unwrap_or_else(|e| {
            eprintln!("[speech] {e}");
            Vec::new()
        })
    }

    /// A mark as it came: its kind, its range (UTF-16 units), the first frame of its chunk and its offset in bytes within the chunk.
    struct Mark {
        kind: &'static str,
        from: usize,
        to: usize,
        chunk: usize,
        offset: usize,
    }

    /// What a render has had so far, from the callbacks on the main thread.
    #[derive(Default)]
    struct Heard {
        samples: Vec<i16>,
        sample_rate: f64,
        bytes_per_frame: usize,
        /// Frames rendered before the current chunk: a passage comes in chunks, each ended by an empty buffer,
        /// and the marks' offsets start again at 0 in each (the spike's finding).
        chunk: usize,
        marks: Vec<Mark>,
        error: Option<String>,
    }

    impl Heard {
        fn buffer(&mut self, buffer: &AVAudioBuffer) {
            let Some(pcm) = buffer.downcast_ref::<AVAudioPCMBuffer>() else {
                return;
            };
            let frames = unsafe { pcm.frameLength() } as usize;
            if frames == 0 {
                self.chunk = self.samples.len();
                return;
            }
            let format = unsafe { pcm.format() };
            let rate = unsafe { format.sampleRate() };
            let bytes = unsafe { format.streamDescription().as_ref() }.mBytesPerFrame as usize;
            if self.sample_rate == 0.0 {
                self.sample_rate = rate;
                self.bytes_per_frame = bytes;
            } else if rate != self.sample_rate || bytes != self.bytes_per_frame {
                self.error.get_or_insert_with(|| "The voice changed its audio's format while speaking.".into());
                return;
            }
            // The first channel (the voices are mono), every stride'th sample if interleaved.
            let stride = unsafe { pcm.stride() }.max(1);
            match unsafe { format.commonFormat() } {
                AVAudioCommonFormat::PCMFormatFloat32 => {
                    let data = unsafe { pcm.floatChannelData().as_ref() }.map(|c| c.as_ptr());
                    if let Some(data) = data {
                        let samples = unsafe { std::slice::from_raw_parts(data, frames * stride) };
                        self.samples.extend(samples.iter().step_by(stride).map(|s| (s.clamp(-1.0, 1.0) * 32767.0).round() as i16));
                    }
                }
                AVAudioCommonFormat::PCMFormatInt16 => {
                    let data = unsafe { pcm.int16ChannelData().as_ref() }.map(|c| c.as_ptr());
                    if let Some(data) = data {
                        let samples = unsafe { std::slice::from_raw_parts(data, frames * stride) };
                        self.samples.extend(samples.iter().step_by(stride));
                    }
                }
                other => {
                    self.error.get_or_insert_with(|| format!("The voice gave its audio in a format not read here ({}).", other.0));
                }
            }
        }

        /// A chunk's marks come before its audio, so the chunk they belong to is the one being rendered.
        fn markers(&mut self, markers: &NSArray<AVSpeechSynthesisMarker>) {
            for m in markers.iter() {
                let kind = match unsafe { m.mark() } {
                    AVSpeechSynthesisMarkerMark::Word => "word",
                    AVSpeechSynthesisMarkerMark::Sentence => "sentence",
                    _ => continue,
                };
                let range = unsafe { m.textRange() };
                let offset = unsafe { m.byteSampleOffset() };
                self.marks.push(Mark { kind, from: range.location, to: range.location + range.length, chunk: self.chunk, offset });
            }
        }
    }

    define_class!(
        // Told when the synthesizer has finished the utterance: the end of the render (an empty buffer only ends a chunk).
        #[unsafe(super(NSObject))]
        #[name = "KuraaSpeechFinished"]
        #[ivars = Mutex<Option<mpsc::Sender<()>>>]
        struct Finished;

        unsafe impl NSObjectProtocol for Finished {}

        unsafe impl AVSpeechSynthesizerDelegate for Finished {
            #[unsafe(method(speechSynthesizer:didFinishSpeechUtterance:))]
            fn did_finish(&self, _synthesizer: &AVSpeechSynthesizer, _utterance: &AVSpeechUtterance) {
                if let Some(tx) = self.ivars().lock().unwrap_or_else(|e| e.into_inner()).take() {
                    let _ = tx.send(());
                }
            }
        }
    );

    impl Finished {
        fn new(tx: mpsc::Sender<()>) -> Retained<Self> {
            let this = Self::alloc().set_ivars(Mutex::new(Some(tx)));
            unsafe { msg_send![super(this), init] }
        }
    }

    /// A mark of a passage rendered: a word or a sentence, its range of the passage (UTF-16 units), at seconds from the
    /// audio's start.
    pub struct RenderedMark {
        pub kind: &'static str,
        pub from: usize,
        pub to: usize,
        pub at: f64,
    }

    /// A passage rendered: its audio, 16-bit mono at the voice's own sample rate, and its marks in order.
    pub struct Rendered {
        pub sample_rate: f64,
        pub samples: Vec<i16>,
        pub marks: Vec<RenderedMark>,
    }

    /// A passage said by a voice, rendered: its audio (16-bit PCM, mono, base64) at the voice's own sample rate, and its
    /// word and sentence marks as ranges of the passage in UTF-16 units (as the page's strings count), at seconds from
    /// the start. Not on the main thread: it waits for the main thread's callbacks.
    pub fn speak(voice: &str, text: &str) -> Result<Value, String> {
        let r = render(voice, text)?;
        let marks: Vec<Value> = r.marks.iter().map(|m| json!({ "from": m.from, "to": m.to, "at": m.at, "kind": m.kind })).collect();
        let bytes: Vec<u8> = r.samples.iter().flat_map(|s| s.to_le_bytes()).collect();
        Ok(json!({
            "sampleRate": r.sample_rate,
            "audio": base64::engine::general_purpose::STANDARD.encode(bytes),
            "marks": marks,
        }))
    }

    /// A passage rendered by a voice, as `speak` says it, its audio as samples (the app's player's, 0694). Not on the
    /// main thread.
    pub fn render(voice: &str, text: &str) -> Result<Rendered, String> {
        if !can_render() {
            return Err("The system's voices need macOS 14 or iOS 17, or later.".into());
        }
        if MainThreadMarker::new().is_some() {
            return Err("A passage is not said on the main thread.".into());
        }
        let units = text.encode_utf16().count();
        if units == 0 || units > MOST {
            return Err("Nothing to say, or too much at once.".into());
        }
        let heard = Arc::new(Mutex::new(Heard::default()));
        let (tx, rx) = mpsc::channel();
        // Kept until the render ends: the synthesizer stops when it goes, and its delegate is weak.
        let (synthesizer, _finished) = guarded("starting", || autoreleasepool(|_| -> Result<_, String> {
            let found = unsafe { AVSpeechSynthesisVoice::voiceWithIdentifier(&NSString::from_str(voice)) };
            let found = found.ok_or("There is no such voice.")?;
            let utterance = unsafe { AVSpeechUtterance::speechUtteranceWithString(&NSString::from_str(text)) };
            unsafe {
                utterance.setVoice(Some(&found));
                // The voice's own pace: the page changes the speed as it plays (0254).
                utterance.setRate(AVSpeechUtteranceDefaultSpeechRate);
            }
            let synthesizer = unsafe { AVSpeechSynthesizer::new() };
            let finished = Finished::new(tx);
            unsafe { synthesizer.setDelegate(Some(ProtocolObject::from_ref(&*finished))) };
            let on_buffer = {
                let heard = heard.clone();
                RcBlock::new(move |buffer: NonNull<AVAudioBuffer>| heard.lock().unwrap_or_else(|e| e.into_inner()).buffer(unsafe { buffer.as_ref() }))
            };
            let on_markers = {
                let heard = heard.clone();
                RcBlock::new(move |markers: NonNull<NSArray<AVSpeechSynthesisMarker>>| {
                    heard.lock().unwrap_or_else(|e| e.into_inner()).markers(unsafe { markers.as_ref() })
                })
            };
            // The synthesizer copies the blocks: ours can go.
            unsafe { synthesizer.writeUtterance_toBufferCallback_toMarkerCallback(&utterance, RcBlock::as_ptr(&on_buffer), RcBlock::as_ptr(&on_markers)) };
            Ok((synthesizer, finished))
        }))??;
        // Generous: a cold premium voice takes seconds to load before it renders anything.
        let ended = rx.recv_timeout(Duration::from_secs_f64(60.0 + 0.2 * units as f64));
        let stopped = guarded("stopping", || autoreleasepool(|_| {
            if ended.is_err() {
                unsafe { synthesizer.stopSpeakingAtBoundary(AVSpeechBoundary::Immediate) };
            }
            drop(synthesizer);
        }));
        if let Err(e) = stopped {
            eprintln!("[speech] {e}");
        }
        if ended.is_err() {
            return Err("The voice took too long.".into());
        }
        let heard = std::mem::take(&mut *heard.lock().unwrap_or_else(|e| e.into_inner()));
        if let Some(error) = heard.error {
            return Err(error);
        }
        if heard.samples.is_empty() {
            return Err("The voice said nothing.".into());
        }
        let per_frame = heard.bytes_per_frame.max(1);
        let marks = heard
            .marks
            .iter()
            .filter(|m| m.from <= m.to && m.to <= units)
            .map(|m| RenderedMark { kind: m.kind, from: m.from, to: m.to, at: (m.chunk + m.offset / per_frame) as f64 / heard.sample_rate })
            .collect();
        Ok(Rendered { sample_rate: heard.sample_rate, samples: heard.samples, marks })
    }
}
