// The app's own player for reading aloud (decision 0695), on a Mac and an iPhone: the page hands it a reading (the
// text of each passage to come, the voice, where to start) and it plays the passages one after another, the page
// told which passage and which word is being said. It goes on where the page cannot: in the background on an iPhone
// (whose page is suspended there), in a hidden window on a Mac (whose page plays no audio); and it answers the
// lock screen, Control Center and the keyboard's media keys.
//
// - The system's voices it renders itself (speech.rs), a few passages ahead, so that a reading needs nothing of the
//   page once given. Other voices (Kokoro, a cloud service: the host's) it asks the host for itself, a few ahead, at
//   the route the reading names (`host`, 0811: made by the core, with its token, never by the page), so that the
//   reading goes on where the page is suspended (an iPhone in the background); and while it reads with one, it says
//   it needs the host (`on_host_needed`: the iPhone's keeps its host from idling). Where none is named, or the host
//   does not answer, it asks the page (`want`), which renders the passage and gives it; and the host again, a few
//   times (`HOST_TRIES`), as the page may be suspended.
// - One thread of its own holds the audio (AVAudioEngine: a player node, then a time-pitch unit for the speed, which
//   keeps the pitch) and all a reading's state; everything else sends it commands. Each passage is scheduled at a
//   known place in the player node's time, so that where it is, and the word being said, are read from the node's
//   clock. The engine runs from a reading's start to its end, so that the system takes the app as playing throughout,
//   between passages too (Zotero's app plays silence for the same reason).
// - Rendering waits on the main thread's callbacks (speech.rs), so it has a thread of its own, one passage at a time.
// - On an iPhone, the audio session is the spoken audio's (`.playback`, `.spokenAudio`), active while a reading is;
//   a call or Siri pauses it and, where the system says so, it goes on after; headphones taken out pause it. The app
//   declares the `audio` background mode (apps/ios/build.mjs).
use serde_json::Value;
use std::sync::Arc;

/// Where a reading's events go: the page that started it, as the platform's `speech` `reading` event.
pub type Tell = Arc<dyn Fn(Value) + Send + Sync>;

/// A reading's events told to the page of a webview (bridge.ts's and phone-bridge.ts's `__kuraaShell`).
pub fn teller(webview: tauri::Webview) -> Tell {
    Arc::new(move |value: Value| {
        let told = serde_json::json!({ "service": "speech", "event": "reading", "value": value });
        let _ = webview.eval(format!("window.__kuraaShell&&window.__kuraaShell.emit('platform',{told})"));
    })
}

/// A reading, as the page starts it: its id (the page's), the system's voice that renders it (else the page gives
/// each passage), the text of each passage, which passage and where in it (UTF-16 units) to start, the speed, and
/// what the lock screen calls it.
pub struct Start {
    pub id: String,
    pub voice: Option<String>,
    pub passages: Vec<String>,
    pub passage: usize,
    pub at: usize,
    pub rate: f32,
    pub title: String,
    pub host: Option<HostAsk>,
}

/// Where the player asks the host for each passage itself (0811): the route's address, on this device; its headers;
/// a body (JSON) for each passage.
#[derive(Clone)]
pub struct HostAsk {
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub bodies: Vec<String>,
}

impl HostAsk {
    /// As the core gives it (`{ url, headers, bodies }`): only a host on this device, a body for each passage. The address
    /// read as the request will read it (0972): http, no name or password before its host (`http://localhost:1@192.168.1.1/`
    /// is 192.168.1.1's), and a loopback host.
    fn from_json(v: &Value, passages: usize) -> Option<HostAsk> {
        let url = url::Url::parse(v["url"].as_str()?).ok()?;
        if url.scheme() != "http" || !url.username().is_empty() || url.password().is_some() || !on_this_device(&url) {
            return None;
        }
        let headers = v["headers"].as_object()?.iter().filter_map(|(k, v)| Some((k.clone(), v.as_str()?.to_string()))).collect();
        let bodies: Vec<String> = v["bodies"].as_array()?.iter().filter_map(|b| b.as_str().map(String::from)).collect();
        (bodies.len() == passages).then(|| HostAsk { url: url.to_string(), headers, bodies })
    }
}

/// Whether an address's host is this device's own: a loopback address, or `localhost`.
fn on_this_device(url: &url::Url) -> bool {
    match url.host() {
        Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        Some(url::Host::Domain(name)) => name.eq_ignore_ascii_case("localhost"),
        None => false,
    }
}

impl Start {
    /// A reading as the page sends it: `{ id, voice?, passages, passage, at, rate, title, host? }`.
    pub fn from_json(v: &Value) -> Result<Start, String> {
        let id = v["id"].as_str().filter(|s| !s.is_empty()).ok_or("A reading needs an id.")?.to_string();
        let passages: Vec<String> = v["passages"].as_array().map(|a| a.iter().map(|p| p.as_str().unwrap_or_default().to_string()).collect()).unwrap_or_default();
        if passages.is_empty() {
            return Err("Nothing to read.".into());
        }
        let passage = v["passage"].as_u64().unwrap_or(0) as usize;
        if passage >= passages.len() {
            return Err("No such passage.".into());
        }
        Ok(Start {
            id,
            voice: v["voice"].as_str().filter(|s| !s.is_empty()).map(String::from),
            passage,
            at: v["at"].as_u64().unwrap_or(0) as usize,
            rate: (v["rate"].as_f64().unwrap_or(1.0) as f32).clamp(0.25, 4.0),
            title: v["title"].as_str().unwrap_or_default().to_string(),
            host: HostAsk::from_json(&v["host"], passages.len()),
            passages,
        })
    }

    /// The reading, its host kept only where it is the page's own (0972): the page that started it is this app's hub's
    /// (`page`, its address; none for a joined host's page or any other), and the route is at that page's origin, the
    /// hub it is served by. Otherwise the passages are asked of the page.
    pub fn asking_only(mut self, page: Option<&url::Url>) -> Start {
        let own = |h: &HostAsk| page.is_some_and(|p| url::Url::parse(&h.url).is_ok_and(|u| u.origin() == p.origin()));
        if !self.host.as_ref().is_some_and(own) {
            self.host = None;
        }
        self
    }
}

#[cfg(not(any(target_os = "macos", target_os = "ios")))]
mod none {
    use super::{Start, Tell};
    use serde_json::Value;

    pub fn offered() -> bool {
        false
    }
    pub fn read(_start: Start, _tell: Tell) -> Result<(), String> {
        Err("This app has no player of its own.".into())
    }
    pub fn give(_id: &str, _passage: usize, _said: Result<&Value, String>) {}
    pub fn control(_id: &str, _what: &str, _value: &Value) {}
}
#[cfg(not(any(target_os = "macos", target_os = "ios")))]
pub use none::{control, give, offered, read};

#[cfg(any(target_os = "macos", target_os = "ios"))]
pub use apple::{control, give, offered, read};
#[cfg(target_os = "ios")]
pub use apple::on_host_needed;

/// Told whether the player needs the host (0811): true while it reads, not paused, with a voice it asks the host for.
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
pub type HostNeeded = Arc<dyn Fn(bool) + Send + Sync>;

#[cfg(any(target_os = "macos", target_os = "ios"))]
mod apple {
    use super::{HostAsk, HostNeeded, Start, Tell};
    use base64::Engine;
    use block2::RcBlock;
    use objc2::rc::{autoreleasepool, Retained};
    use objc2::runtime::AnyObject;
    use objc2::AllocAnyThread;
    use objc2_avf_audio::{
        AVAudioEngine, AVAudioEngineConfigurationChangeNotification, AVAudioFormat, AVAudioNode, AVAudioPCMBuffer, AVAudioPlayerNode,
        AVAudioPlayerNodeBufferOptions, AVAudioTime, AVAudioUnitTimePitch,
    };
    use objc2_foundation::{NSDictionary, NSNotification, NSNotificationCenter, NSNumber, NSObject, NSString};
    use objc2_media_player::{
        MPMediaItemPropertyArtist, MPMediaItemPropertyTitle, MPNowPlayingInfoCenter, MPNowPlayingInfoPropertyDefaultPlaybackRate, MPNowPlayingInfoPropertyMediaType,
        MPNowPlayingInfoPropertyPlaybackRate, MPRemoteCommandCenter, MPRemoteCommandEvent, MPRemoteCommandHandlerStatus,
    };
    // Playing or not is said by the app on a Mac; on an iPhone, the audio session says it.
    #[cfg(target_os = "macos")]
    use objc2_media_player::MPNowPlayingPlaybackState;
    use serde_json::{json, Value};
    use std::collections::{HashMap, VecDeque};
    use std::ptr::NonNull;
    use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
    use std::sync::{Arc, Mutex, OnceLock};
    use std::time::Duration;

    /// Passages made ready ahead of the one being said: rendered (a few seconds each, cold), or asked of the page.
    const AHEAD: usize = 3;
    /// Passages scheduled in the engine at once: the one being said and the next, so that one follows the other at once.
    const SCHEDULED: usize = 2;
    /// How often the player looks where it is, while it reads: often enough that a word is marked as it is said.
    const TICK: Duration = Duration::from_millis(25);
    /// Back by one passage from the lock screen goes to the start of this one, once this far into it.
    const BACK_TO_START: f64 = 2.0;
    /// Passages the system's voices rendered, kept across readings: one begun again (after an edit, a voice chosen
    /// back) says them at once.
    const KEEP: usize = 6;

    /// How long the host may take to say a passage (a cloud service's, over the network) before the page is asked.
    const HOST_WAIT: Duration = Duration::from_secs(60);
    /// How often the host is asked for one passage, in all (0812). A passage the host is making goes on after a request
    /// for it gives up, and the host joins the next request to it (then gives it as kept): so one slower than
    /// `HOST_WAIT` (Kokoro on a busy iPhone) is asked for again, not left to the page alone, which on a locked phone is
    /// suspended and never answers, so that the reading stopped there for good.
    const HOST_TRIES: u8 = 5;
    /// How long before the host is asked again: a host that failed at once (restarting) is not asked in a tight loop.
    const HOST_AGAIN: Duration = Duration::from_secs(2);

    /// Who is told whether the player needs the host (an iPhone's, Host.swift): set once, as the app starts.
    static HOST_NEEDED: OnceLock<HostNeeded> = OnceLock::new();

    /// Tell `needed` whether the player needs the host: whenever that changes (0811).
    #[cfg_attr(not(target_os = "ios"), allow(dead_code))]
    pub fn on_host_needed(needed: HostNeeded) {
        let _ = HOST_NEEDED.set(needed);
    }

    /// Whether the app offers its player: where the system's voices render (speech.rs), as they and it need the same.
    pub fn offered() -> bool {
        crate::speech::offered()
    }

    /// Start a reading (the page's): the one before is stopped.
    pub fn read(start: Start, tell: Tell) -> Result<(), String> {
        send(Cmd::Read(start, tell));
        Ok(())
    }

    /// A passage the page rendered for a reading (`{ sampleRate, audio, marks }`), or why it could not.
    pub fn give(id: &str, passage: usize, said: Result<&Value, String>) {
        let said = said.and_then(passage_of);
        send(Cmd::Given { id: id.into(), passage, said });
    }

    /// The page's word on a reading: pause, resume, stop, rate (`value` the speed), seek (`value` `{ passage, at }`),
    /// quiet (`value` true while the page is not seen: no word told then, as no one would see it marked).
    pub fn control(id: &str, what: &str, value: &Value) {
        let id = id.to_string();
        let cmd = match what {
            "pause" => Cmd::Pause(Some(id), By::Page),
            "resume" => Cmd::Resume(Some(id), By::Page),
            "stop" => Cmd::Stop(id),
            "rate" => Cmd::Rate(id, (value.as_f64().unwrap_or(1.0) as f32).clamp(0.25, 4.0)),
            "seek" => Cmd::Seek(id, value["passage"].as_u64().unwrap_or(0) as usize, value["at"].as_u64().unwrap_or(0) as usize),
            "quiet" => Cmd::Quiet(id, value.as_bool().unwrap_or(false)),
            _ => return,
        };
        send(cmd);
    }

    /// Who paused: the page (the person, in the player), the system (a call: it may go on after), or the person
    /// elsewhere (the lock screen, headphones taken out).
    #[derive(Clone, Copy, PartialEq)]
    enum By {
        Page,
        System,
        Elsewhere,
    }

    enum Cmd {
        Read(Start, Tell),
        Given { id: String, passage: usize, said: Result<Passage, String> },
        /// The host did not give a passage the player asked it for: the page is asked instead.
        Unanswered { id: String, passage: usize },
        Pause(Option<String>, By),
        Resume(Option<String>, By),
        Toggle,
        Stop(String),
        Rate(String, f32),
        Seek(String, usize, usize),
        /// A passage on or back (the lock screen's next and previous).
        Step(i64),
        Quiet(String, bool),
        /// The system interrupted the audio (a call), or the interruption ended (and whether to go on): an iPhone's.
        #[cfg_attr(not(target_os = "ios"), allow(dead_code))]
        Interrupted { began: bool, resume: bool },
        /// The headphones (or the speaker the audio went to) gone: an iPhone's.
        #[cfg_attr(not(target_os = "ios"), allow(dead_code))]
        DeviceGone,
        /// The engine's configuration changed (another output): the system stopped it.
        Reconfigured,
    }

    fn sender() -> &'static Mutex<Sender<Cmd>> {
        static PLAYER: OnceLock<Mutex<Sender<Cmd>>> = OnceLock::new();
        PLAYER.get_or_init(|| {
            let (tx, rx) = channel();
            std::thread::Builder::new().name("kuraa-player".into()).spawn(move || Player::new().run(rx)).expect("the player's thread");
            Mutex::new(tx)
        })
    }

    fn send(cmd: Cmd) {
        let _ = sender().lock().unwrap_or_else(|e| e.into_inner()).send(cmd);
    }

    /// A passage ready to play: its samples (mono), their rate, and its words (a range of its text, at seconds).
    struct Passage {
        rate: f64,
        samples: Vec<f32>,
        words: Vec<(usize, usize, f64)>,
    }

    impl Passage {
        fn of_rendered(r: crate::speech::Rendered) -> Passage {
            Passage {
                rate: r.sample_rate,
                samples: r.samples.iter().map(|s| *s as f32 / 32768.0).collect(),
                words: r.marks.iter().filter(|m| m.kind == "word").map(|m| (m.from, m.to, m.at)).collect(),
            }
        }

        /// The frame a place in its text (UTF-16 units) is said from: its word's, else the start.
        fn frame_at(&self, at: usize) -> usize {
            if at == 0 {
                return 0;
            }
            let t = self.words.iter().find(|w| w.1 > at).map(|w| w.2).unwrap_or(0.0);
            ((t * self.rate) as usize).min(self.samples.len())
        }
    }

    /// A passage as the page gives it: `{ sampleRate, audio (16-bit PCM, little-endian, base64), marks }`.
    fn passage_of(v: &Value) -> Result<Passage, String> {
        let rate = v["sampleRate"].as_f64().filter(|r| *r >= 8000.0 && *r <= 192_000.0).ok_or("A passage needs its sample rate.")?;
        let bytes = base64::engine::general_purpose::STANDARD.decode(v["audio"].as_str().unwrap_or_default()).map_err(|e| e.to_string())?;
        let samples = bytes.as_chunks::<2>().0.iter().map(|b| i16::from_le_bytes(*b) as f32 / 32768.0).collect();
        let words = v["marks"]
            .as_array()
            .map(|a| {
                a.iter()
                    .filter(|m| m["kind"] == "word")
                    .filter_map(|m| Some((m["from"].as_u64()? as usize, m["to"].as_u64()? as usize, m["at"].as_f64()?)))
                    .collect()
            })
            .unwrap_or_default();
        Ok(Passage { rate, samples, words })
    }

    /// The host asked for a passage (0811), as the page would ask it: given to the player, else the page asked.
    fn ask_host(id: String, passage: usize, host: Arc<HostAsk>, after: Duration) {
        if !after.is_zero() {
            std::thread::spawn(move || {
                std::thread::sleep(after);
                ask_host(id, passage, host, Duration::ZERO);
            });
            return;
        }
        static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
        // Never sent on elsewhere by a redirect: the host's route answers itself (0972).
        let client = CLIENT
            .get_or_init(|| reqwest::Client::builder().timeout(HOST_WAIT).redirect(reqwest::redirect::Policy::none()).build().unwrap_or_default())
            .clone();
        tauri::async_runtime::spawn(async move {
            let Some(body) = host.bodies.get(passage).cloned() else {
                return send(Cmd::Unanswered { id, passage });
            };
            let mut asked = client.post(&host.url).body(body);
            for (name, value) in &host.headers {
                asked = asked.header(name.as_str(), value.as_str());
            }
            let said = match asked.send().await {
                Ok(r) if r.status().is_success() => r.bytes().await.ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()),
                Ok(r) => {
                    eprintln!("kuraa: the host answered {} for passage {passage}: the page is asked", r.status());
                    None
                }
                Err(e) => {
                    eprintln!("kuraa: the host not reached for passage {passage} ({e}): the page is asked");
                    None
                }
            };
            match said.map(|v| passage_of(&v)) {
                Some(Ok(p)) => send(Cmd::Given { id, passage, said: Ok(p) }),
                _ => send(Cmd::Unanswered { id, passage }),
            }
        });
    }

    enum Slot {
        /// Asked for (rendering, or asked of the page).
        Wanted,
        Ready(Arc<Passage>),
        Failed(String),
    }

    /// A passage scheduled: at which frame of the player node's time it starts, from which of its own frames, for how many.
    struct Scheduled {
        passage: usize,
        start: i64,
        from: usize,
        frames: usize,
        rate: f64,
    }

    struct Reading {
        id: String,
        voice: Option<String>,
        /// Where the host is asked for each passage, where the voice is the host's (0811).
        host: Option<Arc<HostAsk>>,
        texts: Vec<String>,
        title: String,
        tell: Tell,
        slots: HashMap<usize, Slot>,
        /// How often the host was asked for each passage wanted (`HOST_TRIES`).
        asked: HashMap<usize, u8>,
        /// The passage being said, or waited for.
        current: usize,
        /// Where in it to start (UTF-16 units), until it is scheduled.
        start_at: usize,
        scheduled: Vec<Scheduled>,
        /// Where the audio scheduled ends, in the player node's frames.
        cursor: i64,
        paused: Option<By>,
        rate: f32,
        quiet: bool,
        told_passage: Option<usize>,
        told_word: Option<(usize, usize)>,
        /// Where the person is, as last read from the clock: the passage and the seconds into it.
        at: (usize, f64),
    }

    impl Reading {
        /// Where the person is: the passage told, and the word said in it (its start), else the current passage's start.
        fn here(&self) -> (usize, usize) {
            match (self.told_passage, self.told_word) {
                (Some(p), Some((from, _))) => (p, from),
                _ => (self.current, 0),
            }
        }

        fn tell(&self, event: &str, more: Value) {
            let mut v = json!({ "reading": self.id, "kind": event });
            if let (Some(o), Value::Object(m)) = (v.as_object_mut(), more) {
                o.extend(m);
            }
            (self.tell)(v);
        }
    }

    /// The audio: the engine, its player node and the speed after it, the node connected at one sample rate.
    struct Audio {
        engine: Retained<AVAudioEngine>,
        node: Retained<AVAudioPlayerNode>,
        pitch: Retained<AVAudioUnitTimePitch>,
        rate: f64,
        /// The player node's time last read: kept where it says none (paused, not yet rendering).
        now: i64,
    }

    impl Audio {
        fn new() -> Audio {
            let engine = unsafe { AVAudioEngine::new() };
            let node = unsafe { AVAudioPlayerNode::new() };
            let pitch = unsafe { AVAudioUnitTimePitch::new() };
            unsafe {
                engine.attachNode(&node);
                engine.attachNode(&pitch);
            }
            let mut audio = Audio { engine, node, pitch, rate: 0.0, now: 0 };
            let _ = audio.connect(24_000.0);
            audio
        }

        fn format(rate: f64) -> Option<Retained<AVAudioFormat>> {
            unsafe { AVAudioFormat::initStandardFormatWithSampleRate_channels(AVAudioFormat::alloc(), rate, 1) }
        }

        /// The player node connected at a sample rate (a passage of another rate follows only once the node is stopped).
        fn connect(&mut self, rate: f64) -> Result<(), String> {
            if self.rate == rate {
                return Ok(());
            }
            let format = Self::format(rate).ok_or("No audio format for this voice.")?;
            guarded("connecting", || unsafe {
                self.node.stop();
                self.engine.disconnectNodeOutput(&self.node);
                self.engine.disconnectNodeOutput(&self.pitch);
                let node: &AVAudioNode = &self.node;
                let pitch: &AVAudioNode = &self.pitch;
                // The voice's format on both sides of the speed: an effect converts no sample rate (the engine
                // refused to start, -10868, with the mixer's rate after it); the mixer converts it to the output's.
                self.engine.connect_to_format(node, pitch, Some(&format));
                self.engine.connect_to_format(pitch, &self.engine.mainMixerNode(), Some(&format));
            })?;
            self.rate = rate;
            self.now = 0;
            Ok(())
        }

        fn start(&self) -> Result<(), String> {
            if unsafe { self.engine.isRunning() } {
                return Ok(());
            }
            guarded("starting", || unsafe { self.engine.prepare() })?;
            guarded("starting", || unsafe { self.engine.startAndReturnError() })?.map_err(|e| format!("The audio could not start: {}", e.localizedDescription()))
        }

        /// The player node's time now, in its frames: kept as last read where it says none.
        fn now(&mut self) -> i64 {
            let read = autoreleasepool(|_| unsafe {
                let t = self.node.lastRenderTime()?;
                let p = self.node.playerTimeForNodeTime(&t)?;
                p.isSampleTimeValid().then(|| p.sampleTime())
            });
            if let Some(t) = read {
                self.now = t;
            }
            self.now
        }

        /// A passage's samples from a frame, scheduled at a frame of the player node's time.
        fn schedule(&self, p: &Passage, from: usize, at: i64) -> Result<usize, String> {
            let frames = p.samples.len().saturating_sub(from);
            if frames == 0 {
                return Ok(0);
            }
            let format = Self::format(p.rate).ok_or("No audio format for this voice.")?;
            let buffer = unsafe { AVAudioPCMBuffer::initWithPCMFormat_frameCapacity(AVAudioPCMBuffer::alloc(), &format, frames as u32) }.ok_or("No room for the audio.")?;
            unsafe {
                let channel = (*buffer.floatChannelData()).as_ptr();
                std::ptr::copy_nonoverlapping(p.samples[from..].as_ptr(), channel, frames);
                buffer.setFrameLength(frames as u32);
            }
            let when = unsafe { AVAudioTime::timeWithSampleTime_atRate(at, p.rate) };
            guarded("scheduling", || unsafe {
                self.node.scheduleBuffer_atTime_options_completionHandler(&buffer, Some(&when), AVAudioPlayerNodeBufferOptions::empty(), std::ptr::null_mut())
            })?;
            Ok(frames)
        }
    }

    /// What AVFAudio is asked, its Objective-C exception (if it throws one) an error (as speech.rs's).
    fn guarded<R>(what: &str, f: impl FnOnce() -> R) -> Result<R, String> {
        #[allow(unused_unsafe)]
        let caught = unsafe { objc2::exception::catch(std::panic::AssertUnwindSafe(f)) };
        caught.map_err(|e| format!("The audio failed ({what}): {}", e.map(|e| e.to_string()).unwrap_or_else(|| "no reason given".into())))
    }

    struct Player {
        audio: Option<Audio>,
        reading: Option<Reading>,
        /// Passages to render, one at a time on a thread of their own: the reading's id, the passage, the voice, its text.
        render: Sender<(String, usize, String, String)>,
        /// The reading rendered for, so that the renderer skips what a stopped one asked.
        rendering_for: &'static Mutex<String>,
        /// Passages rendered lately: the voice, the text, the passage.
        kept: VecDeque<(String, String, Arc<Passage>)>,
        /// Whether the host was last told needed (0811).
        host_needed: bool,
    }

    impl Player {
        fn new() -> Player {
            let (render, jobs) = channel::<(String, usize, String, String)>();
            let rendering_for: &'static Mutex<String> = Box::leak(Box::new(Mutex::new(String::new())));
            std::thread::Builder::new()
                .name("kuraa-player-render".into())
                .spawn(move || {
                    for (id, passage, voice, text) in jobs {
                        if *rendering_for.lock().unwrap_or_else(|e| e.into_inner()) != id {
                            continue;
                        }
                        let said = crate::speech::render(&voice, &text).map(Passage::of_rendered);
                        send(Cmd::Given { id, passage, said });
                    }
                })
                .expect("the player's renderer");
            Player { audio: None, reading: None, render, rendering_for, kept: VecDeque::new(), host_needed: false }
        }

        fn run(mut self, rx: Receiver<Cmd>) {
            loop {
                let cmd = if self.reading.is_some() {
                    match rx.recv_timeout(TICK) {
                        Ok(c) => Some(c),
                        Err(RecvTimeoutError::Timeout) => None,
                        Err(RecvTimeoutError::Disconnected) => return,
                    }
                } else {
                    match rx.recv() {
                        Ok(c) => Some(c),
                        Err(_) => return,
                    }
                };
                autoreleasepool(|_| {
                    if let Some(c) = cmd {
                        self.handle(c);
                    }
                    if self.reading.is_some() {
                        self.tick();
                    }
                    self.tell_host_needed();
                });
            }
        }

        /// Whether the player needs the host, told where it changed: while it reads, not paused, with the host's voice.
        fn tell_host_needed(&mut self) {
            let needed = self.reading.as_ref().is_some_and(|r| r.host.is_some() && r.paused.is_none());
            if needed != self.host_needed {
                self.host_needed = needed;
                if let Some(tell) = HOST_NEEDED.get() {
                    tell(needed);
                }
            }
        }

        /// The reading a command is for: the one under way, where its id is this (or none is named).
        fn mine(&self, id: Option<&str>) -> bool {
            self.reading.as_ref().is_some_and(|r| id.is_none_or(|id| r.id == id))
        }

        fn handle(&mut self, cmd: Cmd) {
            match cmd {
                Cmd::Read(start, tell) => self.read(start, tell),
                Cmd::Given { id, passage, said } => {
                    let Some(r) = self.reading.as_mut().filter(|r| r.id == id) else { return };
                    let said = said.map(Arc::new);
                    // What the system's voice rendered kept a while, for a reading begun again (after an edit).
                    if let (Ok(p), Some(voice), Some(text)) = (&said, &r.voice, r.texts.get(passage)) {
                        self.kept.push_back((voice.clone(), text.clone(), p.clone()));
                        while self.kept.len() > KEEP {
                            self.kept.pop_front();
                        }
                    }
                    // Passages long behind are not kept.
                    if passage + 1 < r.current {
                        return;
                    }
                    r.slots.insert(passage, match said {
                        Ok(p) => Slot::Ready(p),
                        Err(e) => Slot::Failed(e),
                    });
                }
                Cmd::Unanswered { id, passage } => {
                    let Some(r) = self.reading.as_mut().filter(|r| r.id == id) else { return };
                    if matches!(r.slots.get(&passage), Some(Slot::Wanted)) {
                        r.tell("want", json!({ "passage": passage }));
                        // And the host asked again, a few times: the page may be suspended (HOST_TRIES).
                        let tries = r.asked.entry(passage).or_insert(1);
                        if let (Some(host), true) = (&r.host, *tries < HOST_TRIES) {
                            *tries += 1;
                            ask_host(id, passage, host.clone(), HOST_AGAIN);
                        }
                    }
                }
                Cmd::Pause(id, by) => {
                    if self.mine(id.as_deref()) {
                        self.pause(by);
                    }
                }
                Cmd::Resume(id, by) => {
                    if self.mine(id.as_deref()) {
                        self.resume(by);
                    }
                }
                Cmd::Toggle => match self.reading.as_ref().map(|r| r.paused.is_some()) {
                    Some(true) => self.resume(By::Elsewhere),
                    Some(false) => self.pause(By::Elsewhere),
                    None => {}
                },
                Cmd::Stop(id) => {
                    if self.mine(Some(&id)) {
                        self.stop();
                    }
                }
                Cmd::Rate(id, rate) => {
                    if self.mine(Some(&id)) {
                        if let Some(r) = self.reading.as_mut() {
                            r.rate = rate;
                        }
                        if let Some(a) = &self.audio {
                            unsafe { a.pitch.setRate(rate) };
                        }
                        self.now_playing();
                    }
                }
                Cmd::Seek(id, passage, at) => {
                    if self.mine(Some(&id)) {
                        self.seek(passage, at);
                    }
                }
                Cmd::Step(by) => {
                    let Some(r) = &self.reading else { return };
                    let (passage, secs) = r.at;
                    let to = if by > 0 {
                        passage + 1
                    } else if secs > BACK_TO_START {
                        passage
                    } else {
                        passage.saturating_sub(1)
                    };
                    if to < r.texts.len() {
                        self.seek(to, 0);
                    }
                }
                Cmd::Quiet(id, quiet) => {
                    if let Some(r) = self.reading.as_mut().filter(|r| r.id == id) {
                        r.quiet = quiet;
                        // Seen again: the passage and the word being said told at once.
                        if !quiet {
                            r.told_passage = None;
                            r.told_word = None;
                        }
                    }
                }
                Cmd::Interrupted { began, resume } => {
                    let paused = self.reading.as_ref().map(|r| r.paused);
                    if began && paused == Some(None) {
                        self.pause(By::System);
                    } else if !began && resume && paused == Some(Some(By::System)) {
                        // The system stopped the engine meanwhile: the passage said again from its word.
                        let (passage, at) = self.reading.as_ref().map(Reading::here).unwrap_or_default();
                        self.seek(passage, at);
                        self.resume(By::System);
                    }
                }
                Cmd::DeviceGone => {
                    if self.reading.as_ref().is_some_and(|r| r.paused.is_none()) {
                        self.pause(By::Elsewhere);
                    }
                }
                Cmd::Reconfigured => {
                    // The system stopped the engine (another output): the passage said again from its word, the
                    // engine started again unless the reading is paused (it starts as the reading goes on).
                    let Some(r) = &self.reading else { return };
                    let ((passage, at), paused) = (r.here(), r.paused.is_some());
                    if let (Some(a), false) = (&self.audio, paused) {
                        if let Err(e) = a.start() {
                            return self.fail(&e);
                        }
                    }
                    self.seek(passage, at);
                }
            }
        }

        fn read(&mut self, start: Start, tell: Tell) {
            self.stop();
            // The session first, on an iPhone: the engine takes its output from it as it is made.
            session(true);
            if self.audio.is_none() {
                self.audio = Some(Audio::new());
                listen();
            }
            *self.rendering_for.lock().unwrap_or_else(|e| e.into_inner()) = start.id.clone();
            let rate = start.rate;
            self.reading = Some(Reading {
                id: start.id,
                // A voice the app renders needs no host.
                host: start.host.filter(|_| start.voice.is_none()).map(Arc::new),
                voice: start.voice,
                texts: start.passages,
                title: start.title,
                tell,
                slots: HashMap::new(),
                asked: HashMap::new(),
                current: start.passage,
                start_at: start.at,
                scheduled: Vec::new(),
                cursor: 0,
                paused: None,
                rate,
                quiet: false,
                told_passage: None,
                told_word: None,
                at: (start.passage, 0.0),
            });
            let audio = self.audio.as_ref().unwrap();
            unsafe { audio.pitch.setRate(rate) };
            if let Err(e) = audio.start() {
                return self.fail(&e);
            }
            commands(true);
            self.now_playing();
        }

        /// The reading ended (said to its end, stopped, failed): the audio stopped, the lock screen's player gone.
        fn stop(&mut self) {
            if self.reading.take().is_none() {
                return;
            }
            self.rendering_for.lock().unwrap_or_else(|e| e.into_inner()).clear();
            if let Some(a) = &mut self.audio {
                unsafe {
                    a.node.stop();
                    a.engine.stop();
                }
                a.now = 0;
            }
            commands(false);
            unsafe {
                let centre = MPNowPlayingInfoCenter::defaultCenter();
                centre.setNowPlayingInfo(None);
                #[cfg(target_os = "macos")]
                centre.setPlaybackState(MPNowPlayingPlaybackState::Stopped);
            }
            session(false);
        }

        fn fail(&mut self, message: &str) {
            if let Some(r) = &self.reading {
                r.tell("error", json!({ "message": message }));
            }
            self.stop();
        }

        fn pause(&mut self, by: By) {
            let Some(r) = self.reading.as_mut() else { return };
            if r.paused.is_some() {
                return;
            }
            r.paused = Some(by);
            if let Some(a) = &self.audio {
                unsafe {
                    a.node.pause();
                    a.engine.pause();
                }
            }
            if by != By::Page {
                r.tell("state", json!({ "state": "paused" }));
            }
            self.now_playing();
        }

        fn resume(&mut self, by: By) {
            let Some(r) = self.reading.as_mut() else { return };
            if r.paused.is_none() {
                return;
            }
            r.paused = None;
            session(true);
            if let Some(a) = &self.audio {
                if let Err(e) = a.start() {
                    return self.fail(&e);
                }
                if !r.scheduled.is_empty() {
                    unsafe { a.node.play() };
                }
            }
            if by != By::Page {
                r.tell("state", json!({ "state": "playing" }));
            }
            self.now_playing();
        }

        /// Read from a place: a passage, and where in it. What was scheduled is let go, and the node's time starts again.
        fn seek(&mut self, passage: usize, at: usize) {
            let Some(r) = self.reading.as_mut() else { return };
            if passage >= r.texts.len() {
                return;
            }
            if let Some(a) = &mut self.audio {
                unsafe { a.node.stop() };
                a.now = 0;
            }
            r.scheduled.clear();
            r.cursor = 0;
            r.current = passage;
            r.start_at = at;
            r.told_passage = None;
            r.told_word = None;
            r.at = (passage, 0.0);
        }

        /// Where the reading is: what was said told, what comes asked for and scheduled, its end told.
        fn tick(&mut self) {
            let Some(audio) = self.audio.as_mut() else { return };
            let Some(r) = self.reading.as_mut() else { return };
            let now = audio.now();
            // Passages said to their end.
            while let Some(s) = r.scheduled.first() {
                if now < s.start + s.frames as i64 {
                    break;
                }
                let done = s.passage;
                r.scheduled.remove(0);
                if done + 1 >= r.texts.len() {
                    r.tell("end", json!({}));
                    return self.stop();
                }
                if r.current == done {
                    r.current = done + 1;
                    r.start_at = 0;
                }
            }
            // The passage being said, and its word.
            if let Some(s) = r.scheduled.first().filter(|s| now >= s.start) {
                r.current = s.passage;
                let secs = (s.from as f64 + (now - s.start) as f64) / s.rate;
                r.at = (s.passage, secs);
                if r.told_passage != Some(s.passage) {
                    r.told_passage = Some(s.passage);
                    r.told_word = None;
                    r.tell("passage", json!({ "passage": s.passage }));
                }
                if let Some(Slot::Ready(p)) = r.slots.get(&s.passage) {
                    if let Some((from, to)) = p.words.iter().rev().find(|w| w.2 <= secs).map(|w| (w.0, w.1)) {
                        if r.told_word != Some((from, to)) {
                            r.told_word = Some((from, to));
                            if !r.quiet {
                                r.tell("word", json!({ "passage": s.passage, "from": from, "to": to }));
                            }
                        }
                    }
                }
            }
            // Passages behind let go.
            let current = r.current;
            r.slots.retain(|k, _| *k + 1 >= current);
            r.asked.retain(|k, _| *k + 1 >= current);
            // What comes asked for: rendered here with the system's voice, else asked of the page.
            for k in current..(current + 1 + AHEAD).min(r.texts.len()) {
                if r.slots.contains_key(&k) {
                    continue;
                }
                if let Some(voice) = &r.voice {
                    if let Some((.., p)) = self.kept.iter().find(|(v, t, _)| v == voice && *t == r.texts[k]) {
                        r.slots.insert(k, Slot::Ready(p.clone()));
                        continue;
                    }
                }
                r.slots.insert(k, Slot::Wanted);
                match (&r.voice, &r.host) {
                    (Some(voice), _) => {
                        let _ = self.render.send((r.id.clone(), k, voice.clone(), r.texts[k].clone()));
                    }
                    (None, Some(host)) => {
                        r.asked.insert(k, 1);
                        ask_host(r.id.clone(), k, host.clone(), Duration::ZERO);
                    }
                    (None, None) => r.tell("want", json!({ "passage": k })),
                }
            }
            // And scheduled, in turn, once ready.
            while r.scheduled.iter().filter(|s| s.start + s.frames as i64 > now).count() < SCHEDULED {
                let next = r.scheduled.last().map(|s| s.passage + 1).unwrap_or(r.current);
                if next >= r.texts.len() {
                    break;
                }
                let p = match r.slots.get(&next) {
                    Some(Slot::Ready(p)) => p,
                    Some(Slot::Failed(e)) => {
                        let e = e.clone();
                        return self.fail(&e);
                    }
                    _ => break,
                };
                if p.rate != audio.rate {
                    // Another voice's rate: only once all before it is said, the node connected anew.
                    if !r.scheduled.is_empty() {
                        break;
                    }
                    if let Err(e) = audio.connect(p.rate) {
                        return self.fail(&e);
                    }
                    r.cursor = 0;
                }
                let from = if next == r.current { p.frame_at(r.start_at) } else { 0 };
                let playing = unsafe { audio.node.isPlaying() };
                // Right after what is scheduled; where the node has run dry, a moment from now.
                let at = if playing { r.cursor.max(now + (0.05 * p.rate) as i64) } else { r.cursor.max(0) };
                let frames = match audio.schedule(p, from, at) {
                    Ok(f) => f,
                    Err(e) => return self.fail(&e),
                };
                r.scheduled.push(Scheduled { passage: next, start: at, from, frames, rate: p.rate });
                r.cursor = at + frames as i64;
                if next == r.current {
                    r.start_at = 0;
                }
                if !playing && r.paused.is_none() {
                    unsafe { audio.node.play() };
                }
            }
        }

        /// What the lock screen and Control Center show of the reading: its title, the app, the speed, playing or not.
        fn now_playing(&self) {
            let Some(r) = &self.reading else { return };
            let title = if r.title.is_empty() { "Reading aloud" } else { r.title.as_str() };
            let rate = if r.paused.is_some() { 0.0 } else { r.rate as f64 };
            unsafe {
                let keys: [&NSString; 5] = [
                    MPMediaItemPropertyTitle,
                    MPMediaItemPropertyArtist,
                    MPNowPlayingInfoPropertyPlaybackRate,
                    MPNowPlayingInfoPropertyDefaultPlaybackRate,
                    MPNowPlayingInfoPropertyMediaType,
                ];
                let values: [Retained<NSObject>; 5] = [
                    Retained::into_super(NSString::from_str(title)),
                    Retained::into_super(NSString::from_str("Kuraa")),
                    Retained::into_super(Retained::into_super(NSNumber::new_f64(rate))),
                    Retained::into_super(Retained::into_super(NSNumber::new_f64(1.0))),
                    Retained::into_super(Retained::into_super(NSNumber::new_usize(1))),
                ];
                let refs: Vec<&NSObject> = values.iter().map(|v| &**v).collect();
                let info = NSDictionary::<NSString, NSObject>::from_slices(&keys, &refs);
                let info: &NSDictionary<NSString, AnyObject> = &*(Retained::as_ptr(&info) as *const NSDictionary<NSString, AnyObject>);
                let centre = MPNowPlayingInfoCenter::defaultCenter();
                centre.setNowPlayingInfo(Some(info));
                #[cfg(target_os = "macos")]
                centre.setPlaybackState(if r.paused.is_some() { MPNowPlayingPlaybackState::Paused } else { MPNowPlayingPlaybackState::Playing });
            }
        }
    }

    /// The lock screen's, Control Center's and the media keys' commands: on while a reading is, each sent to the player.
    fn commands(on: bool) {
        static ADDED: OnceLock<()> = OnceLock::new();
        let centre = unsafe { MPRemoteCommandCenter::sharedCommandCenter() };
        if on {
            ADDED.get_or_init(|| {
                let handler = |cmd: fn() -> Cmd| {
                    RcBlock::new(move |_: NonNull<MPRemoteCommandEvent>| {
                        send(cmd());
                        MPRemoteCommandHandlerStatus::Success
                    })
                };
                unsafe {
                    // The targets are kept by the centre for the app's life.
                    let _ = centre.playCommand().addTargetWithHandler(&handler(|| Cmd::Resume(None, By::Elsewhere)));
                    let _ = centre.pauseCommand().addTargetWithHandler(&handler(|| Cmd::Pause(None, By::Elsewhere)));
                    let _ = centre.togglePlayPauseCommand().addTargetWithHandler(&handler(|| Cmd::Toggle));
                    let _ = centre.nextTrackCommand().addTargetWithHandler(&handler(|| Cmd::Step(1)));
                    let _ = centre.previousTrackCommand().addTargetWithHandler(&handler(|| Cmd::Step(-1)));
                }
            });
        }
        unsafe {
            centre.playCommand().setEnabled(on);
            centre.pauseCommand().setEnabled(on);
            centre.togglePlayPauseCommand().setEnabled(on);
            centre.nextTrackCommand().setEnabled(on);
            centre.previousTrackCommand().setEnabled(on);
        }
    }

    /// What the system says of the audio, heard once for the app's life: the engine reconfigured (another output); on an
    /// iPhone, an interruption (a call, Siri) and its end, and the headphones taken out.
    fn listen() {
        static LISTENING: OnceLock<()> = OnceLock::new();
        LISTENING.get_or_init(|| unsafe {
            let centre = NSNotificationCenter::defaultCenter();
            let observe = |name: &NSString, f: fn(&NSNotification)| {
                let block = RcBlock::new(move |n: NonNull<NSNotification>| f(n.as_ref()));
                // The observer is kept for the app's life.
                std::mem::forget(centre.addObserverForName_object_queue_usingBlock(Some(name), None, None, &block));
            };
            observe(AVAudioEngineConfigurationChangeNotification, |_| send(Cmd::Reconfigured));
            #[cfg(target_os = "ios")]
            ios::listen(observe);
        });
    }

    /// The audio session, on an iPhone: spoken audio, active while a reading is (so that it plays in the background,
    /// the screen locked); let go after, other apps' audio told they may go on.
    fn session(active: bool) {
        #[cfg(target_os = "ios")]
        ios::session(active);
        #[cfg(not(target_os = "ios"))]
        let _ = active;
    }

    #[cfg(target_os = "ios")]
    mod ios {
        use super::{send, Cmd};
        use objc2::runtime::AnyObject;
        use objc2_avf_audio::{
            AVAudioSession, AVAudioSessionCategoryOptions, AVAudioSessionCategoryPlayback, AVAudioSessionInterruptionNotification, AVAudioSessionInterruptionOptionKey,
            AVAudioSessionInterruptionOptions, AVAudioSessionInterruptionType, AVAudioSessionInterruptionTypeKey, AVAudioSessionModeSpokenAudio,
            AVAudioSessionRouteChangeNotification, AVAudioSessionRouteChangeReason, AVAudioSessionRouteChangeReasonKey, AVAudioSessionSetActiveOptions,
        };
        use objc2_foundation::{NSNotification, NSNumber, NSString};

        pub fn session(active: bool) {
            unsafe {
                let s = AVAudioSession::sharedInstance();
                let done = if active {
                    let (Some(category), Some(mode)) = (AVAudioSessionCategoryPlayback, AVAudioSessionModeSpokenAudio) else { return };
                    s.setCategory_mode_options_error(category, mode, AVAudioSessionCategoryOptions::empty()).and_then(|_| s.setActive_error(true))
                } else {
                    s.setActive_withOptions_error(false, AVAudioSessionSetActiveOptions::NotifyOthersOnDeactivation)
                };
                if let Err(e) = done {
                    eprintln!("[player] the audio session: {}", e.localizedDescription());
                }
            }
        }

        /// A number in a notification's user info, by its key.
        fn number(n: &NSNotification, key: Option<&NSString>) -> Option<usize> {
            let key = key?;
            let info = n.userInfo()?;
            let v = info.objectForKey(key as &AnyObject)?;
            v.downcast_ref::<NSNumber>().map(|n| n.as_usize())
        }

        pub fn listen(observe: impl Fn(&NSString, fn(&NSNotification))) {
            if let Some(name) = unsafe { AVAudioSessionInterruptionNotification } {
                observe(name, |n| {
                    let began = number(n, unsafe { AVAudioSessionInterruptionTypeKey }) == Some(AVAudioSessionInterruptionType::Began.0);
                    let options = number(n, unsafe { AVAudioSessionInterruptionOptionKey }).unwrap_or(0);
                    let resume = AVAudioSessionInterruptionOptions(options).contains(AVAudioSessionInterruptionOptions::ShouldResume);
                    send(Cmd::Interrupted { began, resume });
                });
            }
            if let Some(name) = unsafe { AVAudioSessionRouteChangeNotification } {
                observe(name, |n| {
                    if number(n, unsafe { AVAudioSessionRouteChangeReasonKey }) == Some(AVAudioSessionRouteChangeReason::OldDeviceUnavailable.0) {
                        send(Cmd::DeviceGone);
                    }
                });
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{HostAsk, Start};
    use serde_json::json;

    fn ask(url: &str, bodies: usize) -> serde_json::Value {
        json!({ "url": url, "headers": { "authorization": "Bearer t", "content-type": "application/json" }, "bodies": vec!["{}"; bodies] })
    }

    #[test]
    fn asks_only_a_host_on_this_device_with_a_body_for_each_passage() {
        let ok = HostAsk::from_json(&ask("http://127.0.0.1:47213/api/features/read-aloud/say", 2), 2).expect("loopback");
        assert_eq!(ok.bodies.len(), 2);
        assert!(ok.headers.contains(&("authorization".into(), "Bearer t".into())));
        assert!(HostAsk::from_json(&ask("http://localhost:5173/api/features/read-aloud/say", 1), 1).is_some());
        assert!(HostAsk::from_json(&ask("http://[::1]:4321/say", 1), 1).is_some());
        // 0972 (security audit of 2026-12-20, N-2): a name and password before the host read as the host.
        for elsewhere in [
            "https://127.0.0.1/say",
            "http://example.com/say",
            "http://127.0.0.1.example.com/say",
            "http://example.com/?127.0.0.1",
            "http://user@example.com:1/say",
            "file:///etc",
            "http://localhost:1@192.168.1.1/admin",
            "http://127.0.0.1:x@evil.example/",
            "http://[::1]:80@evil.example/",
            "http://user@127.0.0.1:4321/say",
            "http://0x7f.0.0.1.evil.example/",
        ] {
            assert!(HostAsk::from_json(&ask(elsewhere, 1), 1).is_none(), "{elsewhere}");
        }
        assert!(HostAsk::from_json(&ask("http://127.0.0.1:1/say", 1), 2).is_none(), "a body for each passage");
        assert!(HostAsk::from_json(&json!(null), 1).is_none());
    }

    #[test]
    fn a_reading_takes_its_host_where_given() {
        let start = Start::from_json(&json!({ "id": "r", "passages": ["One.", "Two."], "title": "T", "host": ask("http://127.0.0.1:1/say", 2) })).unwrap();
        assert_eq!(start.passages.len(), 2);
        assert!(start.voice.is_none() && start.host.is_some());
        assert!(Start::from_json(&json!({ "id": "r", "passages": ["One."] })).unwrap().host.is_none());
    }

    #[test]
    fn a_reading_asks_only_the_hub_of_the_page_that_started_it() {
        let reading = |url: &str| Start::from_json(&json!({ "id": "r", "passages": ["One."], "host": ask(url, 1) })).unwrap();
        let page = url::Url::parse("http://127.0.0.1:4321/w/abc").unwrap();
        assert!(reading("http://127.0.0.1:4321/api/features/read-aloud/say").asking_only(Some(&page)).host.is_some());
        // Another port of this device (another service listening there), another loopback name, or no page of the hub's.
        assert!(reading("http://127.0.0.1:4322/api/features/read-aloud/say").asking_only(Some(&page)).host.is_none());
        assert!(reading("http://localhost:4321/api/features/read-aloud/say").asking_only(Some(&page)).host.is_none());
        assert!(reading("http://127.0.0.1:4321/say").asking_only(None).host.is_none());
    }
}
